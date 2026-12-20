import { type World, difficulty, rng, log } from "./types";
import { night } from "./clock";

const storm = (w: World) => w.day === 6 || (w.day === 7 && w.minute < 540);
// Sample only when the simulation crosses a three-hour boundary. Rendering
// and reading the HUD must never consume campaign randomness.
export function updateWeather(w: World) {
  const period = Math.floor(w.minute / 180),
    prev = w.front;
  if (prev?.day === w.day && prev.period === period) return;
  const roll = rng(w);
  const sky = storm(w)
    ? "Blizzard"
    : period === 0
      ? w.flags["cold" + w.day]
        ? "Deep freeze"
        : w.flags["snow" + w.day]
          ? "Snowfall"
          : "Clear"
      : roll < 0.08 && w.day > 1
        ? "Blizzard"
        : roll < 0.23
          ? "Deep freeze"
          : roll < 0.67
            ? "Snowfall"
            : "Clear";
  w.front = { day: w.day, period, sky, offset: Math.floor(rng(w) * 7) - 3 };
  if (prev && prev.sky !== sky)
    log(
      w,
      sky +
        " · " +
        temperature(w) +
        "°C" +
        (sky === "Blizzard" ? " · Find shelter." : ""),
    );
}
export const weather = (w: World) =>
  storm(w)
    ? "Blizzard"
    : w.front?.day === w.day
      ? w.front.sky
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
  (night(w) ? 7 : 0) +
  (w.front?.day === w.day ? w.front.offset : 0);
