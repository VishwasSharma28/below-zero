import { actor, type World, log } from "./types";
const key = "below-zero:lessons";
export const lessons = [
  "Walk with WASD or click open snow. The gold marker follows your agent.",
  "Press 5 for the Builder. Switch with 1–5 while jobs continue. The Doctor heals, Scout explores, Hunter Gatherer hunts and Engineer crafts.",
  "Press T and choose Logs. Wait for the fallen wood to enter community stock.",
  "Open the inventory at the top or press I. Loose items are shared immediately. Bulk loads travel to a teal checkpoint.",
  "Select 5 and use T → Light fire. Reserve wood for heating. The plus signs mark plots for bunks, fences and a workshop.",
  "Select 1 and open T to inspect crafting. Have the Hunter Gatherer Chop and Mine, then the Builder can build a Workshop for rods, armour and weapons.",
  "Press Tab for needs and rations. Forage until you have rounds or a bow and arrows to hunt, fetch water from the ice hole and order Sleep individually at dusk. Choose Sleep in sleeping quarters for better rest.",
];
export function firstTime() {
  try {
    return !localStorage.getItem(key);
  } catch {
    return true;
  }
}
export function finish(w: World) {
  w.tutorial = undefined;
  try {
    localStorage.setItem(key, "1");
  } catch {}
}
export function teach(w: World, panel: string) {
  const i = w.tutorial;
  if (i === undefined) return;
  const p = actor(w);
  if (
    [
      p.moving,
      w.selected === 4,
      w.stock.wood > 0 || w.flags.fire,
      panel === "inventory",
      w.heat,
      panel === "orders" && w.selected === 0,
      panel === "crew",
    ][i]
  ) {
    w.tutorial = i + 1;
    if (w.tutorial >= lessons.length) {
      finish(w);
      log(w, "Field training complete. Keep everyone warm until dawn.");
    }
  }
}
