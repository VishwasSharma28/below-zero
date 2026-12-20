import os
from pathlib import Path

import boto3
from botocore.config import Config
from dotenv import load_dotenv
from fastapi import HTTPException

from .models import Game

load_dotenv(Path(__file__).resolve().parents[1] / ".env")
local = os.getenv("ENVIRONMENT", "local") == "local"
endpoint = os.getenv("AWS_ENDPOINT_URL") or ("http://localhost:4566" if local else None)
table = os.getenv("DYNAMODB_TABLE", "BelowZeroGames")
mode = os.getenv("BEDROCK_MODE", "stub") if local else "live"
if local and mode not in ("stub", "proxy"):
    raise ValueError("Invalid local Bedrock mode")


def client(service):
    url = (
        os.getenv("BEDROCK_ENDPOINT_URL") or endpoint
        if service == "bedrock-runtime"
        else endpoint
    )
    credentials = (
        {"aws_access_key_id": "test", "aws_secret_access_key": "test"} if local else {}
    )
    return boto3.client(
        service,
        region_name=os.getenv("AWS_REGION", "us-east-1"),
        endpoint_url=url,
        config=Config(connect_timeout=1, read_timeout=6, retries={"max_attempts": 0}),
        **credentials,
    )


def read(game_id):
    item = (
        client("dynamodb")
        .get_item(
            TableName=table, Key={"game_id": {"S": str(game_id)}}, ConsistentRead=True
        )
        .get("Item")
    )
    if not item:
        raise HTTPException(404, "Campaign not found")
    return Game.model_validate_json(item["state"]["S"])


def write(g, previous=None):
    db = client("dynamodb")
    condition = (
        {"ConditionExpression": "attribute_not_exists(game_id)"}
        if previous is None
        else {
            "ConditionExpression": "revision = :old",
            "ExpressionAttributeValues": {":old": {"N": str(previous)}},
        }
    )
    try:
        db.put_item(
            TableName=table,
            Item={
                "game_id": {"S": str(g.game_id)},
                "revision": {"N": str(g.version)},
                "state": {"S": g.model_dump_json()},
            },
            **condition,
        )
    except db.exceptions.ConditionalCheckFailedException:
        raise HTTPException(409, "Campaign changed. Refresh to resume.")
    return g
