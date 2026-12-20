import { type World, type Person, log } from "./types";
import { area, W, H, index, landmark } from "./geography";
import { weather } from "./weather";
const memory = new WeakMap<World, Set<number>>();
export function known(w: World) {
  if (!memory.has(w)) memory.set(w, new Set(w.seen));
  return memory.get(w)!;
}
export function reveal(w: World, p: Person) {
  const seen = known(w),
    r = (p.id === "Sofia" ? 9 : 6) - (weather(w) === "Blizzard" ? 3 : 0);
  const zone = area(p);
  if (!w.flags[zone]) {
    w.flags[zone] = true;
    if (zone !== "Outpost 07") log(w, p.name + " discovered " + zone + ".");
  }
  let extended = false;
  for (let j = -r; j <= r; j++)
    for (let i = -r; i <= r; i++) {
      const x = Math.round(p.x) + i,
        y = Math.round(p.y) + j,
        k = y * W + x;
      if (
        x >= 0 &&
        x < W &&
        y >= 0 &&
        y < H &&
        i * i + j * j <= r * r &&
        !seen.has(k)
      ) {
        extended = true;
        seen.add(k);
        w.seen.push(k);
      }
    }

  if (extended)
    for (const b of [
      ...w.checkpoints,
      landmark("pier"),
      landmark("iron"),
      ...(w.hunt && !w.hunt.gone ? [w.hunt] : []),
    ]) {
      const key = "found-" + b.id;
      if (!w.flags[key] && seen.has(index(b))) {
        w.flags[key] = true;
        log(w, p.name + " discovered " + b.label + " · " + area(b));
      }
    }
}
