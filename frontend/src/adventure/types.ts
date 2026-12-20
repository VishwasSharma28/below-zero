export type Point = { x: number; y: number };
export type Mode = "Easy" | "Normal" | "Extreme";
export type Supply = "wood" | "food" | "fuel" | "medicine";
export type Stock = Record<Supply, number>;
export type Load = { kind: Supply; qty: number };
export type Item = Point & {
  id: string;
  label: string;
  kind: string;
  load?: Load;
  gone?: boolean;
  hp?: number;
};
export const tasks = [
  "Auto",
  "Repair",
  "Treat",
  "Chop",
  "Forage",
  "Explore",
  "Haul",
  "Rest",
  "Watch",
  "Warm up",
  "Guard",
  "Idle",
] as const;
export type Task = (typeof tasks)[number];
export type Walker = Point & { path: Point[]; face: number; moving: boolean };
export type Person = Walker & {
  name: string;
  role: string;
  trait: string;
  health: number;
  fatigue: number;
  hunger: number;
  warmth: number;
  morale: number;
  task: Task;
  priority: boolean;
  target: string;
  action: string;
  progress: number;
  duration: number;
  think: number;
  tools: boolean;
  cargo?: Load;
  hidden: boolean;
  cool: number;
  rank: number;
};
export type Beast = Walker & {
  bear: boolean;
  hp: number;
  state: string;
  cool: number;
  timer: number;
  home: Point;
};
export type World = {
  id: string;
  revision: number;
  seed: number;
  difficulty: Mode;
  day: number;
  minute: number;
  selected: number;
  crew: Person[];
  guests?: (Item & Walker & { destination: string })[];
  stock: Stock;
  items: Item[];
  seen: number[];
  beasts: Beast[];
  flags: Record<string, boolean>;
  story: string;
  ending: string;
  score: number;
  decision: string;
  log: string[];
  ammo: number;
  heat: boolean;
  meal: number;
  rations?: "Lean" | "Standard" | "Extra";
  wave: number;
};
export type Cue =
  "step" | "axe" | "repair" | "growl" | "click" | "pickup" | "hit" | "message";
export type Effects = {
  fire?: (speaker: string) => void;
  sound: (key: Cue) => void;
  tracks: (p: Point, animal: boolean) => void;
};
export const quiet: Effects = { sound: () => {}, tracks: () => {} };
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export function log(w: World, line: string) {
  w.log.unshift(line);
  w.log.length = Math.min(40, w.log.length);
}
export const clamp = (n: number) => Math.max(0, Math.min(100, n));
export const actor = (w: World) => w.crew[w.selected];
export function rng(w: World) {
  w.seed = (Math.imul(1664525, w.seed) + 1013904223) >>> 0;
  return w.seed / 4294967296;
}
export const difficulty = {
  Easy: {
    title: "The Long Winter",
    cold: 0,
    rate: 0.72,
    recovery: 1.35,
    aggression: 0.7,
  },
  Normal: {
    title: "The Frozen Frontier",
    cold: 8,
    rate: 1,
    recovery: 1,
    aggression: 1,
  },
  Extreme: {
    title: "Whiteout",
    cold: 17,
    rate: 1.28,
    recovery: 0.8,
    aggression: 1.4,
  },
};
