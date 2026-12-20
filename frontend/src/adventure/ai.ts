import {
  type World,
  type Person,
  type Item,
  type Task,
  type Point,
  type Effects,
  dist,
  log,
  clamp,
  rng,
} from "./types";
import { base, forest, landmark, lookup, near, index } from "./geography";
import { route, follow } from "./navigation";
import { known } from "./exploration";
import { night } from "./clock";
import { weather } from "./weather";
import { woodCost, add } from "./resources";
import { strike } from "./wildlife";
import { clues } from "./story";
export function clear(p: Person) {
  p.target = "";
  p.action = "Idle";
  p.progress = 0;
  p.duration = 0;
  p.path = [];
  p.moving = false;
  p.think = 0;
  p.hidden = false;
}
export function assign(p: Person, t: Task) {
  clear(p);
  p.task = t;
}
export function start(
  p: Person,
  target: Point,
  id: string,
  action: string,
  time: number,
  range = 1.35,
) {
  clear(p);
  p.action = action;
  p.duration = time;
  p.target = id;
  if (dist(p, target) > range) p.path = route(p, target, range);
  if (!p.path.length && dist(p, target) > 1.56) {
    clear(p);
    p.think = 1;
    return false;
  }
  return true;
}
const builds = [
  "heater",
  "generator",
  "cabin",
  "gate",
  "bunks",
  "tower",
  "clinic",
  "workshop",
  "storage",
  "watch",
];
export function useItem(w: World, p: Person, b: Item) {
  const skill = p.name;
  if (p.cargo) return start(p, landmark("storage"), "storage", "Deliver", 0.7);
  if (b.load) return start(p, b, b.id, "Collect", 0.8);
  if (b.kind === "tree")
    return start(p, b, b.id, "Chop", skill === "Victor" ? 3 : 5);
  if (b.id === "fire") return start(p, b, b.id, "Warm up", 9);
  if (b.id === "pier")
    return start(p, b, b.id, "Fish", skill === "Victor" ? 4 : 7);
  if (b.id === "pile") {
    if (!w.heat && w.stock.wood) {
      w.stock.wood--;
      w.heat = true;
      log(w, "The stove is burning again.");
    } else
      log(
        w,
        "Woodpile · " +
          w.stock.wood +
          " logs. The fire draws from here every four hours.",
      );
    return true;
  }
  if (b.id === "bunks" && w.flags.bunks) return start(p, b, b.id, "Sleep", 24);
  if (b.id === "watch" && w.flags.watch) return start(p, b, b.id, "Watch", 24);
  if (woodCost[b.id] && !w.flags[b.id]) {
    if (w.stock.wood < woodCost[b.id]) {
      log(w, "Need " + woodCost[b.id] + " wood for " + b.label);
      return false;
    }
    if (!p.tools)
      return start(p, landmark("workshop"), "tool:" + b.id, "Get tools", 1.2);
    return start(p, b, b.id, "Repair", skill === "Marcus" ? 5 : 8);
  }
  if (b.id === "storage" && w.stock.food && p.hunger > 5) {
    w.stock.food--;
    p.hunger = clamp(p.hunger - 28);
    log(w, p.name + " ate a ration.");
    return true;
  }
  if (b.id === "clinic" && w.stock.medicine && p.health < 95) {
    w.stock.medicine--;
    p.health = clamp(p.health + 35);
    log(w, "Injury dressed.");
    return true;
  }
  if (b.id === "tower" && w.flags.tower) {
    log(
      w,
      w.day >= 5
        ? "Ren: Follow the relay east. The school is still standing."
        : "A broken voice repeats ‘…pass… east…’.",
    );
    return true;
  }
  if (clues[b.id]) return start(p, b, b.id, "Inspect", 1.3);
  if (b.kind === "house") {
    p.hidden = !p.hidden;
    log(w, p.hidden ? "Taking cover. Move to leave." : "Left cover.");
    return true;
  }
  return start(p, b, b.id, "Inspect", 1.3);
}
export function treat(p: Person, patient: Person) {
  start(
    p,
    patient,
    "heal:" + patient.name,
    "Treat",
    1.4 + (100 - patient.health) / 23,
  );
}
function plan(w: World, p: Person) {
  const priority = p.priority,
    auto = p.task === "Auto";
  const t = auto
    ? (
        {
          Marcus: "Repair",
          Elena: "Treat",
          Victor: "Chop",
          Sofia: "Explore",
          Noah: "Haul",
        } as Record<string, Task>
      )[p.name]
    : p.task;
  const go = (id: string, a: string, d: number) => {
    const b = landmark(id);
    if (id === "fire" || id === "bunks") {
      const i = w.crew.indexOf(p);
      return start(
        p,
        {
          x: b.x + [-1, 1, -1, 1, 0][i],
          y: b.y + (id === "bunks" ? 1 : [0, 0, 1, 1, 1][i]),
        },
        id,
        a,
        d,
        0,
      );
    }
    return start(p, b, id, a, d);
  };
  const patient = w.crew
    .filter((c) => c.health > 0 && c.health < 90)
    .sort((a, b) => a.health - b.health)[0];
  if (
    t === "Treat" &&
    patient &&
    patient.health < 55 &&
    w.stock.medicine &&
    p.warmth > 22
  ) {
    treat(p, patient);
    return;
  }
  if (p.cargo) {
    go("storage", "Deliver", 0.75);
    return;
  }
  if (
    p.fatigue >= (priority ? 94 : 80) ||
    t === "Rest" ||
    (night(w) && t !== "Watch" && !priority)
  ) {
    go("bunks", "Sleep", 22);
    return;
  }
  if (t === "Watch") {
    go("watch", "Watch", 22);
    return;
  }
  if (
    t === "Warm up" ||
    p.warmth < 35 ||
    (!priority && w.minute >= 740 && w.minute < 960 && t !== "Guard")
  ) {
    go("fire", "Warm up", 10);
    return;
  }
  if (t === "Treat" && patient && w.stock.medicine) {
    treat(p, patient);
    return;
  }
  if (
    !priority &&
    weather(w) === "Blizzard" &&
    ["Explore", "Chop", "Haul", "Forage"].includes(t)
  ) {
    go("fire", "Warm up", 6);
    return;
  }
  const available = (id: string) =>
    !w.crew.some(
      (c) =>
        c !== p && c.health && (c.target === id || c.target === "tool:" + id),
    );
  if (t === "Repair") {
    const id = (auto ? builds.slice(0, 3) : builds).find(
      (id) => !w.flags[id] && w.stock.wood >= woodCost[id] && available(id),
    );
    if (id) {
      useItem(w, p, landmark(id));
      return;
    }
  }
  const closest = (items: Item[]) =>
    items.sort((a, b) => dist(a, p) - dist(b, p))[0];
  const loot = closest(
    w.items.filter(
      (b) =>
        !b.gone &&
        available(b.id) &&
        known(w).has(index(b)) &&
        (t !== "Forage" || b.load?.kind === "food"),
    ),
  );
  if ((t === "Haul" || t === "Forage") && loot) {
    useItem(w, p, loot);
    return;
  }
  if (t === "Forage" || (auto && t === "Chop" && w.stock.food < 24)) {
    useItem(w, p, landmark("pier"));
    return;
  }
  if (
    (t === "Chop" &&
      (!auto || w.stock.wood < 26 || (w.day === 1 && p.rank < 2))) ||
    (t === "Haul" && auto && w.stock.wood < 18)
  ) {
    const b = closest(
      forest.filter((b) => !w.flags["cut" + b.id] && available(b.id)),
    );
    if (b) {
      useItem(w, p, b);
      return;
    }
  }
  if (t === "Explore") {
    const id = ["camp", "tracks", "relay", "logbook", "north"]
      .slice(0, auto ? (w.day < 3 ? 1 : w.day < 5 ? 3 : 5) : 5)
      .find((id) => !w.flags[id] && available(id));
    if (id) {
      go(id, "Inspect", 2);
      return;
    }
    if (loot) {
      useItem(w, p, loot);
      return;
    }
  }
  if (t === "Guard") {
    go("gate", "Guard", 12);
    return;
  }
  if (t === "Haul" && auto) {
    const job = w.crew.find((c) => c.action === "Repair" && c.health);
    if (job) {
      go(job.target, "Assist", 3);
      return;
    }
  }
  go("fire", "Warm up", 5);
}
function finish(w: World, p: Person, fx: Effects) {
  const b = lookup(w, p.target);
  const job = p.action;
  if (job === "Get tools") {
    if (!near(p, landmark("workshop"))) {
      clear(p);
      return;
    }
    p.tools = true;
    const dest = lookup(w, p.target.slice(5));
    clear(p);
    if (dest && !w.flags[dest.id]) useItem(w, p, dest);
    return;
  }
  if (
    p.fatigue > 85 &&
    ["Repair", "Chop", "Fish"].includes(job) &&
    rng(w) < 0.28
  ) {
    log(w, p.name + " slipped from exhaustion. Work interrupted.");
    p.health = Math.max(1, p.health - 4);
    clear(p);
    return;
  }
  if (job === "Deliver" && p.cargo) {
    if (w.flags.storage && p.name === "Noah") p.cargo.qty++;
    add(w, p.cargo.kind, p.cargo.qty);
    log(w, p.name + " delivered " + p.cargo.qty + " " + p.cargo.kind + ".");
    p.cargo = undefined;
    fx.sound("pickup");
  } else if (job === "Treat") {
    const c = w.crew.find((c) => "heal:" + c.name === p.target);
    if (c && c.health && near(p, c) && w.stock.medicine && c.health < 100) {
      w.stock.medicine--;
      c.health = clamp(
        c.health + (p.name === "Elena" ? 45 : 22) + (w.flags.clinic ? 10 : 0),
      );
      log(w, p.name + " treated " + c.name + ".");
      fx.sound("pickup");
    }
  } else if (b) {
    if (job === "Chop") {
      w.flags["cut" + b.id] = true;
      w.items.push({
        x: p.x,
        y: p.y,
        id: "logs" + w.items.length,
        kind: "logs",
        label: "Split timber",
        load: { kind: "wood", qty: p.name === "Victor" ? 7 : 4 },
      });
      log(w, p.name + " felled a pine. Timber ready for pickup.");
    } else if (
      job === "Repair" &&
      !w.flags[b.id] &&
      w.stock.wood >= woodCost[b.id]
    ) {
      w.stock.wood -= woodCost[b.id];
      w.flags[b.id] = true;
      p.tools = false;
      log(w, b.label + " restored by " + p.name + ".");
      fx.sound("pickup");
    } else if (job === "Collect" && b.load && !b.gone) {
      b.gone = true;
      p.cargo = b.load;
      fx.sound("pickup");
    } else if (job === "Fish") {
      p.cargo = { kind: "food", qty: p.name === "Victor" ? 8 : 5 };
    } else if (job === "Inspect" && clues[b.id]) {
      w.flags[b.id] = true;
      log(w, clues[b.id]);
      fx.sound("message");
    }
  }
  if (["Chop", "Treat", "Deliver", "Inspect", "Fish", "Repair"].includes(job))
    p.rank = Math.min(10, p.rank + 1);
  clear(p);
  p.think = 0.3;
  if (p.cargo) start(p, landmark("storage"), "storage", "Deliver", 0.75);
}
export function worker(w: World, p: Person, dt: number, fx: Effects) {
  p.think -= dt;
  p.cool = Math.max(0, p.cool - dt);
  p.moving = false;
  if (p.hidden) return;
  const manual = p.task === "Idle";
  if (
    !manual &&
    p.action !== "Sleep" &&
    w.beasts.some(
      (b) =>
        dist(p, b) <
        (p.action === "Guard" || p.action === "Watch" ? 4.65 : 1.28),
    )
  ) {
    if (p.health < 40) {
      if (p.action !== "Hide") start(p, landmark("cabin"), "cabin", "Hide", 6);
    } else if (p.cool <= 0) strike(w, p, fx);
  }
  if (
    !manual &&
    !p.priority &&
    p.action !== "Deliver" &&
    ["Inspect", "Chop", "Fish", "Collect"].includes(p.action) &&
    (night(w) || p.warmth < 26 || weather(w) === "Blizzard")
  )
    clear(p);
  if (!p.target && !manual && p.think <= 0) plan(w, p);
  if (!p.target) return;
  if (p.action === "Treat") {
    const c = w.crew.find((c) => "heal:" + c.name === p.target)!;
    if (!c.health || c.health >= 100) {
      clear(p);
      return;
    }
    if (!near(p, c) && p.think <= 0) {
      p.path = route(p, c);
      p.think = 0.5;
    }
    if (near(p, c)) p.path = [];
  }
  if (p.path.length) {
    follow(
      p,
      dt *
        (p.name === "Sofia" ? 3.45 : 2.85) *
        (1 - p.fatigue * 0.004) *
        (p.cargo && p.name !== "Noah" ? 0.7 : 1),
    );
    return;
  }
  if (p.action === "Walk") {
    clear(p);
    return;
  }
  const b = lookup(w, p.target);
  if (!b && !p.target.includes(":")) {
    clear(p);
    return;
  }
  if (b && !near(p, b)) {
    clear(p);
    return;
  }
  if (p.action === "Hide") {
    if (w.beasts.some((b) => dist(p, b) < 6)) return;
    clear(p);
    return;
  }
  if (p.action === "Assist") {
    const partner = w.crew.find(
      (c) => c.action === "Repair" && c.target === p.target && near(p, c),
    );
    if (partner) partner.progress += dt * 0.65;
  }
  const old = p.progress;
  p.progress +=
    dt *
    (1 + p.rank * 0.025) *
    (1 - p.fatigue * 0.004) *
    (p.morale < 25 ? 0.7 : 1) *
    (w.flags.workshop && p.action === "Repair" ? 1.25 : 1);
  if (Math.floor(old * 2) !== Math.floor(p.progress * 2)) {
    if (p.action === "Chop") fx.sound("axe");
    if (p.action === "Repair") fx.sound("repair");
  }
  if (p.progress >= p.duration) finish(w, p, fx);
}
