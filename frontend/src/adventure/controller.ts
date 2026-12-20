import {
  actor,
  dist,
  log,
  type World,
  type Effects,
  type Point,
  type Item,
} from "./types";
import { base, near, passable } from "./geography";
import { guests } from "./npcs";
import { walk } from "./navigation";
import { assign, start, useItem } from "./ai";
import { strike } from "./wildlife";

export function select(w: World, i: number) {
  if (!w.crew[i]?.health || i === w.selected) return;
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
  assign(w, p, "Idle");
  const speed =
    (dt *
      (keys.has("shift") ? 5 : 3.7) *
      (1 - p.fatigue * 0.0035) *
      (p.cargo && p.id !== "Noah" ? 0.75 : 1)) /
    Math.hypot(x, y);
  if (keys.has("shift")) p.fatigue = Math.min(100, p.fatigue + dt * 0.24);
  walk(p, x * speed, y * speed, w);
  return true;
}
export function nearby(w: World, at: Point = actor(w), radius = 1.56) {
  const p = actor(w);
  return [
    ...guests(w),
    ...w.checkpoints,
    ...w.items,
    ...base.filter(
      (b) =>
        !b.load &&
        !["npc", "fence", "rock", "pine", "lamp"].includes(b.kind) &&
        !w.flags["cut" + b.id] &&
        !(b.id === "goat" && w.flags["hunt" + w.day]),
    ),
    ...w.crew
      .filter((c) => p.id === "Elena" && c !== p && c.health && c.health < 95)
      .map((c) => ({
        x: c.x,
        y: c.y,
        id: c.id,
        kind: "patient",
        label: "Treat " + c.name,
      })),
  ]
    .filter((b) => !("gone" in b && b.gone) && dist(at, b) <= radius)
    .sort((a, b) => dist(a, at) - dist(b, at))[0] as Item | undefined;
}
export function interact(w: World, fx: Effects, b = nearby(w)) {
  const p = actor(w);
  if (w.beasts.some((b) => b.hp > 0 && dist(b, p) < 5)) {
    if (!strike(w, p, fx) && !p.cool)
      log(w, "No loaded weapon in range. Close in or withdraw.");
    return;
  }
  if (p.cargo) {
    assign(w, p, "Deliver");
    return;
  }
  if (!b) {
    log(w, "Approach supplies, a building or a survivor to interact.");
    return;
  }
  if (b.id === "workshop" && w.flags.workshop && w.crew[0].health)
    return "bench";
  if (b.kind === "npc" && near(p, b)) return b.id;
  if (b.kind === "patient") {
    assign(w, p, "Treat", b);
    return;
  }
  if (b.kind === "npc") {
    start(w, p, b, b.id, "Walk", 0);
    return;
  }
  useItem(w, p, b);
}
export function moveTo(w: World, point: Point) {
  const p = actor(w);
  assign(w, p, "Idle");
  start(
    w,
    p,
    point,
    "point:walk",
    "Walk",
    0,
    passable(point.x, point.y, w) ? 0 : 1.45,
  );
}
export function cancel(w: World) {
  const p = actor(w);

  assign(w, p, "Idle");
}
