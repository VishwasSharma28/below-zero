import {
  type World,
  type Effects,
  type Person,
  type Point,
  dist,
  log,
  rng,
  difficulty,
  clamp,
} from "./types";
import { route, follow } from "./navigation";
import { passable, landmark, base, area } from "./geography";

import { night } from "./clock";
// Keep the current quarry if a hunt spans dawn. The target belongs to this save.
export function rollHunt(w: World) {
  if (
    w.hunt &&
    !w.hunt.gone &&
    w.crew.some((p) => p.health && p.target === w.hunt?.id)
  )
    return;
  const previous = w.hunt;
  const live = rng(w) >= 0.26;
  for (let i = 0; i < 140; i++) {
    const x = 10 + Math.floor(rng(w) * 45),
      y = 16 + Math.floor(rng(w) * 31),
      spot = { x, y };
    if (
      area(spot) !== "Frozen forest" ||
      !passable(x, y, w) ||
      (previous && dist(previous, spot) < 6) ||
      w.crew.some((p) => dist(p, spot) < 5) ||
      [...base, ...w.items, ...w.checkpoints, ...w.defenses].some(
        (b) => !b.gone && dist(b, spot) < 1.5,
      ) ||
      !route(landmark("fire"), spot, 1.4, w).length
    )
      continue;
    w.hunt = {
      ...spot,
      id: "quarry" + w.day,
      kind: live ? "goat" : "bones",
      label: live ? "Mountain goat" : "Salvaged meat",
      load: live ? undefined : { kind: "food", qty: 16 },
      gone: !!w.flags["hunt" + w.day],
    };
    return;
  }
}
function hit(
  w: World,
  b: World["beasts"][number],
  name: string,
  damage: number,
  fx: Effects,
) {
  b.hp -= damage;
  fx.sound("hit", b);
  if (b.hp > 0) return;
  fx.sound(b.bear ? "bearDown" : b.boar ? "growl" : "wolfDown", b);
  w.items.push({
    x: b.x,
    y: b.y,
    id: "game" + w.items.length,
    label: b.bear ? "Bear meat" : b.boar ? "Boar meat" : "Wolf meat",
    kind: "bones",
    load: { kind: "food", qty: b.bear ? 14 : 7 },
  });
  log(
    w,
    name +
      " killed a " +
      (b.bear ? "bear" : b.boar ? "boar" : "wolf") +
      ". Gather the meat.",
  );
}
export function weapon(w: World, p: Person) {
  if (w.ammo && (p.wear ?? 0) < 100 && (p.pistol || p.gun))
    return p.gun ? "rifle" : "pistol";
  if (p.bow && w.stock.arrows) return "bow";
}
// The first position along a reachable approach with a clear firing lane.
export function firingLane(w: World, p: Point, target: Point) {
  const d = dist(p, target);
  if (d > 4.8) return false;
  for (let i = 0.45; i < d - 0.45; i += 0.25) {
    if (
      !passable(
        p.x + ((target.x - p.x) * i) / d,
        p.y + ((target.y - p.y) * i) / d,
        w,
      )
    )
      return false;
  }
  return true;
}
export function fireWeapon(
  w: World,
  p: Person,
  target: { x: number; y: number },
  fx: Effects,
) {
  const arm = weapon(w, p);
  if (!arm) return;
  p.shot = { weapon: arm, x: target.x, y: target.y };
  p.face = target.x < p.x ? 1 : 2;
  if (arm === "bow") {
    w.stock.arrows--;
    fx.sound("arrow", target);
  } else {
    w.ammo--;
    p.wear = Math.min(100, (p.wear ?? 0) + 4);
    if (p.wear === 100)
      log(w, p.name + " needs weapon service at the workshop.");
  }
  fx.sound(arm, p);
  p.cool = 0.95;
}
export function strike(w: World, p: Person, fx: Effects) {
  if (
    !p.health ||
    p.hidden ||
    p.cool > 0 ||
    (p.visit && ["inside", "enter", "exit"].includes(p.visit.phase))
  )
    return false;
  const arm = weapon(w, p),
    gun = arm === "rifle" || arm === "pistol",
    bow = arm === "bow";
  const range = gun ? (p.gun ? 8 : 5) : bow ? 6 : 1.95;
  const b = w.beasts
    .filter((b) => b.hp > 0 && dist(b, p) <= range)
    .sort((a, b) => dist(a, p) - dist(b, p))[0];
  if (!b) return false;
  if (p.action === "Sleep" && !p.path.length) {
    p.visit = undefined;
    p.action = p.task = "Idle";
    p.target = "";
    p.progress = p.duration = 0;
    log(w, p.name + " woke to defend the camp. Reassign sleep when safe.");
  }
  const skill = (
    { Sofia: 1.15, Victor: 1.65, Noah: 1, Marcus: 0.9, Elena: 0.7 } as Record<
      string,
      number
    >
  )[p.id];
  const damage = gun ? (p.gun ? 70 : 36) : bow ? 30 : 13;
  if (arm) fireWeapon(w, p, b, fx);
  else p.shot = undefined;
  p.cool = 0.95;
  p.fatigue = clamp(p.fatigue + 2);
  hit(
    w,
    b,
    p.name,
    damage * skill * (w.boost ? 2 : 1) * (p.fatigue > 90 ? 0.65 : 1),
    fx,
  );
  return true;
}
export function wildlife(w: World, dt: number, fx: Effects) {
  const goat = w.hunt;
  if (goat && !goat.gone && !goat.load) {
    const hunter = w.crew.find(
      (c) => c.health && c.task === "Hunt" && c.progress > 0,
    );
    const danger =
      hunter ?? w.crew.find((c) => c.health && dist(c, goat) < 2.4);
    if (danger && !goat.flight && !goat.alert) {
      const options = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]
        .map(([dx, dy]) => ({ x: goat.x + dx, y: goat.y + dy }))
        .filter((q) => passable(q.x, q.y, w))
        .sort((a, b) => dist(danger, b) - dist(danger, a));
      goat.flight = options[0];
      goat.alert = true;
    }
    if (goat.flight) {
      const d = dist(goat, goat.flight);
      const k = Math.min(1, (dt * 2.4) / (d || 1));
      goat.x += (goat.flight.x - goat.x) * k;
      goat.y += (goat.flight.y - goat.y) * k;
      if (k === 1) goat.flight = undefined;
    }
    if (!danger && !w.crew.some((c) => c.task === "Hunt" && c.health))
      goat.alert = false;
  }
  const level = difficulty[w.difficulty].aggression;
  const wave = w.day >= 6 ? 3 : w.day >= 4 ? 2 : w.day >= 2 ? 1 : 0;
  if (wave > w.wave && w.minute > 600) {
    w.wave = wave;
    log(
      w,
      [
        "",
        "Boar tracks near camp.",
        "Wolves at the treeline. Post a watch!",
        "A bear is moving in from the pass!",
      ][wave],
    );
    fx.sound(wave === 3 ? "bear" : wave === 2 ? "howl" : "growl");
    const n = wave === 1 ? 1 : Math.ceil(level * 2) + 1;
    for (let i = 0; i < n; i++) {
      const bear = wave === 3 && !i;
      for (let j = 0; j < 50; j++) {
        const x =
            rng(w) < 0.5
              ? 11 + Math.floor(rng(w) * 8)
              : 46 + Math.floor(rng(w) * 9),
          y = Math.round(19 + 22 * rng(w));
        if (
          passable(x, y, w) &&
          !w.beasts.some((b) => dist(b, { x, y }) < 2) &&
          !w.crew.some((p) => dist(p, { x, y }) < 9)
        ) {
          w.beasts.push({
            x,
            y,
            bear,
            boar: wave === 1,
            home: { x, y },
            hp: bear ? 285 : wave === 1 ? 92 : 86,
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
  w.boost = Math.max(0, (w.boost ?? 0) - dt * 1.2);
  if (w.beasts.length) for (const p of w.crew) strike(w, p, fx);
  for (const d of w.defenses) {
    d.hp = Math.max(0, (d.hp ?? 0) - dt);
    if (
      d.kind === "turret" &&
      w.flags.generator &&
      w.stock.fuel &&
      w.ammo &&
      !d.hp
    ) {
      const b = w.beasts.find((b) => b.hp > 0 && dist(d, b) < 12);
      if (b) {
        w.ammo--;
        d.hp = 1.25;
        fx.sound("rifle", d);
        hit(w, b, "Turret", 65, fx);
      }
    }
    if (d.kind === "trap" && !d.gone) {
      const b = w.beasts.find((b) => b.hp > 0 && dist(b, d) < 1.6);
      if (b) {
        d.gone = true;
        hit(w, b, "Trap", 105, fx);
        log(w, "A snare was triggered.");
      }
    }
  }
  const watched = w.crew.some(
    (p) => p.health && p.action === "Watch" && dist(p, landmark("watch")) < 2,
  );
  for (const b of w.beasts) {
    if (b.hp <= 0) continue;
    b.timer -= dt;
    b.cool -= dt;
    const close = w.crew
      .filter((c) => c.health && !c.hidden && c.visit?.phase !== "inside")
      .sort((a, c) => dist(a, b) - dist(c, b))[0];
    if (
      watched &&
      b.state === "hunt" &&
      dist(b, landmark("fire")) < 10 &&
      w.flags.watch &&
      b.cool <= 0
    ) {
      b.state = "retreat";
      b.path = route(b, b.home, 1.42, w);
      b.timer = 5;
      b.cool = 8;
      log(w, "The watch bell drove a predator back.");
    }
    const range = (b.bear ? 8 : 7) * level * (night(w) ? 1.6 : 1);
    if (b.timer <= 0) {
      if (close && dist(close, b) < range) {
        if (b.state !== "hunt") fx.sound(b.bear ? "bear" : "growl", b);
        b.state = "hunt";
        b.path = route(b, close, 1, w);
        b.timer = 0.55;
      } else {
        b.state = "patrol";
        b.timer = 4;
        const x = night(w) ? 32 : Math.round(b.home.x + rng(w) * 14 - 7),
          y = night(w) ? 32 : Math.round(b.home.y + rng(w) * 14 - 7);
        b.path = route(b, { x, y }, 1.42, w);
      }
    }
    follow(
      b,
      dt *
        (b.state === "hunt" ? 2.35 : b.state === "retreat" ? 2.9 : 1.1) *
        (b.bear ? 0.88 : 1) *
        (w.defenses.some((d) => d.kind === "fence" && dist(d, b) < 1.1)
          ? 0.22
          : 1),
      w,
    );
    if (close && b.state === "hunt" && dist(b, close) < 1.45 && b.cool <= 0) {
      const defended =
        dist(b, landmark("fire")) < 12 && (w.flags.gate || watched);
      close.health = clamp(
        close.health -
          (b.bear ? 29 : b.boar ? 12 : 10) *
            level *
            (close.armour ? 0.5 : 1) *
            (defended ? 0.4 : 1),
      );
      log(
        w,
        close.name +
          " was struck by a " +
          (b.bear ? "bear" : b.boar ? "boar" : "wolf") +
          "!",
      );
      if (close.action === "Sleep") {
        close.visit = undefined;
        close.action = close.task = "Idle";
        close.target = "";
        close.progress = close.duration = 0;
        close.path = [];
        log(w, close.name + " woke under attack. Reassign sleep when safe.");
      }
      if (!close.health) {
        log(w, close.name + " was lost to wildlife.");
        close.action = "Lost";
      }
      b.cool = 2.5;
      fx.sound("maul", b);
      if (defended) {
        b.state = "retreat";
        b.path = route(b, b.home, 1.42, w);
        b.timer = 5;
      }
    }
  }
  w.beasts = w.beasts.filter((b) => b.hp > 0);
}
