import { type World, type Supply, log, rng } from "./types";
import { landmark, base } from "./geography";
import { route, follow } from "./navigation";
import { night } from "./clock";

export function guests(w: World) {
  return (w.guests ??= base
    .filter((b) => b.kind === "npc")
    .map((b) => ({ ...b, face: 0, moving: false, path: [], destination: "" })));
}
export function neighbours(w: World, dt: number) {
  const group = guests(w);
  if (!w.flags["visit" + w.day] && w.minute >= 160) {
    w.flags["visit" + w.day] = true;
    if (w.day === 1 || rng(w) < 0.52) {
      const point = w.checkpoints.find((c) => c.x < 20) ?? w.checkpoints[0];
      group.push({
        ...point,
        id: "merchant",
        kind: "npc",
        label: "Mira",
        path: [],
        moving: false,
        face: 0,
        destination: "",
      });
      w.flags.diamondSold = w.flags.emeraldSold = false;
      log(w, "Mira is walking to the cabin. Trade for gems before dusk.");
    }
  }
  for (const g of group) {
    if (g.id === "merchant") {
      const dest = night(w) ? "camp" : "cabin";
      if (g.destination !== dest) {
        g.path = route(g, landmark(dest), 1.42, w);
        g.destination = dest;
      }
      follow(g, dt * 1.65, w);
      if (night(w) && !g.path.length) {
        group.splice(group.indexOf(g), 1);
        log(w, "Mira has left the valley.");
      }
      continue;
    }
    if (!w.flags[g.id]) continue;
    const dest = night(w)
      ? g.id === "ren"
        ? "north"
        : "bunks"
      : g.id === "ivan"
        ? w.minute < 270
          ? "storage"
          : "camp"
        : g.id === "aya"
          ? "pier"
          : "relay";
    if (g.destination !== dest) {
      g.path = route(g, landmark(dest), 1.42, w);
      g.destination = dest;
    }
    follow(g, dt * 1.85, w);
    if (!g.path.length && dest === "storage" && !w.flags["gift" + w.day]) {
      w.flags["gift" + w.day] = true;
      w.stock.food = Math.min(999, w.stock.food + 4);
      log(w, "Ivar delivered four portions of game.");
    }
  }
}
export const people: Record<
  string,
  { name: string; line: string; offer: string; after: string }
> = {
  ivan: {
    name: "Ivar · Trapper",
    line: "I took the long way round to lay snares. My daughter went ahead. Spare a meal and I'll share the catch.",
    offer: "Trade 3 food for daily game",
    after:
      "She's alive. I heard her whistle over the wind. I'll leave four portions each morning.",
  },
  aya: {
    name: "Aya · Ice surveyor",
    line: "One step and the shelf gave way. My ankle's a mess. Help me and I'll mark a safe crossing.",
    offer: "Use 2 medicine to rescue Aya",
    after: "Follow the blue ice. I can keep the others off the weak spots.",
  },
  ren: {
    name: "Ren · Radio operator",
    line: "That signal is mine. I sent everyone to the school when the mine flooded. The transmitter is nearly empty.",
    offer: "Give 3 fuel for a radio guide",
    after:
      "I can guide the others across. Bring one of your crew to Northhaven for the last dawn.",
  },
};
export function help(w: World, id: string) {
  const resource = id === "ivan" ? "food" : id === "aya" ? "medicine" : "fuel";
  const cost = id === "aya" ? 2 : 3;
  if (w.flags[id]) return;
  if (w.stock[resource] < cost) {
    log(w, "Need " + cost + " " + resource + ".");
    return;
  }
  w.stock[resource] -= cost;
  w.flags[id] = true;
  if (id === "ren") {
    w.flags.relay = true;
    w.flags.north = true;
  }
  w.crew.forEach((c) => (c.morale = Math.min(100, c.morale + 12)));
  log(w, people[id].after);
}

export const trades: [Supply, number, Supply, number, string?][] = [
  ["iron", 4, "emeralds", 1, "emeraldSold"],
  ["parts", 2, "diamonds", 1, "diamondSold"],
  ["emeralds", 1, "medicine", 5],
  ["diamonds", 1, "fuel", 18],
  ["emeralds", 1, "food", 16],
  ["diamonds", 1, "parts", 3],
];
export function trade(w: World, id: string, i: number) {
  const g = guests(w).find((a) => a.id === id);
  if (
    !g ||
    Math.hypot(g.x - w.crew[w.selected].x, g.y - w.crew[w.selected].y) > 1.6 ||
    !trades[i]
  )
    return false;
  const [give, n, get, m, limit] = trades[i];
  if (
    (limit && (id !== "merchant" || w.flags[limit])) ||
    w.stock[give] < n ||
    w.stock[get] + m > 999
  )
    return false;
  w.stock[give] -= n;
  w.stock[get] += m;
  if (limit) w.flags[limit] = true;
  log(w, g.label + " traded " + m + " " + get + " for " + n + " " + give + ".");
  return true;
}
