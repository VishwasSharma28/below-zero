# The Last Signal · Field guide

## The first night

Start an expedition in an empty slot. The interactive tutorial follows actual movement, jobs, inventory checks, ignition, workbench inspection and the crew overview. Use **Esc** to replay it. **WASD** and arrows move the selected agent. Shift runs. **1–5** switch characters. **T** opens orders, including the rename field. **Tab** shows everyone’s needs, equipment, tasks and ration options.

**P** pauses. At 1× the sun sets ten minutes after the 06:00 start. Night lasts another ten minutes. Use the clock to cycle 1×, 3× and 8×. Work times are base seconds at 1×. Travel and breaks take additional time. Coordinate speeds up productive work. Opening a panel pauses time.

| Key | Initial name and role | Opening orders |
| --- | --- | --- |
| 5 | Noah, Builder | Logs, Light fire, Bunks and Workshop. Craft parts, bows, arrows and rods. |
| 4 | Sofia, Traveller / Scout | Explore to discover locations and signal clues. |
| 3 | Victor, Hunter Gatherer | Chop, Hunt, Mine and Fish. Use Dispatch to give a specialist an order without switching control. |
| 1 | Marcus, Engineer | Inspect the workbench. After workshop construction, make Rounds, a Rod and a Heater. |
| 2 | Elena, Doctor | Collect the field kit. Use Treat, Self care or longer Surgery at the Clinic. |

Each order finishes once. Switching characters preserves jobs. Manual walking interrupts work. Orders check costs again before spending materials on completion. Leave wood for the fire. Workers who need supplies visit the cabin for wood or the Workshop for parts and carry them back before construction begins.

If a specialist dies, other survivors can cover their jobs at 1.5 times the usual work duration. Only the Doctor can perform medical procedures. Rest at a lit fire or sleep while warm to recover health.

At the Clinic the Doctor can prepare a Medical kit from two water and one food. A kit replaces one medicine for Treat or Self care, or two for Surgery. Select a patient in the Doctor’s orders. Both walk inside before surgery begins. Reassigning either survivor interrupts the procedure. Supplies are charged on completion.

## Inventory and checkpoints

Click an object or use **E** nearby. Anyone can gather fallen logs and loose items. Loose pickups take 1.5 seconds at normal speed and go straight into community inventory. **I** opens the inventory, including gear, ammunition and carried loads. Mining, chopping, fishing and hunting produce bulk loads. The worker automatically heads for the nearest reachable checkpoint by walking distance. Movement interrupts delivery without dropping cargo. **E** or the Deliver order resumes delivery. Walking close to a checkpoint also transfers the load. The Hunter Gatherer can recover cargo from a lost survivor.

Use **M** or click the small map. The teal flags are transfer points. Each campaign has a base checkpoint and randomized field checkpoints. Purple marks show loose supplies. Watch for named spawn areas, red predators and the numbered crew. Walking reveals terrain. **J** opens the field journal.

## Shelter, food and water

The cabin starts cold. Use three wood to light the fireplace. Every four in-game hours heat consumes two wood, one with a heater, plus one below −35°C. Build bunks for eight wood. Place facilities at the marked plots by selecting their construction orders. A storehouse improves bulk yield.

The crew eats every eight game hours. Lean portions wait until hunger reaches 45. Standard servings start at 16. Extra offers seconds above 22. Collect water at the ice hole. Water shortages increase fatigue. Apples fall twice daily. Gather meat after combat. Fish or hunt before meals. Hunting grounds shift each day. Sometimes the crew finds meat to collect instead of a live goat.

Assign **Sleep** to rest in place or **Sleep in sleeping quarters** to walk to the bunks for better recovery. Floating Zs mark sleeping survivors and an X marks the dead. Weather can change every three game hours. Snow and extreme cold can damage exposed survivors. Use **Warm up** to bring them back to the fire.

## Equipment, defences and trade

Build the Workshop using eight wood and three iron. Use the Engineer’s workbench to make parts, rounds, arrows and the shared rod. Select the recipient before crafting armour, a bow or a rifle, or servicing their worn firearm. Pistols start empty. Hunt live goats with a loaded firearm or a bow and arrows. A shot consumes one round or arrow. Salvaged meat needs no ammunition. Everyone in range fights. The Hunter Gatherer does the most damage. Firearms use shared rounds, bows use arrows and unarmed agents defend at close range.

Draw attackers away with movement. **F** attacks in range and **H** hides near shelter. The Palisade adds fencing and reduces damage. The Hunter Gatherer can use the Watchtower. Build a Generator and Palisade before ordering a turret. Each Fence costs three wood and slows predators crossing its tile. Choose Fence, Turret or Trap, then click an empty explored tile. **Esc** cancels placement. Turrets need power, fuel and ammunition. Traps trigger once. The Engineer repairs generator failures. Ranger caches sometimes grant extra parts and three hours of double damage.

Look for Mira on the way to the cabin on day one and during later visits. Approach and press **E**. She offers an emerald for four iron and a diamond for two parts, limited to one of each per visit. Redeem stones with her or other survivors for medicine, food, fuel or parts.

## The signal

Use **E** or **Space** by a person or object. Click terrain to walk. **M** opens the map, **J** opens the journal and **+ / −** zoom. Explore follows the next signal clue. Leaving Sofia in the pass after completing a job risks exposure. Ivar trades food for daily deliveries. Aya can mark ice hazards. Ren trades directions for fuel.

At the start of day seven, choose a route. Hold Outpost 07 with a cabin, burning fire and at least one survivor at dawn. To cross, learn the route from the relay and Signal House or from Ren, move a survivor into Northhaven and keep a food portion per living survivor. Deaths, rescues, structures, clues and reserves affect the score and ending.

## Saves and assets

The title menu has three localStorage slots. Each holds its own campaign ID, clock, crew, routes, timers, equipment, world, journal, random state and discoveries. **Esc** saves and pauses. **Save & return** lets you switch slots. Local autosaves run about once per second. FastAPI checkpoints run roughly every 5.5 seconds and on explicit saves. Continue chooses the newer revision. Use one open tab and the same browser origin. A cleared browser loses its local slot pointers. Restart replaces the current campaign after confirmation. Delete slot removes only that browser slot. It does not erase archived DynamoDB records. Previous three-slot campaigns receive the new checkpoint layout and role identifiers when loaded.

The game draws original pixel sprites and terrain in code, with PixiJS presentation and a Canvas fallback. Music and sound effects are original Web Audio synthesis. No third-party sound clips are used. The mixer under Esc saves music, effects, ambience and mute preferences in browser storage. The local dialogue mode is simulated.

## Verification

From the repository root on Windows, with the stack running for browser tests, use PowerShell.

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests -q
cd frontend
npm.cmd run build
node adventure-test.mjs --balance --snapshots
npx.cmd playwright install chromium
node adventure-smoke.mjs
node adventure-smoke.mjs --fallback
node adventure-play.mjs
```

The simulation suite plays an unattended camp and two managed routes on every difficulty. The balance flag runs six seeds each. The browser tests exercise real orders, construction in progress, refresh and isolated local slots against FastAPI and Floci. The fallback test disables WebGL. The play test uses real UI controls and advances the simulation clock between orders. It also loads the eight late campaign saves generated by the snapshots option from the system temporary directory to check each ending screen.
