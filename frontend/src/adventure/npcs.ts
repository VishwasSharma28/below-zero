import { type World, log } from "./types";
import { landmark, base } from "./geography";
import { route, follow } from "./navigation";
import { night } from "./clock";

export function guests(w: World) {
  return (w.guests ??= base
    .filter((b) => b.kind === "npc")
    .map((b) => ({ ...b, face: 0, moving: false, path: [], destination: "" })));
}
export function neighbours(w: World, dt: number) {
  for (const g of guests(w)) {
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
