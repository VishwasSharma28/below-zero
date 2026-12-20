import { build } from "vite";
import assert from "node:assert/strict";
// Bundle the simulation in memory. No HTTP server, browser or credentials needed.
const output = await build({
  configFile: false,
  logLevel: "error",
  build: {
    write: false,
    ssr: true,
    rolldownOptions: { input: "simulation" },
    minify: false,
  },
  plugins: [
    {
      name: "adventure-tests",
      resolveId(id) {
        if (id === "simulation") return id;
      },
      load(id) {
        if (id === "simulation")
          return [
            "world",
            "controller",
            "navigation",
            "geography",
            "ai",
            "npcs",
            "types",
          ]
            .map(
              (n) =>
                "export * from " +
                JSON.stringify("/src/adventure/" + n + ".ts"),
            )
            .join(";");
      },
    },
  ],
});
const {
  create,
  tasks,
  tick,
  select,
  moveTo,
  interact,
  route,
  base,
  landmark,
  passable,
  nearby,
  assign,
  help,
  guests,
  dist,
  quiet,
} = await import(
  "data:text/javascript;base64," +
    Buffer.from(output.output[0].code).toString("base64")
);
const idle = new Set();
const run = (w, seconds) => {
  for (let i = 0; i < seconds * 30; i++) tick(w, 1 / 30, idle);
};
const w = create("Normal", 24);
for (const b of base.filter(
  (b) => !["tree", "lamp", "pine", "fence", "rock"].includes(b.kind),
)) {
  const start = w.crew[0];
  const path = route(start, b);
  assert(dist(start, b) < 1.5 || path.length, b.id + " inaccessible");
  assert(path.every((p) => passable(p.x, p.y)));
}
for (let i = 0; i < 5; i++) {
  select(w, i);
  assert.equal(w.selected, i);
}
select(w, 0);
const [marcus, elena, victor, sofia, noah] = w.crew;
assign(marcus, "Repair");
select(w, 3);
const initial = w.seen.length;
const activities = new Set();
let cargo = false,
  delivered = false;
for (let i = 0; i < 30 * 85; i++) {
  const before = w.crew.map((p) => ({ x: p.x, y: p.y }));
  tick(w, 1 / 30, idle);
  w.crew.forEach((p, j) => {
    assert(dist(before[j], p) < 0.2, "No teleport");
    assert(passable(p.x, p.y), p.name + " entered an obstacle");
    if (p.progress) activities.add(p.name + p.action);
  });
  if (noah.cargo) cargo = true;
  else if (cargo && noah.rank > 0 && dist(noah, landmark("storage")) < 2)
    delivered = true;
}
assert(w.flags.generator && w.flags.heater && w.flags.cabin);
assert(activities.has("MarcusGet tools") && activities.has("MarcusRepair"));
assert(activities.has("ElenaTreat") && noah.health > 49);
assert(activities.has("VictorChop") && w.items.some((b) => b.kind === "logs"));
assert(activities.has("SofiaInspect") && w.seen.length > initial);
assert(cargo && delivered);
console.log(
  "Passed routes, five survivors, tools, treatment, chopping, exploration and deliveries",
);
const recovered = JSON.parse(JSON.stringify(w));
run(w, 10);
run(recovered, 10);
assert.deepEqual(
  JSON.parse(JSON.stringify(w)),
  JSON.parse(JSON.stringify(recovered)),
);
const village = create("Normal", 1);
const p = village.crew[0];
moveTo(village, landmark("ivan"));
run(village, 14);
assert(dist(p, landmark("ivan")) <= 1.45);
assert.equal(
  interact(village, quiet, nearby(village, landmark("ivan"))),
  "ivan",
);
const food = village.stock.food;
help(village, "ivan");
help(village, "ivan");
assert.equal(village.stock.food, food - 3);
run(village, 5);
assert(dist(guests(village)[0], landmark("ivan")) > 1);
console.log("Passed deterministic checkpoint replay, NPC trade and movement");
for (const mode of ["Easy", "Normal", "Extreme"]) {
  const game = create(mode, 1);
  assign(game.crew[0], "Repair");
  let wolf = false,
    bear = false;
  for (let i = 0; i < 39000 && !game.ending; i++) {
    if (game.day === 7 && !game.decision) {
      const m = game.minute;
      tick(game, 1 / 30, idle);
      assert.equal(game.minute, m);
      game.decision = "Stay";
    }
    tick(game, 1 / 30, idle);
    if (game.beasts.some((b) => b.bear)) bear = true;
    if (game.beasts.some((b) => !b.bear)) wolf = true;
  }
  assert(game.ending);
  if (mode !== "Extreme") {
    assert.equal(game.day, 7);
    assert(wolf && bear);
    assert.equal(game.ending, "Shelter until dawn");
  }
  console.log(mode, game.day, game.ending, game.score);
}

function campaign(mode, repair, extra, north, seed = 1, policy = "") {
  const game = create(mode, seed);
  if (repair) assign(game.crew[0], "Repair");
  if (extra) game.rations = "Extra";
  let sent = false;
  let lastDay = 0,
    random = seed;
  for (let i = 0; i < 39000 && !game.ending; i++) {
    if (game.day !== lastDay) {
      lastDay = game.day;
      for (const person of game.crew) {
        if (policy === "Random") {
          random = (Math.imul(1664525, random) + 1013904223) >>> 0;
          assign(person, tasks[Math.floor((random / 2 ** 32) * tasks.length)]);
        }
        if (policy === "Greedy")
          assign(person, game.stock.food < game.stock.wood ? "Forage" : "Chop");
      }
    }
    if (game.day === 7) {
      game.decision = north ? "North" : "Stay";
      if (north && !sent && game.minute > 1160) {
        select(game, 3);
        moveTo(game, landmark("north"));
        sent = true;
      }
    }
    tick(game, 1 / 30, idle);
  }
  assert(game.ending);
  return game;
}
assert.equal(campaign("Easy", true, false, true).ending, "Across the divide");
assert.equal(
  campaign("Extreme", false, false, false).ending,
  "The last fire went dark",
);
const survivors = (g) => g.crew.filter((p) => p.health > 0).length;
const normalMeal = campaign("Extreme", true, false, false);
const extraMeal = campaign("Extreme", true, true, false);
assert.equal(extraMeal.ending, "Shelter until dawn");
assert.equal(survivors(extraMeal), 5);
assert(survivors(normalMeal) < survivors(extraMeal));
console.log("Passed Northhaven crossing, collapse and Extreme ration strategy");
if (process.argv.includes("--balance")) {
  for (const mode of ["Normal", "Extreme"]) {
    for (const policy of [
      "Idle",
      "Random",
      "Greedy",
      "Repair",
      "Repair + seconds",
    ]) {
      const games = Array.from({ length: 6 }, (_, i) =>
        campaign(
          mode,
          policy.startsWith("Repair"),
          policy === "Repair + seconds",
          false,
          i + 1,
          policy,
        ),
      );
      console.log(
        mode,
        policy,
        games.filter((g) => g.ending === "Shelter until dawn").length,
        "wins, survivors:",
        games.map(survivors),
      );
    }
  }
}
