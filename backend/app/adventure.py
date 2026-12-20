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
    fuel: Supply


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


@router.get("/{id}")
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
                "state": {"S": state.model_dump_json()},
            },
            ConditionExpression="attribute_not_exists(game_id) OR revision < :new",
            ExpressionAttributeValues={":new": {"N": str(state.revision)}},
        )
    except db.exceptions.ConditionalCheckFailedException:
        raise HTTPException(409, "Newer checkpoint exists")
    return {"revision": state.revision}
