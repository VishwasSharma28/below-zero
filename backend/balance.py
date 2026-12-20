"""Run offline campaigns with only the information available at dawn."""

import argparse
from collections import Counter
from random import Random
from statistics import mean
from typing import get_args

from app import ai, engine
from app.models import Job, Plan


def orders(g, policy, rng):
    r = g.resources
    crew = engine.living(g)
    n = len(crew)
    jobs = {s.id: s.skill for s in crew}
    admit = False
    wood, fuel, food = 5, 4, 2
    if policy == "random":
        jobs = {s.id: rng.choice(get_args(Job)) for s in crew}
        wood, fuel, food = rng.randrange(9), rng.randrange(7), rng.randrange(4)
        admit = (
            g.event == "Stranded traveller"
            and r.food >= 4
            and rng.choice([True, False])
        )
    elif policy == "greedy":
        # Maximize today's warmth and meals. Work specialists without breaks.
        wood, fuel, food = 8, 6, 3
    elif policy == "idle":
        jobs = {s.id: "Rest" for s in crew}
    elif policy == "strategic":
        jobs = {s.id: "Rest" for s in crew}
        storm = g.weather == "Blizzard"
        failure = g.event == "Heater failure"
        cache = g.event == "Supply cache"
        hungry = max(s.hunger for s in crew)
        cold = min(s.warmth for s in crew)
        admit = g.event == "Stranded traveller" and r.food >= 2 * n + 4
        food = 3 if hungry >= 39 or g.event == "Food shortage" else 2
        if r.food < n * food and g.day < 7:
            food = 1
        for s in crew:
            if s.fatigue >= 78:
                continue
            if s.skill == "Repair" and (
                storm or failure or g.temperature <= -30 or cold < 55
            ):
                jobs[s.id] = "Repair"
            if s.skill == "Treat" and (
                g.event == "Illness" or min(m.health for m in crew) < 73
            ):
                jobs[s.id] = "Treat"
            if storm or g.day == 7 or s.fatigue >= 56:
                continue
            if s.skill == "Hunt":
                jobs[s.id] = "Hunt"
            if s.skill == "Explore" and (cache or r.fuel < 22):
                jobs[s.id] = "Explore"
            if s.skill == "Gather" and r.wood < 38:
                jobs[s.id] = "Gather"
        if not storm and g.day < 7:
            for s in crew:
                if jobs[s.id] != "Rest" or s.fatigue >= 50:
                    continue
                if cache and "Explore" not in jobs.values():
                    jobs[s.id] = "Explore"
                elif (
                    r.food <= (8 - g.day) * n * 2
                    and list(jobs.values()).count("Hunt") < 2
                ):
                    jobs[s.id] = "Hunt"
                elif r.wood < 22:
                    jobs[s.id] = "Gather"
        need = (
            -g.temperature
            + 20 * failure
            + min(14, max(0, 84 - cold))
            + 6
            - 12 * ("Repair" in jobs.values())
        )
        wood = min(8, r.wood - 3 * ("Repair" in jobs.values()), max(0, (need + 2) // 4))
        fuel = min(6, max(0, (need - wood * 2 + 3) // 4))
        wood = max(wood, min(8, (need - 4 * min(fuel, r.fuel) + 1) // 2))
    elif policy != "fixed":
        raise ValueError(policy)
    available = {"Repair": r.wood // 3, "Treat": r.medicine}
    for sid, j in jobs.items():
        if j in available:
            if available[j]:
                available[j] -= 1
            else:
                jobs[sid] = "Rest"
    return Plan(
        day=g.day,
        version=g.version,
        jobs=jobs,
        admit=admit,
        wood=max(0, min(wood, r.wood - 3 * list(jobs.values()).count("Repair"))),
        fuel=min(fuel, r.fuel),
        rations=min(food, (r.food - 4 * admit) // n),
    )


def advance(g, plan):
    engine.validate(g, plan, plan.jobs)
    g.pending = plan
    g.version += 1
    engine.resolve(g, ai.simulated(g), "Simulated AI")
    g.version += 1


def play(seed, mode, policy):
    g = engine.create(seed, mode)
    rng = Random(seed + 100000)
    while g.status == "active":
        advance(g, orders(g, policy, rng))
    return g


def can_rescue(g):
    """Hindsight only. Try one different assignment, then resume the same policy."""
    while g.status == "active":
        plan = orders(g, "strategic", None)
        for job in get_args(Job):
            for member, current in plan.jobs.items():
                if job == current:
                    continue
                variant = plan.model_copy(deep=True)
                variant.jobs[member] = job
                try:
                    engine.validate(g, variant, variant.jobs)
                except ValueError:
                    continue
                trial = g.model_copy(deep=True)
                advance(trial, variant)
                while trial.status == "active":
                    advance(trial, orders(trial, "strategic", None))
                if trial.status == "victory":
                    return True
        advance(g, plan)
    return g.status == "victory"


def replay_loss(game):
    start = engine.create(game.seed, game.difficulty)
    if can_rescue(start):
        return "one change"
    # Also try sending one extra wood collector on the first morning.
    for s in game.survivors:
        start = engine.create(game.seed, game.difficulty)
        plan = orders(start, "strategic", None)
        plan.jobs[s.id] = "Gather"
        advance(start, plan)
        if can_rescue(start):
            return "two changes"
    return "unresolved"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("count", type=int, nargs="?", default=200)
    parser.add_argument("start", type=int, nargs="?", default=0)
    parser.add_argument(
        "--replay",
        action="store_true",
        help="Search for winning alternatives after strategic losses",
    )
    args = parser.parse_args()
    count, start = args.count, args.start
    if count < 1 or start < 0 or start + count > 2**31:
        parser.error("Choose a nonempty seed range within 0..2147483647")
    modes = engine.RULES
    print(f"Seeds {start}–{start + count - 1} · {count} campaigns per cell")
    print("Level Policy Wins Win% Rescued/run MeanScore")
    for mode in modes:
        for policy in ["idle", "random", "greedy", "fixed", "strategic"]:
            games = [play(seed, mode, policy) for seed in range(start, start + count)]
            wins = [g for g in games if g.status == "victory"]
            print(
                mode,
                policy,
                len(wins),
                round(100 * len(wins) / count, 1),
                round(sum(len(engine.living(g)) for g in wins) / count, 2),
                round(mean(g.score for g in games)),
                flush=True,
            )
            if args.replay and policy == "strategic":
                print(
                    "Hindsight replay",
                    Counter(replay_loss(g) for g in games if g.status == "defeat"),
                )
