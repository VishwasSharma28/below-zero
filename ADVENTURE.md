# The Last Signal

## First expedition

Choose **Normal** on the title screen. Start with Marcus. Press **T → Repair**, then switch to Elena with **2**. She will approach the injured Noah if you leave her on Auto. Follow Victor with **3** to see him fell pines, then switch to Noah with **5** to watch him carry loose supplies back to storage. Wood only enters the stockpile on delivery.

With **4**, let Sofia follow the first trail or take her west along the snowy path. At the fork, turn north to reach Ivar's camp. Get close, press **E** and offer three food. Follow the boot prints north of Outpost 07, inspect the mountain relay and turn east toward Northhaven. At the lake, Aya needs medicine. Help her to mark a route around the cracks. Ren can guide the crossing in exchange for fuel.

At 18:20, workers start returning to the fire. At 19:00, those nearby can share food and talk. Assign Watch before 22:00. Shift exhausted workers onto Rest. Day six brings a blizzard. At the start of day seven, choose a plan.

- **Stay** with at least one survivor, a repaired main cabin and a lit fire until the next dawn.
- **North** requires the relay and Signal House clues or Ren's directions, one survivor in Northhaven at dawn and at least one food per remaining survivor. Send someone near the end of day seven. A manual walk order keeps a survivor at the destination. Automatic duties may send them back.

Each day lasts three minutes at normal speed. The 8× setting brings the full week down to about 2 minutes 38 seconds plus time spent in menus. A day starts at 06:00. The clock pauses during decisions, maps and other panels.

## Controls

| Control | Action |
| --- | --- |
| WASD / arrows, Shift | Move, hold to sprint. Direct movement takes manual control. |
| Click ground or map | Walk there along a collision-free route. The map accepts explored locations. |
| E / Space | Interact nearby, use the prompt by the fire, deliver cargo or defend. |
| 1–5 / portraits | Switch between living survivors. Assigned jobs continue. |
| Tab / T | Survivor overview / selected survivor's orders and priority. Idle cancels work and drops cargo. |
| M / J | Map / journal. Red map markers indicate known predators. |
| F / H | Defend with a flare or a close-range tool / hide by a building. Move to leave cover. |
| P / speed button | Pause the clock / cycle 1×, 3× and 8×. |
| + / − | Zoom in or out. |
| Esc | Close a panel or save and open the pause menu. Adjust sound here. |

## Survival notes

- Fixed portrait order is Marcus, Elena, Victor, Sofia and Noah. Status icons indicate health, remaining energy, warmth and hunger. Keep the first three high and hunger low.
- Auto chooses jobs by specialty. Explicit orders repeat until changed. High priority bypasses routine evening and weather interruptions. Injury, cold and exhaustion still matter.
- Marcus fetches tools before repairs. Repair orders cover the heater, generator, cabin, gate, bunks, radio tower, clinic, workshop, storage and watchtower. Day two breaks the generator. The heater conserves wood, the generator improves warmth when powered, the clinic improves treatment and the bunks speed recovery. The gate reduces damage and the watch bell can drive wildlife back.
- Firewood and fuel are checked every four game hours. The crew eats every eight hours when hungry. Open Tab to set portions. Lean saves food until hunger reaches 45. Standard gives one serving at 16. Extra offers seconds to anyone still above 22 after everyone has eaten. Collect loose food or use Forage for fishing. Interact with the woodpile to relight the stove. Use stored food or medicine at a restored storehouse or clinic.
- At high fatigue, travel and work slow down and some actions can fail. Completing jobs increases experience and improves work speed. Cold, hunger and overexertion damage health. Killed crew members cannot return.
- The day-seven outcome includes the surviving party, repairs, supplies, discoveries and neighbours helped. The final score also rewards time survived.

## Technical notes

The browser runs the world on a single 30 Hz simulation clock. The grid uses breadth-first search on equal-cost edges. React and Zustand coordinate controls and overlays. The game draws original frame atlases and terrain into a low-resolution texture displayed by PixiJS with nearest-neighbour sampling. If WebGL fails, the canvas stays playable. All sprites, tile patterns, decorative elements, animation frames and audio effects in adventure mode are created by project code. There are no downloaded sprite or music packs. Interface icons come from Lucide and fonts from the installed Inter and Barlow Condensed packages.

The browser stores one adventure checkpoint locally, including location, job, cargo, creatures, terrain changes, clock and journal. FastAPI stores newer revisions under a separate key prefix in the existing DynamoDB table. The client saves locally about once a second, sends checkpoints about every 5.5 seconds and saves on pause or exit. Continue uses the latest revision available. Single-device play assumes one open tab and the same browser storage. If the local API is offline, the game continues with a local save. A new expedition replaces the local pointer. Classic mode is unaffected.

FastAPI uses GET and POST at `/api/adventure/{id}` and optional campfire dialogue at `/api/adventure/{id}/fire`. Crew behaviour runs locally. A group conversation can request one short response per evening from the configured Bedrock Runtime. The default Floci stub uses simulated dialogue. The journal distinguishes simulated, fallback, proxy and Amazon Bedrock output. No inference can change game statistics. See [infrastructure settings](infrastructure/README.md).

## Verification

From the repository root, run the backend tests using the virtual environment. Linux and macOS use `.venv/bin/python` in place of the Windows Python path.

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests -q
cd frontend
npm.cmd run build
node adventure-test.mjs
npx.cmd playwright install chromium
node adventure-smoke.mjs
node adventure-smoke.mjs --campaign
```

The Playwright tests expect the running development stack on its default ports. The optional campaign test uses 8× speed and chooses to stay. The shorter smoke test also accepts `--fallback` to disable WebGL.

Run `node adventure-test.mjs --balance` in frontend to compare six seeds per policy on Normal and Extreme. All groups choose to stay. Idle leaves the initial orders alone. Random rerolls each survivor's job daily. Greedy sends everyone after whichever stock is lower between food and wood each morning. Repair assigns Marcus to repairs and leaves his companions autonomous. Repair + seconds also sets Extra portions. The report counts successful holds and lists survivors even when the settlement fails.
