import { createRoot } from "react-dom/client";
import { useEffect, useState, useRef, lazy, Suspense } from "react";
import {
  ArrowRight,
  BookOpen,
  ChevronRight,
  Flame,
  Heart,
  Logs,
  Minus,
  Plus,
  Snowflake,
  Utensils,
  Cross,
  Users,
  House,
  X,
  MapPin,
  Compass,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  useGame,
  key,
  events,
  jobs,
  type Game,
  type Plan,
  type Job,
} from "./game";
import "@fontsource/barlow-condensed/700.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/600.css";
import "./style.css";
const Scene = lazy(() =>
  import("./Scene").catch(() => ({ default: () => <></> })),
);
function Brand() {
  return (
    <div className="flex items-center gap-3">
      <svg
        width="46"
        height="34"
        viewBox="0 0 50 36"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
      >
        <path d="M3 31 21 4l8 12 5-7 14 22H3ZM13 31l8-12 8 12m0-15-4 7" />
      </svg>{" "}
      OUTPOST 07
    </div>
  );
}
function Sound() {
  const ctx = useRef<AudioContext | null>(null);
  useEffect(
    () => () => {
      void ctx.current?.close();
    },
    [],
  );
  const [on, toggle] = useState(false);
  function change() {
    if (ctx.current) {
      ctx.current.close();
      ctx.current = null;
      toggle(false);
      return;
    }
    const a = (ctx.current = new AudioContext()),
      src = a.createBufferSource(),
      filter = a.createBiquadFilter(),
      gain = a.createGain();
    src.buffer = a.createBuffer(1, a.sampleRate * 8, a.sampleRate);
    const data = src.buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    filter.frequency.value = 400;
    gain.gain.value = 0.14;
    const gust = a.createOscillator(),
      depth = a.createGain();
    gust.frequency.value = 0.13;
    depth.gain.value = 170;
    gust.connect(depth).connect(filter.frequency);
    gust.start();
    src.loop = true;
    src.connect(filter).connect(gain).connect(a.destination);
    src.start();
    toggle(true);
  }
  return (
    <button
      className="icon"
      aria-label="Wind ambience"
      aria-pressed={on}
      onClick={change}
    >
      {on ? <Volume2 /> : <VolumeX />}
    </button>
  );
}
function Menu() {
  const { busy, run } = useGame();
  const saved = localStorage.getItem(key);
  const guide = useRef<HTMLDialogElement>(null);
  return (
    <section className="menu">
      <header>
        <Brand />
        <Sound />
      </header>
      <main>
        <div className="eyebrow flex items-center gap-4">
          <i /> WINTER SURVIVAL STRATEGY
        </div>
        <h1>
          BELOW
          <br />
          ZERO<span>°</span>
        </h1>
        <p>
          Five survivors. Seven days. One chance to keep the settlement alive.
        </p>
        <div className="buttons">
          {saved && (
            <button
              disabled={busy}
              className="primary"
              onClick={() => run(saved)}
            >
              Continue campaign <ArrowRight />
            </button>
          )}
          <button
            disabled={busy}
            className={saved ? "secondary" : "primary"}
            onClick={() => {
              if (!saved || confirm("Replace the current save on this device?"))
                run("create");
            }}
          >
            New campaign <ArrowRight />
          </button>
          <button
            className="secondary"
            onClick={() => guide.current?.showModal()}
          >
            <BookOpen size={19} /> How to play
          </button>
        </div>
      </main>
      <footer>
        <span>
          <MapPin size={16} /> 78°13′ N &nbsp; 15°38′ E
        </span>
        <span>
          <Snowflake size={18} /> SVALBARD, NORWAY
        </span>
      </footer>
      <dialog ref={guide}>
        <button
          className="icon float-right"
          aria-label="Close"
          onClick={() => guide.current?.close()}
        >
          <X />
        </button>
        <h2>How to play</h2>
        <p>
          Keep at least one person alive until rescue at the end of day seven.
          Camp falls if every living survivor runs out of warmth or trust.
        </p>
        <p>
          Read the forecast and event each morning. Match heat to the cold. Each
          ration cuts hunger by 12, against a daily rise of 22. Fieldwork costs
          extra warmth.
        </p>
        <p>
          Everyone starts on rest. Select portraits to inspect the crew. Assign
          specialists for better yields. High hunger, fatigue and low warmth or
          morale cost health. Rest before exhaustion forces a refusal.
        </p>
        <p>
          End the day to commit your orders. The field log shows actual choices
          and supplies. Progress saves automatically.
        </p>
      </dialog>
    </section>
  );
}
function defaults(g: Game): Plan {
  const crew = g.survivors.filter((s) => s.alive);
  return {
    jobs: Object.fromEntries(
      crew.map((s) => [s.id, g.history.at(-1)?.plan.jobs[s.id] ?? "Rest"]),
    ),
    rations: Math.min(2, Math.floor(g.resources.food / crew.length)),
    fuel: Math.min(4, g.resources.fuel),
    wood: Math.min(5, g.resources.wood),
    admit: false,
  };
}
function Camp({ g }: { g: Game }) {
  const { run, busy } = useGame();
  const [plan, set] = useState(() => g.pending || defaults(g));
  const [selected, pick] = useState(
    Math.max(
      0,
      g.survivors.findIndex((s) => s.alive),
    ),
  );
  const person = g.survivors[selected];
  const journal = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!g.pending) window.scrollTo(0, 0);
  }, [g.day, g.pending, g.status]);
  const ended = g.status !== "active";
  const count = g.survivors.filter((s) => s.alive).length;
  const assigned = Object.values(plan.jobs);
  const used = {
    food: count * plan.rations + (plan.admit ? 4 : 0),
    wood: plan.wood + 3 * assigned.filter((j) => j === "Repair").length,
    fuel: plan.fuel,
    medicine: assigned.filter((j) => j === "Treat").length,
  };
  const missing = (Object.keys(used) as (keyof typeof used)[]).find(
    (k) => used[k] > g.resources[k],
  );
  const last = g.history.at(-1);
  const reaction = last?.reactions.find((r) => r.character_id === person.id);
  const locked = busy || !!g.pending || ended;
  const heat =
    plan.fuel * 4 +
    plan.wood * 2 +
    g.temperature +
    Object.entries(plan.jobs).reduce(
      (n, [id, j]) => n + (j === "Repair" ? (id === "marcus" ? 20 : 12) : 0),
      0,
    ) -
    (g.event === "Heater failure" ? 20 : 0);
  const log = (
    <>
      {!last && <p>End the first day to hear from your crew.</p>}
      {[...g.history].reverse().map((h) => (
        <article key={h.day}>
          <h3>
            Day {h.day} · {h.event}
          </h3>
          <small>
            {h.weather} {h.temperature}°C · {h.source}
          </small>
          <p>
            {h.plan.rations} rations each · Burned {h.plan.wood} wood and{" "}
            {h.plan.fuel} fuel
          </p>
          <strong>
            {Object.entries(h.changes)
              .map(([k, v]) => k + " " + (v > 0 ? "+" : "") + v)
              .join("  ·  ")}
          </strong>
          {h.notes.map((n, i) => (
            <p key={i}>{n}</p>
          ))}
          {h.reactions.map((r) => (
            <p key={r.character_id}>
              <b className="capitalize">{r.character_id}</b> ·{" "}
              {h.plan.jobs[r.character_id]}{" "}
              {r.decision === "refuse" &&
                "→ " + r.proposed_action + " (" + r.reason + ")"}
              <br />“{r.dialogue}”
            </p>
          ))}
        </article>
      ))}
    </>
  );
  return (
    <section className="camp">
      <header>
        <button
          className="icon"
          aria-label="Main menu"
          disabled={busy}
          onClick={() => useGame.setState({ game: undefined, error: "" })}
        >
          <House />
        </button>
        <h3>Day {g.day} / 7</h3>
        <span>
          <Users />
          {count} alive
        </span>
        <button
          className="secondary"
          onClick={() => journal.current?.showModal()}
        >
          <BookOpen /> Field log
        </button>
      </header>
      <div className="stock">
        {(
          [
            ["food", Utensils],
            ["wood", Logs],
            ["fuel", Flame],
            ["medicine", Cross],
          ] as const
        ).map(([k, Icon]) => (
          <span key={k} className={missing === k && !ended ? "danger" : ""}>
            <Icon />
            <small>{k}</small> {g.resources[k]} {!ended && <em>−{used[k]}</em>}
          </span>
        ))}
      </div>
      <div className="board">
        <div>
          <section className="forecast">
            <small>Outpost 07 · {ended ? g.status : "Operational"}</small>
            <h2>{ended ? g.status : g.temperature + "°C · " + g.weather}</h2>
            <h3>{ended ? g.reason : g.event}</h3>
            <p>
              {ended
                ? count +
                  " of 5 survivors remain after " +
                  g.history.length +
                  " days."
                : events[g.event]}
            </p>
          </section>
          <section className="panel">
            <h3>
              {person.name} · {person.role}
            </h3>
            <small>
              {person.personality} · {person.skill} specialist
            </small>
            <div className="stats">
              {(
                [
                  "health",
                  "hunger",
                  "warmth",
                  "morale",
                  "trust",
                  "fatigue",
                ] as const
              ).map((k) => (
                <div key={k}>
                  {k}
                  <b>{person[k]}</b>
                  <meter
                    min="0"
                    max="100"
                    value={person[k]}
                    aria-label={k}
                    className={["hunger", "fatigue"].includes(k) ? "bad" : ""}
                  />
                </div>
              ))}
            </div>
            {reaction && (
              <p>
                “{reaction.dialogue}”{" "}
                <small>
                  {last?.source} · {reaction.proposed_action}
                </small>
              </p>
            )}
          </section>
        </div>
        <section className="panel">
          <h3>{ended ? "Final roster" : "Assignments"}</h3>
          {!ended && (
            <small>
              {g.day === 1
                ? "Choose a job for each survivor"
                : "Last orders carried forward · Review fatigue"}
            </small>
          )}
          {g.survivors.map((s, i) => (
            <div
              className={"row " + (selected === i ? "active" : "")}
              key={s.id}
            >
              <button onClick={() => pick(i)} aria-pressed={selected === i}>
                <div
                  className="portrait"
                  style={{ backgroundPosition: i * 25 + "% 22%" }}
                />
                <div>
                  {s.name}
                  <small>{s.role}</small>
                </div>
              </button>
              <span>
                <Heart size={15} />
                {s.health}
              </span>
              {!s.alive ? (
                "Lost"
              ) : ended ? (
                <ChevronRight />
              ) : (
                <select
                  aria-label={s.name + " assignment"}
                  value={plan.jobs[s.id]}
                  disabled={locked}
                  onChange={(e) => {
                    pick(i);
                    set({
                      ...plan,
                      jobs: { ...plan.jobs, [s.id]: e.target.value as Job },
                    });
                  }}
                >
                  {Object.keys(jobs).map((j) => (
                    <option key={j}>{j}</option>
                  ))}
                </select>
              )}
            </div>
          ))}
          {!ended && (
            <>
              <p>{jobs[plan.jobs[person.id]]}</p>
              <fieldset disabled={locked}>
                {(
                  [
                    ["rations", "Rations per person", 3],
                    ["wood", "Firewood · +2° each", 8],
                    ["fuel", "Fuel · +4° each", 6],
                  ] as const
                ).map(([k, label, max]) => (
                  <div key={k} className="step">
                    {label}
                    <button
                      aria-label={"Less " + k}
                      disabled={!plan[k]}
                      onClick={() => set({ ...plan, [k]: plan[k] - 1 })}
                    >
                      <Minus />
                    </button>
                    {plan[k]}
                    <button
                      aria-label={"More " + k}
                      disabled={plan[k] >= max}
                      onClick={() => set({ ...plan, [k]: plan[k] + 1 })}
                    >
                      <Plus />
                    </button>
                  </div>
                ))}
                {g.event === "Stranded traveller" && (
                  <label>
                    <input
                      type="checkbox"
                      checked={plan.admit}
                      onChange={() => set({ ...plan, admit: !plan.admit })}
                    />{" "}
                    Shelter traveller
                  </label>
                )}
              </fieldset>
              <p>
                Indoor warmth change &nbsp; {heat > 0 ? "+" : ""}
                {heat}°
              </p>
              <button
                className="primary"
                disabled={busy || !!missing}
                onClick={() => run(g.game_id, plan)}
              >
                {missing
                  ? "Insufficient " + missing
                  : g.pending
                    ? "Resume turn"
                    : "End day " + g.day}
                <ArrowRight />
              </button>
            </>
          )}
        </section>
      </div>
      {last && (
        <section className="panel history">
          <h2>Field log</h2>
          {log}
        </section>
      )}
      <dialog ref={journal}>
        <button
          className="icon float-right"
          aria-label="Close"
          onClick={() => journal.current?.close()}
        >
          <X />
        </button>
        <h2>Field log</h2>
        {log}
      </dialog>
    </section>
  );
}
function App() {
  const { game, error, busy, run } = useGame();
  return (
    <>
      <Suspense>
        <Scene weather={game?.weather || "Snowfall"} />
      </Suspense>
      {game ? (
        <Camp
          g={game}
          key={game.game_id + game.day + game.status + !!game.pending}
        />
      ) : (
        <Menu />
      )}
      {busy && (
        <aside role="status">
          <Compass className="animate-spin" /> Contacting outpost…
        </aside>
      )}
      {error && (
        <aside role="alert">
          {error}
          {game && <button onClick={() => run(game.game_id)}>Reload</button>}
          <button
            aria-label="Dismiss"
            onClick={() => useGame.setState({ error: "" })}
          >
            <X />
          </button>
        </aside>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
