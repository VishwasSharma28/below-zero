import {
  type World,
  type Person,
  type Item,
  type Point,
  type Effects,
  type Supply,
  dist,
  log,
  clamp,
} from "./types";
import { landmark, forest, lookup } from "./geography";
import { route, follow } from "./navigation";
import { add, drop } from "./resources";
import { clues } from "./story";
import { jobs, blocked, sites } from "./jobs";

export function clear(p: Person) {
  p.target = "";
  p.task = p.action = "Idle";
  p.path = [];
  p.moving = p.hidden = false;
  p.rest = p.progress = p.duration = 0;
  p.tookBreak = false;
}
export function start(
  w: World,
  p: Person,
  target: Point,
  id: string,
  action: string,
  time: number,
  range = 1.4,
) {
  const path = route(p, target, range, w);
  if (!path.length && dist(p, target) > range + 0.15) return false;
  clear(p);
  p.path = path;
  p.target = id;
  p.action = action;
  p.duration = time;
  return true;
}
const closest = <T extends Point>(p: Person, list: T[]) =>
  list.sort((a, b) => dist(p, a) - dist(p, b))[0];
const kit: Record<string, "armour" | "bow" | "gun"> = {
  Armour: "armour",
  Bow: "bow",
  Rifle: "gun",
};
export function assign(w: World, p: Person, name: string, item?: Item) {
  const fail = (msg: string) => {
    log(w, p.name + " · " + msg);
    return false;
  };
  const reason = blocked(w, p, name);
  if (reason) return fail(reason);
  if (name === "Idle") {
    drop(w, p);
    clear(p);
    return true;
  }
  const j = jobs[name];
  let dest: Point | undefined = item ?? (j.site ? landmark(j.site) : undefined),
    id = item?.id ?? j.site;
  if (kit[name]) {
    const who = w.crew[p.recipient ?? w.selected];
    if (!who?.health || who[kit[name]])
      return fail("Choose a living recipient without this item");
    p.recipient = w.crew.indexOf(who);
  }
  if (name === "Treat") {
    const target = w.crew
      .filter(
        (c) => c.health && c.health < 100 && (!item || c.name === item.id),
      )
      .sort((a, b) => a.health - b.health)[0];
    if (!target) return fail("No injuries");
    dest = target;
    id = target.name;
  }
  if (name === "Sleep") {
    if (!w.flags.bunks) {
      dest = { x: Math.round(p.x), y: Math.round(p.y) };
      id = "ground";
    } else
      dest = {
        x: 24 + w.crew.indexOf(p),
        y: [0, 4].includes(w.crew.indexOf(p)) ? 37 : 38,
      };
  }

  if (name === "Warm up") dest = { x: 30 + w.crew.indexOf(p), y: 33 };
  if (name === "Explore" && !item) {
    id = Object.keys(clues).find((k) => !w.flags[k]) ?? "";
    dest = landmark(id);
  }
  if (name === "Chop" && !item) {
    const tree = closest(
      p,
      forest.filter((t) => !w.flags["cut" + t.id]),
    );
    dest = tree;
    id = tree?.id;
  }
  if (
    name === "Logs" ||
    name === "Haul" ||
    name === "Forage" ||
    name === "Supplies"
  ) {
    const found =
      item ??
      closest(
        p,
        w.items.filter(
          (t) =>
            !t.gone &&
            t.load &&
            (name === "Haul" ||
              (name === "Logs"
                ? t.load.kind === "wood"
                : name === "Forage"
                  ? t.load.kind === "food"
                  : !["wood", "food"].includes(t.load.kind))),
        ),
      );
    dest = found;
    id = found?.id;
  }
  if (!dest || !id) return fail("No available target");
  if (
    !start(
      w,
      p,
      dest,
      id,
      j.build ? "Repair" : name === "Explore" ? "Inspect" : name,
      j.minutes / 8,
      name === "Sleep" || name === "Warm up" ? 0 : 1.4,
    )
  )
    return fail("Route blocked");
  drop(w, p);
  p.task = name;
  log(w, p.name + " → " + name + " · " + j.minutes + " min");
  return true;
}
export function useItem(w: World, p: Person, b: Item) {
  const name = sites.has(b.id)
    ? w.flags[b.id]
      ? (
          {
            fire: "Warm up",
            bunks: "Sleep",
            clinic: "Surgery",
            watch: "Watch",
          } as Record<string, string>
        )[b.id]
      : b.id === "generator" && w.flags.broken
        ? "Repair"
        : Object.keys(jobs).find((k) => jobs[k].site === b.id && jobs[k].build)
    : b.load
      ? p.name === "Noah"
        ? b.load.kind === "wood" && !w.flags["logs" + w.day]
          ? "Logs"
          : "Haul"
        : b.load.kind === "food"
          ? "Forage"
          : "Supplies"
      : clues[b.id]
        ? "Explore"
        : (
            { tree: "Chop", pier: "Fish", goat: "Hunt", ore: "Mine" } as Record<
              string,
              string
            >
          )[b.kind];
  if (name) assign(w, p, name, b);
  else log(w, b.label + " · open T for available work");
}
export function worker(w: World, p: Person, dt: number, fx: Effects) {
  p.moving = false;
  if (!p.target) return;
  const stop = (s: string) => {
    log(w, p.name + " · " + s);
    clear(p);
  };
  if (p.rest > 0) {
    p.rest = Math.max(0, p.rest - dt);
    p.fatigue = clamp(p.fatigue - dt * 2);
    return;
  }
  const name = p.task;
  if (name === "Treat") {
    const patient = w.crew.find((c) => c.name === p.target)!;
    if (!patient.health) return stop("Patient lost");
    if (dist(p, patient) > 1.6 && !p.path.length) {
      p.path = route(p, patient, 1.42, w);
      if (!p.path.length) return stop("Patient out of reach");
    }
  }
  if (p.path.length) {
    follow(p, dt * (p.cargo ? 2.5 : 3.25) * (1 - p.fatigue * 0.004), w);
    return;
  }
  if (p.action === "Walk") return clear(p);
  if (p.cargo) {
    const { kind, qty } = p.cargo;
    const amount = qty + (w.flags.storage ? 2 : 0);
    add(w, kind, amount);
    p.cargo = undefined;
    fx.sound("pickup");
    return stop("Delivered " + amount + " " + kind);
  }
  const j = jobs[name];
  if (!j) return clear(p);
  if (
    name !== "Sleep" &&
    name !== "Warm up" &&
    p.fatigue > 72 &&
    !p.tookBreak
  ) {
    p.rest = 5;
    p.tookBreak = true;
    log(w, p.name + " taking a 40 min break");
    return;
  }
  const before = p.progress;
  p.progress += dt;
  if (
    Math.floor(before) !== Math.floor(p.progress) &&
    (name === "Chop" || j.build)
  )
    fx.sound(name === "Chop" ? "axe" : "repair");
  if (p.progress < p.duration) return;
  const reason = blocked(w, p, name);
  if (reason) return stop(reason + " · work stopped");
  const recipient = w.crew[p.recipient ?? w.selected];
  if (kit[name] && (!recipient.health || recipient[kit[name]]))
    return stop("Equipment target unavailable");
  const patients = w.crew.filter(
    (c) =>
      c.health &&
      c.health < 100 &&
      (name === "Treat"
        ? c.name === p.target
        : dist(c, landmark("clinic")) < 4),
  );
  if (["Treat", "Surgery"].includes(name) && !patients.length)
    return stop("No injured patients here");
  for (const [key, n] of Object.entries(j.cost)) w.stock[key as Supply] -= n;
  const deliver = (kind: Supply, qty: number) => {
    if (
      !start(
        w,
        p,
        { x: 30 + w.crew.indexOf(p), y: 33 },
        "fire",
        "Deliver",
        0,
        0,
      )
    )
      return stop("Route blocked");
    p.cargo = { kind, qty };
    p.task = name;
    log(
      w,
      p.name + " · " + name + " complete, returning with " + qty + " " + kind,
    );
  };
  if (j.build) {
    w.flags[j.site] = true;
    if (name === "Campfire") w.heat = true;
    if (name === "Radio") {
      add(w, "fuel", 12);
      add(w, "food", 16);
      log(w, "Radio relief · 12 fuel and 16 food");
    }
  } else if (kit[name]) {
    recipient[kit[name]] = true;
    log(w, recipient.name + " equipped " + name);
  } else
    switch (name) {
      case "Repair":
        w.flags.broken = false;
        w.flags.generator = true;
        break;
      case "Parts":
        add(w, "parts", 2);
        break;
      case "Rounds":
        w.ammo += 16;
        break;
      case "Arrows":
        add(w, "arrows", 14);
        break;
      case "Treat":
      case "Surgery":
        patients.forEach(
          (c) => (c.health = clamp(c.health + (name === "Treat" ? 35 : 60))),
        );
        break;
      case "Explore":
        w.flags[p.target] = true;
        log(w, clues[p.target]);
        break;
      case "Chop":
        w.flags["cut" + p.target] = true;
        return deliver("wood", 18);
      case "Hunt":
        w.flags["hunt" + w.day] = true;
        return deliver("food", 22);
      case "Fish":
        return deliver("food", 16);
      case "Mine":
        return deliver("iron", 9);
      case "Logs":
      case "Haul":
      case "Forage":
      case "Supplies": {
        const b = lookup(w, p.target);
        if (!b?.load) return stop("Already taken");
        b.gone = true;
        if (name === "Logs") w.flags["logs" + w.day] = true;
        if (b.id.startsWith("boost")) {
          w.boost = 180;
          log(w, "Double damage · 180 min");
        }
        return deliver(
          b.load.kind,
          name === "Logs" ? Math.max(9, b.load.qty) : b.load.qty,
        );
      }
    }
  fx.sound("pickup");
  stop(name + " complete");
}
