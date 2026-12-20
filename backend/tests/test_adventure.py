from uuid import uuid4

from app import aws
from app.main import app
from fastapi.testclient import TestClient
from moto import mock_aws


@mock_aws
def test_checkpoint(monkeypatch):
    monkeypatch.setattr(aws, "endpoint", None)
    db = aws.client("dynamodb")
    db.create_table(
        TableName=aws.table,
        KeySchema=[{"AttributeName": "game_id", "KeyType": "HASH"}],
        AttributeDefinitions=[{"AttributeName": "game_id", "AttributeType": "S"}],
        BillingMode="PAY_PER_REQUEST",
    )
    client = TestClient(app)
    url = f"/api/adventure/{uuid4()}"
    state = {
        "revision": 1,
        "difficulty": "Normal",
        "day": 3,
        "minute": 200.5,
        "selected": 0,
        "seen": [11, 12],
        "beasts": [],
        "items": [],
        "ending": "",
        "flags": {"found": True},
        "stock": {"food": 4, "wood": 2, "fuel": 8, "medicine": 1},
        "crew": [
            {
                "x": 4.3,
                "y": 19,
                "health": 40,
                "warmth": 50,
                "morale": 90,
                "hunger": 20,
                "fatigue": 12,
                "task": "Watch",
                "cargo": "wood",
            }
        ]
        * 5,
    }
    assert client.get(url).status_code == 404
    assert client.post(url, json=state).status_code == 200
    assert client.get(url).json() == state
    assert client.post(url, json=state).status_code == 409
    assert client.post(url, json=state | {"day": 8}).status_code == 422
