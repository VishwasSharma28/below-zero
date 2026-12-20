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
            "logistics",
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
  hydrate,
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
  trade,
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
const old = create("Easy", 8);
delete old.buildVersion;
delete old.checkpoints;
delete old.defenses;
old.crew.forEach((p) => delete p.id);
old.crew[2].task = "Chop";
old.crew[4].cargo = { kind: "wood", qty: 8 };
old.crew[4].task = "Logs";
hydrate(old);
assert.equal(old.crew[2].task, "Idle");
assert.equal(old.crew[2].role, "Manager");
assert.equal(old.crew[4].task, "Deliver");
run(old, 8);
assert.equal(old.stock.wood, 8);
assert.equal(hydrate(old), old);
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
function finish(w, p, job, item) {
  assert(assign(w, p, job, item), job + " " + w.log[0]);
  for (let i = 0; i < 18000 && p.task !== "Idle"; i++) tick(w, 1 / 30, idle);
  assert.equal(p.task, "Idle", job);
}
assert(w.flags.cabin && w.checkpoints.length === 7);
assert(!assign(w, victor, "Chop"));
noah.name = "Ash";
finish(w, noah, "Logs");
assert.equal(w.stock.wood, 9);
finish(w, noah, "Light fire");
assert(w.heat);
finish(
  w,
  elena,
  "Pick up",
  w.items.find((i) => i.id === "aid"),
);
assert.equal(w.stock.medicine, 4);
elena.health = 40;
finish(w, elena, "Self care");
assert.equal(elena.health, 75);
assert.equal(w.stock.medicine, 3);
assert(assign(w, noah, "Chop"));
for (let i = 0; i < 1500 && !noah.cargo; i++) tick(w, 1 / 30, idle);
assert(noah.cargo);
select(w, 4);
tick(w, 1 / 30, new Set(["d"]));
assert(noah.cargo && noah.task === "Idle");
assert(assign(w, noah, "Deliver"));
const replay = JSON.parse(JSON.stringify(w));
run(w, 20);
run(replay, 20);
assert.deepEqual(
  JSON.parse(JSON.stringify(w)),
  JSON.parse(JSON.stringify(replay)),
);
assert(!noah.cargo && w.stock.wood >= 22);
finish(w, noah, "Mine");
finish(w, noah, "Workshop");
assert(!assign(w, sofia, "Fish"));
finish(w, marcus, "Rod");
finish(w, sofia, "Fish");
assert(w.stock.food >= 16);
finish(w, victor, "Water");
assert(w.stock.water >= 18);
finish(w, victor, "Coordinate");
assert(w.coordinated);
const mira = guests(w).find((g) => g.id === "merchant");
assert(mira);
moveTo(w, mira);
run(w, 8);
assert(trade(w, "merchant", 0));
assert(!trade(w, "merchant", 0));
assert(trade(w, "merchant", 2));
console.log(
  "Passed identity, specialty, self care, pickups, routing, interruption, deterministic replay, fishing and trades",
);
const defense = create("Normal", 9);
Object.assign(defense.flags, {
  workshop: true,
  gate: true,
  generator: true,
  fire: true,
});
Object.assign(defense.stock, {
  iron: 40,
  wood: 80,
  parts: 15,
  fuel: 10,
  food: 45,
  medicine: 9,
});
const [eng, doc, manager, scout, builder] = defense.crew;
eng.recipient = 3;
for (const job of ["Rifle", "Bow", "Armour", "Arrows", "Rounds"])
  finish(defense, eng, job);
assert(scout.gun && scout.armour && scout.bow);
finish(defense, eng, "Turret", { x: 40, y: 32, id: "site" });
finish(defense, builder, "Trap", { x: 41, y: 32, id: "site" });
const beast = {
  x: 41,
  y: 32,
  bear: true,
  hp: 260,
  home: { x: 41, y: 32 },
  path: [],
  moving: false,
  face: 0,
  state: "hunt",
  cool: 1,
  timer: 1,
};
defense.beasts.push(beast);
defense.crew.forEach((c) => (c.hidden = true));
tick(defense, 1 / 30, idle);
assert.equal(beast.hp, 90);
assert.equal(defense.ammo, 15);
assert(defense.defenses[1].gone);
const fight = create("Normal", 3);
fight.ammo = 5;
fight.beasts = [{ ...beast, x: 31, y: 31, hp: 500 }];
tick(fight, 1 / 30, idle);
assert(fight.crew.every((p) => p.cool > 0));
assert.equal(fight.ammo, 0);
const logistics = create("Normal", 34);
const [tech, med, supervisor, guide, producer] = logistics.crew;
producer.cargo = { kind: "iron", qty: 6 };
producer.health = 0;
finish(logistics, supervisor, "Recover");
assert.equal(logistics.stock.iron, 6);
assert(!producer.cargo);
assign(
  logistics,
  tech,
  "Pick up",
  logistics.items.find((i) => i.id === "fruit"),
);
run(logistics, 4);
assert(logistics.stock.food > 0 && !tech.cargo);
const clock = create("Normal", 44);
run(clock, 600);
assert.equal(clock.minute, 720);
assert(clock.crew.every((p) => p.health > 0));
run(clock, 600);
assert.equal(clock.day, 2);
console.log(
  "Passed equipment, turret, trap, joint combat and ten-minute phases",
);
function campaign(mode, seed, plan) {
  const g = create(mode, seed),
    [m, e, v, s, n] = g.crew;
  let slept = 0,
    sent = false;
  const order = (p, j) => {
    if (p.health && p.task === "Idle") assign(g, p, j);
  };
  // Play at 10 simulation steps per second for week-long sweeps.
  for (let i = 0; i < 85000 && !g.ending; i++) {
    if (g.day === 7) g.decision = plan === "north" ? "North" : "Stay";
    if (plan !== "idle" && i % 30 === 0) {
      const f = g.flags,
        r = g.stock;
      if (g.minute >= 790 && slept !== g.day) {
        for (const p of g.crew) if (p.health) assign(g, p, "Sleep");
        slept = g.day;
      }
      if (slept !== g.day) {
        if (!f.logs1 && g.day === 1) order(n, "Logs");
        else if (!f.fire) order(n, "Light fire");
        else if (r.wood < 22) order(n, "Chop");
        else if (!f.bunks) order(n, "Bunks");
        else if (r.iron < 8) order(n, "Mine");
        else if (!f.workshop) order(n, "Workshop");
        else if (!f.gate) order(n, "Palisade");
        else if (!f.clinic) order(n, "Clinic");
        if (r.water < 15) order(v, "Water");
        else if (!r.medicine) order(v, "Supplies");
        else if (dist(v, landmark("fire")) > 3 && f.fire) order(v, "Warm up");
        if (!f["hunt" + g.day]) order(s, "Hunt");
        else if (s.warmth < 55 || (f.north && dist(s, landmark("fire")) > 3))
          order(s, "Warm up");
        else if (!f.north) order(s, "Explore");
        if (f.workshop && g.ammo < 24) order(m, "Rounds");
        else if (f.workshop && !f.heater) order(m, "Heater");
        if (g.crew.some((p) => p.health && p.health < 64)) order(e, "Treat");
      }
      if (plan === "north" && g.day === 7 && g.minute > 1330 && !sent) {
        sent = true;
        select(g, s.health ? 3 : g.crew.findIndex((p) => p.health));
        moveTo(g, landmark("north"));
      }
    }
    tick(g, 0.1, idle);
  }
  console.log(
    mode,
    seed,
    plan,
    g.day,
    g.ending,
    g.crew.map((c) => Math.ceil(c.health)),
    g.stock.food,
    g.stock.wood,
  );
  return g;
}
for (const mode of ["Easy", "Normal", "Extreme"])
  for (
    let seed = 1;
    seed <= (process.argv.includes("--balance") ? 6 : 1);
    seed++
  ) {
    for (const policy of ["idle", "stay", "north"])
      assert.equal(
        campaign(mode, seed, policy).ending,
        {
          idle: "The last fire went dark",
          stay: "Shelter until dawn",
          north: "Across the divide",
        }[policy],
      );
  }
