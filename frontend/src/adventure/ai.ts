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
import { add } from "./resources";
import { clues } from "./story";
import { deliver, unload } from "./logistics";
import { jobs, blocked, sites, seconds, quarters } from "./jobs";

export function clear(p: Person) {
  p.visit = undefined;
  p.target = "";
  p.site = undefined;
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
    clear(p);
    return true;
  }
  if (name === "Deliver") return deliver(w, p);
  if (name === "Self care")
    item = { ...p, id: p.id, label: p.name, kind: "patient" };
  if (["Turret", "Trap"].includes(name) && !item)
    return fail("Choose a location");
  const j = jobs[name];
  let dest: Point | undefined = item ?? (j.site ? landmark(j.site) : undefined),
    id = item?.id ?? j.site;
  if (kit[name] || name === "Service") {
    const who = w.crew[p.recipient ?? 0];
    if (!who?.health || (name !== "Service" && who[kit[name]]))
      return fail("Choose a living recipient without this item");
    p.recipient = w.crew.indexOf(who);
  }
  if (name === "Recover") {
    const lost = w.crew.find((c) => !c.health && c.cargo)!;
    dest = lost;
    id = lost.id;
  }
  if (name === "Treat") {
    const target = w.crew
      .filter((c) => c.health && c.health < 100 && (!item || c.id === item.id))
      .sort((a, b) => a.health - b.health)[0];
    if (!target) return fail("No injuries");
    dest = target;
    id = target.id;
  }
  if (name === "Sleep") {
    clear(p);
    p.task = p.action = "Sleep";
    p.duration = seconds(name);
    p.target = "ground";
    log(w, p.name + " · sleeping here");
    return true;
  }
  if (name === quarters)
    dest = {
      x: 24 + w.crew.indexOf(p),
      y: [0, 4].includes(w.crew.indexOf(p)) ? 37 : 38,
    };
  if (name === "Hunt") {
    const prey = w.hunt;
    if (!prey || prey.gone) return fail("No fresh tracks today");
    dest = prey;
    id = prey.id;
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
    name === "Pick up" ||
    name === "Logs" ||
    name === "Forage" ||
    name === "Supplies"
  ) {
    const found =
      item ??
      closest(
        p,
        [...w.items, ...(w.hunt?.load ? [w.hunt] : [])].filter(
          (t) =>
            !t.gone &&
            t.load &&
            (name === "Pick up" ||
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
  const fetch = j.build && !!(j.cost.parts || j.cost.wood);
  const building = fetch
    ? j.cost.parts
      ? "workshop"
      : "cabin"
    : j.site === "cabin" || (!j.build && j.site === "workshop")
      ? j.site
      : undefined;
  const door = building ? landmark(building) : undefined;
  const destination = fetch ? { x: dest.x, y: dest.y } : { x: p.x, y: p.y };
  const action =
    name === quarters
      ? "Sleep"
      : j.build
        ? "Repair"
        : name === "Explore"
          ? "Inspect"
          : name;
  const workTime = name === "Hunt" && w.hunt?.load ? 1.5 : seconds(name);
  if (
    !start(
      w,
      p,
      door ? { x: door.x, y: door.y + 1 } : dest,
      id,
      building ? "Collect" : action,
      workTime,
      door || name === quarters || name === "Warm up" ? 0 : 1.4,
    )
  )
    return fail("Route blocked");
  if (building)
    p.visit = { building, phase: "approach", elapsed: 0, destination, fetch };
  if (name === "Trap" || name === "Turret") p.site = { x: dest.x, y: dest.y };
  p.task = name;
  log(w, p.name + " → " + name + " · " + workTime + "s");
  return true;
}
export function useItem(w: World, p: Person, b: Item) {
  if (b.load) {
    assign(
      w,
      p,
      b.load.kind === "wood" && !w.flags["logs" + w.day] ? "Logs" : "Pick up",
      b,
    );
    return;
  }
  if (b.kind === "depot") {
    log(w, "Checkpoint · harvested loads transfer here.");
    return;
  }
  if (b.id === "fire") {
    assign(w, p, w.heat ? "Warm up" : "Light fire");
    return;
  }
  if (b.id === "pier") {
    assign(w, p, p.id === "Victor" && w.flags.rod ? "Fish" : "Water");
    return;
  }
  const name = sites.has(b.id)
    ? w.flags[b.id]
      ? (
          {
            fire: "Warm up",
            bunks: quarters,
            clinic: "Surgery",
            watch: "Watch",
          } as Record<string, string>
        )[b.id]
      : b.id === "generator" && w.flags.broken
        ? "Repair"
        : Object.keys(jobs).find((k) => jobs[k].site === b.id && jobs[k].build)
    : clues[b.id]
      ? "Explore"
      : (
          {
            pine: "Chop",
            tree: "Chop",
            pier: "Fish",
            goat: "Hunt",
            ore: "Mine",
          } as Record<string, string>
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
    p.fatigue = clamp(p.fatigue - dt * 1.2);
    return;
  }
  const name = p.task;
  if (name === "Treat") {
    const patient = w.crew.find((c) => c.id === p.target)!;
    if (!patient?.health) return stop("Patient lost");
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
  // The front step stays navigable. The renderer moves the sprite through
  // the doorway while the job is inside, without opening up solid walls.
  const v = p.visit;
  if (v) {
    v.elapsed += dt;
    if (v.phase === "approach") {
      v.phase = "enter";
      v.elapsed = 0;
      p.face = 3;
      return;
    }
    if (v.phase === "enter") {
      if (v.elapsed < 0.45) return;
      v.phase = "inside";
      v.elapsed = 0;
    }
    if (v.phase === "inside" && v.fetch) {
      if (v.elapsed < 1.5) return;
      fx.sound("pickup", p);
      v.phase = "exit";
      v.elapsed = 0;
    }
    if (v.phase === "exit") {
      if (v.elapsed < 0.45) return;
      v.phase = "return";
      p.face = 0;
      const end = {
        x: Math.round(v.destination.x),
        y: Math.round(v.destination.y),
      };
      p.path = route(p, end, v.fetch ? 1.4 : 0, w);
      if (!v.fetch && p.path.length && dist(v.destination, end) > 0.001)
        p.path.push(v.destination);
      if (!p.path.length && dist(p, end) > 1.5)
        return stop("Return route blocked");
      p.action = "Return";
      return;
    }
    if (v.phase === "return") {
      p.visit = undefined;
      if (!v.fetch) return stop(name + " complete");
      p.action = "Repair";
    }
  }
  if (name === "Deliver") {
    if (unload(w, p, fx)) clear(p);
    else if (!deliver(w, p)) clear(p);
    return;
  }
  const j = jobs[name];
  if (!j) return clear(p);
  if (
    p.duration > 3 &&
    p.action !== "Sleep" &&
    name !== "Warm up" &&
    p.fatigue > 72 &&
    !p.tookBreak
  ) {
    p.rest = 5;
    p.tookBreak = true;
    log(w, p.name + " taking a 5s break");
    return;
  }
  const before = p.progress;
  const work = !["Sleep", quarters, "Watch", "Warm up"].includes(name);
  p.progress += dt * (work && w.coordinated ? 1.35 : 1);
  if (
    work &&
    (!before || Math.floor(before / 1.6) !== Math.floor(p.progress / 1.6))
  ) {
    const beat = Math.floor(p.progress / 1.6);
    if (name === "Chop") fx.sound(beat % 3 === 2 ? "crack" : "axe", p);
    else if (name === "Treat" || name === "Self care") fx.sound("bandage", p);
    else if (name === "Surgery" || name === "Medical kit") {
      if (beat % 3 === 0) fx.sound("surgery", p);
    } else if (
      jobs[name].site === "workshop" ||
      name === "Repair" ||
      name === "Mine"
    ) {
      fx.sound(beat % 2 ? "forge" : "repair", p);
      p.spark = 0.25;
    } else if (j.build || name === "Trap")
      fx.sound(beat % 3 === 2 ? "saw" : "repair", p);
    else if (name === "Fish" || name === "Water")
      fx.sound(name === "Fish" ? "fish" : "water", p);
  }
  if (p.progress < p.duration) return;
  const reason = blocked(w, p, name);
  if (reason) return stop(reason + " · work stopped");
  const recipient = w.crew[p.recipient ?? 0];
  if (kit[name] && (!recipient.health || recipient[kit[name]]))
    return stop("Equipment target unavailable");
  const patients = w.crew.filter(
    (c) =>
      c.health &&
      c.health < 100 &&
      (name === "Treat" ? c.id === p.target : dist(c, landmark("clinic")) < 4),
  );
  if (["Treat", "Surgery"].includes(name) && !patients.length)
    return stop("No injured patients here");
  for (const [key, n] of Object.entries(j.cost)) w.stock[key as Supply] -= n;
  const harvest = (kind: Supply, qty: number) => {
    p.cargo = { kind, qty };
    fx.sound("complete", p);
    log(
      w,
      p.name + " harvested " + qty + " " + kind + " · heading to checkpoint",
    );
    if (!deliver(w, p)) clear(p);
  };
  if (name === "Turret" || name === "Trap") {
    w.defenses.push({
      ...p.site!,
      kind: name.toLowerCase(),
      id: "def" + w.defenses.length,
      label: name,
      hp: 0,
    });
    w.flags[name.toLowerCase()] = true;
  } else if (j.build) {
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
      case "Recover": {
        const lost = w.crew.find((c) => c.id === p.target)!;
        const load = lost.cargo!;
        lost.cargo = undefined;
        return harvest(load.kind, load.qty);
      }
      case "Self care":
        p.health = clamp(p.health + 35);
        break;
      case "Medical kit":
        add(w, "medicine", 3);
        break;
      case "Light fire":
        w.flags.fire = w.heat = true;
        fx.sound("ignite", p);
        break;
      case "Rod":
        w.flags.rod = true;
        break;
      case "Service":
        recipient.wear = 0;
        break;
      case "Coordinate":
        w.coordinated = 240;
        break;
      case "Water":
        add(w, "water", 18);
        break;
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
        fx.sound("fall", p);
        w.flags["cut" + p.target] = true;
        return harvest("wood", 18);
      case "Hunt": {
        const prey = w.hunt;
        if (!prey || prey.id !== p.target || prey.gone)
          return stop("Trail ended");
        w.flags["hunt" + w.day] = prey.gone = true;
        if (prey.load) {
          add(w, "food", prey.load.qty);
          fx.sound("pickup", p);
          return stop("Recovered " + prey.load.qty + " food");
        }
        return harvest("food", 22);
      }
      case "Fish":
        return harvest("food", 16);
      case "Mine":
        return harvest("iron", 9);
      case "Pick up":
      case "Logs":

      case "Forage":
      case "Supplies": {
        const b = w.hunt?.id === p.target ? w.hunt : lookup(w, p.target);
        if (!b?.load || b.gone) return stop("Already taken");
        b.gone = true;
        if (b === w.hunt) w.flags["hunt" + w.day] = true;
        if (name === "Logs") w.flags["logs" + w.day] = true;
        if (b.id.startsWith("boost")) {
          w.boost = 180;
          log(w, "Double damage · 180 min");
        }
        const amount = name === "Logs" ? Math.max(9, b.load.qty) : b.load.qty;
        add(w, b.load.kind, amount);
        fx.sound("pickup", p);
        return stop("Collected " + amount + " " + b.load.kind);
      }
    }
  if (v?.phase === "inside") {
    v.phase = "exit";
    v.elapsed = 0;
    p.action = "Collect";
    fx.sound("pickup", p);
    return;
  }
  fx.sound(
    j.build || name === "Trap"
      ? "place"
      : name === "Explore"
        ? "discover"
        : "complete",
    p,
  );
  stop(name + " complete");
}
