"""Ephemeral Floci Lambda and HTTP API integration test after sam build."""

import io
import json
import sys
import time
import zipfile
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from uuid import uuid4

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "backend"))
from app import aws

if not aws.local or aws.endpoint != "http://localhost:4566":
    sys.exit("Requires default local Floci endpoint")
artifact = root / ".aws-sam/build/GameFunction"
assert (artifact / "app/main.py").is_file()
payload = io.BytesIO()
with zipfile.ZipFile(payload, "w", zipfile.ZIP_DEFLATED) as archive:
    for path in artifact.rglob("*"):
        if path.is_file() and not path.name.startswith(".env"):
            archive.write(path, path.relative_to(artifact))

name = "BelowZeroCheck" + uuid4().hex[:10]
functions = aws.client("lambda")
gateway = aws.client("apigatewayv2")
url = "http://floci:4566"
fn = functions.create_function(
    FunctionName=name,
    Runtime="python3.13",
    Role="arn:aws:iam::000000000000:role/local",
    Handler="app.main.handler",
    Code={"ZipFile": payload.getvalue()},
    Timeout=25,
    MemorySize=512,
    Environment={
        "Variables": {
            "AWS_ENDPOINT_URL": url,
            "BEDROCK_ENDPOINT_URL": url,
            "ENVIRONMENT": "local",
            "DYNAMODB_TABLE": aws.table,
        }
    },
)
try:
    api = gateway.create_api(Name=name, ProtocolType="HTTP")["ApiId"]
    try:
        uri = (
            "arn:aws:apigateway:"
            + functions.meta.region_name
            + ":lambda:path/2015-03-31/functions/"
            + fn["FunctionArn"]
            + "/invocations"
        )
        integration = gateway.create_integration(
            ApiId=api,
            IntegrationType="AWS_PROXY",
            IntegrationUri=uri,
            PayloadFormatVersion="2.0",
            IntegrationMethod="POST",
        )
        gateway.create_route(
            ApiId=api,
            RouteKey="$default",
            Target="integrations/" + integration["IntegrationId"],
        )
        gateway.create_stage(ApiId=api, StageName="$default", AutoDeploy=True)
        endpoint = f"{aws.endpoint}/_aws/execute-api/{api}/$default/api/game"

        def request(path, body=None):
            data = json.dumps(body).encode() if body is not None else None
            req = Request(
                endpoint + path, data=data, headers={"Content-Type": "application/json"}
            )
            try:
                with urlopen(req, timeout=45) as res:
                    return json.load(res)
            except HTTPError as exc:
                print(f"{path} returned {exc.code}: {exc.read(500)!r}", flush=True)
                raise

        for attempt in range(5):
            try:
                game = request("/create?seed=24", {})
                break
            except OSError:
                if attempt == 4:
                    raise
                time.sleep(3)
        path = "/" + game["game_id"]
        assert request(path) == game
        print("Gateway → Lambda → DynamoDB round trip passed", flush=True)
        for day in range(1, 8):
            plan = {
                "day": day,
                "version": game["version"],
                "wood": 5,
                "fuel": 4,
                "rations": 2,
                "jobs": {s["id"]: s["skill"] for s in game["survivors"] if s["alive"]},
            }
            if day == 1:
                plan["jobs"]["elena"] = "Hunt"
            submitted = request(path + "/action", plan)
            game = request(
                path + "/next-day", {"day": day, "version": submitted["version"]}
            )
            report = game["history"][-1]
            assert report["day"] == day and report["source"] == "Simulated AI", report
            print(f"Day {day}: {game['status']} ({report['source']})", flush=True)
        assert game["status"] == "victory" and request(path + "/summary") == game
    finally:
        gateway.delete_api(ApiId=api)
finally:
    functions.delete_function(FunctionName=name)
