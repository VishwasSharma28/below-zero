from random import Random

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


def living(g):
    return [s for s in g.survivors if s.alive]


def dawn(g):
    rng = Random(g.seed)
    order = rng.sample(EVENTS, len(EVENTS))
    g.event = order[g.day - 1]
    g.weather = (
        "Blizzard"
        if g.event == "Blizzard"
        else Random(g.seed + g.day).choice(list(WEATHER)[:3])
    )
    g.temperature = WEATHER[g.weather]


def create(seed):
    g = Game(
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
    p = g.pending
    jobs = {r.character_id: r.proposed_action for r in reactions}
    validate(g, p, jobs)
    before = g.resources.model_dump()
    crew = living(g)
    notes = []
    for k, v in costs(g, p, jobs.values()).items():
        adjust(g.resources, k, -v)
    if g.event == "Illness":
        patient = Random(g.seed + g.day).choice(crew)
        adjust(patient, "health", -35)
        notes.append(patient.name + " fell ill (−35 health).")
    heat = p.wood * 2 + p.fuel * 4
    if g.event == "Heater failure":
        heat -= 20
    cache = g.event == "Supply cache"
    storm = g.weather == "Blizzard"
    for s in crew:
        job = jobs[s.id]
        expert = job == s.skill
        if job == "Repair":
            heat += 20 if expert else 12
        if job == "Treat":
            target = min(crew, key=lambda x: x.health)
            adjust(target, "health", 36 if expert else 20)
            notes.append(f"{s.name} treated {target.name}.")
        if job in ("Hunt", "Gather", "Explore"):
            key = {"Hunt": "food", "Gather": "wood", "Explore": "fuel"}[job]
            gain = (
                (3 if job == "Explore" else 6)
                if expert
                else (1 if job == "Explore" else 4)
            )
            adjust(g.resources, key, gain // 2 if storm else gain)
            if job == "Explore" and cache:
                for k, v in {"food": 10, "wood": 8, "medicine": 3}.items():
                    adjust(g.resources, k, v)
                cache = False
                notes.append("Cache recovered.")
    for s in crew:
        job = jobs[s.id]
        outside = job in ("Explore", "Gather", "Hunt")
        adjust(s, "warmth", heat + g.temperature - (16 if storm else 6) * outside)
        adjust(s, "hunger", 22 - 12 * p.rations + 18 * (g.event == "Food shortage"))
        adjust(s, "fatigue", -50 if job == "Rest" else 20 if outside else 14)
        social = -22 * (g.event == "Survivor conflict") + (
            15 if p.admit else -8 if g.event == "Stranded traveller" else 0
        )
        adjust(s, "trust", social + (4 if p.rations >= 2 else -8))
        adjust(
            s,
            "morale",
            social
            + (6 if job in (s.skill, "Rest") else -4)
            - 10 * (s.hunger > 55)
            - 10 * (s.warmth < 40),
        )
        damage = (
            max(0, 50 - s.warmth) // 2
            + max(0, s.hunger - 55) // 2
            + 12 * (s.fatigue >= 90)
            + 8 * (s.morale < 20)
        )
        adjust(s, "health", -damage)
        if not s.health:
            s.alive = False
            notes.append(s.name + " died.")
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
    if not living(g):
        g.status, g.reason = "defeat", "No survivors remain"
    elif all(s.warmth == 0 or s.trust == 0 for s in living(g)):
        g.status, g.reason = "defeat", "Camp collapsed from cold or lost trust"
    elif g.day == 7:
        g.status, g.reason = "victory", "The rescue convoy arrived"
    else:
        g.day += 1
        dawn(g)
