"""Ephemeral Floci Lambda and HTTP API integration test after sam build."""

import io
import json
import sys
import time
import zipfile
from pathlib import Path
from urllib.request import urlopen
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
        for attempt in range(5):
            try:
                with urlopen(endpoint + "/create", data=b"{}", timeout=45) as res:
                    game = json.load(res)
                break
            except OSError:
                if attempt == 4:
                    raise
                time.sleep(3)
        with urlopen(endpoint + "/" + game["game_id"], timeout=30) as res:
            assert json.load(res) == game
        print("Gateway → Lambda → DynamoDB round trip passed")
    finally:
        gateway.delete_api(ApiId=api)
finally:
    functions.delete_function(FunctionName=name)
