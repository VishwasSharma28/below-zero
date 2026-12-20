"""Versioned real-time checkpoints in the existing games table."""

from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field, model_validator

from . import aws

router = APIRouter(prefix="/api/adventure")
Meter = Annotated[float, Field(ge=0, le=100)]
Supply = Annotated[int, Field(ge=0, le=999)]


class Position(BaseModel):
    model_config = ConfigDict(extra="allow", strict=True)
    x: float = Field(ge=0, lt=72)
    y: float = Field(ge=0, lt=56)


class Actor(Position):
    health: Meter
    warmth: Meter
    hunger: Meter
    fatigue: Meter
    morale: Meter
    task: str = Field(max_length=50)


class Stock(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    food: Supply
    wood: Supply
    medicine: Supply
    kits: Supply = 0
    fuel: Supply
    iron: Supply = 0
    parts: Supply = 0
    arrows: Supply = 0
    water: Supply = 0
    diamonds: Supply = 0
    emeralds: Supply = 0


class Adventure(BaseModel):
    model_config = ConfigDict(extra="allow", strict=True, allow_inf_nan=False)
    revision: int = Field(ge=1, le=2**53 - 1)
    difficulty: Literal["Easy", "Normal", "Extreme"]
    day: int = Field(ge=1, le=7)
    minute: float = Field(ge=0, le=1440)
    crew: list[Actor] = Field(min_length=5, max_length=5)
    selected: int = Field(ge=0, le=4)
    stock: Stock
    seen: list[Annotated[int, Field(ge=0, lt=4032)]] = Field(max_length=4032)
    beasts: list[Position] = Field(max_length=32)
    items: list[Position] = Field(max_length=512)
    ending: str = Field(max_length=200)

    @model_validator(mode="after")
    def size(self):
        if len(self.model_dump_json().encode()) > 300000:
            raise ValueError("Checkpoint too large")
        return self


def key(id):
    return {"game_id": {"S": f"adventure#{id}"}}


@router.get("/{id}", response_model_exclude_unset=True)
def resume(id: UUID) -> Adventure:
    row = (
        aws.client("dynamodb")
        .get_item(TableName=aws.table, Key=key(id), ConsistentRead=True)
        .get("Item")
    )
    if not row:
        raise HTTPException(404, "Unknown adventure")
    return Adventure.model_validate_json(row["state"]["S"])


@router.post("/{id}")
def save(id: UUID, state: Adventure):
    db = aws.client("dynamodb")
    try:
        db.put_item(
            TableName=aws.table,
            Item={
                **key(id),
                "revision": {"N": str(state.revision)},
                "state": {"S": state.model_dump_json(exclude_unset=True)},
            },
            ConditionExpression="attribute_not_exists(game_id) OR revision < :new",
            ExpressionAttributeValues={":new": {"N": str(state.revision)}},
        )
    except db.exceptions.ConditionalCheckFailedException:
        raise HTTPException(409, "Newer checkpoint exists")
    return {"revision": state.revision}


class Campfire(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    day: int = Field(ge=1, le=7)
    speaker: Literal["Marcus", "Elena", "Victor", "Sofia", "Noah"]
    weather: Literal["Blizzard", "Snowfall", "Clear", "Deep freeze"]
    stock: Stock
    critical: int = Field(ge=0, le=5)
    watch: bool
    signal: bool


class Dialogue(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    line: str = Field(min_length=2, max_length=150, pattern=r"\S")


@router.post("/{id}/fire")
def campfire(id: UUID, scene: Campfire):
    """One optional line per evening. Only local simulation can schedule jobs or change stats."""
    from os import getenv

    from botocore.exceptions import BotoCoreError, ClientError

    lines = {
        "Marcus": "If the pipes freeze tonight, we lose the morning thaw."
        if scene.stock.fuel < 7
        else "I've put a wrench under every bunk. Knock twice if the pipes go quiet.",
        "Elena": "Keep the nearest bed free. I'm expecting company."
        if scene.critical
        else "Let me see your fingers. Numb is worse than sore.",
        "Victor": "Save the bones for broth. Tomorrow I’ll try the eastern shore."
        if scene.stock.food < 20
        else "I heard an answer to that howl. It came from inside the fence.",
        "Sofia": "The pauses in that signal spell a name. I think the operator knows us."
        if scene.signal
        else "The tracks turn east at the pass. Someone went back for the others.",
        "Noah": "Hearing boots on the watch platform helps me sleep."
        if scene.watch
        else "I can take first watch. Just leave a lantern where I can see it.",
    }
    try:
        result = aws.client("bedrock-runtime").converse(
            modelId="simulated"
            if aws.mode == "stub"
            else getenv("BEDROCK_MODEL_ID", ""),
            messages=[
                {
                    "role": "user",
                    "content": [
                        {
                            "text": "Write one short in-character campfire remark in this Arctic survival game. Marcus is practical, Elena compassionate, Victor bold, Sofia curious, Noah anxious. React to the supplies, weather or missing villagers. Only return JSON with one string field named line, max 150 characters. "
                            + scene.model_dump_json()
                        }
                    ],
                }
            ],
            inferenceConfig={"maxTokens": 120, "temperature": 0.6},
        )
        if aws.mode == "stub":
            return {"source": "Simulated AI", "line": lines[scene.speaker]}
        if result["stopReason"] != "end_turn":
            raise ValueError("Truncated response")
        message = Dialogue.model_validate_json(
            result["output"]["message"]["content"][0]["text"]
        )
        return {
            "source": "Live proxy" if aws.mode == "proxy" else "Amazon Bedrock",
            "line": message.line,
        }
    except (
        ValueError,
        TypeError,
        KeyError,
        IndexError,
        BotoCoreError,
        ClientError,
        TimeoutError,
    ):
        return {"source": "Simulated fallback", "line": lines[scene.speaker]}
