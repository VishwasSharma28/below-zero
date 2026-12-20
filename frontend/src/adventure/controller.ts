import {
  actor,
  dist,
  log,
  type World,
  type Effects,
  type Point,
  type Item,
} from "./types";
import { base, lookup, near, passable } from "./geography";
import { guests } from "./npcs";
import { walk } from "./navigation";
import { assign, start, treat, useItem } from "./ai";
import { strike } from "./wildlife";
import { drop, woodCost } from "./resources";
export function select(w: World, i: number) {
  if (!w.crew[i]?.health || i === w.selected) return;
  const old = actor(w);
  if (old.health && old.task === "Idle" && !old.target && !old.hidden)
    old.task = "Auto";
  w.selected = i;
}
export function direct(w: World, keys: Set<string>, dt: number) {
  const p = actor(w);
  const x =
    Number(keys.has("d") || keys.has("arrowright")) -
    Number(keys.has("a") || keys.has("arrowleft"));
  const y =
    Number(keys.has("s") || keys.has("arrowdown")) -
    Number(keys.has("w") || keys.has("arrowup"));
  if (!x && !y) return false;
  assign(p, "Idle");
  const speed =
    (dt *
      (keys.has("shift") ? 5 : 3.7) *
      (1 - p.fatigue * 0.0035) *
      (p.cargo && p.name !== "Noah" ? 0.75 : 1)) /
    Math.hypot(x, y);
  if (keys.has("shift")) p.fatigue = Math.min(100, p.fatigue + dt * 1.1);
  walk(p, x * speed, y * speed);
  return true;
}
export function nearby(w: World, at: Point = actor(w), radius = 1.56) {
  const p = actor(w);
  return [
    ...guests(w),
    ...w.items,
    ...base.filter(
      (b) =>
        !b.load &&
        !["npc", "fence", "rock", "pine", "lamp"].includes(b.kind) &&
        !w.flags["cut" + b.id],
    ),
    ...w.crew
      .filter((c) => c !== p && c.health && c.health < 95)
      .map((c) => ({
        x: c.x,
        y: c.y,
        id: c.name,
        kind: "patient",
        label: "Treat " + c.name,
      })),
  ]
    .filter((b) => !("gone" in b && b.gone) && dist(at, b) <= radius)
    .sort((a, b) => dist(a, at) - dist(b, at))[0] as Item | undefined;
}
export function interact(w: World, fx: Effects, b = nearby(w)) {
  const p = actor(w);
  if (strike(w, p, fx)) return;
  if (!b && !p.cargo) {
    log(w, "Approach supplies, a building or a survivor to interact.");
    return;
  }
  if (b?.kind === "npc" && near(p, b)) return b.id;
  assign(p, "Idle");
  if (p.cargo) {
    useItem(w, p, lookup(w, "storage")!);
    return;
  }
  if (!b) return;
  if (b.kind === "patient") {
    if (!w.stock.medicine) {
      log(w, "Out of medicine.");
      return;
    }
    treat(
      p,
      w.crew.find((c) => c.name === b.id)!,
    );
    return;
  }
  if (!near(p, b) && !["tree", "pier"].includes(b.kind) && !b.load) {
    if (woodCost[b.id] && !w.flags[b.id]) {
      useItem(w, p, b);
      return;
    }
    start(p, b, b.id, "Walk", 0);
    return;
  }
  useItem(w, p, b);
}
export function moveTo(w: World, point: Point) {
  const p = actor(w);
  assign(p, "Idle");
  start(
    p,
    point,
    "point:walk",
    "Walk",
    0,
    passable(point.x, point.y) ? 0 : 1.45,
  );
}
export function cancel(w: World) {
  const p = actor(w);
  drop(w, p);
  assign(p, "Idle");
}
