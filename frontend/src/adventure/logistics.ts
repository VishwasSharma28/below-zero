import { rollHunt } from "./wildlife";
import { updateWeather } from "./weather";
import {
  type World,
  type Person,
  type Item,
  type Effects,
  dist,
  log,
  rng,
} from "./types";
import { base, passable, near, landmark } from "./geography";
import { route } from "./navigation";
import { add } from "./resources";
import { allowed, seconds, quarters } from "./jobs";

export function checkpoints(w: World) {
  const points: Item[] = [
    { x: 32, y: 34, id: "base-depot", kind: "depot", label: "Base checkpoint" },
  ];
  for (const [cx, cy] of [
    [14, 26],
    [31, 12],
    [51, 32],
    [52, 12],
    [18, 43],
    [41, 43],
  ]) {
    for (let i = 0; i < 60; i++) {
      const x = cx + Math.floor(rng(w) * 9) - 4,
        y = cy + Math.floor(rng(w) * 9) - 4;
      if (
        !passable(x, y, w) ||
        base.some((b) => dist(b, { x, y }) < 1.5) ||
        !route(points[0], { x, y }, 1.4, w).length
      )
        continue;
      points.push({
        x,
        y,
        id: "depot" + points.length,
        kind: "depot",
        label: "Supply checkpoint",
      });
      break;
    }
  }
  return points;
}
export function deliver(w: World, p: Person) {
  if (!p.cargo) return false;
  // Choose by actual walking distance so fences and cliffs count.
  let best: Person["path"] | undefined;
  let target = "";
  for (const point of w.checkpoints) {
    const path = near(p, point) ? [] : route(p, point, 1.4, w);
    if (
      (path.length || near(p, point)) &&
      (!best || best.length > path.length)
    ) {
      best = path;
      target = point.id;
    }
  }
  if (!best) {
    log(w, "No open route. Cargo retained.");
    return false;
  }
  p.visit = undefined;
  p.task = p.action = "Deliver";
  p.target = target;
  p.path = best;
  p.progress = p.duration = p.rest = 0;
  p.hidden = false;
  return true;
}
export function unload(w: World, p: Person, fx: Effects) {
  if (!p.cargo || !w.checkpoints.some((b) => near(b, p))) return false;
  const { kind, qty } = p.cargo,
    amount = qty + (w.flags.storage ? 2 : 0);
  add(w, kind, amount);
  p.cargo = undefined;
  log(w, p.name + " delivered " + amount + " " + kind + " at checkpoint.");
  fx.sound("pickup", p);
  return true;
}
export function hydrate(w: World) {
  if (!w.buildVersion) {
    w.buildVersion = 2;
    w.checkpoints = checkpoints(w);
    w.defenses = [];
    if (w.flags.turret)
      w.defenses.push({
        kind: "turret",
        id: "oldturret",
        label: "Turret",
        x: 36,
        y: 37,
      });
    Object.assign(w.stock, { water: 0, diamonds: 0, emeralds: 0 });
    w.flags.cabin = true;
    w.crew.forEach((p, i) => {
      p.id = ["Marcus", "Elena", "Victor", "Sofia", "Noah"][i];
      p.role = ["Engineer", "Doctor", "Hunter Gatherer", "Scout", "Builder"][i];
      if (!p.health) return;
      if (p.cargo) {
        deliver(w, p);
        return;
      }
      if (p.task === "Campfire") p.task = "Light fire";
      if (p.task === "Haul") p.task = "Pick up";
      if (p.task === "Turret") p.site = { x: 36, y: 37 };
      if (p.task !== "Idle" && allowed(p, p.task) && p.duration > 0) {
        const fraction = p.progress / p.duration;
        p.duration = seconds(p.task);
        p.progress = fraction * p.duration;
      }
      if (!allowed(p, p.task)) {
        log(w, p.name + " · previous assignment ended after the role change.");
        p.task = p.action = "Idle";
        p.target = "";
        p.path = [];
        p.moving = false;
        p.rest = 0;
        p.duration = p.progress = 0;
      }
    });
  }
  if (w.buildVersion < 3) {
    w.buildVersion = 3;
    for (const p of w.crew) {
      if (p.id === "Victor") p.role = "Hunter Gatherer";
      if (p.id === "Sofia") p.role = "Scout";
      if (p.task === "Sleep" && p.target === "bunks") p.task = quarters;
      if (p.health && !allowed(p, p.task)) {
        p.task = p.action = "Idle";
        p.path = [];
        p.target = "";
        p.duration = p.progress = p.rest = 0;
        p.moving = false;
        log(w, p.name + " needs a new assignment after the role change.");
      }
    }
    if (!w.hunt) rollHunt(w);
    updateWeather(w);
  }
  w.stock.kits ??= 0;
  for (const p of w.crew) {
    if (p.visit?.phase === "inside") p.y = landmark(p.visit.building).y;
    if (p.task === quarters && !p.visit && p.health) {
      const room = landmark("bunks");
      const door = { x: room.x, y: room.y + 1 };
      p.path = route(p, door, 0, w);
      p.visit = {
        building: "bunks",
        phase: "approach",
        elapsed: 0,
        destination: door,
        fetch: false,
      };
    }
    if (p.task === "Surgery" && !p.visit) {
      p.action = p.task = "Idle";
      p.path = [];
      p.target = "";
      p.duration = p.progress = 0;
      log(w, "Select a patient to resume surgery.");
    }
  }
  return w;
}
