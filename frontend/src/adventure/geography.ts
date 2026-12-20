import { dist, type Point, type Item, type World, type Load } from "./types";
export const W = 72,
  H = 56;
export const index = (p: Point) => Math.round(p.y) * W + Math.round(p.x);
export const cell = (k: number) => ({ x: k % W, y: Math.floor(k / W) });
export const area = (p: Point) =>
  p.y < 14
    ? p.x >= 43
      ? "Northhaven"
      : "Mountain pass"
    : dist(p, { x: 53, y: 34 }) < 10
      ? "Mirror lake"
      : Math.abs(p.x - 32) < 12 && Math.abs(p.y - 31) < 10
        ? "Outpost 07"
        : "Frozen forest";
export const ice = (x: number, y: number) =>
  ((x - 53) / 9) ** 2 + ((y - 34) / 7) ** 2 < 1;
export const road = (x: number, y: number) =>
  Math.abs(y - 32 - Math.sin(x / 5)) < 1.35 ||
  Math.abs(x - 33 - Math.sin(y / 5) * 2) < 1.45 ||
  (Math.abs(y - 10) < 1.15 && x >= 30 && x < 56) ||
  (Math.abs(x - 15) < 1.2 && y > 20 && y <= 34);
export function hash(x: number, y: number) {
  let z = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  z = Math.imul(z ^ (z >>> 13), 1274126177);
  return ((z ^ (z >>> 16)) >>> 0) / 4294967296;
}
export const base: Item[] = [];
function put(
  id: string,
  label: string,
  x: number,
  y: number,
  kind = id,
  load?: Load,
) {
  base.push({ id, label, x, y, kind, load });
}
put("fire", "Campfire", 32, 32);
put("cabin", "Main cabin", 31, 27, "house");
put("clinic", "Infirmary", 25, 29, "house");
put("workshop", "Workshop", 38, 28, "house");
put("storage", "Storehouse", 38, 36, "house");
put("bunks", "Sleeping quarters", 26, 37, "house");
put("generator", "Generator", 35, 30);
put("heater", "Heater", 29, 29);
put("tower", "Radio tower", 41, 26);
put("watch", "Watchtower", 22, 35);
put("gate", "Palisade", 40, 33);
// Defenses occupy player-selected cells.
put("iron", "Iron seam", 21, 31, "ore");

put("orchard", "Wild apple tree", 35, 35, "orchard");
put("fruit", "Wild apples", 34, 34, "apple", { kind: "food", qty: 10 });
put("aid", "Field kit", 26, 32, "crate", { kind: "medicine", qty: 4 });
put("pier", "Fishing hole", 48, 34);
put("camp", "Lost expedition", 15, 22, "tent");
put("tracks", "Boot prints", 30, 17);
put("relay", "Mountain relay", 33, 9, "tower");
put("north", "Signal house", 52, 9, "house");
put("ruins", "Boarded school", 47, 12, "house");
put("north2", "Frozen mill", 57, 12, "house");
put("ivan", "Ivar", 16, 23, "npc");
put("aya", "Aya", 47, 35, "npc");
put("ren", "Ren", 53, 11, "npc");
put("logbook", "Station ledger", 50, 11, "book");
put("cache", "Survey cache", 13, 20, "crate", { kind: "fuel", qty: 9 });
put("parts", "Relay spares", 27, 11, "crate", { kind: "medicine", qty: 5 });
put("lakebox", "Frozen supplies", 56, 30, "crate", { kind: "food", qty: 14 });
put("branch", "Fallen pine", 28, 34, "branch", { kind: "wood", qty: 4 });
put("berries", "Crowberries", 20, 32, "berry", { kind: "food", qty: 6 });
put("crate", "Emergency tin", 43, 29, "crate", { kind: "fuel", qty: 6 });
const conditional = new Map<number, string>();
export const solid = new Set<number>();
for (const b of base) {
  if (b.kind === "house") {
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 0; j++)
        solid.add(index({ x: b.x + i, y: b.y + j }));
  } else if (!b.load && !["tracks", "book", "npc", "pier"].includes(b.kind))
    solid.add(index(b));
}
for (let x = 22; x <= 42; x++)
  for (const y of [23, 40]) {
    if (x >= 30 && x <= 35) continue;
    put("f" + x + "-" + y, "Fence", x, y, "fence");
    conditional.set(y * W + x, "gate");
  }
for (let y = 1; y < H - 1; y++)
  for (let x = 1; x < W - 1; x++) {
    const n = hash(x, y);
    if (
      road(x, y) ||
      ice(x, y) ||
      (x >= 21 && x <= 43 && y >= 23 && y <= 40) ||
      base.some(
        (b) =>
          b.kind !== "tree" && b.kind !== "rock" && dist({ x, y }, b) < 2.3,
      )
    )
      continue;
    if (n < 0.165 && ![0, 1, -1, W, -W].some((i) => solid.has(y * W + x + i))) {
      const rock = hash(y, x) < 0.19;
      put(
        "p" + index({ x, y }),
        rock ? "Granite" : "Snow pine",
        x,
        y,
        rock ? "rock" : "tree",
      );
      solid.add(y * W + x);
    }
  }
// Sheltered trees and lanterns flank the paths inside the stockade.
for (const [x, y] of [
  [23, 26],
  [24, 26],
  [26, 26],
  [28, 26],
  [29, 25],
  [31, 24],
  [35, 25],
  [36, 25],
  [38, 25],
  [40, 26],
  [42, 29],
  [42, 30],
  [23, 30],
  [22, 29],
  [24, 34],
  [23, 37],
  [24, 38],
  [28, 38],
  [29, 39],
  [35, 38],
  [37, 39],
  [40, 38],
  [42, 37],
  [42, 36],
  [27, 29],
  [36, 28],
]) {
  if (!solid.has(y * W + x)) {
    put("pine" + index({ x, y }), "Snow pine", x, y, "pine");
    solid.add(y * W + x);
  }
}
for (const [x, y] of [
  [28, 30],
  [36, 32],
  [29, 36],
  [34, 35],
  [24, 31],
  [40, 30],
]) {
  put("light" + index({ x, y }), "Lantern", x, y, "lamp");
  conditional.set(y * W + x, "generator");
}
export const forest = base.filter(
  (b) => b.kind === "tree" || b.kind === "pine",
);
const trunks = new Map(forest.map((b) => [index(b), b.id]));
export const landmark = (id: string) => base.find((b) => b.id === id)!;
export function lookup(w: World, id: string) {
  return (
    w.items.find((i) => i.id === id && !i.gone) ??
    base.find(
      (i) =>
        i.id === id &&
        !i.load &&
        !w.flags["cut" + id] &&
        i.kind !== "fence" &&
        i.kind !== "rock",
    )
  );
}
export const near = (a: Point, b: Point) => dist(a, b) <= 1.55;
export const passable = (x: number, y: number, w?: World) =>
  x > 0.55 &&
  x < W - 1.55 &&
  y > 0.55 &&
  y < H - 1.55 &&
  (!solid.has(index({ x, y })) ||
    !!w?.flags["cut" + trunks.get(index({ x, y }))]) &&
  !w?.flags[conditional.get(index({ x, y })) ?? ""];
