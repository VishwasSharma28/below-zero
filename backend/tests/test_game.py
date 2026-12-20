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
