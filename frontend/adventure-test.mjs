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
assert(Object.values(w.stock).every((n) => n === 0) && !w.heat && !w.ammo);
assert(w.crew.every((c) => c.pistol && c.task === "Idle"));
assert(!assign(w, elena, "Chop"));
assert(!assign(w, noah, "Cabin"));
assert(!assign(w, marcus, "Rounds"));
assert(assign(w, victor, "Chop"));
assert(assign(w, noah, "Logs"));
assert(assign(w, sofia, "Hunt"));
run(w, 2);
const copy = JSON.parse(JSON.stringify(w));
run(w, 26);
run(copy, 26);
assert.deepEqual(
  JSON.parse(JSON.stringify(w)),
  JSON.parse(JSON.stringify(copy)),
);
assert.equal(w.stock.food, 22);
assert.equal(w.stock.wood, 27);
assert(assign(w, noah, "Campfire"));
run(w, 6);
assert(w.flags.fire && w.heat);
const before = { x: noah.x, y: noah.y };
select(w, 4);
select(w, 2);
run(w, 10);
assert.equal(dist(before, noah), 0);
assert.equal(noah.task, "Idle");
console.log(
  "Zero resources, role locks, travel, delivery, idle and resume passed",
);
function campaign(mode, seed, plan) {
  const game = create(mode, seed);
  const [m, e, v, s, n] = game.crew;
  let day = 0,
    slept = false,
    sent = false;
  const order = (p, j) => {
    if (p.health && p.task === "Idle") assign(game, p, j);
  };
  for (let i = 0; i < 39000 && !game.ending; i++) {
    if (game.day === 7) game.decision = plan === "north" ? "North" : "Stay";
    if (day !== game.day) {
      day = game.day;
      slept = false;
    }
    const f = game.flags,
      r = game.stock;
    if (i % 30 === 0 && plan !== "idle") {
      if (game.minute >= 950 && !slept) {
        for (const p of game.crew) if (p.health) assign(game, p, "Sleep");
        slept = true;
      }
      if (!slept) {
        if (!f["hunt" + day]) order(s, "Hunt");
        else if (s.warmth < 55 || (f.north && dist(s, landmark("fire")) > 3))
          order(s, "Warm up");
        else if (!f.north && day < 6) order(s, "Explore");
        if (!f.logs1 && day === 1) order(n, "Logs");
        else if (!f.fire) order(n, "Campfire");
        else if (!f.bunks) order(n, "Bunks");
        else if (!f.cabin) order(n, "Cabin");
        else if (!f.gate) order(n, "Palisade");
        else if (!f.workshop) order(n, "Workshop");
        else if (!f.clinic) order(n, "Clinic");
        if (r.food < 16 && day > 1) order(v, "Fish");
        else if (r.wood < 34) order(v, "Chop");
        else if (r.iron < 10) order(v, "Mine");
        else if (!r.medicine) order(v, "Supplies");
        if (f.workshop && game.ammo < 25) order(m, "Rounds");
        else if (f.workshop && !f.heater) order(m, "Heater");
        if (game.crew.some((c) => c.health && c.health < 65)) order(e, "Treat");
      }
      if (plan === "north" && day === 7 && game.minute > 1170 && !sent) {
        sent = true;
        select(game, s.health ? 3 : game.crew.findIndex((c) => c.health > 0));
        moveTo(game, landmark("north"));
      }
    }
    tick(game, 1 / 30, idle);
  }
  console.log(
    mode,
    seed,
    plan,
    game.day,
    game.ending,
    game.crew.map((p) => Math.ceil(p.health)),
    game.stock.wood,
    game.stock.food,
  );
  return game;
}
for (const mode of ["Easy", "Normal", "Extreme"]) {
  for (let i = 1; i <= (process.argv.includes("--balance") ? 6 : 1); i++) {
    assert.equal(campaign(mode, i, "idle").ending, "The last fire went dark");
    assert.equal(campaign(mode, i, "stay").ending, "Shelter until dawn");
    assert.equal(campaign(mode, i, "north").ending, "Across the divide");
  }
}

const workshop = create("Normal", 12);
Object.assign(workshop.flags, {
  workshop: true,
  clinic: true,
  cabin: true,
  fire: true,
  gate: true,
  bunks: true,
});
Object.assign(workshop.stock, {
  wood: 90,
  iron: 40,
  medicine: 4,
  food: 50,
  fuel: 10,
});
const [engineer, doctor, gatherer, hunter, builder] = workshop.crew;
engineer.recipient = 3;
assert(!assign(workshop, engineer, "Rifle"));
for (const job of [
  "Parts",
  "Rifle",
  "Parts",
  "Bow",
  "Arrows",
  "Armour",
  "Rounds",
  "Generator",
  "Parts",
  "Turret",
]) {
  assert(assign(workshop, engineer, job), job);
  for (let i = 0; i < 1000 && engineer.task !== "Idle"; i++)
    tick(workshop, 1 / 30, idle);
  assert.equal(engineer.task, "Idle");
}
assert(hunter.armour && hunter.bow && hunter.gun && !engineer.gun);
assert.equal(workshop.stock.arrows, 14);
assert.equal(workshop.ammo, 16);
assert(workshop.flags.generator && workshop.flags.turret);
builder.health = 35;
assert(assign(workshop, doctor, "Treat"));
run(workshop, 12);
assert.equal(builder.health, 70);
assert.equal(workshop.stock.medicine, 3);
gatherer.fatigue = 80;
assert(assign(workshop, gatherer, "Mine"));
run(workshop, 5);
assert(gatherer.rest > 0);
run(workshop, 22);
assert.equal(gatherer.task, "Idle");
const fight = create("Normal", 7);
fight.ammo = 5;
const enemy = {
  x: 31,
  y: 31,
  bear: true,
  hp: 1000,
  home: { x: 31, y: 31 },
  path: [],
  moving: false,
  face: 0,
  state: "hunt",
  cool: 1,
  timer: 1,
};
fight.beasts.push(enemy);
tick(fight, 1 / 30, idle);
assert(fight.crew.every((p) => p.cool > 0));
assert.equal(fight.ammo, 0);
assert(
  Math.abs(enemy.hp - (1000 - 36 * (1.65 + 1.15 + 1 + 0.9 + 0.7))) < 0.001,
);
const oldAmmo = workshop.ammo;
workshop.beasts = [{ ...enemy, x: 35, y: 37 }];
workshop.crew.forEach((c) => (c.hidden = true));
tick(workshop, 1 / 30, idle);
assert.equal(workshop.ammo, oldAmmo - 1);
assert(workshop.turretCool > 0);
const recovery = (beds) => {
  const g = create("Normal", 10);
  const c = g.crew[1];
  c.fatigue = 85;
  g.flags.bunks = beds;
  assert(assign(g, c, "Sleep"));
  run(g, 45);
  return c.fatigue;
};
assert(recovery(false) > recovery(true) + 35);
console.log(
  "Passed crafting, equipment, treatment, break, joint defence, turret and sleep tests",
);
