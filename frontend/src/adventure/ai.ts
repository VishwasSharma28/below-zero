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
import { fireWeapon, weapon, firingLane } from "./wildlife";
import {
  jobs,
  blocked,
  sites,
  seconds,
  quarters,
  cost,
  duration,
  placements,
  allowed,
  recipientIndex,
} from "./jobs";

export function clear(p: Person) {
  if (p.visit?.phase === "inside") p.y = landmark(p.visit.building).y + 1;
  p.admitted = undefined;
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
  const origin =
    p.visit?.phase === "inside"
      ? { x: p.x, y: landmark(p.visit.building).y + 1 }
      : p;
  const path = route(origin, target, range, w);
  if (!path.length && dist(origin, target) > range + 0.15) return false;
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
  if (name === "Deliver") {
    clear(p);
    return deliver(w, p);
  }
  if (name === "Self care")
    item = { ...p, id: p.id, label: p.name, kind: "patient" };
  if (placements.includes(name) && !item) return fail("Choose a location");
  const j = jobs[name];
  let dest: Point | undefined = item ?? (j.site ? landmark(j.site) : undefined),
    id = item?.id ?? j.site;
  if (kit[name] || name === "Service") {
    const who = w.crew[recipientIndex(w, p)];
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
  if (name === quarters) dest = landmark("bunks");
  if (name === "Surgery" || name === "Medical kit") dest = landmark("clinic");
  if (
    name === "Chop" &&
    item &&
    (!forest.some((t) => t.id === item!.id) || w.flags["cut" + item.id])
  )
    return fail("Already felled");
  if (name === "Hunt") {
    const prey = w.hunt;
    if (!prey || prey.gone) return fail("No fresh tracks today");
    dest = prey;
    id = prey.id;
  }
  if (name === "Warm up") dest = { x: 30 + w.crew.indexOf(p), y: 33 };
  if (name === "Explore" && item && w.flags[item.id])
    return fail("Already discovered");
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
  const building =
    name === quarters
      ? "bunks"
      : name === "Surgery" || name === "Medical kit"
        ? "clinic"
        : fetch
          ? j.cost.parts
            ? "workshop"
            : "cabin"
          : j.site === "cabin" || (!j.build && j.site === "workshop")
            ? j.site
            : undefined;
  const door = building ? landmark(building) : undefined;
  const destination = fetch
    ? { x: dest.x, y: dest.y }
    : { x: p.x, y: p.y + (p.visit?.phase === "inside" ? 1 : 0) };
  const action =
    name === quarters
      ? "Sleep"
      : j.build
        ? "Repair"
        : name === "Explore"
          ? "Inspect"
          : name;
  const workTime = duration(w, p, name);
  const patient =
    name === "Surgery"
      ? w.crew
          .filter(
            (c) =>
              c !== p &&
              c.health &&
              c.health < 100 &&
              (!p.patient || c.id === p.patient),
          )
          .sort((a, b) => a.health - b.health)[0]
      : undefined;

  const live = name === "Hunt" && !w.hunt?.load;
  if (
    placements.includes(name) &&
    w.defenses.some((b) => !b.gone && dist(b, dest!) < 1)
  )
    return fail("Site occupied");
  if (
    !start(
      w,
      p,
      door ? { x: door.x, y: door.y + 1 } : dest,
      id,
      building && building !== "bunks" && building !== "clinic"
        ? "Collect"
        : action,
      workTime,
      door || name === "Warm up"
        ? 0
        : live
          ? 4.5
          : name === "Chop"
            ? 1.42
            : 1.4,
    )
  )
    return fail("Route blocked");
  if (building)
    p.visit = { building, phase: "approach", elapsed: 0, destination, fetch };
  if (patient) {
    const step = { x: landmark("clinic").x, y: landmark("clinic").y + 1 };
    if (!start(w, patient, step, "clinic", "Patient", 0, 0)) {
      clear(p);
      return fail("Patient cannot reach Clinic");
    }
    patient.task = "Patient";
    patient.visit = {
      building: "clinic",
      phase: "approach",
      elapsed: 0,
      destination: step,
      fetch: false,
    };
    p.admitted = patient.id;
    log(w, patient.name + " admitted for surgery");
  }
  if (placements.includes(name)) p.site = { x: dest.x, y: dest.y };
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
    assign(w, p, allowed(p, "Fish", w) && w.flags.rod ? "Fish" : "Water");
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
  const patient =
    name === "Surgery" ? w.crew.find((c) => c.id === p.admitted) : undefined;
  const leave = (msg: string) => {
    log(w, p.name + " · " + msg);
    if (p.visit?.phase !== "inside") return clear(p);
    p.y = landmark(p.visit.building).y + 1;
    p.visit.phase = "exit";
    p.visit.elapsed = 0;
    p.action = "Exit";
  };
  if (p.visit?.phase !== "exit") {
    if (
      name === "Patient" &&
      !w.crew.some(
        (c) =>
          c.health &&
          c.task === "Surgery" &&
          c.admitted === p.id &&
          c.visit?.phase !== "exit",
      )
    )
      return leave("Leaving Clinic");
    if (
      name === "Surgery" &&
      (!patient?.health ||
        patient.task !== "Patient" ||
        !w.flags.clinic ||
        !p.visit)
    )
      return leave("Surgery cancelled");
    if (name === quarters && (!w.flags.bunks || !p.visit))
      return leave("Beds unavailable");
  }
  if (name === "Recover" && !w.crew.find((c) => c.id === p.target)?.cargo)
    return stop("Load already recovered");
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
  // Navigate to the front step, then cross the threshold without opening solid walls.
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
      const room = landmark(v.building);
      if (dist(p, { x: room.x, y: room.y + 1 }) > 0.1)
        return stop("Door blocked");
      p.y = room.y;
      v.phase = "inside";
      v.elapsed = 0;
    }
    if (v.phase === "inside") {
      if (name === "Patient") return;
      if (name === "Surgery" && patient?.visit?.phase !== "inside") return;
    }
    if (v.phase === "inside" && v.fetch) {
      if (v.elapsed < 1.5) return;
      fx.sound("pickup", p);
      p.y = landmark(v.building).y + 1;
      v.phase = "exit";
      v.elapsed = 0;
    }
    if (v.phase === "exit") {
      if (v.elapsed < 0.45) return;
      if (v.building === "clinic" || v.building === "bunks") return clear(p);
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
  if (name === "Hunt" && w.hunt && !w.hunt.load) {
    if (!weapon(w, p)) return stop("No ammunition for the hunt");
    if (w.hunt.flight || p.cool > 0) return;
    const quarry = w.hunt;
    if (!firingLane(w, p, quarry)) {
      const path = route(p, quarry, 0, w);
      const aim = path.findIndex((q) => firingLane(w, q, quarry));
      p.path = aim < 0 ? path : path.slice(0, aim + 1);
      if (!p.path.length) return stop("Lost the trail");
      return;
    }
    p.face = w.hunt.x < p.x ? 1 : 2;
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
  if (reason)
    return v?.phase === "inside"
      ? leave(reason)
      : stop(reason + " · work stopped");
  if (
    placements.includes(name) &&
    w.defenses.some((d) => !d.gone && dist(d, p.site!) < 1)
  )
    return stop("Site occupied");
  const recipient = w.crew[p.recipient ?? 0];
  if (
    (kit[name] && (!recipient.health || recipient[kit[name]])) ||
    (name === "Service" && !recipient.health)
  )
    return stop("Equipment target unavailable");
  const patients = w.crew.filter(
    (c) =>
      c.health &&
      c.health < 100 &&
      (name === "Treat"
        ? c.id === p.target
        : c === patient && c.visit?.phase === "inside"),
  );
  if (["Treat", "Surgery"].includes(name) && !patients.length)
    return stop("No injured patients here");
  for (const [key, n] of Object.entries(cost(w, name)))
    w.stock[key as Supply] -= n;
  const harvest = (kind: Supply, qty: number) => {
    p.cargo = { kind, qty };
    fx.sound("complete", p);
    log(
      w,
      p.name + " harvested " + qty + " " + kind + " · heading to checkpoint",
    );
    if (!deliver(w, p)) clear(p);
  };
  if (placements.includes(name)) {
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
        add(w, "kits", 1);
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
      case "Chop": {
        const tree = lookup(w, p.target);
        if (!tree) return stop("Already felled");
        fx.sound("fall", p);
        w.flags["cut" + tree.id] = true;
        const pile = {
          x: tree.x,
          y: tree.y,
          id: "logs-" + tree.id,
          kind: "branch",
          label: "Felled pine",
          load: { kind: "wood" as const, qty: 18 },
        };
        w.items.push(pile);
        log(w, "Pine felled · collecting 18 wood");
        p.task = "Pick up";
        p.action = "Haul";
        p.target = pile.id;
        p.progress = 0;
        p.duration = 1.5;
        return;
      }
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
        fireWeapon(w, p, prey, fx);
        log(w, p.name + " hunted a goat · collecting meat");
        fx.sound("hit", prey);
        prey.gone = false;
        prey.load = { kind: "food", qty: 22 };
        prey.kind = "bones";
        prey.label = "Goat meat";
        p.task = "Pick up";
        p.action = "Haul";
        p.target = prey.id;
        p.duration = 1.5;
        p.progress = 0;
        p.path = route(p, prey, 1.4, w);
        return;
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
        if (!p.cargo && p.action === "Haul")
          return harvest(b.load.kind, b.load.qty);
        const amount = name === "Logs" ? Math.max(9, b.load.qty) : b.load.qty;
        add(w, b.load.kind, amount);
        fx.sound("pickup", p);
        return stop("Collected " + amount + " " + b.load.kind);
      }
    }
  if (v?.phase === "inside") {
    if (v.building === "bunks" || v.building === "clinic") {
      fx.sound("complete", p);
      if (patient)
        log(
          w,
          patient.name +
            " · " +
            Math.ceil(patient.health) +
            " HP after surgery",
        );
      return leave(name + " complete");
    }
    p.y = landmark(v.building).y + 1;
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
