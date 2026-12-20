import json

import pytest
from app import ai, aws, engine
from app.main import app
from app.models import Plan
from fastapi.testclient import TestClient
from moto import mock_aws


def ready(seed=24):
    g = engine.create(seed)
    g.pending = Plan(
        day=1,
        version=0,
        jobs={s.id: s.skill for s in g.survivors},
        rations=2,
        wood=5,
        fuel=4,
    )
    return g


def step(g):
    engine.resolve(g, ai.simulated(g), "Simulated AI")


def test_start():
    g = ready()
    assert g.version == 0 and len(g.survivors) == 5
    assert g.resources.model_dump() == {
        "food": 50,
        "wood": 40,
        "fuel": 25,
        "medicine": 10,
    }
    assert (g.weather, g.event) == (ready().weather, ready().event)


def test_costs_and_weather():
    mild = ready()
    mild.event = "Survivor conflict"
    mild.weather, mild.temperature = "Clear cold", -14
    cold = mild.model_copy(deep=True)
    cold.weather, cold.temperature = "Blizzard", -40
    step(mild)
    step(cold)
    assert mild.resources.model_dump() == {
        "food": 46,
        "wood": 38,
        "fuel": 24,
        "medicine": 9,
    }
    assert cold.resources.food == 43
    assert cold.survivors[2].warmth < mild.survivors[2].warmth
    assert mild.survivors[0].trust < 70


@pytest.mark.parametrize("health", [1, 90])
def test_defeat(health):
    g = ready()
    g.event = g.weather = "Blizzard"
    g.temperature = -40
    for s in g.survivors:
        s.health = health
        s.warmth = 1
        g.pending.jobs[s.id] = "Rest"
    g.pending.fuel = g.pending.wood = 0
    step(g)
    assert g.status == "defeat"
    assert bool(engine.living(g)) == (health > 1)


def test_ai(monkeypatch):
    g = ready()
    rows = [r.model_dump() for r in ai.simulated(g)]
    assert ai.parse(g, json.dumps(rows)) == ai.simulated(g)
    for raw in [
        "oops",
        "[]",
        json.dumps(rows + rows),
        json.dumps([{**r, "proposed_action": "cheat"} for r in rows]),
        json.dumps([{**r, "health": 100} for r in rows]),
    ]:
        with pytest.raises(ValueError):
            ai.parse(g, raw)

    def timeout(*args):
        raise TimeoutError

    monkeypatch.setattr(aws, "client", timeout)
    assert ai.decide(g) == (ai.simulated(g), "Simulated fallback")


@mock_aws
def test_api(monkeypatch):
    monkeypatch.setattr(aws, "endpoint", None)
    monkeypatch.setattr(ai, "decide", lambda g: (ai.simulated(g), "Simulated AI"))
    db = aws.client("dynamodb")
    db.create_table(
        TableName=aws.table,
        KeySchema=[{"AttributeName": "game_id", "KeyType": "HASH"}],
        AttributeDefinitions=[{"AttributeName": "game_id", "AttributeType": "S"}],
        BillingMode="PAY_PER_REQUEST",
    )
    c = TestClient(app)
    g = c.post("/api/game/create?seed=24").json()
    path = "/api/game/" + g["game_id"]
    assert c.get(path).json() == g
    assert c.get("/api/game/bad").status_code == 422
    assert len(c.get(path + "/survivors").json()) == 5
    assert c.get(path + "/summary").status_code == 409
    p = ready().pending.model_dump()
    for wrong in [{"rations": -1}, {"fuel": 7}, {"jobs": {}}, {"wood": 1.5}]:
        assert c.post(path + "/action", json=p | wrong).status_code == 422
    for d in range(1, 8):
        p["jobs"]["elena"] = "Hunt" if d == 1 else "Treat"
        p.update(day=d, version=g["version"])
        submitted = c.post(path + "/action", json=p).json()
        assert c.get(path).json()["pending"] == p
        assert c.post(path + "/action", json=p).status_code == 409
        t = {"day": d, "version": submitted["version"]}
        g = c.post(path + "/next-day", json=t).json()
        assert c.post(path + "/next-day", json=t).status_code == 409
    assert c.get(path + "/summary").json()["status"] == "victory"
    assert len(c.get(path + "/events").json()) == 7


def test_lambda_http_v2():
    from app.main import handler

    response = handler(
        {
            "version": "2.0",
            "rawPath": "/openapi.json",
            "rawQueryString": "",
            "headers": {"host": "localhost"},
            "requestContext": {
                "http": {
                    "method": "GET",
                    "path": "/openapi.json",
                    "sourceIp": "127.0.0.1",
                }
            },
        },
        None,
    )
    assert response["statusCode"] == 200
    assert "/api/game/create" in json.loads(response["body"])["paths"]


def test_refusal_and_unaffordable_ai():
    g = ready()
    g.weather = "Blizzard"
    g.pending.jobs["marcus"] = "Hunt"
    g.resources.wood = 5
    rows = ai.simulated(g)
    assert rows[0].decision == "refuse" and rows[0].proposed_action == "Rest"
    rows[0].proposed_action = "Repair"
    with pytest.raises(ValueError, match="Insufficient wood"):
        ai.parse(g, json.dumps([r.model_dump() for r in rows]))


def test_batched_proxy(monkeypatch):
    g = ready()
    calls = []

    class Proxy:
        def converse(self, **request):
            calls.append(request)
            return {
                "stopReason": "end_turn",
                "output": {
                    "message": {
                        "content": [
                            {
                                "text": json.dumps(
                                    [r.model_dump() for r in ai.simulated(g)]
                                )
                            }
                        ]
                    }
                },
            }

    monkeypatch.setattr(aws, "mode", "proxy")
    monkeypatch.setenv("BEDROCK_MODEL_ID", "example")
    monkeypatch.setattr(aws, "client", lambda service: Proxy())
    assert ai.decide(g) == (ai.simulated(g), "Live proxy")
    assert len(calls) == 1


def test_difficulty_and_old_saves(monkeypatch):
    from app.models import Game

    original = engine.create(24)
    old = original.model_dump_json(exclude={"difficulty", "ending", "score"})
    assert Game.model_validate_json(old) == original
    client = TestClient(app)
    monkeypatch.setattr(aws, "write", lambda game: game)
    assert client.post("/api/game/create?difficulty=Impossible").status_code == 422
    levels = [
        client.post("/api/game/create", params={"seed": 24, "difficulty": level}).json()
        for level in engine.RULES
    ]
    assert [g["difficulty"] for g in levels] == list(engine.RULES)
    assert (
        levels[0]["temperature"] > levels[1]["temperature"] > levels[2]["temperature"]
    )
    for g in levels:
        assert Game.model_validate_json(json.dumps(g)).model_dump(mode="json") == g


def test_forecast_budgets_and_replay():
    from collections import Counter

    for seed in range(30):
        g = engine.create(seed)
        days = []
        for day in range(1, 8):
            g.day = day
            engine.dawn(g)
            days.append(g.weather)
            assert (g.event == "Blizzard") == (g.weather == "Blizzard")
        assert Counter(days) == {
            "Clear cold": 2,
            "Snowfall": 2,
            "Extreme cold": 2,
            "Blizzard": 1,
        }


def test_refusal_replaces_job_and_spends_wood():
    g = ready()
    g.weather = g.event = "Blizzard"
    g.temperature = -53
    g.pending.jobs["marcus"] = "Hunt"
    g.pending.jobs["noah"] = "Rest"
    rested = g.model_copy(deep=True)
    rested.pending.jobs["marcus"] = "Rest"
    step(g)
    step(rested)
    row = g.history[-1].reactions[0]
    assert (row.decision, row.proposed_action) == ("refuse", "Repair")
    assert g.resources.wood == rested.resources.wood - 3
    assert g.resources.food == rested.resources.food
    assert g.survivors[0].trust == rested.survivors[0].trust - 10
    assert g.survivors[0].warmth == rested.survivors[0].warmth + 12


def test_exhaustion_is_binding_for_live_actions():
    g = ready()
    hunter = g.survivors[2]
    hunter.fatigue = 88
    g.pending.jobs[hunter.id] = "Rest"
    rows = [r.model_dump() for r in ai.simulated(g)]
    rows[2].update(decision="refuse", proposed_action="Hunt")
    with pytest.raises(ValueError, match="Unsafe"):
        ai.parse(g, json.dumps(rows))
    g.pending.jobs[hunter.id] = "Hunt"
    step(g)
    assert hunter.fatigue == 45
    assert g.history[-1].reactions[2].proposed_action == "Rest"


def test_shift_cost_and_repair_cap():
    fresh = ready()
    fresh.event = "Survivor conflict"
    fresh.weather = "Snowfall"
    fresh.temperature = -35
    tired = fresh.model_copy(deep=True)
    tired.survivors[2].fatigue = 65
    tired.pending.jobs["elena"] = "Repair"
    step(fresh)
    step(tired)
    assert fresh.resources.food == tired.resources.food + 2
    assert fresh.survivors[2].health > tired.survivors[2].health
    assert fresh.survivors[0].warmth == tired.survivors[0].warmth


@pytest.mark.parametrize(
    "count,trust,ending",
    [
        (5, 75, "United we stand"),
        (5, 40, "Walking wounded"),
        (3, 75, "Empty seats"),
        (1, 75, "Lone survivor"),
        (5, 5, "Mutiny"),
    ],
)
def test_endings(count, trust, ending):
    g = ready()
    g.day = g.pending.day = 7
    g.event = "Supply cache"
    g.temperature = -25
    for s in g.survivors:
        s.trust = trust
    for s in g.survivors[count:]:
        s.alive = False
        s.health = 0
        del g.pending.jobs[s.id]
    step(g)
    assert g.ending == ending
    assert (g.status == "victory") == (ending != "Mutiny")
    assert g.score > 0


def test_balance_and_determinism():
    from balance import play

    for mode in engine.RULES:
        smart = [play(i, mode, "strategic") for i in range(40)]
        greedy = [play(i, mode, "greedy") for i in range(40)]
        random = [play(i, mode, "random") for i in range(40)]
        assert smart[0].model_dump(exclude={"game_id"}) == play(
            0, mode, "strategic"
        ).model_dump(exclude={"game_id"})
        wins = sum(g.status == "victory" for g in smart)
        assert wins >= 22 and wins > sum(g.status == "victory" for g in greedy)
        assert sum(g.status == "victory" for g in random) < 10
        if mode != "Casual":
            assert sum(g.status == "victory" for g in greedy) < 16
        assert sum(g.score for g in smart) > sum(g.score for g in greedy)
