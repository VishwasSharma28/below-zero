from typing import Annotated, Literal
from uuid import UUID, uuid4

from pydantic import BaseModel, ConfigDict, Field

Score = Annotated[int, Field(ge=0, le=100)]
Day = Annotated[int, Field(ge=1, le=7)]
Difficulty = Literal["Casual", "Survival", "Whiteout"]
Job = Literal["Repair", "Treat", "Hunt", "Explore", "Gather", "Rest"]


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid", validate_assignment=True)


class Stock(Model):
    food: Score = 50
    wood: Score = 40
    fuel: Score = 25
    medicine: Score = 10


class Survivor(Model):
    id: str
    name: str
    role: str
    personality: str
    skill: Job
    health: Score = 90
    hunger: Score = 15
    warmth: Score = 80
    morale: Score = 75
    trust: Score = 70
    fatigue: Score = 10
    alive: bool = True


class Turn(Model):
    day: Day
    version: int = Field(ge=0, le=14)
    model_config = ConfigDict(strict=True)


class Plan(Turn):
    jobs: dict[str, Job]
    rations: int = Field(ge=0, le=3)
    fuel: int = Field(ge=0, le=6)
    wood: int = Field(ge=0, le=8)
    admit: bool = False


Line = Annotated[str, Field(min_length=1, max_length=240, pattern=r"\S")]


class Reaction(Model):
    character_id: str
    decision: Literal["accept", "refuse"]
    reason: Line
    dialogue: Line
    proposed_action: Job


class Report(Model):
    day: Day
    weather: str
    temperature: int
    event: str
    plan: Plan
    reactions: list[Reaction]
    source: Literal[
        "Simulated AI", "Simulated fallback", "Live proxy", "Amazon Bedrock"
    ]
    changes: dict[str, int]
    notes: list[str]


class Game(Model):
    difficulty: Difficulty = "Survival"
    score: int = Field(default=0, ge=0, le=3000)
    ending: str = ""
    game_id: UUID = Field(default_factory=uuid4)
    seed: int = Field(ge=0, le=2147483647)
    day: Day = 1
    version: int = Field(default=0, ge=0, le=14)
    resources: Stock = Field(default_factory=Stock)
    survivors: list[Survivor]
    weather: str = ""
    temperature: int = Field(default=-15, ge=-60, le=0)
    event: str = ""
    reason: str = ""
    status: Literal["active", "victory", "defeat"] = "active"
    pending: Plan | None = None
    history: list[Report] = []
