# The Last Signal · Field guide

## The first night

Press **P** to pause while giving orders. Select a survivor and press **T**. The orders screen shows costs, prerequisites and work minutes. Travel, delivery and fatigue breaks take additional time. Resume with **P**. A day takes three real minutes at normal speed. Use the clock controls to switch between 1×, 3× and 8×.

| Key | Specialist | Opening orders |
| --- | --- | --- |
| 5 | Noah, builder and porter | Logs, Campfire, Bunks, Cabin |
| 3 | Victor, gatherer | Chop twice, Mine, then gather kits and fuel with Supplies |
| 4 | Sofia, scout and hunter | Hunt a mountain goat, then Explore for clues |
| 1 | Marcus, engineer | After Noah builds the Workshop, make Rounds and a Heater |
| 2 | Elena, doctor | Treat the worst injury or select a patient nearby. Surgery treats injured people near the Clinic. |

Return to each survivor to issue the next order. Switch freely during work. Each order runs once. Gathering includes the trip back to camp. Supplies arrive only when the carrier reaches camp. Walking interrupts work and drops cargo. Noah can recover it with Haul. A tired worker pauses for 40 game minutes and resumes the same order. No one chooses a new job independently.

Construction stakes mark fixed sites. Noah needs four wood for the fire, eight for bunks and twelve for the cabin. Materials are checked again and spent on completion, so leave a buffer for heating. Every four hours a lit camp consumes two wood, one with a heater, plus one below −35°C. If fuel runs out the generator cannot power the turret. The fire can relight at the next wood check. A cabin or heater spreads heat across camp.

The crew eats every eight hours. **Tab** shows needs, active progress and ration controls. Lean waits until hunger reaches 45. Standard serves at 16. Extra gives seconds above 22 after everyone has had a turn. Fresh apples fall twice a day east of camp. Fish at Mirror Lake when hunts and foraging cannot cover demand. A storehouse increases delivery yield.

Assign **Sleep** to each person near 22:00. Without bunks a ground bedroll restores little energy. Send cold explorers back with **Warm up** before they become exhausted. Check the journal after attacks and reassign interrupted sleepers.

## Gear and combat

Mine iron west of camp. Build a workshop with eight wood and three iron. Marcus converts three iron into two parts. Select a recipient in his orders before crafting armour, a bow or a rifle. He also makes arrows and rounds. Pistols start empty. Everyone in range fights, including the selected character. Sofia deals the most damage. Rounds are shared, followed by arrows for bow users and close combat when ammunition runs out.

Use **WASD** or arrows to draw attackers away from an injured survivor. **Shift** runs, **F** attacks in range and **H** hides beside a built shelter. The palisade reduces incoming damage near camp. Sofia can stand watch and repel attackers with a watchtower. A turret requires the generator and palisade, plus fuel and ammunition to fire. After a breakdown Marcus can repair the generator with iron. Collect ranger caches for parts and three hours of double damage.

## The signal

Use **E** or **Space** by a person or object. Click terrain to walk. **M** opens the map, **J** opens the journal and **+ / −** zoom. Explore follows the next signal clue. Leaving Sofia in the pass after completing a job risks exposure. Ivar trades food for daily deliveries. Aya can mark ice hazards. Ren trades directions for fuel.

At the start of day seven, choose a route. Hold Outpost 07 with a cabin, burning fire and at least one survivor at dawn. To cross, learn the route from the relay and Signal House or from Ren, move a survivor into Northhaven and keep a food portion per living survivor. Deaths, rescues, structures, clues and reserves affect the score and ending.

## Saves and assets

The title menu has three localStorage slots. Each holds its own campaign ID, clock, crew, routes, timers, equipment, world, journal, random state and discoveries. **Esc** saves and pauses. **Save & return** lets you switch slots. Local autosaves run about once per second. FastAPI checkpoints run roughly every 5.5 seconds and on explicit saves. Continue chooses the newer revision. Use one open tab and the same browser origin. A cleared browser loses its local slot pointers. Earlier single-slot saves remain separate because their jobs and building states are incompatible.

The game draws original pixel sprites and terrain in code, with PixiJS presentation and a Canvas fallback. Web Audio synthesizes the effects. The local dialogue mode is simulated.

## Verification

From the repository root on Windows, with the stack running for browser tests, use PowerShell.

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests -q
cd frontend
npm.cmd run build
node adventure-test.mjs --balance
npx.cmd playwright install chromium
node adventure-smoke.mjs
node adventure-smoke.mjs --fallback
```

The simulation suite plays an unattended camp and two managed routes on every difficulty. The balance flag runs six seeds each. The browser tests exercise real orders, construction in progress, refresh and isolated local slots against FastAPI and Floci. The fallback test disables WebGL.
