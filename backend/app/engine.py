from random import Random
from typing import NamedTuple

from .models import Game, Report, Survivor

CREW = [
    ("Marcus", "Engineer", "logical, cautious", "Repair"),
    ("Elena", "Doctor", "compassionate, selfless", "Treat"),
    ("Victor", "Hunter", "aggressive, risk-taking", "Hunt"),
    ("Sofia", "Scout", "curious, adventurous", "Explore"),
    ("Noah", "Worker", "anxious, hardworking", "Gather"),
]
EVENTS = [
    "Supply cache",
    "Heater failure",
    "Food shortage",
    "Survivor conflict",
    "Illness",
    "Stranded traveller",
    "Blizzard",
]
WEATHER = {"Clear cold": -14, "Snowfall": -22, "Extreme cold": -32, "Blizzard": -40}


class Rules(NamedTuple):
    cold: int
    hunger: int
    workload: int
    rest: int
    multiplier: int


RULES = {
    "Casual": Rules(4, 24, 0, 50, 1),
    "Survival": Rules(13, 29, 6, 43, 2),
    "Whiteout": Rules(18, 32, 8, 39, 3),
}
FIELD = ("Hunt", "Gather", "Explore")


def living(g):
    return [s for s in g.survivors if s.alive]


def dawn(g):
    rng = Random(g.seed)
    order = rng.sample(EVENTS, len(EVENTS))
    g.event = order[g.day - 1]
    # Equal weather totals across seeds. Only timing and event pairings vary.
    deck = ["Clear cold", "Snowfall", "Extreme cold"] * 2
    rng.shuffle(deck)
    deck.insert(order.index("Blizzard"), "Blizzard")
    g.weather = deck[g.day - 1]
    g.temperature = WEATHER[g.weather] - RULES[g.difficulty].cold


def create(seed, difficulty="Survival"):
    g = Game(
        difficulty=difficulty,
        seed=seed,
        survivors=[
            Survivor(id=n.lower(), name=n, role=r, personality=p, skill=j)
            for n, r, p, j in CREW
        ],
    )
    dawn(g)
    return g


def costs(g, p, jobs):
    return {
        "food": p.rations * len(living(g)) + 4 * p.admit,
        "wood": p.wood + 3 * list(jobs).count("Repair"),
        "fuel": p.fuel,
        "medicine": list(jobs).count("Treat"),
    }


def validate(g, p, jobs):
    if set(jobs) != {s.id for s in living(g)}:
        raise ValueError("Assign each living survivor once")
    if p.admit and g.event != "Stranded traveller":
        raise ValueError("No traveller today")
    for k, v in costs(g, p, jobs.values()).items():
        if v > getattr(g.resources, k):
            raise ValueError(f"Insufficient {k}")


def adjust(s, key, amount):
    setattr(s, key, max(0, min(100, getattr(s, key) + amount)))


def resolve(g, reactions, source):
    rules = RULES[g.difficulty]
    p = g.pending
    jobs = {r.character_id: r.proposed_action for r in reactions}
    validate(g, p, jobs)
    before = g.resources.model_dump()
    crew = living(g)
    notes = []
    refused = {r.character_id for r in reactions if r.decision == "refuse"}
    repair = max(
        (12 if s.skill == "Repair" else 6 for s in crew if jobs[s.id] == "Repair"),
        default=0,
    )
    if list(jobs.values()).count("Repair") > 1:
        notes.append("Only the strongest repair improved heater output.")
    for k, v in costs(g, p, jobs.values()).items():
        adjust(g.resources, k, -v)
    if g.event == "Illness":
        patient = min(crew, key=lambda s: s.health)
        adjust(patient, "health", -35)
        notes.append(patient.name + " fell ill (−35 health).")
    heat = p.wood * 2 + p.fuel * 4 + repair
    if g.event == "Heater failure":
        heat -= 20
    cache = g.event == "Supply cache"
    storm = g.weather == "Blizzard"
    for s in crew:
        job = jobs[s.id]
        expert = job == s.skill
        if job == "Treat":
            target = min(crew, key=lambda x: x.health)
            adjust(target, "health", 36 if expert else 20)
            notes.append(f"{s.name} treated {target.name}.")
        if job in FIELD:
            key = {"Hunt": "food", "Gather": "wood", "Explore": "fuel"}[job]
            gain = (
                (3 if job == "Explore" else 6)
                if expert
                else (1 if job == "Explore" else 4)
            )
            if s.fatigue >= 60 or s.health < 50:
                gain = max(1, gain - 2)
                notes.append(f"{s.name} struggled on shift (reduced {key}).")
            adjust(g.resources, key, gain // 2 if storm else gain)
            if job == "Explore" and cache:
                for k, v in {"food": 10, "wood": 8, "medicine": 3}.items():
                    adjust(g.resources, k, v)
                cache = False
                notes.append("Cache recovered.")
    for s in crew:
        job = jobs[s.id]
        outside = job in FIELD
        resting = job == "Rest"
        exposure = 20 if storm else 12 if g.weather == "Extreme cold" else 8
        adjust(s, "warmth", min(12, heat + g.temperature) - exposure * outside)
        adjust(
            s,
            "hunger",
            rules.hunger
            + 4 * outside
            - 12 * p.rations
            + 18 * (g.event == "Food shortage"),
        )
        effort = (
            rules.workload
            + (22 if outside else 15)
            + (8 if outside and (storm or g.weather == "Extreme cold") else 0)
        )
        adjust(s, "fatigue", -rules.rest if resting else effort)
        social = -22 * (g.event == "Survivor conflict") + (
            15 if p.admit else -8 if g.event == "Stranded traveller" else 0
        )
        unsafe = s.warmth < 40 or s.hunger > 65
        adjust(
            s,
            "trust",
            social
            + (4 if p.rations >= 2 else -10)
            - 8 * unsafe
            - 10 * (s.id in refused),
        )
        adjust(
            s,
            "morale",
            social
            + (5 if job in (s.skill, "Rest") else -4)
            - 12 * unsafe
            - 8 * (s.fatigue >= 75),
        )
        damage = (
            max(0, 55 - s.warmth) * 3 // 4
            + max(0, s.hunger - 50) * 2 // 3
            + max(0, s.fatigue - 70) // 2
            + 8 * (s.morale < 25)
        )
        if damage:
            causes = [
                name
                for name, active in (
                    ("cold", s.warmth < 55),
                    ("hunger", s.hunger > 50),
                    ("exhaustion", s.fatigue > 70),
                    ("low morale", s.morale < 25),
                )
                if active
            ]
            notes.append(
                f"{s.name} lost {min(damage, s.health)} health from {', '.join(causes)}."
            )
        adjust(s, "health", -damage)
        if not s.health:
            s.alive = False
            notes.append(s.name + " died.")
    losses = len(crew) - len(living(g))
    if losses:
        for s in living(g):
            adjust(s, "trust", -8 * losses)
            adjust(s, "morale", -8 * losses)
        notes.append(f"Grief cost the crew {8 * losses} morale and trust.")
    if g.event == "Stranded traveller":
        notes.append(
            "Sheltered the traveller overnight."
            if p.admit
            else "Turned the traveller away."
        )
    g.history.append(
        Report(
            day=g.day,
            weather=g.weather,
            temperature=g.temperature,
            event=g.event,
            plan=p,
            reactions=reactions,
            source=source,
            changes={k: v - before[k] for k, v in g.resources.model_dump().items()},
            notes=notes,
        )
    )
    g.pending = None
    survivors = living(g)
    if not survivors:
        g.status, g.ending = "defeat", "Last light"
        g.reason = "No survivors remain"
    elif sum(s.warmth for s in survivors) < 20 * len(survivors):
        g.status, g.ending = "defeat", "Frozen out"
        g.reason = "Average warmth fell below 20"
    elif sum(s.trust for s in survivors) < 20 * len(survivors):
        g.status, g.ending = "defeat", "Mutiny"
        g.reason = "Average trust fell below 20"
    elif g.day == 7:
        g.status, g.reason = "victory", "The rescue convoy arrived"
        if len(survivors) == 1:
            g.ending = "Lone survivor"
        elif len(survivors) < 5:
            g.ending = "Empty seats"
        elif all(s.health >= 65 and s.trust >= 50 for s in survivors):
            g.ending = "United we stand"
        else:
            g.ending = "Walking wounded"
    else:
        g.day += 1
        dawn(g)
    # A victory always beats a defeat within the same difficulty.
    points = len(g.history) * 20
    if g.status == "victory":
        points += 200 + sum(
            60 + (s.health + s.trust + s.morale) // 6 for s in survivors
        )
        points += min(50, sum(g.resources.model_dump().values()))
        points += 30 * any(h.plan.admit for h in g.history)
    g.score = points * rules.multiplier
