import os
from secrets import randbelow
from uuid import UUID

from botocore.exceptions import BotoCoreError, ClientError
from fastapi import APIRouter, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from mangum import Mangum

from . import ai, aws, engine
from .models import Difficulty, Game, Plan, Report, Survivor, Turn

app = FastAPI(title="Below Zero")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)
handler = Mangum(app, lifespan="off")
api = APIRouter(prefix="/api/game")


@app.exception_handler(BotoCoreError)
@app.exception_handler(ClientError)
def unavailable(request, exc):
    return JSONResponse(
        {"detail": "Storage unavailable. Check DynamoDB and table setup."}, 503
    )


@api.post("/create")
def create(
    seed: int | None = Query(None, ge=0, le=2147483647),
    difficulty: Difficulty = "Survival",
) -> Game:
    return aws.write(
        engine.create(randbelow(2**31) if seed is None else seed, difficulty)
    )


@api.get("/{id}")
def load(id: UUID) -> Game:
    return aws.read(id)


@api.get("/{id}/survivors")
def survivors(id: UUID) -> list[Survivor]:
    return load(id).survivors


@api.get("/{id}/events")
def events(id: UUID) -> list[Report]:
    return load(id).history


@api.get("/{id}/summary")
def summary(id: UUID) -> Game:
    g = load(id)
    if g.status == "active":
        raise HTTPException(409, "Campaign still active")
    return g


def current(id, t, submitted):
    g = load(id)
    if (
        g.status != "active"
        or (g.version, g.day) != (t.version, t.day)
        or bool(g.pending) != submitted
    ):
        raise HTTPException(409, "Turn changed. Refresh to resume.")
    return g


@api.post("/{id}/action")
def submit(id: UUID, p: Plan) -> Game:
    g = current(id, p, False)
    try:
        engine.validate(g, p, p.jobs)
    except ValueError as exc:
        raise HTTPException(422, str(exc))
    g.pending = p
    g.version += 1
    return aws.write(g, p.version)


@api.post("/{id}/next-day")
def advance(id: UUID, t: Turn) -> Game:
    g = current(id, t, True)
    engine.resolve(g, *ai.decide(g))
    g.version += 1
    return aws.write(g, t.version)


app.include_router(api)

from .adventure import router as adventure_router  # noqa: E402

app.include_router(adventure_router)
