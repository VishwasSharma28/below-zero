import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from app import aws
from botocore.exceptions import ConnectionClosedError, EndpointConnectionError


def initialize(db):
    try:
        db.create_table(
            TableName=aws.table,
            KeySchema=[{"AttributeName": "game_id", "KeyType": "HASH"}],
            AttributeDefinitions=[{"AttributeName": "game_id", "AttributeType": "S"}],
            BillingMode="PAY_PER_REQUEST",
        )
    except db.exceptions.ResourceInUseException:
        pass
    db.get_waiter("table_exists").wait(
        TableName=aws.table, WaiterConfig={"Delay": 1, "MaxAttempts": 30}
    )


if __name__ == "__main__":
    if not aws.local:
        sys.exit("Local mode required")
    for i in range(30):
        try:
            initialize(aws.client("dynamodb"))
            print(aws.table, "ready")
            break
        except (ConnectionClosedError, EndpointConnectionError):
            if i == 29:
                raise
            time.sleep(1)
