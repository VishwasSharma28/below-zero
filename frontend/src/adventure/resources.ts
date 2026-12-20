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
import { temperature, weather } from "./weather";
import { night } from "./clock";
export function add(w: World, k: Supply, qty: number) {
  w.stock[k] = Math.min(999, w.stock[k] + qty);
}
export function supplies(w: World) {
  if (w.flags.fire) {
    const cost = (w.flags.heater ? 1 : 2) + (temperature(w) < -35 ? 1 : 0);
    w.heat = w.stock.wood >= cost;
    if (w.heat) w.stock.wood -= cost;
    else log(w, "Fire out. Bring wood before the next four-hour check.");
  }
  if (w.flags.generator && w.stock.fuel) w.stock.fuel--;
  if (w.meal === 3)
    log(
      w,
      "Nightfall · assign Sleep to each survivor or post the Hunter Gatherer on watch.",
    );
  if (w.meal === 0 || w.meal === 3) {
    const x = 34 + Math.floor(rng(w) * 4);
    w.items.push({
      x,
      y: 34,
      id: "apple" + w.day + "-" + w.meal,
      kind: "apple",
      fellAt: (w.day - 1) * 1440 + w.minute,
      label: "Fallen apples",
      load: { kind: "food", qty: 6 },
    });
    log(w, "Apples fell east of camp. Any agent can pick them up.");
    if (rng(w) < 0.3) {
      w.items.push({
        x: 24,
        y: 33,
        id: "boost" + w.items.length,
        kind: "crate",
        label: "Ranger cache",
        load: { kind: "parts", qty: 2 },
      });
      log(w, "Ranger cache west of camp · parts and 3 hours of double damage.");
    }
  }
  if (w.meal % 2 === 0) {
    if (w.meal !== 0 || w.day > 1) {
      const living = w.crew.filter((p) => p.health);
      const short = w.stock.water < living.length;
      w.stock.water = Math.max(0, w.stock.water - living.length);
      if (short) {
        log(w, "Water shortage · collect at the ice hole. Fatigue increased.");
        for (const p of living) p.fatigue = clamp(p.fatigue + 5);
      }
    }
    for (const c of [...w.crew].sort((a, b) => b.hunger - a.hunger)) {
      if (c.health <= 0 || c.hunger < (w.rations === "Lean" ? 45 : 16))
        continue;
      if (w.stock.food) {
        w.stock.food--;
        c.hunger = clamp(c.hunger - 30);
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
  const asleep =
    p.action === "Sleep" &&
    !p.path.length &&
    (p.target === "ground" || p.visit?.phase === "inside");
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
  const sheltered =
    p.hidden ||
    p.visit?.phase === "inside" ||
    (asleep && p.target === "bunks") ||
    (inside &&
      ["cabin", "workshop", "bunks", "clinic", "storage"].some(
        (id) => w.flags[id] && dist(p, landmark(id)) <= 2.25,
      ));
  const degrees = temperature(w),
    sky = weather(w);
  const powered = w.flags.generator && w.stock.fuel > 0;
  const warmth =
    w.heat &&
    (byFire ||
      (inside &&
        (sheltered || (w.flags.heater && dist(p, landmark("heater")) < 5))));
  const chilling =
    -degrees / 40 +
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
              : 0.67 + (powered ? 0.4 : 0) - chilling * 0.4
          : -chilling * (sheltered ? 0.3 : w.day === 1 ? 0.52 : 0.81)),
  );
  p.hunger = clamp(p.hunger + dt * mode.rate * (0.22 + exert * 0.12));
  p.fatigue = clamp(
    p.fatigue +
      dt *
        (asleep
          ? -(p.target === "bunks" ? 2.2 : 0.42) * mode.recovery
          : byFire && w.heat && !p.moving && p.action === "Warm up"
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
  // Wind and blowing snow hurt exposed survivors even before hypothermia.
  // The intensity changes with the seeded front, never with the frame rate.
  const severity =
    sky === "Blizzard"
      ? 0.32
      : sky === "Deep freeze"
        ? 0.16
        : sky === "Snowfall"
          ? 0.07
          : 0;
  const exposure =
    warmth || sheltered
      ? 0
      : (severity + Math.max(0, -degrees - 24) * 0.009) *
        (w.day === 1 ? 0.5 : 1);
  const harm =
    exposure +
    (p.hunger > 80 ? 0.65 : 0) +
    (p.warmth < 24 ? 1.15 : 0) +
    (p.fatigue >= 98 ? 0.5 : 0) +
    (p.morale < 10 ? 0.24 : 0);
  p.health = clamp(
    p.health +
      dt *
        (harm
          ? -harm * mode.rate
          : asleep && p.warmth > 45
            ? 0.24
            : byFire &&
                w.heat &&
                !p.moving &&
                ["Idle", "Warm up"].includes(p.action)
              ? 0.14
              : 0),
  );
  if (!p.health) {
    log(w, p.name + " has died.");
    p.path = [];
    p.action = "Lost";
  }
  if (p.action === "Watch" && night(w) && p.fatigue < 94)
    p.morale = clamp(p.morale + 0.08 * dt);
}
