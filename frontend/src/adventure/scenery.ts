import { W, H, hash, ice as lake, road, base } from "./geography";
import {
  box,
  frame,
  oval,
  line,
  ink,
  ice,
  shade,
  surface,
  gold,
  type Pen,
} from "./sprites";
import type { Item, World } from "./types";
export const T = 20;
const timber = "#714032",
  plank = "#ab6140",
  shadow = "#507da659";
export function snowfield() {
  const c = surface(W * T, H * T);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const x = i * T,
        y = j * T,
        frozen = lake(i, j),
        trail = road(i, j);
      const color = frozen ? "#79b9d6" : j < 14 ? "#bccfe1" : "#d7e8f3";
      box(c, x, y, T, T, color);
      for (let n = 0; n < 12; n++) {
        const a = Math.floor(hash(x + n, y) * 20),
          b = Math.floor(hash(x, y + n) * 20);
        box(c, x + a, y + b, (n % 4) + 1, 1, n % 3 ? "#ffffff91" : "#6295bd55");
      }
      if (frozen) {
        if (hash(j, i) > 0.76) {
          line(c, x, y, x + 6, y + 8, "#558daf");
          line(c, x + 6, y + 9, x + 15, y + 12, "#afdeed");
          line(c, x + 7, y + 9, x + 4, y + 15, "#447f9f");
        }
        line(c, x + 1, y + 16, x + 13, y + 13, "#c6f8ff74");
      } else if (trail || hash(i, j) > 0.7) {
        oval(c, x + 8, y + 10, 10, 4, "#b5d3ec55");
        if (!trail && hash(i, j) > 0.85) {
          line(c, x + 1, y + 10, x + 9, y + 7, "#f8fdff", 2);
          line(c, x + 10, y + 8, x + 16, y + 8, ice);
          line(c, x + 2, y + 13, x + 11, y + 11, "#91bbd970");
        }
      }
    }
  for (let y = 0; y < H * T; y += 3)
    for (let x = 0; x < W * T; x += 4) {
      const a = x / T,
        b = y / T,
        n = hash(x, y);
      if (lake(a, b)) continue;
      if (road(a + n * 0.45, b + n * 0.35)) {
        oval(
          c,
          x,
          y,
          4 + Math.round(n * 3),
          3,
          n > 0.8 ? "#bbcbd6" : "#c5d7e4",
        );
        box(c, x + 1, y, 3, 1, n > 0.45 ? "#abbfcf" : "#e5f1fb");
        if (n > 0.95) box(c, x + 2, y + 1, 2, 2, "#997966");
      } else if (n > 0.986) {
        line(c, x, y, x - 2, y - 4, "#71919a");
        line(c, x + 1, y, x + 3, y - 4, "#749c98");
        box(c, x - 1, y - 2, 4, 1, ice);
      }
    }
  // Crest lines and distant ice walls on the northern edge
  for (let i = 0; i < W * T; i += 13) {
    const d = 12 + Math.round(hash(i, 9) * 40);
    box(c, i, 0, 15, d, "#53759c");
    box(c, i, 0, 9, d - 5, "#7599b9");
    box(c, i, 0, 14, d - 14, "#b0cadd");
    box(c, i, d - 18, 14, 4, ice);
    box(c, i + 2, d - 15, 2, 5, ice);
  }
  for (const b of base) {
    if (b.kind !== "house") continue;
    for (let i = 0; i < 10; i++)
      oval(
        c,
        b.x * T + Math.round(2 * Math.sin(i * 0.4)),
        b.y * T + i * 4,
        10,
        4,
        "#c4d6df",
      );
  }
  return c.canvas;
}
export function pine(c: Pen, n: number) {
  const height = 37 + Math.round(hash(n * 1000, 5) * 19);
  oval(c, -7, -1, 16, 5, shadow);
  frame(c, -3, -14, 7, 15, "#84533e");
  box(c, -1, -9, 2, 8, "#b8784c");
  for (let k = 0; k < 4; k++) {
    const y = -8 - k * Math.floor((height - 17) / 4),
      w = 16 - k * 3,
      h = 16 - k;
    for (let a = -w; a <= w; a++) {
      const j = Math.floor((Math.abs(a) * h) / w),
        fluff = Math.floor(hash(a, k + 5 + Math.floor(n * 500)) * 3);
      const bottom = y - Math.round(((w - Math.abs(a)) % 6) / 2) + fluff;
      const top = y - h + j;
      box(c, a, top, 1, Math.max(2, bottom - top + 1), "#193a49");
      box(
        c,
        a,
        top - 2,
        1,
        Math.max(3, bottom - top - 1),
        a > 3 ? "#245560" : "#30706e",
      );
      if ((a + k) % 4 === 0)
        line(c, a, bottom - 2, a + Math.sign(a), bottom + 1, "#194958");
      if ((a + k) % 6 === 0) box(c, a, bottom - 3, 2, 1, "#53938c");
      const s = 3 + Math.round((Math.sin(a * 1.12 + k) + 1) * 1.25);
      box(c, a, top - 3, 1, s, a > 0 ? "#85b5cc" : "#b0d3e4");
      box(c, a, top - 4, 1, Math.max(2, s - 2), a > 5 ? "#bfdbea" : ice);
    }
  }
}
function windowPane(c: Pen, x: number, y: number, on: boolean) {
  frame(c, x, y, 12, 12, "#432e2a");
  box(c, x + 2, y + 2, 8, 8, on ? "#ff9c33" : "#557284");
  box(c, x + 2, y + 2, 8, 5, on ? "#ffe396" : "#7fa5b5");
  box(c, x + 5, y + 1, 2, 10, "#64372a");
  box(c, x + 1, y + 5, 10, 1, "#64372a");
  box(c, x - 1, y + 11, 14, 2, ice);
}
function house(c: Pen, b: Item, on: boolean, t: number) {
  const roof =
    b.id === "clinic" ? "#9e4742" : b.id === "workshop" ? "#236067" : "#384b67";
  oval(c, -6, -1, 43, 9, shadow);
  frame(c, -33, -36, 67, 36, timber);
  for (let i = -29; i < -2; i += 5) {
    box(c, -31, i, 63, 2, plank);
    box(c, -31, i + 2, 63, 1, "#8b4935");
    for (const x of [-34, 30]) {
      frame(c, x, i, 5, 5, "#d99456");
      box(c, x + 2, i + 2, 1, 1, timber);
    }
  }
  frame(c, -8, -23, 17, 23, "#49303a");
  for (let j = -6; j < 7; j += 3) box(c, j, -21, 2, 20, "#734334");
  frame(c, -4, -19, 9, 8, on ? gold : "#475971");
  box(c, 4, -8, 2, 2, gold);
  for (let i = 0; i < 3; i++)
    frame(c, -11 - i, 3 * i, 23 + i * 2, 4, i % 2 ? "#805039" : "#a97350");
  windowPane(c, -25, -20, on);
  windowPane(c, 14, -20, on);
  // Pitched roof with overhanging eaves, a ridge and a small central dormer
  for (let i = 0; i < 26; i++) {
    const w = 32 + Math.floor(i / 4);
    box(c, -w, i - 53, w * 2 + 1, 2, ink);
    box(
      c,
      -w + 2,
      i - 53,
      w * 2 - 3,
      1,
      i > 21 ? roof : i < 4 ? ice : i % 6 === 0 ? "#a2c3db" : "#dceefa",
    );
    if (i % 6 === 2)
      for (let a = -31; a < 33; a += 9) box(c, a, i - 55, 1, 5, "#c4ddec");
  }
  for (let i = -37; i < 37; i += 3) {
    const h = 2 + Math.round(hash(i, 6) * 4);
    box(c, i, -33, 3, h, shade);
    box(c, i, -34, 3, h - 2, ice);
    if (h === 6) box(c, i, -30, 1, 7, ice);
  }
  frame(c, 18, -61, 10, 19, "#6a4140");
  box(c, 20, -59, 3, 16, "#ab6151");
  frame(c, 16, -61, 14, 6, "#714e4c");
  box(c, 16, -62, 14, 3, ice);
  for (let i = 0; i < 13; i++) {
    box(c, -i - 3, -38 + i, 7 + i * 2, 2, ink);
    box(c, -i, -38 + i, i * 2 + 1, 1, i % 3 ? timber : plank);
  }
  line(c, -15, -27, -1, -41, ice, 3);
  line(c, 1, -41, 15, -27, "#c4deed", 3);
  if (b.id === "clinic") {
    box(c, -2, -37, 5, 12, "#ff6857");
    box(c, -6, -33, 13, 4, "#ff6857");
  } else if (b.id === "workshop") {
    line(c, -4, -27, 4, -35, ice, 2);
    line(c, 1, -37, 6, -32, ice, 2);
  } else if (b.id === "storage") {
    frame(c, -5, -34, 11, 9, "#d99c53");
    line(c, -4, -33, 4, -27, timber);
  } else windowPane(c, -5, -36, on);
  if (!on) {
    line(c, 14, -10, 25, -20, timber, 3);
    line(c, 14, -19, 25, -11, plank, 2);
  }
  if (on)
    for (let i = 0; i < 5; i++) {
      const a = (i * 6 + t * 9) % 30;
      oval(
        c,
        23 + Math.round(a * 0.4 + Math.sin(a * 0.35) * 2),
        -66 - Math.floor(a),
        2 + Math.floor(a / 6),
        2 + Math.floor(a / 7),
        "#eef8ff7a",
      );
    }
}
function logs(c: Pen) {
  for (let i = 0; i < 3; i++) {
    const x = -9 + (i % 2) * 8;
    frame(c, x, -5 - i * 4, 15, 6, timber);
    box(c, x + 1, -4 - i * 4, 12, 2, plank);
    box(c, x + 3, -2 - i * 4, 5, 1, "#66352a");
    oval(c, x + 12, -3 - i * 4, 3, 3, ink);
    oval(c, x + 12, -3 - i * 4, 2, 2, "#f2bd78");
    box(c, x + 12, -3 - i * 4, 1, 1, timber);
    if (i === 2) {
      box(c, x, -6 - i * 4, 11, 2, ice);
      box(c, x + 2, -4 - i * 4, 3, 1, shade);
    }
  }
}
export function scenery(c: Pen, w: World, b: Item, t: number) {
  const on = !!w.flags[b.id],
    k = b.kind;
  if (k === "orchard") {
    frame(c, -3, -25, 7, 25, timber);
    for (const x of [-13, 0, 12]) {
      const y = -28 + Math.abs(x) * 0.52;
      line(c, 0, -10, x, y, timber, 3);
      oval(c, x, y, 10, 8, "#314e5b");
      oval(c, x, y - 3, 10, 6, ice);
      frame(c, x - 3, y + 3, 5, 5, "#d04b39");
    }
    return;
  }
  if (b.id === "iron") {
    oval(c, 0, -5, 12, 7, ink);
    oval(c, 0, -6, 11, 6, "#586978");
    for (const x of [-6, 1, 5]) {
      frame(c, x - 3, -12, 6, 8, "#a96b4b");
      box(c, x - 2, -11, 3, 2, "#fac596");
    }
    return;
  }
  if (k === "goat") {
    c.save();
    if (b.flight && b.flight.x < b.x) c.scale(-1, 1);
    for (const x of [-8, -4, 4, 8])
      line(c, x, -9, x + (b.flight ? Math.sin(t * 15 + x) * 3 : 0), -2, ink, 3);
    line(c, -9, -13, -13, -17, ice, 3);
    oval(c, 0, -11, 11, 6, ink);
    oval(c, 0, -12, 10, 5, ice);
    oval(c, 0, -10, 9, 3, "#b4aba0");
    line(c, -7, -14, 4, -15, "#e3d8c6", 2);
    c.translate(0, b.alert ? -2 : Math.round(2 * Math.sin(t * 1.8)));
    frame(c, 6, -20, 9, 10, "#e2c8ac");
    box(c, 12, -14, 5, 3, "#57463e");
    line(c, 10, -11, 11, -7, ice, 2);
    line(c, 7, -17, 3, -19, "#775543", 2);
    box(c, 12, -17, 2, 2, ink);
    for (const x of [6, 10]) {
      line(c, x, -20, x - 2, -26, ink, 2);
      line(c, x - 2, -26, x - 5, -27, ink);
      line(c, x, -21, x - 2, -25, "#b89778");
    }
    c.restore();
    return;
  }
  if (k === "apple") {
    for (const x of [-5, 2]) {
      frame(c, x, -8, 7, 7, "#cf4234");
      box(c, x + 1, -7, 2, 2, "#ffd079");
      box(c, x + 3, -10, 4, 2, "#39683c");
    }
    return;
  }
  if (k === "turret") {
    frame(c, -9, -7, 18, 8, "#465a73");
    frame(c, -6, -16, 13, 11, "#667982");
    frame(c, -15, -14, 12, 5, ink);
    box(c, -3, -13, 3, 3, w.stock.fuel && w.ammo ? "#ffc851" : "#a53728");
    return;
  }
  if (k === "lamp") {
    frame(c, -2, -22, 5, 22, timber);
    box(c, -1, -18, 1, 12, plank);
    frame(c, -4, -27, 9, 10, "#863f26");
    box(c, -2, -25, 5, 6, "#ffae3b");
    box(c, -1, -24, 3, 4, "#fff7a0");
    box(c, -5, -29, 11, 3, ink);
    box(c, -4, -30, 9, 2, ice);
    return;
  }
  if (k === "tree" || k === "pine") {
    if (w.flags["cut" + b.id]) {
      frame(c, -4, -4, 9, 5, timber);
      oval(c, 0, -4, 4, 2, "#daa66a");
      return;
    }
    pine(c, hash(b.x, b.y));
    return;
  }
  if (k === "house") {
    if (b.id === "cabin") c.scale(1.22, 1.18);
    if (b.id === "storage") c.scale(0.89, 0.84);
    house(c, b, on, t);
    if (b.id === "storage") {
      c.translate(-29, 3);
      logs(c);
    }
    return;
  }
  oval(c, 0, 0, 9, 3, shadow);
  switch (k) {
    case "rock":
      oval(c, 0, -4, 9, 6, "#557897");
      oval(c, -1, -7, 8, 4, shade);
      oval(c, -2, -9, 6, 3, ice);
      break;
    case "gate":
    case "fence":
      for (const y of [-10, -6]) {
        box(c, -10, y, 21, 4, timber);
        box(c, -10, y, 21, 1, "#c18158");
        if (y === -10) box(c, -10, y - 2, 21, 2, ice);
      }
      for (const x of [-9, 6]) {
        frame(c, x, -14, 5, 15, plank);
        box(c, x, -15, 5, 3, ice);
      }
      if (k === "gate" && on)
        for (let i = -8; i <= 8; i += 4) {
          frame(c, i, -21, 4, 22, "#ca834b");
          box(c, i, -22, 4, 2, ice);
        }
      break;
    case "watch":
      for (const x of [-10, 7]) frame(c, x, -38, 5, 39, plank);
      line(c, -8, -29, 9, -3, ink, 2);
      line(c, -8, -3, 9, -29, ink, 2);
      frame(c, -14, -43, 29, 17, timber);
      windowPane(c, -6, -42, on);
      for (let i = 0; i < 10; i++)
        box(c, -6 - i, -55 + i, 13 + 2 * i, 2, i < 7 ? ice : ink);
      break;
    case "tower":
      for (let j = 0; j < 5; j++) {
        const x = 9 - j,
          y = -j * 13;
        line(c, -x, y, x - 1, y - 13, "#596981", 2);
        line(c, x, y, 1 - x, y - 13, "#596981", 2);
        box(c, -x, y - 12, 2 * x + 2, 2, j % 2 ? "#cb5a4a" : ink);
      }
      line(c, -9, 0, -3, -67, ink, 2);
      line(c, 9, 0, 4, -67, ink, 2);
      box(c, 0, -78, 2, 17, ink);
      frame(c, -14, -60, 12, 8, "#a8bccc");
      box(c, -1, -79, 4, 4, t % 1 < 0.4 ? "#ff6341" : "#823434");
      break;
    case "heater":
    case "generator":
      frame(c, -11, -19, 23, 20, "#354c58");
      frame(c, -10, -17, 21, 12, k === "heater" ? "#af5034" : "#db923d");
      box(c, -9, -20, 18, 3, ice);
      frame(c, 4, -27, 5, 10, "#556478");
      for (let i = -8; i < 0; i += 3) box(c, i, -14, 2, 7, ink);
      box(c, 5, -13, 3, 4, on ? "#7bf3a7" : "#fe4938");
      if (on) box(c, -7, -4, 14, 2, gold);
      break;
    case "tent":
      for (let i = 0; i < 20; i++) {
        box(c, -i, -20 + i, i * 2 + 1, 1, i < 4 ? ice : "#c06438");
        box(c, -i / 2, -20 + i, i, 1, ink);
      }
      break;
    case "pile":
    case "logs":
    case "branch":
      logs(c);
      break;
    case "berry":
    case "ore":
      oval(c, 0, -5, 8, 5, "#306a61");
      for (let i = 0; i < 8; i++)
        box(
          c,
          -6 + hash(i, i) * 12,
          -3 - hash(4, i) * 7,
          3,
          3,
          k === "berry" ? "#db3543" : "#7ecbaa",
        );
      break;
    case "pier":
      oval(c, 0, -2, 11, 6, ice);
      oval(c, 0, -2, 10, 5, "#326b8e");
      line(c, 5, -3, 12, -17, timber, 2);
      break;
    case "tracks":
      for (let i = 0; i < 6; i++)
        box(c, i % 2 ? 2 : -2, -i * 3, 2, 3, "#5084a5");
      break;
    case "bones":
      line(c, -5, -8, 5, -1, ice, 3);
      line(c, 5, -8, -5, -1, ice, 3);
      break;
    case "fire":
      for (let i = 0; i < 10; i++) {
        const x = Math.round(11 * Math.sin(i * 0.63)),
          y = Math.round(5 * Math.cos(i * 0.63));
        oval(c, x, y - 2, 3, 3, ink);
        oval(c, x, y - 3, 2, 2, "#84868b");
      }
      logs(c);
      if (w.heat)
        for (let i = -8; i < 9; i++) {
          const h = Math.round(
            7 +
              8 * Math.cos(i * 0.2) +
              3 * Math.sin(t * 9 + i) +
              3 * Math.sin(t * 6 + i * 0.7),
          );
          box(c, i, -h - 3, 1, h, "#cd3921");
          box(c, i, -h + 1, 1, Math.max(1, h - 4), "#ff8a20");
          box(
            c,
            i,
            -h * 0.6,
            1,
            Math.max(1, Math.round(h * 0.55) - 3),
            "#fff090",
          );
        }
      break;
    default:
      frame(c, -8, -14, 17, 15, k === "book" ? "#437e7b" : "#bc7542");
      frame(c, -6, -12, 13, 11, timber);
      line(c, -5, -11, 5, -3, "#ca8e57", 2);
      line(c, 5, -11, -5, -3, "#ca8e57", 2);
      box(c, -7, -15, 12, 3, ice);
  }
}
