import { weapon } from "./wildlife";
import { sites } from "./jobs";
import { type World, type Point, actor, dist, type Person } from "./types";
import { base, W, H, area, hash, index } from "./geography";
import { weather } from "./weather";
import { known } from "./exploration";
import { T, scenery, snowfield } from "./scenery";
import {
  type Pen,
  box,
  line,
  oval,
  ink,
  gold,
  ice,
  atlas,
  sprite,
  predator,
  surface,
  type Mood,
} from "./sprites";
export function label(c: Pen, text: string, x: number, y: number, color = ice) {
  c.font = "bold 7px monospace";
  c.textAlign = "center";
  const len = Math.ceil(c.measureText(text).width / 2);
  box(c, x - len - 3, y - 7, len * 2 + 6, 10, "#102536dc");
  c.fillStyle = color;
  c.fillText(text, x, y);
}
function glow(c: Pen, x: number, y: number, r: number, strength: number) {
  const g = c.createRadialGradient(x, y, 1, x, y, r);
  g.addColorStop(0, "rgba(255,167,53," + strength + ")");
  g.addColorStop(0.45, "rgba(255,136,21," + strength * 0.43 + ")");
  g.addColorStop(1, "rgba(255,145,43,0)");
  c.save();
  c.globalCompositeOperation = "screen";
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
  c.restore();
}
import { guests } from "./npcs";
const npcs = ["ivan", "aya", "ren"];
function mood(p: Person): Mood {
  if (!p.health) return "sleep";
  if (p.shot && p.cool > 0.35) return "idle";
  if (p.task === "Hunt" && !p.path.length) return "idle";
  if (p.action === "Haul" && !p.path.length) return "pick";
  if (p.action === "Sleep" && !p.path.length && !p.visit) return "sleep";
  if (p.cargo && (p.moving || p.task === "Idle" || p.task === "Deliver"))
    return "carry";
  if (p.visit) return p.moving ? "walk" : "pick";
  if (p.moving) return "walk";
  if (p.path.length || p.rest) return "idle";
  if (["Self care", "Surgery", "Treat"].includes(p.action)) return "heal";
  if (["Repair", "Chop", "Assist", "Fish"].includes(p.action)) return "tool";

  if (p.action === "Warm up") return "sit";
  if (
    ["Inspect", "Collect", "Pick up", "Logs", "Forage", "Supplies"].includes(
      p.action,
    )
  )
    return "pick";
  return p.progress ? "tool" : "idle";
}
type Track = Point & { born: number; animal: boolean };
export class View {
  ground = snowfield();
  sheet = atlas();
  c = surface(560, 320);
  cam = { x: 32 * T, y: 31 * T };
  tracks: Track[] = [];
  t = 0;
  zoom = 1;
  resize(width: number, height: number) {
    const scale = Math.max(
      1,
      Math.min(width / 385, height / 240, Math.max(width / 545, height / 350)) *
        this.zoom,
    );
    const w = Math.min(W * T - 30, Math.round(width / scale)),
      h = Math.min(H * T - 30, Math.round(height / scale));
    if (w === this.c.canvas.width && h === this.c.canvas.height) return;
    this.c.canvas.width = w;
    this.c.canvas.height = h;
    this.c.imageSmoothingEnabled = false;
  }
  point(a: number, b: number) {
    return {
      x: Math.round((this.cam.x + (a - 0.5) * this.c.canvas.width) / T),
      y: Math.round((this.cam.y + (b - 0.5) * this.c.canvas.height) / T),
    };
  }
  draw(w: World, dt: number, menu: boolean) {
    const c = this.c,
      t = (this.t += dt),
      wide = c.canvas.width,
      tall = c.canvas.height,
      p = actor(w);
    const targetX = menu ? 32 * T - wide * 0.16 : p.x * T,
      targetY = menu ? 30.9 * T : p.y * T;
    const smooth = menu || !dt ? 1 : 1 - Math.exp(-dt * 9);
    this.cam.x = Math.max(
      wide / 2,
      Math.min(W * T - wide / 2, this.cam.x + (targetX - this.cam.x) * smooth),
    );
    this.cam.y = Math.max(
      tall / 2,
      Math.min(H * T - tall / 2, this.cam.y + (targetY - this.cam.y) * smooth),
    );
    const left = Math.round(this.cam.x - wide / 2),
      top = Math.round(this.cam.y - tall / 2);
    c.save();
    c.translate(-left, -top);
    c.drawImage(this.ground, left, top, wide, tall, left, top, wide, tall);
    const storm = weather(w) === "Blizzard",
      dark = menu
        ? 0.39
        : Math.max(
            0,
            Math.min(0.68, (w.minute - 675) / 350, (1450 - w.minute) / 135),
          );
    const within = (a: Point) =>
      a.x * T > left - 50 &&
      a.x * T < left + wide + 50 &&
      a.y * T > top - 10 &&
      a.y * T < top + tall + 90;
    this.tracks = this.tracks.filter((f) => t - f.born < 18);
    for (const f of this.tracks)
      if (within(f)) {
        for (const n of [-1, 1])
          box(
            c,
            f.x * T + n * 2,
            f.y * T + n,
            2,
            3,
            f.animal ? "#385577bb" : "#789dbd91",
          );
      }
    const draw: { y: number; paint: () => void }[] = [];
    const lights: { x: number; y: number; r: number; power: number }[] = [];
    for (const b of [
      ...base.filter((b) => b.kind !== "npc"),
      ...w.items,
      ...(w.hunt ? [w.hunt] : []),
      ...w.checkpoints,
      ...w.defenses,
      ...guests(w),
    ]) {
      if (
        !menu &&
        ((b.kind === "fence" && base.includes(b) && !w.flags.gate) ||
          (b.kind === "lamp" && !w.flags.generator))
      )
        continue;
      if (!within(b) || b.gone || (b.load && base.includes(b))) continue;
      const x = Math.round(b.x * T),
        y = Math.round(b.y * T),
        on = w.flags[b.id] || menu;
      if (b.kind === "lamp") lights.push({ x, y: y - 22, r: 26, power: 0.98 });
      if (b.kind === "house" && on) {
        for (const n of [-19, 19])
          lights.push({ x: x + n, y: y - 14, r: 26, power: 0.82 });
      }
      if (b.id === "fire" && w.heat)
        lights.push({ x, y: y - 9, r: 51 + Math.sin(t * 6) * 4, power: 0.95 });
      if (b.id === "generator" && on)
        lights.push({ x, y: y - 9, r: 19, power: 0.6 });
      draw.push({
        y,
        paint: () => {
          c.save();
          c.translate(x, y);
          if (b.fellAt !== undefined) {
            const fall = Math.max(
              0,
              1 - ((w.day - 1) * 1440 + w.minute - b.fellAt) / 9,
            );
            c.translate(
              Math.round((35 - b.x) * T * fall),
              -Math.round(16 * fall * fall),
            );
          }
          if (b.kind === "depot") {
            oval(c, 0, 0, 8, 3, "#577b9477");
            box(c, -5, -3, 10, 4, ink);
            box(c, -4, -4, 8, 2, ice);
            box(c, -2, -25, 3, 23, ink);
            box(c, -1, -24, 1, 20, "#d4b37c");
            for (let i = 0; i < 14; i++) {
              const y = -24 + Math.round(Math.sin(i * 0.32 - t * 3));
              const h = 11 - Math.floor(i / 2);
              box(c, i, y, 1, h, ink);
              box(c, i, y + 1, 1, h - 2, i < 3 ? ice : "#16adab");
            }
            box(c, -2, -27, 3, 3, gold);
          } else if (b.kind === "trap") {
            box(c, -9, -3, 18, 3, ink);
            for (let i = -8; i < 9; i += 4) box(c, i, -6, 2, 5, gold);
          } else if (sites.has(b.id) && !on && b.id !== "fire") {
            if (b.kind === "house") {
              for (const dx of [-26, 24])
                for (const dy of [-25, 5]) {
                  box(c, dx, dy, 3, 6, "#705547");
                  box(c, dx, dy, 3, 2, "#ffce77");
                }
              for (let dx = -25; dx < 25; dx += 6)
                box(c, dx, 8, 3, 1, "#6285a5");
            }
            oval(c, 0, 0, 9, 3, "#61779066");
            box(c, -2, -12, 3, 13, "#715047");
            box(c, -6, -13, 12, 8, "#35465e");
            label(
              c,
              w.flags.broken && b.id === "generator" ? "!" : "+",
              0,
              -6,
              gold,
            );
          } else if (b.kind === "npc") {
            oval(c, 0, 0, 7, 3, "#44658777");
            sprite(
              c,
              this.sheet,
              b.id === "merchant" ? 6 : 5 + npcs.indexOf(b.id),
              guests(w).find((g) => g.id === b.id)?.face ?? 0,
              guests(w).find((g) => g.id === b.id)?.moving ? "walk" : "idle",
              Math.floor(t * 6) % 4,
              0,
              0,
            );
            label(
              c,
              w.flags[b.id] || b.id === "merchant" ? b.label : "!",
              0,
              -29,
              gold,
            );
          } else {
            if (
              (b.kind === "tree" || b.kind === "pine") &&
              w.crew.some(
                (s) => s.action === "Chop" && s.target === b.id && s.progress,
              )
            )
              c.translate(Math.round(Math.sin(t * 21) * 2), 0);
            scenery(
              c,
              menu ? { ...w, heat: true, flags: { [b.id]: true } } : w,
              b,
              t,
            );
            if ((b.load || b.kind === "book") && !menu)
              box(c, 0, -20 + Math.sin(t * 3) * 2, 2, 2, "#ffbd36");
            if (b.id === "fire" && w.heat)
              for (let i = 0; i < 7; i++) {
                const a = (i * 4 + t * 13) % 28;
                box(c, Math.sin(a + i) * 5, -14 - a, 1, 2, gold);
              }
          }
          c.restore();
        },
      });
    }
    for (const b of w.beasts)
      if (within(b)) {
        const x = Math.round(b.x * T),
          y = Math.round(b.y * T);
        draw.push({
          y,
          paint: () => {
            c.save();
            c.translate(x, y);
            oval(c, 0, 0, 13, 4, "#36597977");
            predator(
              c,
              b.bear,
              b.face === 1,
              b.moving ? Math.floor(t * 7) : 0,
              b.boar,
            );
            const full = b.bear ? 285 : b.boar ? 92 : 86;
            if (b.hp < full) {
              box(c, -11, 3, 22, 3, ink);
              box(c, -10, 4, Math.ceil((20 * b.hp) / full), 1, "#ff7755");
            }
            if (b.state === "hunt")
              label(
                c,
                b.bear ? "BEAR" : b.boar ? "BOAR" : "WOLF",
                0,
                -35,
                "#ffa780",
              );
            c.restore();
          },
        });
      }
    w.crew.forEach((s, i) => {
      if (!within(s)) return;
      const x = Math.round(s.x * T),
        y = Math.round(s.y * T);
      draw.push({
        y: y + 0.2,
        paint: () => {
          if (s.health && s.visit?.phase === "inside") {
            const room = s.visit.building;
            const group = w.crew.filter(
              (q) =>
                q.health &&
                q.visit?.phase === "inside" &&
                q.visit.building === room,
            );
            if (group[0] !== s) return;
            if (room === "bunks") {
              label(
                c,
                "Zzz · " + group.length + " / " + w.crew.length,
                x,
                y - 54 + Math.round(Math.sin(t * 2)),
                ice,
              );
            } else if (room === "clinic") {
              const doc = group.find((q) => q.id === "Elena");
              label(
                c,
                doc?.task === "Medical kit"
                  ? "Preparing kit"
                  : group.length === 2
                    ? "Surgery · " +
                      Math.ceil(doc!.duration - doc!.progress) +
                      "s"
                    : "Awaiting admission",
                x,
                y - 54,
                ice,
              );
              box(c, x - 5, y - 37, 11, 3, gold);
              box(c, x - 1, y - 41, 3, 11, gold);
            } else
              label(c, s.visit.fetch ? "Collecting" : s.task, x, y - 54, gold);
            return;
          }
          oval(c, x, y, 8, 3, "#36597966");
          if (s === p && !menu) {
            oval(c, x, y, 10, 4, "#ffd36c");
            oval(c, x, y, 8, 3, "#487999");
          }
          const action = mood(s);
          const visit = s.health ? s.visit : undefined;
          const depth =
            visit?.phase === "enter"
              ? visit.elapsed / 0.45
              : visit?.phase === "exit"
                ? 1 - visit.elapsed / 0.45
                : 0;
          if (depth > 0) {
            box(c, x - 7, y - T - 21, 15, 22, "#392c27");
            box(c, x - 6, y - T - 20, 13, 20, "#d9843b");
            box(c, x - 5, y - T - 19, 11, 19, "#ffce78");
          }
          c.globalAlpha = s.hidden ? 0.45 : Math.max(0, 1 - depth);

          sprite(
            c,
            this.sheet,
            i,
            s.face,
            action,
            Math.floor(t * (s.moving ? 10 : action === "idle" ? 2 : 7) + i) % 4,
            x,
            y -
              Math.round(depth * T) -
              (s.health && action === "sleep"
                ? Math.round(Math.sin(t * 2))
                : 0),
          );
          c.globalAlpha = 1;
          if (!s.health) {
            label(c, "X", x, y - 16, "#ff695e");
            return;
          }
          if (action === "sleep") {
            c.save();
            c.font = "bold 8px monospace";
            c.textAlign = "center";
            for (let i = 0; i < 3; i++) {
              const lift = t * 2.1 + i * 0.75;
              const zx = x + 4 + i * 6,
                zy = y - 13 - i * 4 - Math.round(Math.sin(lift) * 1.6);
              c.globalAlpha = 0.86 + 0.14 * Math.sin(lift);
              c.fillStyle = ink;
              c.fillText("Z", zx + 1, zy + 1);
              c.fillStyle = ice;
              c.fillText("Z", zx, zy);
            }
            c.restore();
            return;
          }
          if (
            visit &&
            ["workshop", "cabin"].includes(visit.building) &&
            ["return", "exit"].includes(visit.phase)
          ) {
            box(c, x - 6, y - 13, 13, 10, ink);
            box(
              c,
              x - 5,
              y - 12,
              11,
              8,
              visit.building === "workshop" ? "#91a6bc" : "#c77b43",
            );
            box(c, x - 1, y - 12, 3, 8, gold);
          }
          if (!visit) {
            if (s.armour) {
              box(c, x - 5, y - 12, 10, 6, "#455268");
              box(c, x - 4, y - 11, 8, 3, "#bccad5");
              box(c, x - 1, y - 10, 2, 3, gold);
            }
            const aim =
              s.cool > 0.35 && s.shot
                ? s.shot
                : s.task === "Hunt" && !s.path.length && !w.hunt?.load
                  ? w.hunt
                  : undefined;
            const arm = s.cool > 0.35 && s.shot ? s.shot.weapon : weapon(w, s);
            if (aim && arm) {
              const dx = (aim.x - s.x) * T,
                dy = (aim.y - s.y) * T;
              const flash = s.shot && s.cool > 0.72;
              c.save();
              c.translate(x, y - 11);
              c.rotate(Math.atan2(dy, dx));
              const len = Math.hypot(dx, dy),
                barrel = arm === "rifle" ? 21 : 14;
              box(c, 2, -1, 9, 4, ink);
              box(c, 4, 0, 4, 2, "#98644a");
              if (arm === "bow") {
                const pull = flash ? 10 : 4;
                for (const sign of [-1, 1]) {
                  line(c, 10, sign * 10, 15, 0, ink, 2);
                  line(c, 10, sign * 10, 15, 0, "#e3aa64");
                  line(c, 10, sign * 10, pull, 0, ice);
                }
                const a = flash
                  ? Math.round(((len - 14) * (0.95 - s.cool)) / 0.23) + 6
                  : 3;
                box(c, a, 0, 14, 1, ink);
                box(c, a + 11, -1, 2, 3, ink);
              } else {
                const kick = flash ? 2 : 0;
                box(c, 6 - kick, -3, barrel - 6, 4, ink);
                box(c, 7 - kick, -3, barrel - 9, 1, "#92acbb");
                box(c, 7 - kick, 0, 3, 5, ink);
                if (arm === "rifle") box(c, 2, -2, 9, 3, "#904a32");
                if (flash) {
                  box(c, barrel - 2, -2, 7, 3, gold);
                  box(c, barrel, -4, 2, 7, ice);
                  box(
                    c,
                    barrel + 5,
                    -1,
                    Math.max(0, Math.floor(len) - barrel - 5),
                    1,
                    "#ffec9577",
                  );
                }
              }
              c.restore();
            } else if (s.gun) {
              box(c, x + 3, y - 11, 13, 3, ink);
              box(c, x + 4, y - 10, 6, 2, "#b2673f");
              box(c, x + 8, y - 8, 3, 3, ink);
            } else if (s.pistol) {
              box(c, x + 4, y - 9, 6, 2, ink);
              box(c, x + 4, y - 7, 2, 3, ink);
            }
            if (s.bow && !aim) {
              box(c, x - 8, y - 18, 1, 16, ice);
              for (let j = -8; j < 9; j++)
                box(
                  c,
                  x - 12 + Math.round((j * j) / 16),
                  y + j - 10,
                  2,
                  2,
                  "#bb723b",
                );
            }
            if (s.task === "Fish") {
              for (let j = 0; j < 19; j++)
                box(c, x + 4 + j, y - 10 - j, 2, 2, ink);
              box(c, x + 23, y - 28, 1, 29, ice);
            }
          }

          if (s.progress && s.duration) {
            box(c, x - 10, y - 30, 21, 4, ink);
            box(
              c,
              x - 9,
              y - 29,
              Math.floor((19 * s.progress) / s.duration),
              2,
              gold,
            );
            if (s.spark || action === "heal")
              for (let a = 0; a < 4; a++) {
                const k = (t * 17 + a * 4) % 16;
                box(
                  c,
                  x + 10 + Math.sin(k + a) * 6,
                  y - 8 - k,
                  2,
                  2,
                  action === "heal" ? "#5df8ae" : gold,
                );
              }
          }
        },
      });
    });
    for (const a of draw.sort((a, b) => a.y - b.y)) a.paint();
    if (dark > 0) {
      box(c, left, top, wide, tall, "rgba(10,27,66," + dark + ")");
    }
    for (const light of lights)
      glow(c, light.x, light.y, light.r, light.power * (0.38 + dark));
    if (!menu) {
      const explored = known(w);
      for (let y = Math.floor(top / T); y <= (top + tall) / T + 1; y++)
        for (let x = Math.floor(left / T); x <= (left + wide) / T + 1; x++)
          if (!explored.has(y * W + x)) {
            const k = y * W + x;
            const edge = [-1, 1, W, -W].some((d) => explored.has(k + d));
            box(
              c,
              x * T - 10,
              y * T - 10,
              20,
              20,
              edge ? "#29476280" : "#142d4ace",
            );
          }
      const px = Math.round(p.x * T),
        py = Math.round(p.y * T);
      if (storm || area(p) === "Mountain pass" || dark > 0.3) {
        const fog = c.createRadialGradient(
          px,
          py,
          storm ? 34 : 64,
          px,
          py,
          storm ? 140 : 230,
        );
        fog.addColorStop(0, "transparent");
        fog.addColorStop(1, storm ? "#8daac8ef" : "#082042a6");
        c.fillStyle = fog;
        c.fillRect(left, top, wide, tall);
      }
      const dy = py - 37 + Math.round(Math.sin(t * 4) * 1.5);
      for (let i = 0; i < 5; i++)
        box(c, px - 4 + i, dy + i, 9 - i * 2, 1, i ? gold : ink);
      if (p.hidden) label(c, "HIDDEN", px, py - 44);
    }
    c.restore();
    const snow = menu
      ? 145
      : storm
        ? 480
        : weather(w) === "Snowfall"
          ? 130
          : 35;
    for (let i = 0; i < snow; i++) {
      const v = hash(i, 5) + 0.4;
      const x =
          (((hash(i, 2) * wide - t * v * (storm ? 118 : 9)) % wide) + wide) %
          wide,
        y = (hash(6, i) * tall + t * v * 17) % tall;
      box(c, x, y, storm ? 6 : v > 1.2 ? 2 : 1, 1, v > 1 ? ice : "#ffffffa0");
    }
  }
}
export function drawMap(c: Pen, w: World) {
  const visible = known(w);
  c.fillStyle = ink;
  c.fillRect(0, 0, W * T, H * T);
  for (const key of w.seen) {
    const x = key % W,
      y = Math.floor(key / W);
    box(
      c,
      x * 5,
      y * 5,
      5,
      5,
      area({ x, y }) === "Mirror lake" ? "#5f9fca" : "#b8cfdd",
    );
  }
  for (const b of [...base.filter((b) => b.kind !== "npc"), ...guests(w)])
    if (visible.has(index(b))) {
      const x = 5 * b.x,
        y = 5 * b.y;
      if (!w.flags["cut" + b.id] && (b.kind === "tree" || b.kind === "pine"))
        box(c, x, y, 4, 4, "#2c6a60");
      if (b.kind === "house" && (!sites.has(b.id) || w.flags[b.id]))
        box(c, x - 4, y - 4, 11, 9, "#854a31");
      if (b.kind === "npc") label(c, b.label, x, y - 5, gold);
    }
  for (const [id, text] of [
    ["fire", "Outpost 07"],
    ["camp", "Camp"],
    ["relay", "Pass"],
    ["north", "Northhaven"],
    ["pier", "Lake"],
  ]) {
    const b = base.find((v) => v.id === id)!;
    if (visible.has(index(b))) label(c, text, b.x * 5, b.y * 5 - 13);
  }
  for (const b of [
    ...w.checkpoints,
    ...w.items,
    ...w.defenses,
    ...(w.hunt ? [w.hunt] : []),
    ...base.filter((a) => ["iron", "pier", "orchard"].includes(a.id)),
  ]) {
    if (!visible.has(index(b)) || b.gone) continue;
    const x = b.x * 5,
      y = b.y * 5;
    if (b.kind === "depot") {
      box(c, x - 2, y - 10, 2, 12, ink);
      for (let i = 0; i < 8; i++)
        box(c, x + i, y - 10, 1, 8 - Math.floor(i * 0.7), "#007878");
    } else if (
      b.load ||
      b.kind === "turret" ||
      b.kind === "trap" ||
      b.kind === "fence"
    )
      box(c, x - 2, y - 2, 5, 5, b.load ? "#943999" : "#162d47");
    else label(c, b.kind === "goat" ? "goat" : b.id, x, y - 4, "#ffd56b");
  }
  for (const b of w.beasts)
    if (visible.has(index(b)))
      oval(c, Math.round(b.x * 5), Math.round(b.y * 5), 3, 3, "#d92c27");
  w.crew.forEach((s, i) => {
    if (s.health)
      label(
        c,
        String(i + 1),
        Math.round(s.x * 5),
        Math.round(s.y * 5),
        i === w.selected ? gold : ice,
      );
  });
}
