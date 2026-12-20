# BELOW ZERO · The Last Signal

Guide five survivors through seven days in a connected, real-time winter wilderness. Switch between characters, follow the signal over the pass and decide whether to hold Outpost 07 or cross to Northhaven. Original pixel art, procedural sound and offline-friendly gameplay.

## Windows 10 quick start

Install a Windows-compatible Docker Desktop with Linux containers and Compose v2, Python 3.11–3.14 with the Python launcher and Node 22.12+ with npm. Start Docker Desktop. Run these commands from the repository root in PowerShell.

```powershell
.\scripts\setup.ps1
.\scripts\dev.ps1 -StartInfrastructure
```

Open [Outpost 07](http://localhost:5173) in a current desktop browser. Make sure ports 4566, 8000 and 5173 are free. The first run downloads dependencies and the Floci image. No AWS account, API key, Make installation or model subscription is needed. Stop the development servers with Ctrl+C in the launch terminal, then run `.\infrastructure\stop.ps1` to stop Compose without deleting its saves.

On Linux or macOS run `make setup` and `make dev`. See [the adventure guide](ADVENTURE.md) for controls, a demo route, tests, save behaviour and asset provenance.

## First morning

Choose one of three save slots and a difficulty. Each agent has a pistol, with no ammunition. All camp resources start at zero. Press **P** to pause while planning, then select a survivor with **1–5** and open orders with **T**.

The basic cabin is standing but the fireplace is cold. Have Noah gather **Logs**, then **Light fire**. Send Victor to **Chop** and **Mine** while Sofia uses **Explore**. Forage for food until you can build a Workshop and craft rounds for hunting. Build **Bunks** with Noah. Inspect shared stores with **I**. At dusk, explicitly assign **Sleep** on the spot, send survivors to **Sleep in sleeping quarters** for better recovery, or keep a lookout on **Watch**.

The first expedition includes a short interactive tutorial. Use **Esc** to replay it, restart the active slot or adjust the audio mix. Daylight and night each last ten minutes at 1× speed.

## Tests

Run `make test` to run the backend suite, build the frontend and simulate campaigns. With the local stack running, install Chromium with `cd frontend && npx playwright install chromium` and run `make smoke` from the repository root. See [Windows commands and gameplay tests](ADVENTURE.md#verification).

## Architecture

```mermaid
flowchart LR
  UI[React + Zustand + PixiJS] <--> Sim[Fixed-step survival simulation]
  Sim <--> Local[Three browser slots]
  UI -->|Local HTTP| API[FastAPI]
  UI -->|AWS| GW[HTTP API] --> L[Lambda + Mangum] --> API
  API -->|Versioned checkpoints| DB[(DynamoDB)]
  API -->|Campfire dialogue| B[Bedrock Runtime]
```

FastAPI validates adventure snapshots under `/api/adventure/{id}`. POST updates the campaign with a conditional write. GET restores the state. The optional `/fire` endpoint provides dialogue with a simulated local mode. The browser owns movement, production, combat and outcomes. Model responses cannot change supplies or assignments.

[Swagger](http://localhost:8000/docs) lists the API. See [infrastructure and deployment](infrastructure/README.md) for environment settings, proxy configuration, Lambda testing and AWS deployment.
