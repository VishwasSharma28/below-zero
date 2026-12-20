import { type World, type Point, type Walker, dist } from "./types";
import { W, H, index, cell, passable } from "./geography";
// Uniform edge costs make a breadth-first search optimal on this grid.
export function route(a: Point, b: Point, range = 1.42, w?: World): Point[] {
  const prev = new Int16Array(W * H).fill(-1),
    queue = [index(a)];
  prev[queue[0]] = queue[0];
  for (let i = 0; i < queue.length; i++) {
    let k = queue[i];
    const p = cell(k);
    if (dist(p, b) <= range) {
      const path: Point[] = [];
      while (k !== queue[0]) {
        path.push(cell(k));
        k = prev[k];
      }
      if (dist(a, cell(k)) > 0.05) path.push(cell(k));
      return path.reverse();
    }
    for (const d of [1, -1, W, -W]) {
      const next = k + d,
        v = cell(next);
      if (prev[next] < 0 && passable(v.x, v.y, w)) {
        prev[next] = k;
        queue.push(next);
      }
    }
  }
  return [];
}
export function walk(a: Walker, dx: number, dy: number, w?: World) {
  a.moving = false;
  if (!dx && !dy) return;
  a.face = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : dy < 0 ? 3 : 0;
  if (dx && passable(a.x + dx, a.y, w)) {
    a.x += dx;
    a.moving = true;
  }
  if (dy && passable(a.x, a.y + dy, w)) {
    a.y += dy;
    a.moving = true;
  }
}
export function follow(a: Walker, step: number, w?: World) {
  const b = a.path[0];
  a.moving = false;
  if (!b) return;
  if (!passable(b.x, b.y, w)) {
    const end = a.path[a.path.length - 1];
    a.path = route(a, end, passable(end.x, end.y, w) ? 0 : 1.42, w);
    return;
  }
  const d = dist(a, b),
    r = Math.min(1, step / (d || 1));
  walk(a, (b.x - a.x) * r, (b.y - a.y) * r, w);
  if (d <= step + 0.001) a.path.shift();
}
