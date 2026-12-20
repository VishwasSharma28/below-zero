import {
  type World,
  type Effects,
  type Person,
  dist,
  log,
  rng,
  difficulty,
  clamp,
} from "./types";
import { route, follow } from "./navigation";
import { passable, landmark } from "./geography";
import { drop } from "./resources";
import { night } from "./clock";
export function strike(w: World, p: Person, fx: Effects) {
  const b = w.beasts
    .filter((b) => b.hp > 0 && dist(b, p) < (w.ammo ? 4.8 : 1.95))
    .sort((a, b) => dist(a, p) - dist(b, p))[0];
  if (!b || p.cool > 0) return false;
  b.hp -= w.ammo ? 45 : p.name === "Victor" ? 33 : 21;
  if (w.ammo) w.ammo--;
  p.cool = 0.65;
  p.fatigue = clamp(p.fatigue + 3);
  fx.sound("hit");
  if (b.hp <= 0) {
    w.items.push({
      x: b.x,
      y: b.y,
      id: "game" + w.items.length,
      label: "Fresh game",
      kind: "bones",
      load: { kind: "food", qty: b.bear ? 14 : 7 },
    });
    log(w, p.name + " drove off the threat. Collect the game.");
  } else {
    b.state = "retreat";
    b.path = route(b, b.home);
    b.timer = 3;
  }
  return true;
}
export function wildlife(w: World, dt: number, fx: Effects) {
  const level = difficulty[w.difficulty].aggression;
  const wave = w.day >= 6 ? 3 : w.day >= 4 ? 2 : w.day >= 2 ? 1 : 0;
  if (wave > w.wave && w.minute > 600) {
    w.wave = wave;
    log(
      w,
      [
        "",
        "Fresh tracks west of camp.",
        "Wolves at the treeline. Post a watch!",
        "A bear is moving in from the pass!",
      ][wave],
    );
    fx.sound("growl");
    const n = wave === 1 ? 1 : Math.ceil(level * 2) + 1;
    for (let i = 0; i < n; i++) {
      const bear = wave === 3 && !i;
      for (let j = 0; j < 50; j++) {
        const x = j < 25 ? 14 + i * 2 : 47 + i,
          y = Math.round(19 + 22 * rng(w));
        if (passable(x, y) && !w.crew.some((p) => dist(p, { x, y }) < 9)) {
          w.beasts.push({
            x,
            y,
            bear,
            home: { x, y },
            hp: bear ? 165 : 65,
            path: [],
            face: 0,
            moving: false,
            state: "patrol",
            timer: 2,
            cool: 0,
          });
          break;
        }
      }
    }
  }
  const watched = w.crew.some(
    (p) => p.health && p.action === "Watch" && dist(p, landmark("watch")) < 2,
  );
  for (const b of w.beasts) {
    b.timer -= dt;
    b.cool -= dt;
    const close = w.crew
      .filter((c) => c.health && !c.hidden)
      .sort((a, c) => dist(a, b) - dist(c, b))[0];
    if (
      watched &&
      b.state === "hunt" &&
      dist(b, landmark("fire")) < 10 &&
      w.flags.watch &&
      b.cool <= 0
    ) {
      b.state = "retreat";
      b.path = route(b, b.home);
      b.timer = 5;
      b.cool = 8;
      log(w, "The watch bell drove a predator back.");
    }
    const range = (b.bear ? 8 : 7) * level * (night(w) ? 1.6 : 1);
    if (b.timer <= 0) {
      if (close && dist(close, b) < range) {
        if (b.state !== "hunt") fx.sound("growl");
        b.state = "hunt";
        b.path = route(b, close, 1);
        b.timer = 0.55;
      } else {
        b.state = "patrol";
        b.timer = 4;
        const x = night(w) ? 32 : Math.round(b.home.x + rng(w) * 14 - 7),
          y = night(w) ? 32 : Math.round(b.home.y + rng(w) * 14 - 7);
        b.path = route(b, { x, y });
      }
    }
    follow(
      b,
      dt *
        (b.state === "hunt" ? 2.35 : b.state === "retreat" ? 2.9 : 1.1) *
        (b.bear ? 0.88 : 1),
    );
    if (close && b.state === "hunt" && dist(b, close) < 1.45 && b.cool <= 0) {
      const defended =
        dist(b, landmark("fire")) < 12 && (w.flags.gate || watched);
      close.health = clamp(
        close.health - (b.bear ? 21 : 9) * level * (defended ? 0.4 : 1),
      );
      log(
        w,
        close.name + " was struck by a " + (b.bear ? "bear" : "wolf") + "!",
      );
      if (close.action === "Sleep") {
        close.action = "Guard";
        close.progress = 0;
        close.duration = 6;
        close.path = [];
      }
      if (!close.health) {
        drop(w, close);
        log(w, close.name + " was lost to wildlife.");
        close.action = "Lost";
      }
      b.cool = 2.5;
      fx.sound("hit");
      if (defended) {
        b.state = "retreat";
        b.path = route(b, b.home);
        b.timer = 5;
      }
    }
  }
  w.beasts = w.beasts.filter((b) => b.hp > 0);
}
