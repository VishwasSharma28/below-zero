import { rollHunt } from "./wildlife";
import { updateWeather } from "./weather";
import { type World, log, rng } from "./types";
export const dispatch = [
  "Press T to assign work. Have the Builder light the fire. Gather food, chop pine and mine iron. Craft ammunition before hunting. Build bunks before night.",
  "Build a workshop. Mine iron to make parts and ammunition.",
  "The Scout spotted boot prints under the pass. Follow the survey trail.",
  "A pack is closing in. Build the palisade and post a watch.",
  "“Northhaven calling… the evacuees crossed the lake.” Check the radio tower.",
  "A white wall is coming. Keep the stove lit. Watch for the bear.",
  "Last transmission. Choose between holding the outpost and heading north.",
];
export const clues: Record<string, string> = {
  camp: "A child's mitten hangs beside cold ashes. A tag reads ‘Ivar, party of eight’.",
  tracks:
    "The tracks lead north to the relay, then turn east. Nobody walked back.",
  relay:
    "Relay archive • The mine cracked the ice. The evacuation order came too late.",
  logbook:
    "Ren's ledger • Seven made it over the ridge. We left a lamp burning for the eighth.",
  north: "Northhaven • A kettle is still warm. Someone heard our call.",
};
export function dawn(w: World) {
  const roll = rng(w);
  w.flags["snow" + w.day] = roll < 0.64;
  w.flags["cold" + w.day] = roll < 0.25;
  if (w.day === 4 && w.flags.generator) {
    w.flags.generator = false;
    w.flags.broken = true;
    log(w, "Generator seized. The Engineer can repair it with iron.");
  }
  rollHunt(w);
  updateWeather(w);
  w.story = dispatch[w.day - 1];
  log(w, "Day " + w.day + " · " + w.story);
}
export function conclude(w: World) {
  const alive = w.crew.filter((c) => c.health > 0).length;
  const rescued = ["ivan", "aya", "ren"].filter((k) => w.flags[k]).length;
  const discoveries = Object.keys(clues).filter((k) => w.flags[k]).length;
  const stock = Object.values(w.stock).reduce((a, b) => a + b, 0);
  const repairs = [
    "cabin",
    "heater",
    "generator",
    "gate",
    "tower",
    "bunks",
  ].filter((k) => w.flags[k]).length;
  const north = w.decision === "North";
  const success = north
    ? w.flags.relay &&
      w.flags.north &&
      alive > 0 &&
      w.crew.some((p) => p.health && p.y < 14 && p.x > 42) &&
      w.stock.food >= alive
    : w.flags.cabin && w.heat && alive > 0;
  w.ending = !alive
    ? "The last fire went dark"
    : !success
      ? north
        ? "Lost in the crossing"
        : "The cold took Outpost 07"
      : north
        ? rescued === 3 && discoveries === 5
          ? "The missing eight"
          : "Across the divide"
        : repairs >= 5 && rescued > 0 && alive === 5
          ? "A light in the storm"
          : alive === 1
            ? "Last keeper"
            : "Shelter until dawn";
  w.score =
    (w.day - 1) * 50 +
    Math.floor(w.minute / 30) +
    (success ? 500 + 100 * alive : 0) +
    rescued * 100 +
    repairs * 35 +
    discoveries * 45 +
    Math.min(60, stock);
  log(w, w.ending);
}
