import type { Person, World, Stock } from "./types";
import { landmark } from "./geography";
type Job = {
  who: string;
  site: string;
  minutes: number;
  cost: Partial<Stock>;
  needs: string[];
  build: boolean;
  effect: string;
};
export const jobs: Record<string, Job> = {};
function job(
  name: string,
  who: string,
  site: string,
  minutes: number,
  effect: string,
  cost: Partial<Stock> = {},
  needs: string[] = [],
  build = false,
) {
  jobs[name] = { who, site, minutes, cost, needs, build, effect };
}
function build(
  name: string,
  id: string,
  minutes: number,
  cost: Partial<Stock>,
  needs: string[],
  effect: string,
  who = "Noah",
) {
  job(name, who, id, minutes, effect, cost, needs, true);
}
build("Campfire", "fire", 40, { wood: 4 }, [], "Heat and shared meals");
build("Bunks", "bunks", 170, { wood: 8 }, ["fire"], "Full sleep recovery");
build(
  "Cabin",
  "cabin",
  240,
  { wood: 12 },
  ["bunks"],
  "Spread heat across camp",
);
build(
  "Clinic",
  "clinic",
  160,
  { wood: 8, iron: 2 },
  ["fire"],
  "Unlock surgery",
);
build(
  "Workshop",
  "workshop",
  180,
  { wood: 8, iron: 3 },
  ["fire"],
  "Unlock crafting",
);
build(
  "Palisade",
  "gate",
  190,
  { wood: 10 },
  ["fire"],
  "Reduce incoming damage",
);
build(
  "Storehouse",
  "storage",
  120,
  { wood: 6 },
  ["fire"],
  "Extra yield on deliveries",
);
build(
  "Watchtower",
  "watch",
  150,
  { wood: 7 },
  ["gate"],
  "Repel attacks on watch",
);
build(
  "Generator",
  "generator",
  120,
  { iron: 3, parts: 1 },
  ["workshop"],
  "Power turret with fuel",
  "Marcus",
);
build(
  "Turret",
  "turret",
  150,
  { parts: 2, iron: 3 },
  ["generator", "gate"],
  "Fires stocked rounds",
  "Marcus",
);
build(
  "Heater",
  "heater",
  100,
  { iron: 4 },
  ["workshop"],
  "Reduce wood use",
  "Marcus",
);
build(
  "Radio",
  "tower",
  100,
  { parts: 1 },
  ["generator"],
  "Receive relief shipment",
  "Marcus",
);
job(
  "Repair",
  "Marcus",
  "generator",
  55,
  "Restart seized generator",
  { iron: 2 },
  ["workshop"],
);
for (const [name, mins, cost, effect] of [
  ["Parts", 50, { iron: 3 }, "2 parts"],
  ["Armour", 80, { iron: 4 }, "Half damage"],
  ["Bow", 55, { wood: 3, parts: 1 }, "Uses arrows when out of rounds"],
  ["Arrows", 35, { wood: 2, iron: 1 }, "14 arrows"],
  ["Rifle", 95, { iron: 3, parts: 2 }, "Heavy ranged shots"],
  ["Rounds", 40, { iron: 2 }, "16 rounds"],
] as const)
  job(name, "Marcus", "workshop", mins, effect, cost, ["workshop"]);
job("Treat", "Elena", "", 45, "Heal worst injury +35", { medicine: 1 });
job("Surgery", "Elena", "clinic", 95, "Heal nearby crew +60", { medicine: 2 }, [
  "clinic",
]);
job("Logs", "Noah", "", 25, "Carry 9 wood to camp");
job("Haul", "Noah", "", 20, "Deliver nearest supplies");
job("Chop", "Victor", "", 60, "Fell pine · 18 wood");
job("Mine", "Victor", "iron", 75, "Extract 9 iron");
job("Forage", "Victor", "", 30, "Collect nearest food");
job("Supplies", "Victor", "", 30, "Find fuel, medicine or parts");
job("Fish", "Victor", "pier", 75, "Catch 16 food");
job("Hunt", "Sofia", "goat", 85, "Track goat · 22 food");
job("Explore", "Sofia", "", 40, "Inspect next signal clue");
job("Watch", "Sofia", "watch", 420, "Guard camp");
job("Sleep", "", "bunks", 420, "Bedroll without bunks");
job("Warm up", "", "fire", 75, "Recover by fire", {}, ["fire"]);
job("Idle", "", "", 0, "Cancel and drop cargo");
export const sites = new Set(
  Object.values(jobs)
    .filter((j) => j.build)
    .map((j) => j.site),
);
export function allowed(p: Person, name: string) {
  const j = jobs[name];
  return !!j && (!j.who || p.name === j.who);
}
export function blocked(w: World, p: Person, name: string) {
  const j = jobs[name];
  if (!allowed(p, name)) return "Requires " + j?.who;
  if (!p.health) return "Lost";
  if (name === "Warm up" && !w.heat) return "Fire out";
  if (j.build && w.flags[j.site]) return "Built";
  if (name === "Repair" && !w.flags.broken) return "No damage";
  if (name === "Generator" && w.flags.broken) return "Use Repair";
  if (name === "Hunt" && w.flags["hunt" + w.day]) return "Returns tomorrow";
  if (name === "Logs" && w.flags["logs" + w.day]) return "Returns tomorrow";
  const missing = j.needs.find((id) => !w.flags[id]);
  if (missing) return "Requires " + landmark(missing).label;
  for (const [key, n] of Object.entries(j.cost))
    if (w.stock[key as keyof Stock] < n) return "Need " + n + " " + key;
  return "";
}
export const costText = (name: string) =>
  Object.entries(jobs[name].cost)
    .map(([k, v]) => v + " " + k)
    .join(" · ");
export function timer(p: Person) {
  if (p.rest > 0) return "Break · " + Math.ceil(p.rest * 8) + "m";
  if (!p.duration) return p.action;
  return (
    (p.path.length ? "Travel → " : "") +
    p.task +
    " · " +
    Math.ceil((p.duration - p.progress) * 8) +
    "m work"
  );
}
