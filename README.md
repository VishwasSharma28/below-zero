# BELOW ZERO

Five survivors must hold Outpost 07 through seven days of Arctic winter. Set rations, manage the fire, assign jobs and read the crew's responses. A rescue convoy arrives at the end of day seven.

![Outpost 07 at dusk](frontend/public/outpost.png)

## Play locally

Use GNU Make, Node 22.12+ with npm, Python 3.11–3.14 with venv and pip or uv, and Docker with Compose v2. Run from the repository root in a Linux or macOS shell. No AWS account or model credentials are needed.

```sh
make setup
make dev
```

Open [the game](http://localhost:5173) and [Swagger](http://localhost:8000/docs). Use localhost consistently for CORS. Stop the application with Ctrl+C and run `make stop` to stop Compose. The named volume keeps saves.

**Without Docker** install the [Floci 2.7.0 binary](https://github.com/floci-io/floci/releases/tag/2.7.0) as `floci-aws` on PATH or `.floci/floci-aws` in the checkout. Run `make setup` then `make native`. This runs the same game against standalone Floci, storing data under `.floci/data`. Stop with Ctrl+C. Docker integration warnings are expected in standalone mode. Compose and native saves live in separate stores. Only run one stack at a time.

Individual targets are `make infra`, `make init`, `make backend` and `make frontend`. Run the last two in separate terminals. Ports 4566, 8000 and 5173 must be free. If a server is already running, use its URL directly. If the API reports storage unavailable, check Floci and rerun `make init`.

## Demo in two minutes

1. Start a new campaign. Read the event beside the forecast. Select a portrait to inspect health, hunger, warmth, morale, trust and fatigue. Higher hunger and fatigue are dangerous.
2. Assign Marcus to Repair, Elena to Treat, Victor to Hunt, Sofia to Explore and Noah to Gather. Every survivor starts on Rest. Orders carry over each day. Reduce fuel on mild days, then increase it during a blizzard. The HUD shows the planned spend beside each stockpile.
3. Aim for two rations per person. A heater failure costs 20 warmth. Repair costs 3 extra wood. Field work costs 6 warmth, or 16 in a blizzard when yields also halve. A visitor can shelter overnight for 4 food.
4. End the day. Open **Field log** to see accepted jobs, refusals, dialogue, supply changes and the source of each response. Under stub mode, assign Marcus to Hunt during a blizzard to demonstrate a refusal.
5. Refresh and select **Continue campaign**. The browser keeps one campaign ID. Confirmed orders and completed days persist in DynamoDB. Unsubmitted edits reset. If interrupted after submitting orders, use **Resume turn**.
6. Rotate exhausted workers onto Rest. Keep at least one survivor alive and the camp functional through day seven. If everyone dies or each remaining person has zero warmth or zero trust, the camp falls. To demonstrate defeat, leave everyone resting with no food or heat.

## Tests

```sh
make test
# Once per browser installation
(cd frontend && npx playwright install chromium)
# With the local stack running in stub mode
make smoke
```

The first target runs pytest with a mocked DynamoDB, validates TypeScript and builds the production frontend. The Playwright test uses the real local API and Floci, seed 24, desktop and phone viewports, a refresh, a victory and a collapse. It writes screenshots to /tmp. It creates separate emulated campaigns in an isolated browser context.

## Architecture

```mermaid
flowchart LR
  UI[React + Zustand + PixiJS] -->|local HTTP| API[FastAPI]
  UI -->|AWS| GW[HTTP API] --> L[Lambda + Mangum] --> API
  API -->|read + conditional put| DB[(DynamoDB)]
  API -->|one Converse batch per resolution attempt| B[Bedrock Runtime]
  B --> V[Validate or simulate crew decisions]
  V --> S[Seeded Python simulation]
  S --> API
```

FastAPI exposes seven operations under `/api/game`. POST `/create` optionally accepts a query seed. GET `/{id}` returns a game, with separate GET routes for `/survivors`, `/events` and the completed `/summary`. POST `/{id}/action` takes the current day and version, a job for each living ID, rations, wood, fuel and admit. POST `/{id}/next-day` takes the day and **updated** version. Both writes compare the previous revision. Stale submissions get HTTP 409. Concurrent resolution attempts can request inference twice, but only one result can commit.

The seven events occur once each in seeded order. Weather and event targeting use seeded randomness. Simulation is deterministic for the same inputs and resolved jobs. Live inference can change jobs. The model can only propose allowlisted assignments. Python rechecks combined costs and owns every numeric change. Stockpiles and survivor scores are capped at 100.

See [infrastructure and deployment](infrastructure/README.md) for environment settings, proxy configuration, Lambda testing and AWS deployment.
