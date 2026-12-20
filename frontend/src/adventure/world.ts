import {
  type World,
  type Mode,
  type Person,
  type Effects,
  actor,
  log,
  rng,
  quiet,
} from "./types";
import { base, landmark } from "./geography";
import { needs, supplies } from "./resources";
import { worker } from "./ai";
import { direct } from "./controller";
import { neighbours } from "./npcs";
import { wildlife } from "./wildlife";
import { dawn, conclude } from "./story";
import { reveal } from "./exploration";
import { minutesPerSecond } from "./clock";
const roster = [
  ["Marcus", "Engineer", "Cautious", 32, 30],
  ["Elena", "Doctor", "Selfless", 27, 31],
  ["Victor", "Gatherer", "Fearless", 29, 33],
  ["Sofia", "Scout/Hunter", "Curious", 35, 33],
  ["Noah", "Builder/Porter", "Dependable", 28, 31],
] as const;
export function create(mode: Mode = "Normal", seed = Date.now() >>> 0): World {
  const crew: Person[] = roster.map(([name, role, trait, x, y]) => ({
    name,
    role,
    trait,
    x,
    y,
    health: 96,
    hunger: 12,
    warmth: 82,
    fatigue: 8,
    morale: 78,
    path: [],
    face: 0,
    moving: false,
    task: "Idle",
    pistol: true,
    rest: 0,
    target: "",
    action: "Idle",
    progress: 0,
    duration: 0,
    tookBreak: false,
    cool: 0,
    hidden: false,
  }));
  const w: World = {
    id: crypto.randomUUID(),
    revision: 0,
    difficulty: mode,
    seed,
    crew,
    selected: 0,
    day: 1,
    minute: 0,
    seen: [],
    items: base.filter((b) => b.load).map((b) => ({ ...b })),
    beasts: [],
    flags: {},
    story: "",
    ending: "",
    score: 0,
    decision: "",
    log: [],
    ammo: 0,
    heat: false,
    meal: -1,
    wave: 0,
    stock: {
      wood: 0,
      food: 0,
      fuel: 0,
      medicine: 0,
      iron: 0,
      parts: 0,
      arrows: 0,
    },
  };
  for (let y = 20; y <= 42; y++)
    for (let x = 18; x <= 45; x++)
      if (((x - 32) / 15) ** 2 + ((y - 31) / 12) ** 2 < 1)
        w.seen.push(y * 72 + x);
  dawn(w);
  crew.forEach((p) => reveal(w, p));
  return w;
}
export function tick(
  w: World,
  dt: number,
  keys: Set<string>,
  fx: Effects = quiet,
) {
  if (w.ending || (w.day === 7 && !w.decision)) return;
  const old = w.minute;
  w.minute += dt * minutesPerSecond;
  if (w.minute >= 1440) {
    if (w.day === 7) {
      w.minute = 1440;
      conclude(w);
      return;
    }
    w.minute = 0;
    w.day++;
    dawn(w);
    if (w.day === 7) return;
  }
  const meal = Math.floor(w.minute / 240);
  if (meal !== w.meal) {
    w.meal = meal;
    supplies(w);
  }
  if (old < 780 && w.minute >= 780) {
    const fire = landmark("fire");
    const group = w.crew.filter(
      (c) => c.health > 0 && Math.hypot(c.x - fire.x, c.y - fire.y) < 4,
    );
    if (w.heat && group.length > 1) {
      const lines = [
        "If that relay still has power, I can bring it back.",
        "Hold out your hands. Let me check those fingers.",
        "That howl came from across the ice.",
        "Those tracks are smaller than mine. A child, maybe?",
        "Leave the lamp on tonight. Please.",
      ];
      const speaker = group[Math.floor(rng(w) * group.length)];
      log(w, speaker.name + ": " + lines[w.crew.indexOf(speaker)]);
      const listener = group.find((c) => c !== speaker)!;
      if (fx.fire) fx.fire(listener.name);
      else log(w, listener.name + ": We'll see it through. One more night.");
      if (w.stock.food) {
        w.stock.food--;
        group.forEach((c) => {
          c.hunger = Math.max(0, c.hunger - 8);
          c.morale = Math.min(100, c.morale + 6);
        });
      }
    }
  }
  const stride = Math.floor(old / 2) !== Math.floor(w.minute / 2);
  for (const p of w.crew) {
    if (!p.health) continue;
    p.cool = Math.max(0, p.cool - dt);
    if (p !== actor(w) || !direct(w, keys, dt)) worker(w, p, dt, fx);
    needs(w, p, dt);
    if (stride) {
      reveal(w, p);
      if (p.moving) {
        fx.tracks(p, false);
        if (p === actor(w)) fx.sound("step");
      }
    }
  }
  neighbours(w, dt);
  wildlife(w, dt, fx);
  if (stride)
    w.beasts.filter((b) => b.moving).forEach((b) => fx.tracks(b, true));
  if (!actor(w).health) {
    const i = w.crew.findIndex((c) => c.health > 0);
    if (i === -1) conclude(w);
    else w.selected = i;
  }
}
