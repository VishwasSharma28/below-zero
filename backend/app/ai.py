import logging
import os

from pydantic import TypeAdapter

from . import aws
from .engine import FIELD, living, validate
from .models import Reaction

VOICE = {
    "marcus": ("Every degree counts.", "I ran the numbers. We need a margin."),
    "elena": ("I'll check on everyone after.", "Someone has to look after this crew."),
    "victor": (
        "Let's move before the trail goes cold.",
        "Give me a clear shot at tomorrow.",
    ),
    "sofia": (
        "I spotted tracks near the ridge.",
        "Wonder what that light was beyond the pass.",
    ),
    "noah": (
        "I'll get it done. Just keep the lamp on.",
        "One more shift. I can do this.",
    ),
}


def unsafe_field(s):
    return s.trust < 35 or s.health < 45 or s.warmth < 35 or s.hunger >= 70


def simulated(g):
    p = g.pending
    jobs = p.jobs.copy()
    result = []
    for s in living(g):
        job = jobs[s.id]
        reason = f"{s.role} assigned to {job.lower()}"
        line = VOICE[s.id][g.day % 2]
        if s.fatigue >= 80 and job != "Rest":
            jobs[s.id] = "Rest"
            reason = "Exhausted"
            line = "I can barely stand. I need sleep."
        elif job in FIELD and unsafe_field(s):
            jobs[s.id] = "Rest"
            reason = "Unsafe field assignment"
            line = "I won't risk another trip until we're in better shape."
        elif g.weather == "Blizzard" and s.id in ("marcus", "noah") and job in FIELD:
            jobs[s.id] = "Rest" if "Repair" in jobs.values() else "Repair"
            try:
                validate(g, p, jobs)
            except ValueError:
                jobs[s.id] = "Rest"
            reason = "Blizzard exposure"
            line = "Visibility's zero. I'm staying inside."
        elif p.rations < 2:
            line = [
                "Those portions won't cover our workload.",
                "Give my share to the sick.",
                "Next kill is mine.",
                "I'll look for another cache.",
                "Is that all we have left?",
            ][g.survivors.index(s)]
        elif g.event == "Stranded traveller" and s.id == "elena":
            line = (
                "I'll make up a bed by the stove."
                if p.admit
                else "I can still hear them knocking. We could have shared."
            )
        elif g.event == "Heater failure" and s.id == "marcus":
            line = (
                "I'll bypass the cracked valve. Keep the fire low."
                if job == "Repair"
                else "That pressure gauge is falling. Who's fixing it?"
            )
        elif g.event == "Supply cache" and s.id == "sofia":
            line = (
                "I know a shortcut to those crates."
                if job == "Explore"
                else "The snow will bury those crates by dawn."
            )
        elif g.event == "Food shortage" and s.id == "victor":
            line = (
                "I'll track that herd past the river if I have to."
                if job == "Hunt"
                else "We need meat. Why am I off the hunt?"
            )
        elif g.event == "Survivor conflict" and s.id == "noah":
            line = "I can work a double shift. Just please stop shouting."
        elif s.hunger > 50:
            line = "Yesterday's meal wasn't enough. " + line
        elif s.warmth < 40:
            line = "Still thawing out from last night. " + line
        else:
            line = job + " duty? " + line
        result.append(
            Reaction(
                character_id=s.id,
                decision="accept" if jobs[s.id] == job else "refuse",
                reason=reason,
                dialogue=line,
                proposed_action=jobs[s.id],
            )
        )
    return result


def parse(g, raw):
    rows = TypeAdapter(list[Reaction]).validate_json(raw, strict=True)
    jobs = {r.character_id: r.proposed_action for r in rows}
    validate(g, g.pending, jobs)
    if len(rows) != len(jobs) or any(
        (r.decision == "accept")
        != (g.pending.jobs[r.character_id] == r.proposed_action)
        for r in rows
    ):
        raise ValueError("Inconsistent decisions")
    # Check alternative jobs too, including changes away from a safe Rest order.
    for member in living(g):
        job = jobs[member.id]
        if (member.fatigue >= 80 and job != "Rest") or (
            job in FIELD
            and (
                unsafe_field(member)
                or (member.id in ("marcus", "noah") and g.weather == "Blizzard")
            )
        ):
            raise ValueError("Unsafe alternative")
    for reaction in simulated(g):
        if (
            reaction.decision == "refuse"
            and jobs[reaction.character_id] != reaction.proposed_action
        ):
            raise ValueError("Unsafe assignment")
    return rows


def decide(g):
    try:
        stub = aws.mode == "stub"
        model = "simulated" if stub else os.environ["BEDROCK_MODEL_ID"]
        prompt = """You are a winter survival crew. Return ONLY a JSON array, one entry per living character, in character, reacting to pending assignments, history and weather.
 Each entry has character_id, decision (accept or refuse), reason, dialogue (short first person), proposed_action (Repair costs 3 wood, Treat costs 1 medicine, Hunt, Gather, Explore or Rest). Accept keeps assignment, refuse changes it. Respect total budget after heating. """ + g.model_copy(
            update={"history": g.history[-2:]}
        ).model_dump_json()
        limits = {
            r.character_id: r.proposed_action
            for r in simulated(g)
            if r.decision == "refuse"
        }
        if limits:
            prompt += f" Mandatory refusals with required replacement jobs: {limits}"
        response = aws.client("bedrock-runtime").converse(
            modelId=model,
            messages=[{"role": "user", "content": [{"text": prompt}]}],
            inferenceConfig={"maxTokens": 1200, "temperature": 0.3},
        )
        if not stub:
            if (
                response["stopReason"] != "end_turn"
                or len(response["output"]["message"]["content"]) != 1
            ):
                raise ValueError("Incomplete reply")
            return parse(
                g, response["output"]["message"]["content"][0]["text"]
            ), "Live proxy" if aws.mode == "proxy" else "Amazon Bedrock"
    except Exception as exc:  # noqa: BLE001 - inference is optional at this boundary
        logging.getLogger(__name__).warning(
            "Inference unavailable: %s", type(exc).__name__
        )
        return simulated(g), "Simulated fallback"
    return simulated(g), "Simulated AI"
