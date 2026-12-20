import {
  type World,
  type Person,
  type Supply,
  log,
  clamp,
  dist,
  rng,
  difficulty,
} from "./types";
import { area, landmark, passable, ice, hash } from "./geography";
import { temperature } from "./weather";
import { night } from "./clock";
export const woodCost: Record<string, number> = {
  cabin: 4,
  heater: 4,
  generator: 5,
  gate: 7,
  bunks: 4,
  tower: 6,
  clinic: 4,
  watch: 4,
  storage: 4,
  workshop: 4,
};
export function add(w: World, k: Supply, qty: number) {
  w.stock[k] = Math.min(999, w.stock[k] + qty);
}
export function drop(w: World, p: Person) {
  if (!p.cargo) return;
  w.items.push({
    id: "drop" + w.day + "-" + w.items.length,
    kind: p.cargo.kind === "wood" ? "logs" : "pack",
    x: p.x,
    y: p.y,
    label: "Dropped " + p.cargo.kind,
    load: p.cargo,
  });
  p.cargo = undefined;
}
export function supplies(w: World) {
  const hard = w.difficulty === "Extreme";
  const cost = (w.flags.heater ? 1 : 2) + (temperature(w) < -35 ? 1 : 0);
  w.heat = w.stock.wood >= cost;
  if (w.heat) w.stock.wood -= cost;
  if (w.stock.fuel > 0 && (hard || !w.flags.generator || w.meal % 2 === 0)) {
    w.stock.fuel--;
    if (!w.heat && w.flags.generator) w.heat = true;
  }
  if (!w.heat) log(w, "The fire is out. Bring wood to storage.");
  if (w.meal % 2 === 0) {
    for (const c of [...w.crew].sort((a, b) => b.hunger - a.hunger)) {
      if (c.health <= 0 || c.hunger < (w.rations === "Lean" ? 45 : 16))
        continue;
      if (w.stock.food) {
        w.stock.food--;
        c.hunger = clamp(c.hunger - (hard ? 27 : 25));
      } else c.morale = clamp(c.morale - 8);
    }
    if (w.rations === "Extra") {
      for (const c of [...w.crew].sort((a, b) => b.hunger - a.hunger)) {
        if (c.health && c.hunger > 22 && w.stock.food) {
          w.stock.food--;
          c.hunger = clamp(c.hunger - 20);
        }
      }
    }
  }

  if (w.meal === 3 || w.meal === 0) {
    for (const [kind, key] of [
      ["berry", "food"],
      ["branch", "wood"],
      ["crate", "fuel"],
      ["bones", "food"],
      ["ore", "medicine"],
    ] as const) {
      if (w.meal === 3 && kind !== "branch" && rng(w) < 0.65) continue;
      for (let i = 0; i < 40; i++) {
        const x = Math.round(11 + rng(w) * 44),
          y = Math.round(16 + rng(w) * 29);
        if (!passable(x, y) || area({ x, y }) === "Outpost 07") continue;
        w.items.push({
          x,
          y,
          id: "find" + w.day + "-" + w.items.length,
          kind,
          label: {
            berry: "Berries",
            branch: "Branches",
            crate: "Supply box",
            bones: "Caribou remains",
            ore: "Medicinal moss",
          }[kind],
          load: { kind: key, qty: key === "medicine" ? 1 : 4 },
        });
        break;
      }
    }
  }
}
export function needs(w: World, p: Person, dt: number) {
  const mode = difficulty[w.difficulty],
    zone = area(p);
  const inside = zone === "Outpost 07",
    byFire = dist(p, landmark("fire")) < 3;
  const asleep = p.action === "Sleep" && !p.path.length;
  const exert = p.moving ? 1.25 : p.progress > 0 ? 1 : 0.5;
  // Broken ice is visible on the same seeded cells used by the terrain painter.
  const x = Math.round(p.x),
    y = Math.round(p.y);
  if (!w.flags.aya && ice(x, y) && hash(y, x) > 0.76 && p.moving) {
    p.warmth = clamp(p.warmth - dt * 4);
    if (!w.flags.crack) {
      log(w, "Cracking ice! Stay off the dark seams or ask Aya for a route.");
      w.flags.crack = true;
    }
  }
  const powered = w.flags.generator && w.stock.fuel > 0;
  const warmth =
    w.heat && (byFire || (inside && (w.flags.cabin || w.flags.heater)));
  const chilling =
    -temperature(w) / 40 +
    (zone === "Mountain pass" ? 0.52 : 0) +
    (zone === "Mirror lake" && !w.flags.aya ? 0.24 : 0);
  p.warmth = clamp(
    p.warmth +
      dt *
        (warmth
          ? byFire
            ? 4
            : asleep
              ? 1.5
              : 0.32 + (powered ? 0.4 : 0) - chilling * 0.4
          : -chilling * 0.81),
  );
  p.hunger = clamp(p.hunger + dt * mode.rate * (0.23 + exert * 0.16));
  p.fatigue = clamp(
    p.fatigue +
      dt *
        (asleep
          ? -(w.flags.bunks ? 3.1 : 2.2) * mode.recovery
          : byFire && !p.moving && p.action === "Warm up"
            ? -0.85
            : exert * mode.rate * 0.59),
  );
  p.morale = clamp(
    p.morale +
      dt *
        (byFire && w.heat
          ? 0.4
          : p.hunger > 70 || p.warmth < 30
            ? -0.65
            : -0.018),
  );
  const harm =
    (p.hunger > 80 ? 0.65 : 0) +
    (p.warmth < 24 ? 1.15 : 0) +
    (p.fatigue >= 98 ? 0.5 : 0) +
    (p.morale < 10 ? 0.24 : 0);
  p.health = clamp(
    p.health +
      dt * (harm ? -harm * mode.rate : asleep && p.warmth > 45 ? 0.24 : 0),
  );
  if (!p.health) {
    drop(w, p);
    log(w, p.name + " has died.");
    p.path = [];
    p.action = "Lost";
  }
  if (p.action === "Watch" && night(w) && p.fatigue < 94)
    p.morale = clamp(p.morale + 0.08 * dt);
}
