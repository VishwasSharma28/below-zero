import { useEffect, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Compass,
  Cross,
  Flame,
  Heart,
  House,
  Logs,
  Map as MapIcon,
  MountainSnow,
  Pause,
  Play,
  Radio,
  Settings2,
  SkipForward,
  Snowflake,
  Users,
  Volume2,
  VolumeX,
  Wheat,
  X,
  Zap,
} from "lucide-react";
import {
  actor,
  difficulty,
  tasks,
  type Mode,
  type Person,
  dist,
} from "./types";
import {
  world as w,
  open,
  useSession,
  current,
  save,
  boot,
  toggle,
  rate,
  speedUp,
  menu,
  sound,
  redraw,
  action,
  npc,
  begin,
  switchTo,
  command,
  destination,
} from "./session";
import { load } from "./persistence";
import { View, drawMap } from "./render";
import { sprite } from "./sprites";
import { nearby } from "./controller";
import { area, landmark, H, W } from "./geography";
import { time, phase } from "./clock";
import { temperature, weather } from "./weather";
import { help, people } from "./npcs";
import { woodCost } from "./resources";
import "@fontsource/barlow-condensed/700.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/600.css";
import "./style.css";

const view = new View();
function Portrait({ i }: { i: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!.getContext("2d")!;
    c.clearRect(0, 0, 22, 22);
    sprite(c, view.sheet, i, 0, "idle", 0, 11, 26);
  }, [i]);
  return <canvas ref={ref} width="22" height="22" />;
}
function AudioButton() {
  return (
    <button
      className="square"
      title={sound.muted ? "Enable audio" : "Mute audio"}
      aria-label="Audio"
      onClick={() => {
        sound.enable();
        sound.muted = !sound.muted;
        redraw();
      }}
    >
      {sound.muted ? <VolumeX /> : <Volume2 />}
    </button>
  );
}
function Start() {
  const [mode, choose] = useState<Mode>("Normal");
  const levels = Object.keys(difficulty) as Mode[];
  const [old] = useState(() => load());
  const cycle = (n: number) =>
    choose(levels[(levels.indexOf(mode) + n + 3) % 3]);
  return (
    <div className="intro">
      <header>
        <strong>
          <MountainSnow size={32} /> OUTPOST 07
        </strong>
        <AudioButton />
      </header>
      <main>
        <div className="kicker">
          <i /> THE LAST SIGNAL
        </div>
        <h1>
          BELOW
          <br />
          ZERO<b>°</b>
        </h1>
        <p>
          Five survivors. Seven days. A faint radio signal from beyond the
          mountains.
        </p>
        <div className="startbuttons">
          {old && (
            <button
              className="primary"
              disabled={current().loading}
              onClick={() => begin(mode, true)}
            >
              Continue · Day {old.day}
              <ArrowRight />
            </button>
          )}
          <div className="difficulty">
            <button aria-label="Previous difficulty" onClick={() => cycle(-1)}>
              <ChevronLeft />
            </button>
            <button aria-label={"Difficulty " + mode} onClick={() => cycle(1)}>
              <strong>{mode}</strong>
              <small>{difficulty[mode].title}</small>
            </button>
            <button aria-label="Next difficulty" onClick={() => cycle(1)}>
              <ChevronRight />
            </button>
          </div>
          <button
            className={old ? "secondary" : "primary"}
            disabled={current().loading}
            onClick={() => (old ? open("replace") : begin(mode))}
          >
            New expedition <ArrowRight />
          </button>
          <button className="guide" onClick={() => open("guide")}>
            <BookOpen /> How to play
          </button>
        </div>
      </main>
      <footer>
        <span>78°13′ N &nbsp; 15°38′ E</span>
        <a href="?classic">Classic campaign ↗</a>
      </footer>
      {current().panel === "replace" && (
        <Modal title="Replace save?">
          <p>Your current expedition will be replaced on this device.</p>
          <button className="primary" onClick={() => begin(mode)}>
            Start on {mode}
            <ArrowRight />
          </button>
        </Modal>
      )}
    </div>
  );
}
function Vital({
  icon,
  value,
  title,
}: {
  icon: ReactNode;
  value: number;
  title: string;
}) {
  return (
    <span title={title} className={"vital " + (value < 25 ? "critical" : "")}>
      {icon}
      {Math.round(value)}
    </span>
  );
}
function Stats({ p }: { p: Person }) {
  return (
    <div className="vitals">
      <Vital icon={<Heart />} title="Health" value={p.health} />
      <Vital icon={<Zap />} title="Energy" value={100 - p.fatigue} />
      <Vital icon={<Flame />} title="Warmth" value={p.warmth} />
      <span
        title="Hunger · lower is better"
        className={p.hunger >= 70 ? "critical" : ""}
      >
        <Wheat />
        {Math.round(p.hunger)}
      </span>
    </div>
  );
}
function HUD() {
  const p = actor(w),
    b = nearby(w),
    threat = w.beasts.find((a) => dist(a, p) < 5);
  return (
    <>
      <div className="hud top">
        <div className="slab clock">
          <Snowflake />
          <div>
            <strong>
              Day {w.day} / 7 &nbsp; {time(w)}
            </strong>
            <small>
              {phase(w)} · {temperature(w)}°C · {weather(w)}
            </small>
          </div>
        </div>
        <div className="slab stock">
          {(
            [
              ["food", Wheat],
              ["wood", Logs],
              ["fuel", Flame],
              ["medicine", Cross],
            ] as const
          ).map(([k, Icon]) => (
            <span title={k} key={k}>
              <Icon />
              {w.stock[k]}
            </span>
          ))}
        </div>
        <div className="slab controls">
          <button
            aria-label={rate() ? "Pause time" : "Resume time"}
            title="P · Pause"
            onClick={toggle}
          >
            {rate() ? <Pause /> : <Play />}
          </button>
          <button title="Time speed" onClick={speedUp}>
            <SkipForward />
            {rate() || 1}×
          </button>
          <AudioButton />
          <button
            title="Esc · Menu"
            aria-label="Pause menu"
            onClick={() => open("pause")}
          >
            <Settings2 />
          </button>
        </div>
      </div>
      <div className="transmission">
        <strong>
          <Radio /> {area(p)}
        </strong>
        <div>{w.story}</div>
      </div>
      <div className="nav slab">
        <button title="M · Map" onClick={() => open("map")}>
          <MapIcon />
          <small>M</small>
        </button>
        <button title="Tab · Survivors" onClick={() => open("crew")}>
          <Users />
          <small>Tab</small>
        </button>
        <button title="J · Journal" onClick={() => open("journal")}>
          <BookOpen />
          <small>J</small>
        </button>
      </div>
      {!rate() && (
        <button className="paused slab" onClick={toggle}>
          Paused · Resume
        </button>
      )}
      <div className="bottom hud">
        <div className="crewBlock">
          <div className="roster">
            {w.crew.map((c, i) => (
              <button
                title={c.name + " · " + c.action}
                aria-label={c.name}
                className={i === w.selected ? "chosen" : ""}
                key={c.name}
                disabled={!c.health}
                onClick={() => switchTo(i)}
              >
                <Portrait i={i} />
                <b>{i + 1}</b>
                <i style={{ width: c.health + "%" }} />
              </button>
            ))}
          </div>
          <button
            className="slab active"
            title="T · Assign a task"
            onClick={() => open("orders")}
          >
            <div>
              <strong>{p.name}</strong> · {p.role}
              <small>
                {p.hidden
                  ? "In cover"
                  : p.cargo
                    ? "Carrying " + p.cargo.qty + " " + p.cargo.kind
                    : p.moving
                      ? "Walking · " + p.action
                      : p.action}{" "}
                · {p.task}
              </small>
              <Stats p={p} />
            </div>
            <span>
              <kbd>T</kbd> Tasks
            </span>
          </button>
        </div>
        <div className="prompt">
          {p.progress > 0 && p.duration > 0 && (
            <progress max={p.duration} value={p.progress} />
          )}
          <button className="slab" onClick={() => action()}>
            <kbd>{threat ? "F" : "E"}</kbd>
            {threat
              ? "Defend · " + w.ammo + " flares"
              : p.cargo
                ? "Deliver to storage"
                : b
                  ? (b.kind === "tree" ? "Chop pine" : b.label) +
                    (woodCost[b.id] && !w.flags[b.id]
                      ? " · " + woodCost[b.id] + " wood"
                      : "")
                  : "Interact"}
          </button>
        </div>
        <button className="slab feed" onClick={() => open("journal")}>
          <small>{current().saved || "Saving"} · Journal</small>
          {w.log[0]}
        </button>
      </div>
    </>
  );
}
function Modal({
  title,
  children,
  lock = false,
}: {
  title: string;
  children: ReactNode;
  lock?: boolean;
}) {
  return (
    <div
      className="veil"
      onMouseDown={(e) => {
        if (!lock && e.target === e.currentTarget) open("");
      }}
    >
      <section role="dialog" aria-modal="true" aria-label={title}>
        <header>
          <h2>{title}</h2>
          {!lock && (
            <button aria-label="Close" onClick={() => open("")}>
              <X />
            </button>
          )}
        </header>
        {children}
      </section>
    </div>
  );
}
function Chart() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    drawMap(ref.current!.getContext("2d")!, w);
  }, []);
  return (
    <Modal title="Trail map">
      <canvas
        className="chart"
        width={W * 5}
        height={H * 5}
        ref={ref}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          destination(
            Math.floor(((e.clientX - r.left) / r.width) * W),
            Math.floor(((e.clientY - r.top) / r.height) * H),
          );
        }}
      />
      <p>
        Gold marks {actor(w).name}. Red dots mark predators. Click explored
        terrain to set a destination. Cross the pass north, then turn east for
        Northhaven.
      </p>
    </Modal>
  );
}
const jobs: Record<string, string> = {
  Auto: "Work by specialty",
  Repair: "Restore buildings",
  Treat: "Reach the injured",
  Chop: "Fell a nearby pine",
  Forage: "Find food or fish",
  Explore: "Trace the lost signal",
  Haul: "Deliver loose supplies",
  Rest: "Sleep in the bunks",
  Watch: "Guard the tower",
  Guard: "Defend the gate",
  "Warm up": "Join the fire",
  Idle: "Cancel & drop cargo",
};
function Panel() {
  const panel = current().panel,
    p = actor(w);
  if (!panel || panel === "replace") return null;
  if (panel === "map") return <Chart />;
  if (panel === "crew")
    return (
      <Modal title="Survivors">
        <label>
          Meal portions{" "}
          <select
            style={{ background: "#182938", padding: 6 }}
            value={w.rations ?? "Standard"}
            onChange={(e) => {
              w.rations = e.target.value as typeof w.rations;
              save();
              redraw();
            }}
          >
            <option value="Lean">Lean · wait until hungry</option>
            <option value="Standard">Standard · one serving</option>
            <option value="Extra">Extra · seconds if hungry</option>
          </select>
        </label>
        {w.crew.map((s, i) => (
          <button
            className="row"
            disabled={!s.health}
            key={s.name}
            onClick={() => {
              switchTo(i);
              open("orders");
            }}
          >
            <Portrait i={i} />
            <div>
              <strong>
                {s.name} · {s.role}
              </strong>
              <small>
                {s.trait} · {s.health ? s.action : "Lost"} · Morale{" "}
                {Math.round(s.morale)}
              </small>
              <Stats p={s} />
            </div>
            <ChevronRight />
          </button>
        ))}
      </Modal>
    );
  if (panel === "orders")
    return (
      <Modal title={p.name + " · Orders"}>
        <Stats p={p} />
        <p>
          {p.trait} {p.role.toLowerCase()} · Experience {p.rank}/10 · {p.action}
        </p>
        <div className="tasks">
          {tasks.map((job) => (
            <button
              key={job}
              className={job === p.task ? "selected" : ""}
              onClick={() => command(p, job)}
            >
              <strong>{job}</strong>
              <small>{jobs[job]}</small>
            </button>
          ))}
        </div>
        <label>
          <input
            type="checkbox"
            checked={p.priority}
            onChange={() => {
              p.priority = !p.priority;
              redraw();
            }}
          />{" "}
          High priority · Work through evening and storms
        </label>
        <p>
          Orders continue after switching. Walking takes manual control. Workers
          rest at high fatigue.
        </p>
      </Modal>
    );
  if (panel === "journal")
    return (
      <Modal title="Field journal">
        <h3>
          Day {w.day} · {time(w)}
        </h3>
        <p>{w.story}</p>
        <p>
          {["cabin", "heater", "generator", "gate", "bunks", "tower"]
            .map((id) => (w.flags[id] ? "✓ " : "○ ") + landmark(id).label)
            .join(" · ")}
        </p>
        {w.log.map((line, i) => (
          <div key={i} className="entry">
            {line}
          </div>
        ))}
      </Modal>
    );
  if (panel === "guide")
    return (
      <Modal title="How to play">
        <h3>Survive until the eighth dawn</h3>
        <p>
          Walk with WASD or arrows. Shift runs. Click a destination or use M for
          the map. Use E or Space near supplies, a building, a patient or a
          stranger. Use + and − to zoom.
        </p>
        <p>
          1–5 switch survivors. Tab shows everyone. T assigns work. Start Marcus
          on Repair to restore the cabin and heater. Victor cuts trees. Noah
          carries the logs to storage. Try Forage at the lake if food runs low.
        </p>
        <p>
          Health, energy and warmth should stay high. Hunger should stay low.
          Meals and firewood are drawn from storage automatically. Rest restores
          energy. Assign Watch before nightfall.
        </p>
        <p>
          F defends with flares, then tools at close range. H hides beside a
          building. Follow the boot prints north. J opens your journal. P
          pauses, Esc saves and opens the menu.
        </p>
      </Modal>
    );
  if (panel === "npc") {
    const n = people[npc];
    return (
      <Modal title={n.name}>
        <p>{w.flags[npc] ? n.after : n.line}</p>
        {!w.flags[npc] && (
          <button
            className="primary"
            onClick={() => {
              help(w, npc);
              save();
              open("");
            }}
          >
            {n.offer}
          </button>
        )}
      </Modal>
    );
  }
  if (panel === "choice")
    return (
      <Modal title="The last signal" lock>
        <p>
          Ren's voice cuts through the storm. “The ridge will close by dawn.
          Where do we look for you?”
        </p>
        <p>
          Hold a repaired main cabin with the fire lit. Or inspect the relay and
          Signal House, bring one survivor to Northhaven and save a ration per
          survivor. Ren can supply the route.
        </p>
        {["Stay", "North"].map((d) => (
          <button
            key={d}
            className="secondary"
            onClick={() => {
              w.decision = d;
              w.story =
                d === "Stay"
                  ? "Hold the repaired cabin and keep the fire burning."
                  : "Reach Northhaven with the relay route and a ration each.";
              save();
              open("");
            }}
          >
            {d === "Stay" ? "Hold Outpost 07" : "Cross the pass"}
          </button>
        ))}
      </Modal>
    );
  if (panel === "end")
    return (
      <Modal title={w.ending} lock>
        <h3>
          {w.score} points · {w.difficulty}
        </h3>
        <p>
          Day {w.day} · {w.crew.filter((s) => s.health).length} of five remain ·{" "}
          {Object.keys(people).filter((id) => w.flags[id]).length} neighbours
          helped
        </p>
        <p>
          {w.crew
            .map(
              (s) =>
                s.name +
                " · " +
                (s.health ? Math.ceil(s.health) + " HP" : "Lost"),
            )
            .join(" / ")}
        </p>
        <p>{w.log.slice(1, 4).join(" ")}</p>
        <button className="primary" onClick={menu}>
          <House /> Main menu
        </button>
      </Modal>
    );
  return (
    <Modal title="Expedition paused">
      <h3>
        {w.difficulty} · Day {w.day}
      </h3>
      <p>{w.story}</p>
      <label>
        <AudioButton /> Volume{" "}
        <input
          aria-label="Volume"
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={sound.volume}
          onChange={(e) => {
            sound.enable();
            sound.muted = false;
            sound.volume = Number(e.target.value);
            redraw();
          }}
        />
      </label>
      <button
        className="primary"
        onClick={() => {
          if (!rate()) toggle();
          open("");
        }}
      >
        Resume <Play />
      </button>
      <button className="secondary" onClick={() => open("guide")}>
        How to play <Compass />
      </button>
      <button className="secondary" onClick={menu}>
        Save & return <House />
      </button>
    </Modal>
  );
}
function App() {
  const state = useSession();
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => boot(host.current!, view), []);
  return (
    <>
      <div className="world" ref={host} />
      {state.menu ? <Start /> : <HUD />}
      <Panel />
      {state.loading && <div className="veil">Reconnecting to Outpost 07…</div>}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
