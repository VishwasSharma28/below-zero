import { create as store } from "zustand";
import { create, tick } from "./world";
import {
  type World,
  type Mode,
  actor,
  dist,
  type Cue,
  type Person,
  log,
} from "./types";
import { type View } from "./render";
import { display } from "./display";
import { checkpoint, load, resume, conversation } from "./persistence";
import { interact, moveTo, select, nearby, cancel } from "./controller";
import { weather } from "./weather";
import { landmark, index } from "./geography";
import { Soundscape } from "./audio";
import { known } from "./exploration";
import { assign } from "./ai";
import { strike } from "./wildlife";
import { rates } from "./clock";
export type Panel =
  | ""
  | "pause"
  | "crew"
  | "orders"
  | "map"
  | "journal"
  | "npc"
  | "guide"
  | "choice"
  | "end"
  | "replace";
export const useSession = store<{
  frame: number;
  panel: Panel;
  menu: boolean;
  saved: string;
  loading: boolean;
}>(() => ({ frame: 0, panel: "", menu: true, saved: "", loading: false }));
export const update = useSession.setState;
export const current = useSession.getState;
export const sound = new Soundscape();
export let world: World = create();
export let npc = "";
let view: View;
const keys = new Set<string>();
let speed = 0,
  paused = false,
  lastLocal = 0,
  lastRemote = 0;
export const rate = () => (paused ? 0 : rates[speed]);
export function speedUp() {
  paused = false;
  speed = (speed + 1) % rates.length;
  redraw();
}
export function toggle() {
  paused = !paused;
  keys.clear();
  redraw();
}
export function redraw() {
  update({ frame: current().frame + 1 });
}
export function save(sync = true) {
  if (current().menu) return;
  lastLocal = performance.now();
  if (sync) lastRemote = lastLocal;
  const id = world.id;
  checkpoint(world, sync, (saved) => {
    if (world.id === id) update({ saved });
  });
}
export function open(panel: Panel) {
  keys.clear();
  if (panel === "pause") save();
  update({ panel });
}
export function menu() {
  save();
  update({ menu: true, panel: "", saved: "" });
  world = create();
  keys.clear();
}
export async function begin(difficulty: Mode, continuing = false) {
  if (current().loading) return;
  update({ loading: true });
  sound.enable();
  const stored = continuing && load();
  world = stored ? await resume(stored) : create(difficulty);
  speed = 0;
  paused = false;
  keys.clear();
  view.cam = { x: actor(world).x * 20, y: actor(world).y * 20 };
  update({
    menu: false,
    loading: false,
    panel: world.ending
      ? "end"
      : world.day === 7 && !world.decision
        ? "choice"
        : "",
  });
  save();
}
export function switchTo(i: number) {
  select(world, i);
  redraw();
  save(false);
}
export const fx = {
  fire(speaker: string) {
    const campaign = world,
      day = world.day;
    void conversation(world, speaker, weather(world))
      .catch(() => ({
        line: "One more night. We'll see it through.",
        source: "Local fallback",
      }))
      .then((reply) => {
        if (world !== campaign || world.day !== day || world.ending) return;
        log(world, speaker + ": " + reply.line + " · " + reply.source);
        sound.play("message");
        save();
      });
  },
  sound: (cue: Cue) => sound.play(cue),
  tracks: (p: { x: number; y: number }, animal: boolean) => {
    view.tracks.push({ x: p.x, y: p.y, animal, born: view.t });
  },
};
export function action(item = nearby(world)) {
  const id = interact(world, fx, item);
  if (id) {
    npc = id;
    open("npc");
  }
  redraw();
  save(false);
}
export function destination(x: number, y: number) {
  if (!known(world).has(index({ x, y }))) {
    log(world, "Explore closer before setting a route.");
    return;
  }
  moveTo(world, { x, y });
  open("");
  redraw();
}
export function command(p: Person, job: Person["task"]) {
  if (job === "Idle" && actor(world) === p) cancel(world);
  else if (!assign(world, p, job)) {
    redraw();
    return;
  }

  save();
  open("");
}
export function boot(host: HTMLElement, v: View) {
  view = v;
  const resize = () => view.resize(innerWidth, innerHeight);
  resize();
  view.draw(world, 0, true);
  let present = () => {};
  void display(host, view).then((fn) => {
    present = fn;
  });
  window.addEventListener("resize", resize);
  const norm = (e: KeyboardEvent) => e.key.toLowerCase();
  window.addEventListener("keydown", (e) => {
    if (
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      (e.key !== "Escape" &&
        (e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLSelectElement))
    )
      return;
    const key = norm(e),
      { panel, menu } = current();
    if (key === "escape" && !["end", "choice"].includes(panel)) {
      if (!menu || panel) open(panel ? "" : "pause");
      return;
    }
    if (menu) return;
    if (panel) {
      if (
        (key === "m" && panel === "map") ||
        (key === "tab" &&
          panel === "crew" &&
          !e.shiftKey &&
          e.target === document.body)
      ) {
        e.preventDefault();
        open("");
      }
      return;
    }
    if (
      ![
        "w",
        "a",
        "s",
        "d",
        "arrowup",
        "arrowdown",
        "arrowright",
        "arrowleft",
        "shift",
        "e",
        " ",
        "1",
        "2",
        "3",
        "4",
        "5",
        "tab",
        "m",
        "t",
        "p",
        "j",
        "f",
        "h",
        "+",
        "-",
      ].includes(key) ||
      (e.shiftKey && key === "tab")
    )
      return;
    if (key === " " && e.target instanceof HTMLButtonElement) return;
    e.preventDefault();
    if (e.repeat) return;
    keys.add(key);
    if (/^[1-5]$/.test(key)) switchTo(Number(key) - 1);
    if (key === "e" || key === " ") action();
    if (key === "tab") open("crew");
    if (key === "m") open("map");
    if (key === "t") open("orders");
    if (key === "j") open("journal");
    if (key === "p") toggle();
    if (key === "f" && !strike(world, actor(world), fx))
      log(world, "No predator in range.");
    if (key === "h") {
      const p = actor(world);
      if (p.hidden) p.hidden = false;
      else if (
        ["cabin", "clinic", "storage", "workshop", "bunks", "north"].some(
          (id) =>
            (world.flags[id] || id === "north") && dist(p, landmark(id)) < 3,
        )
      ) {
        assign(world, p, "Idle");
        p.hidden = true;
      } else log(world, "Move beside a building to hide.");
    }
    if (key === "+" || key === "-") {
      view.zoom = Math.min(
        1.6,
        Math.max(0.75, view.zoom + (key === "+" ? 0.1 : -0.1)),
      );
      resize();
    }
  });
  window.addEventListener("keyup", (e) => keys.delete(norm(e)));
  window.addEventListener("pagehide", () => save());
  window.addEventListener("blur", () => {
    keys.clear();
    save();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && !current().menu && !current().panel) open("pause");
  });
  document.addEventListener("click", (e) => {
    if ((e.target as Element).closest("button")) {
      sound.play("click");
      if ((e as MouseEvent).detail)
        document.activeElement instanceof HTMLButtonElement &&
          document.activeElement.blur();
    }
  });
  host.addEventListener("pointerdown", (e) => {
    if (current().menu || current().panel) return;
    const dest = v.point(e.clientX / innerWidth, e.clientY / innerHeight);
    const b = nearby(world, dest, 0.78);
    if (b && known(world).has(index(b))) action(b);
    else moveTo(world, dest);
  });
  let last = performance.now(),
    acc = 0,
    hud = 0;
  function frame(now: number) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(0.2, (now - last) / 1000);
    if (elapsed < 0.015) return;
    last = now;
    const state = current(),
      w = world;
    if (!state.menu && !state.panel && !paused) {
      acc += elapsed * rates[speed];
      const event = w.log[0];
      while (acc >= 1 / 30) {
        tick(w, 1 / 30, keys, fx);
        acc -= 1 / 30;
      }
      if (w.ending) open("end");
      else if (w.day === 7 && !w.decision) open("choice");
      if (now - lastRemote > 5500 || w.ending || current().panel === "choice")
        save();
      else if (now - lastLocal > 900 || event !== w.log[0]) save(false);
    }
    if (now - hud > 130) {
      hud = now;
      if (!state.menu && !state.panel) redraw();
      sound.update(
        weather(w) === "Blizzard",
        w.heat && dist(actor(w), landmark("fire")) < 5,
      );
    }
    view.draw(w, state.panel || paused ? 0 : elapsed, state.menu);
    present();
  }
  requestAnimationFrame(frame);
}
