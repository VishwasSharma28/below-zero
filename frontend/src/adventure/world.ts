import { checkpoints, unload } from "./logistics";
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
import { updateWeather } from "./weather";
import { wildlife } from "./wildlife";
import { dawn, conclude } from "./story";
import { reveal } from "./exploration";
import { minutesPerSecond } from "./clock";
const roster = [
  ["Marcus", "Engineer", "Cautious", 32, 30],
  ["Elena", "Doctor", "Selfless", 27, 31],
  ["Victor", "Hunter Gatherer", "Fearless", 29, 33],
  ["Sofia", "Scout", "Curious", 35, 33],
  ["Noah", "Builder", "Dependable", 28, 31],
] as const;
export function create(mode: Mode = "Normal", seed = Date.now() >>> 0): World {
  const crew: Person[] = roster.map(([name, role, trait, x, y]) => ({
    name,
    id: name,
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
    flags: { cabin: true },
    buildVersion: 3,
    checkpoints: [],
    defenses: [],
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
      kits: 0,
      iron: 0,
      parts: 0,
      arrows: 0,
      water: 0,
      diamonds: 0,
      emeralds: 0,
    },
  };
  for (let y = 20; y <= 42; y++)
    for (let x = 18; x <= 45; x++)
      if (((x - 32) / 15) ** 2 + ((y - 31) / 12) ** 2 < 1)
        w.seen.push(y * 72 + x);
  w.checkpoints = checkpoints(w);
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
  w.coordinated = Math.max(0, (w.coordinated ?? 0) - dt * minutesPerSecond);
  w.minute += dt * minutesPerSecond;
  if (w.minute >= 1440 - 1e-8) {
    if (w.day === 7) {
      w.minute = 1440;
      conclude(w);
      return;
    }
    w.minute = 0;
    w.day++;
    fx.sound("dawn");
    dawn(w);
    if (w.day === 7) return;
  }
  if (Math.abs(w.minute - 720) < 1e-8) w.minute = 720;
  if (old < 720 && w.minute >= 720) fx.sound("dusk");
  updateWeather(w);
  const meal = Math.floor(w.minute / 240);
  if (meal !== w.meal) {
    w.meal = meal;
    const lit = w.heat;
    supplies(w);
    if (w.heat !== lit) fx.sound(w.heat ? "ignite" : "out", landmark("fire"));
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
      if (fx.fire) fx.fire(listener.id);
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
    p.spark = Math.max(0, (p.spark ?? 0) - dt);
    p.cool = Math.max(0, p.cool - dt);
    if (!p.cool) p.shot = undefined;
    if (p !== actor(w) || !direct(w, keys, dt)) worker(w, p, dt, fx);
    if (p.cargo && p.task !== "Deliver") unload(w, p, fx);
    needs(w, p, (dt * minutesPerSecond) / 8);
    if (
      stride ||
      (p.moving && Math.floor(old * 3) !== Math.floor(w.minute * 3))
    ) {
      reveal(w, p);
      if (p.moving) {
        fx.tracks(p, false);
        if (p === actor(w)) fx.sound("step", p);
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
