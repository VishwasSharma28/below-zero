import type { World } from "./types";
export const hour = (w: World) => (6 + Math.floor(w.minute / 60)) % 24;
export const time = (w: World) =>
  String(hour(w)).padStart(2, "0") +
  ":" +
  String(Math.floor(w.minute % 60)).padStart(2, "0");
export const phase = (w: World) =>
  w.minute < 300
    ? "Morning"
    : w.minute < 600
      ? "Afternoon"
      : w.minute < 720
        ? "Evening"
        : "Night";
export const night = (w: World) => w.minute >= 720;
export const rates = [1, 3, 8, 24];
export const minutesPerSecond = 1.2;
