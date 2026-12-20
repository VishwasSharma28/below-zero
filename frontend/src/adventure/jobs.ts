import type { Person, World, Stock } from "./types";
import { landmark } from "./geography";
import { weapon } from "./wildlife";
import { clues } from "./story";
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
job("Light fire", "Noah", "fire", 6, "Ignite fireplace", { wood: 3 });
build("Bunks", "bunks", 170, { wood: 8 }, ["fire"], "Full sleep recovery");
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
job("Treat", "Elena", "", 5, "Heal worst injury +35", { medicine: 1 });
job(
  "Surgery",
  "Elena",
  "clinic",
  150,
  "Admit selected patient +60",
  { medicine: 2 },
  ["clinic"],
);
job("Logs", "", "", 2, "Collect 9 wood");
job("Recover", "Victor", "", 2, "Retrieve a lost agent’s load");
job("Chop", "Victor", "", 60, "Fell pine · 18 wood");
job("Mine", "Victor", "iron", 75, "Extract 9 iron");
job("Forage", "", "", 2, "Collect nearest food");
job("Supplies", "", "", 2, "Find fuel, medicine or parts");
job("Fish", "Victor", "pier", 75, "Catch 16 food");
job("Hunt", "Victor", "", 85, "Track game or recover meat");
job("Explore", "Sofia", "", 40, "Inspect next signal clue");
job("Watch", "Victor", "watch", 420, "Guard camp");
export const quarters = "Sleep in sleeping quarters";
job("Sleep", "", "", 600, "Rest here · limited recovery");
job(quarters, "", "bunks", 600, "Travel to a bed · full recovery", {}, [
  "bunks",
]);
job("Warm up", "", "fire", 35, "Recover by fire", {}, ["fire"]);
job("Idle", "", "", 0, "Stop and keep cargo");
job("Self care", "Elena", "", 5, "Bandage yourself +35", { medicine: 1 });
job(
  "Medical kit",
  "Elena",
  "clinic",
  24,
  "Prepare 1 kit · replaces medicine",
  { water: 2, food: 1 },
  ["clinic"],
);
job("Pick up", "", "", 2, "Nearest loose supply");
job("Deliver", "", "", 0, "Nearest reachable checkpoint");
job("Water", "", "pier", 10, "Fill 18 water at ice hole");
job(
  "Rod",
  "Marcus",
  "workshop",
  25,
  "Community fishing rod",
  { iron: 1, wood: 2 },
  ["workshop"],
);
job(
  "Service",
  "Marcus",
  "workshop",
  28,
  "Restore selected weapon",
  { iron: 1 },
  ["workshop"],
);
job("Coordinate", "Victor", "cabin", 12, "Faster work for four hours", {
  food: 1,
});
job("Trap", "Noah", "", 18, "Place a single-use snare", { wood: 2, iron: 1 }, [
  "fire",
]);
job(
  "Fence",
  "Noah",
  "",
  36,
  "Place a timber barrier · slows predators",
  { wood: 3 },
  [],
  true,
);
export const placements = ["Fence", "Turret", "Trap"];
export const sites = new Set(
  Object.values(jobs)
    .filter(
      (j) => (j.build && j.site && j.site !== "turret") || j.site === "fire",
    )
    .map((j) => j.site),
);

export function allowed(p: Person, name: string, w?: World) {
  const j = jobs[name];
  return (
    !!j &&
    (!j.who ||
      p.id === j.who ||
      (w &&
        j.who !== "Elena" &&
        !w.crew.some((c) => c.id === j.who && c.health)) ||
      (p.id === "Noah" && ["Parts", "Bow", "Arrows", "Rod"].includes(name)))
  );
}
export function blocked(w: World, p: Person, name: string) {
  const j = jobs[name];
  if (!allowed(p, name, w))
    return (
      "Requires " + (w.crew.find((c) => c.id === j?.who)?.role ?? "specialist")
    );
  if (!p.health) return "Lost";
  if (name === "Treat" && !w.crew.some((c) => c.health && c.health < 100))
    return "No injuries";
  if (name === "Warm up" && !w.heat) return "Fire out";
  if (name === "Light fire" && w.heat) return "Already lit";
  if (name === "Rod" && w.flags.rod) return "Crafted";
  if (name === "Fish" && !w.flags.rod) return "Requires fishing rod";
  if (
    name === "Recover" &&
    (p.cargo || !w.crew.some((c) => !c.health && c.cargo))
  )
    return p.cargo ? "Deliver first" : "No stranded cargo";
  if (name === "Deliver" && !p.cargo) return "No cargo";
  if (name === "Self care" && p.health >= 100) return "Healthy";
  if (name === "Coordinate" && w.coordinated) return "Active";
  if (name === "Service" && !w.crew[recipientIndex(w, p)]?.wear)
    return "No wear";
  if (p.cargo && ["Mine", "Chop", "Fish", "Hunt"].includes(name))
    return "Deliver cargo first";
  if (j.build && !placements.includes(name) && w.flags[j.site]) return "Built";
  if (name === "Repair" && !w.flags.broken) return "No damage";
  if (name === "Generator" && w.flags.broken) return "Use Repair";
  if (name === "Hunt" && (!w.hunt || w.hunt.gone || w.flags["hunt" + w.day]))
    return "Returns tomorrow";
  if (name === "Logs" && w.flags["logs" + w.day]) return "Returns tomorrow";
  if (name === "Hunt" && !w.hunt?.load && !weapon(w, p))
    return "Need a working firearm and rounds, or bow and arrows";
  if (
    name === "Hunt" &&
    w.crew.some((c) => c !== p && c.health && c.task === "Hunt")
  )
    return "Already tracking";
  if (name === "Explore" && Object.keys(clues).every((id) => w.flags[id]))
    return "All locations found";
  const missing = j.needs.find((id) => !w.flags[id]);
  if (missing) return "Requires " + landmark(missing).label;
  if (
    name === "Surgery" &&
    !w.crew.some(
      (c) =>
        c !== p &&
        c.health &&
        c.health < 100 &&
        (!p.patient || c.id === p.patient),
    )
  )
    return "Choose an injured patient";
  for (const [key, n] of Object.entries(cost(w, name)))
    if (w.stock[key as keyof Stock] < n) return "Need " + n + " " + key;
  return "";
}
export function recipientIndex(w: World, p: Person) {
  return w.crew[p.recipient ?? 0]?.health
    ? (p.recipient ?? 0)
    : w.crew.findIndex((c) => c.health);
}
export function cost(w: World, name: string): Partial<Stock> {
  const recipe = jobs[name].cost;
  return recipe.medicine && w.stock.kits ? { kits: 1 } : recipe;
}
export const costText = (name: string, w: World) =>
  Object.entries(cost(w, name))
    .map(([k, v]) => v + " " + k)
    .join(" · ");
export function timer(p: Person) {
  if (p.rest > 0) return "Break · " + Math.ceil(p.rest) + "s";
  if (p.visit) {
    const v = p.visit;
    if (v.building === "clinic" || v.building === "bunks") {
      if (v.phase !== "inside")
        return (
          (v.phase === "exit" ? "Leaving · " : "Entering · ") +
          landmark(v.building).label
        );
      if (p.task === "Patient") return "In surgery";
    } else if (v.phase === "return" || v.phase === "exit")
      return "Returning · " + p.task;
    else if (v.fetch || v.phase !== "inside")
      return v.building === "workshop"
        ? "Collecting parts"
        : "Collecting supplies";
  }
  if (!p.duration) return p.action;
  return (
    (p.path.length ? "Travel → " : "") +
    p.task +
    " · " +
    Math.ceil(p.duration - p.progress) +
    "s work"
  );
}

export function duration(w: World, p: Person, name: string) {
  if (name === "Hunt" && w.hunt?.load) return 1.5;
  return allowed(p, name) ? seconds(name) : Math.ceil(seconds(name) * 1.5);
}
export function seconds(name: string) {
  const j = jobs[name];
  if (["Logs", "Pick up", "Supplies", "Recover", "Forage"].includes(name))
    return 1.5;
  if (["Sleep", quarters, "Watch"].includes(name)) return j.minutes / 1.2;
  return Math.max(2, Math.round(j.minutes / 3));
}
