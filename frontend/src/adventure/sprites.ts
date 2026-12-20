// All sprite coordinates are authored on an integer grid. Frames share one transparent atlas.
export type Pen = CanvasRenderingContext2D;
export const ink = "#132639",
  ice = "#f4fbff",
  shade = "#93b6d4",
  gold = "#ffc45b";
export const coats = [
  "#e28537",
  "#cd4050",
  "#568462",
  "#5778bb",
  "#e9b942",
  "#91573a",
  "#378985",
  "#9c577e",
];
const dark = [
  "#974526",
  "#822840",
  "#2b5244",
  "#364778",
  "#a25f20",
  "#59352c",
  "#21494c",
  "#593051",
];
export function box(
  c: Pen,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
) {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), w, h);
}
export function line(
  c: Pen,
  x: number,
  y: number,
  X: number,
  Y: number,
  color: string,
  width = 1,
) {
  const n = Math.max(1, Math.abs(X - x), Math.abs(Y - y));
  for (let i = 0; i <= n; i++)
    box(c, x + ((X - x) * i) / n, y + ((Y - y) * i) / n, width, width, color);
}
export function oval(
  c: Pen,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
) {
  for (let i = -h; i <= h; i++) {
    const b = Math.round(w * Math.sqrt(1 - (i * i) / (h * h)));
    box(c, x - b, y + i, 2 * b + 1, 1, color);
  }
}
export function frame(
  c: Pen,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  edge = ink,
) {
  box(c, x, y, w, h, edge);
  box(c, x + 1, y + 1, w - 2, h - 2, fill);
}
export function surface(w: number, h: number) {
  const a = document.createElement("canvas");
  a.width = w;
  a.height = h;
  const c = a.getContext("2d")!;
  c.imageSmoothingEnabled = false;
  return c;
}
export const moods = [
  "idle",
  "walk",
  "tool",
  "carry",
  "heal",
  "sit",
  "sleep",
  "pick",
] as const;
export type Mood = (typeof moods)[number];
function person(c: Pen, i: number, dir: number, m: Mood, f: number) {
  const coat = coats[i],
    seam = dark[i],
    skin = [
      "#d99165",
      "#965642",
      "#cf895b",
      "#ecac7e",
      "#f4bb82",
      "#ae6b46",
      "#d29469",
      "#91573a",
    ][i];
  const side = dir === 1 || dir === 2,
    back = dir === 3;
  const sitting = m === "sit" || m === "sleep";
  const step = m === "walk" ? [0, 2, 0, -2][f] : 0;
  if (dir === 1) c.scale(-1, 1);
  if (m === "sleep") {
    c.translate(9, -6);
    c.rotate(-Math.PI / 2);
  }
  // Boots, snow trousers and the wool liner
  frame(c, -5 - step, -6, 5, 6, ink);
  frame(c, 1 + step, -6, 5, 6, ink);
  box(c, -4 - step, -5, 3, 3, "#46617a");
  box(c, 2 + step, -5, 3, 3, "#32475f");
  if (sitting) c.translate(0, 3);
  else if (step || (m === "idle" && f === 3)) c.translate(0, -1);
  if (m === "pick" && f % 2) c.translate(0, 2);
  frame(c, -6, -15, 13, 11, seam);
  box(c, -5, -14, 9, 7, coat);
  box(c, -4, -13, 2, 5, "#ffffff45");
  box(c, side ? 4 : 0, -12, 1, 7, ink);
  box(c, -5, -7, 11, 1, "#41353b");
  box(c, 0, -7, 2, 1, gold);
  const arm = m === "tool" ? [1, -5, -3, 2][f] : m === "heal" ? -3 : step;
  frame(c, -7, -13, 4, 7, coat);
  box(c, -7, -8 + Math.max(0, -step), 4, 3, ink);
  frame(c, 4, -13 + Math.min(0, arm), 4, 7, coat);
  box(c, 5, -8 + arm, 4, 3, ink);
  if (back || side) {
    frame(c, side ? -8 : -5, -14, side ? 5 : 11, 10, "#734c37");
    box(c, side ? -7 : -4, -12, side ? 3 : 9, 2, "#c28853");
  }
  // Hood and face
  box(c, -6, -22, 13, 10, ink);
  box(c, -7, -20, 15, 6, ink);
  box(c, -5, -22, 11, 9, seam);
  box(c, -6, -19, 13, 5, coat);
  if (!back) {
    const x = side ? -1 : -4;
    box(c, x - 1, -19, 11 - (side ? 2 : 0), 6, "#563531");
    box(c, x, -18, side ? 7 : 9, 6, skin);
    box(c, x, -14, side ? 7 : 9, 2, "#be7049");
    box(c, x + 2, -17, 1, m === "sleep" ? 1 : 2, ink);
    box(c, x + 6, -17, 1, 2, ink);
    box(c, x + 3, -14, 3, 1, "#943f32");
    if ([0, 2, 5].includes(i)) {
      box(c, x, -14, side ? 7 : 9, 3, i === 2 ? "#c1b4a1" : "#52332d");
      box(c, x + 3, -14, 3, 1, "#cc9270");
    }
  }
  const cap = [
    "#374355",
    "#e4dcd4",
    "#6b493f",
    "#394565",
    "#ce7b31",
    "#8e3d32",
    "#283b55",
    "#422b41",
  ][i];
  frame(c, -6, -23, 13, 5, cap);
  box(c, -4, -24, 9, 2, ink);
  box(c, -4, -23, 9, 2, cap);
  box(c, -6, -20, 14, 2, cap);
  box(c, -4, -22, 7, 1, "#ffffff49");
  if (i === 0 || i === 3) {
    frame(c, -4, -22, 11, 4, "#537589");
    box(c, -3, -21, 3, 1, "#b7edf9");
    box(c, 3, -21, 3, 1, "#b7edf9");
    box(c, 1, -21, 1, 2, ink);
  }
  if (i === 1) {
    box(c, 0, -23, 1, 4, "#c6383c");
    box(c, -1, -22, 3, 1, "#c6383c");
  }
  if (i === 2 || i === 4) {
    frame(c, -7, -21, 3, 6, cap);
    frame(c, 6, -21, 3, 5, cap);
  }
  if (i === 3) {
    box(c, -8, -17, 3, 7, "#312838");
    box(c, -10, -12, 4, 3, "#312838");
  }
  box(c, -5, -12, 11, 2, i === 3 ? "#e56b42" : "#f1d8a6");
  // Knit ribbing, folded collars and individual jacket details.
  for (let a = -4; a <= 4; a += 2) box(c, a, -23, 1, 2, "#ffffff21");
  box(c, -4, -12, 6, 1, "#fff3cd");
  box(c, 3, -11, 2, 3, seam);
  if (!back) {
    const cheek = side ? 3 : 0;
    box(c, cheek, -16, 2, 1, "#ffd09d");
    box(c, cheek - 3, -15, 2, 1, "#cb6c54");
    box(c, cheek + 2, -15, 2, 1, "#cb6c54");
    if (side) box(c, 6, -16, 2, 2, skin);
    if (i === 1 || i === 3)
      line(c, side ? -2 : -5, -18, side ? -3 : -5, -14, "#422f38", 2);
    if (m === "sleep") box(c, cheek - 2, -16, 5, 1, skin);
    else box(c, cheek - 2, -18, 2, 1, "#623e35");
  }
  if (!side && !back) {
    box(c, -4, -10, 3, 2, seam);
    box(c, -4, -10, 3, 1, "#ffffff70");
    box(c, 2, -10, 2, 2, i === 2 ? "#cec4a3" : seam);
  }
  box(c, -6, -8, 2, 1, "#ceb499");
  if (m === "carry") {
    for (let j = 0; j < 3; j++) {
      frame(c, -6, -13 + j * 3, 15, 4, "#8c4a2c");
      box(c, 5, -12 + j * 3, 3, 2, "#e3a459");
    }
  }
  if (m === "heal") {
    frame(c, 4, -13, 9, 8, ice);
    box(c, 8, -12, 1, 6, "#d74138");
    box(c, 6, -10, 5, 2, "#d74138");
  }
  if (m === "tool") {
    const x = [16, 9, 12, 16][f],
      y = [-7, -21, -17, -8][f];
    line(c, 5, -6 + arm, x, y, ink, 2);
    line(c, 5, -6 + arm, x, y, "#b86f3c");
    frame(c, x - 2, y - 3, 6, 6, "#829db2");
    box(c, x + 2, y - 2, 1, 4, ice);
  }
}
export function atlas() {
  const c = surface(40 * 16, 36 * 8 * moods.length);
  for (let i = 0; i < 8; i++)
    moods.forEach((m, j) => {
      for (let d = 0; d < 4; d++)
        for (let f = 0; f < 4; f++) {
          c.save();
          c.translate((d * 4 + f) * 40 + 19, (i * moods.length + j) * 36 + 32);
          person(c, i, d, m, f);
          c.restore();
        }
    });
  return c.canvas;
}
export function sprite(
  c: Pen,
  sheet: HTMLCanvasElement,
  i: number,
  d: number,
  m: Mood,
  f: number,
  x: number,
  y: number,
) {
  c.drawImage(
    sheet,
    (d * 4 + f) * 40,
    (i * moods.length + moods.indexOf(m)) * 36,
    40,
    36,
    x - 19,
    y - 32,
    40,
    36,
  );
}
export function predator(
  c: Pen,
  bear: boolean,
  flip: boolean,
  f: number,
  boar = false,
) {
  c.save();
  if (flip) c.scale(-1, 1);
  const hide = boar ? "#754736" : bear ? "#704334" : "#62768d",
    lit = boar ? "#cd9875" : bear ? "#a16d46" : "#b7cbd4";
  const h = bear ? 10 : 6;
  for (let i = 0; i < 4; i++) {
    const x = i * 6 - 11 + (f % 2 ? (i % 2 ? 2 : -2) : 0);
    frame(c, x, -9, bear ? 6 : 4, 9, hide);
    box(c, x, -2, bear ? 6 : 4, 2, ink);
  }
  if (!bear && !boar) {
    line(c, -10, -10, -20, -6, ink, 4);
    line(c, -10, -10, -19, -6, hide, 3);
  }
  oval(c, -2, -6 - h, bear ? 16 : 12, h, ink);
  oval(c, -2, -6 - h, bear ? 15 : 11, h - 1, hide);
  for (let x = -10; x <= 6; x += 3)
    line(c, x, -6 - 2 * h + 2, x + 3, -6 - 2 * h + 3 + (x % 2), lit);
  if (boar) {
    for (let i = -6; i <= 8; i += 2) line(c, i, -17, i - 2, -21, ink, 2);
    oval(c, 9, -12, 8, 7, ink);
    oval(c, 9, -12, 7, 6, hide);
    box(c, 11, -14, 2, 2, gold);
    frame(c, 14, -11, 7, 6, "#c77f68");
    line(c, 13, -7, 17, -12, ice, 2);
    c.restore();
    return;
  }
  oval(c, 6, -8 - h, 6, h - 1, lit);
  frame(c, 5, -9 - h * 2, 13, h + 7, hide);
  for (const x of [5, 13]) {
    frame(c, x, -12 - h * 2, 5, bear ? 5 : 7, hide);
    if (!bear) box(c, x + 1, -14 - h * 2, 2, 3, ink);
  }
  if (bear) {
    oval(c, 1, -22, 8, 7, hide);
    oval(c, 6, -30, 3, 3, ink);
    oval(c, 6, -30, 2, 2, "#a46646");
  } else {
    line(c, 6, -22, 6, -27, ink, 2);
    line(c, 6, -27, 10, -21, ink);
    line(c, 6, -24, 8, -21, "#d6ac94");
    for (let j = 0; j < 3; j++)
      line(c, 9, -14 + j * 2, 4 - j, -12 + j * 2, ice);
    box(c, -19, -6, 4, 2, ice);
  }
  line(c, 10, -7 - h * 2, 14, -6 - h * 2, ink);
  box(c, 12, -5 - h * 2, 3, 2, "#ffbd55");
  frame(c, 12, -5 - h, 10, 5, lit);
  box(c, 19, -5 - h, 3, 3, ink);
  c.restore();
}
