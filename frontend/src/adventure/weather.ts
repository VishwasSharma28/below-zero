import { type World, difficulty } from "./types";
import { night } from "./clock";
export const weather = (w: World) =>
  w.day === 6 || (w.day === 7 && w.minute < 540)
    ? "Blizzard"
    : w.flags["cold" + w.day]
      ? "Deep freeze"
      : w.flags["snow" + w.day]
        ? "Snowfall"
        : "Clear";
export const temperature = (w: World) =>
  ({ Clear: -8, Snowfall: -14, "Deep freeze": -21, Blizzard: -29 })[
    weather(w)
  ] -
  difficulty[w.difficulty].cold -
  (night(w) ? 7 : 0);
