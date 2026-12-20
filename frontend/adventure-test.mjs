import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
            "jobs",
            "weather",
            "clock",
            "resources",
            "wildlife",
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
  quarters,
  rates,
  needs,
  updateWeather,
  weather,
  rollHunt,
  allowed,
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
  worker,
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
old.crew[2].task = "Explore";
old.crew[4].cargo = { kind: "wood", qty: 8 };
old.crew[4].task = "Logs";
hydrate(old);
assert.equal(old.crew[2].task, "Idle");
assert.equal(old.crew[2].role, "Hunter Gatherer");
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
assert(!assign(w, noah, "Chop"));
assert(!assign(w, sofia, "Hunt"));
assert(
  allowed(victor, "Hunt") && allowed(victor, "Mine") && allowed(victor, "Chop"),
);
assert(allowed(noah, "Parts") && allowed(sofia, "Explore"));
for (const c of w.crew)
  for (const job of ["Logs", "Pick up", "Forage", "Supplies"])
    assert(allowed(c, job));
assert.deepEqual(rates, [1, 3, 8]);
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
Object.assign(elena, { x: 31, y: 28 });
finish(w, elena, "Self care");
assert.equal(elena.health, 75);
assert.equal(w.stock.medicine, 3);
assert(assign(w, victor, "Chop"));
for (let i = 0; i < 1500 && !victor.cargo; i++) tick(w, 1 / 30, idle);
assert(victor.cargo);
select(w, 2);
tick(w, 1 / 30, new Set(["d"]));
assert(victor.cargo && victor.task === "Idle");
assert(assign(w, victor, "Deliver"));
const replay = JSON.parse(JSON.stringify(w));
run(w, 20);
run(replay, 20);
assert.deepEqual(
  JSON.parse(JSON.stringify(w)),
  JSON.parse(JSON.stringify(replay)),
);
assert(!victor.cargo && w.stock.wood >= 22);
finish(w, victor, "Mine");
finish(w, noah, "Workshop");
assert(!assign(w, victor, "Fish"));
finish(w, marcus, "Rod");
finish(w, victor, "Fish");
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
const [eng, , , scout, builder] = defense.crew;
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
const [tech, , supervisor, , producer] = logistics.crew;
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
const beds = create("Normal", 55);
const sleeper = beds.crew[1];
assert(!assign(beds, sleeper, quarters));
beds.flags.bunks = true;
sleeper.x = 28.23;
sleeper.y = 31.24;
sleeper.fatigue = 75;
assert(assign(beds, sleeper, "Sleep"));
run(beds, 30);
assert.equal(sleeper.x, 28.23);
assert.equal(sleeper.y, 31.24);
assert.equal(sleeper.target, "ground");
const ground = sleeper.fatigue;
sleeper.fatigue = 75;
assert(assign(beds, sleeper, quarters));
run(beds, 30);
assert.equal(sleeper.target, "bunks");
assert(dist(sleeper, landmark("bunks")) < 2);
assert(sleeper.fatigue < ground - 4);
const blizzard = create("Normal", 45);
blizzard.day = 6;
blizzard.heat = true;
const [outside, inside] = blizzard.crew;
Object.assign(outside, { x: 41, y: 31 });
Object.assign(inside, { x: 31, y: 28 });
needs(blizzard, outside, 10);
needs(blizzard, inside, 10);
assert(outside.health < inside.health && outside.warmth < inside.warmth);
const skies = new Set(),
  positions = new Set(),
  encounters = new Set();
const track = create("Normal", 14);
for (let i = 0; i < 30; i++) {
  const oldSpot = track.hunt;
  rollHunt(track);
  assert(dist(oldSpot, track.hunt) >= 6);
  positions.add(track.hunt.x + "," + track.hunt.y);
  encounters.add(track.hunt.kind);
  track.minute = (i % 8) * 180;
  updateWeather(track);
  skies.add(weather(track));
}
assert(skies.size >= 2 && positions.size > 15 && encounters.size === 2);
track.crew[3].health = 0;
track.ammo = 2;
finish(track, track.crew[2], "Hunt");
assert(track.stock.food >= 16 && track.hunt.gone);
const visit = create("Normal", 10);
Object.assign(visit.flags, { workshop: true, fire: true });
Object.assign(visit.stock, { wood: 20, food: 6, iron: 10 });
for (const [c, job, place] of [
  [visit.crew[4], "Parts", "workshop"],
  [visit.crew[2], "Coordinate", "cabin"],
]) {
  const origin = { x: c.x, y: c.y };
  assert(assign(visit, c, job));
  const phases = new Set();
  for (let i = 0; i < 1500 && c.task !== "Idle"; i++) {
    tick(visit, 1 / 30, idle);
    if (c.visit) {
      assert.equal(c.visit.building, place);
      phases.add(c.visit.phase);
      if (c.visit.phase === "inside") {
        assert.equal(c.x, landmark(place).x);
        assert.equal(c.y, landmark(place).y);
      }
    }
    assert.notEqual(c.action, "Repair");
  }
  assert.deepEqual(
    [...phases],
    ["approach", "enter", "inside", "exit", "return"],
  );
  assert(dist(origin, c) < 0.1);
}
assert.equal(visit.stock.parts, 2);
assert(visit.coordinated > 0);
console.log(
  "Passed sleep choices, exposure, weather, randomized encounters, retrieval routes and speed limits",
);
const fetching = create("Normal", 5);
const maker = fetching.crew[0];
fetching.flags.workshop = true;
Object.assign(fetching.stock, { iron: 7, parts: 1 });
assert(assign(fetching, maker, "Generator"));
for (let i = 0; i < 600 && maker.visit?.phase !== "inside"; i++)
  tick(fetching, 1 / 30, idle);
assert.equal(maker.visit?.phase, "inside");
assert.equal(maker.visit.building, "workshop");
assert.equal(maker.action, "Collect");
assert.equal(fetching.stock.parts, 1);
const midway = hydrate(JSON.parse(JSON.stringify(fetching)));
run(fetching, 60);
run(midway, 60);
assert(fetching.flags.generator && midway.flags.generator);
assert.equal(midway.stock.parts, 0);
assert.deepEqual(
  JSON.parse(JSON.stringify(fetching)),
  JSON.parse(JSON.stringify(midway)),
);
const previous = create("Normal", 3);
previous.buildVersion = 2;
previous.crew[2].role = "Manager";
previous.crew[3].task = "Hunt";
previous.crew[3].action = "Hunt";
previous.crew[3].target = "goat";
delete previous.hunt;
hydrate(previous);
assert.equal(previous.crew[2].role, "Hunter Gatherer");
assert.equal(previous.crew[3].task, "Idle");
assert(previous.hunt);
for (const i of [0, 1, 2, 3, 4]) {
  const camp = create("Easy", 11);
  const person = camp.crew[i];
  finish(camp, person, "Logs");
  finish(
    camp,
    person,
    "Pick up",
    camp.items.find((item) => item.id === "aid"),
  );
  assert.equal(camp.stock.wood, 9);
  assert.equal(camp.stock.medicine, 4);
}
console.log(
  "Passed saved workshop collection, role migration and shared pickup access",
);
const clock = create("Normal", 44);
run(clock, 600);
assert.equal(clock.minute, 720);
assert(clock.crew.every((p) => p.health > 0));
run(clock, 600);
assert.equal(clock.day, 2);
console.log(
  "Passed equipment, turret, trap, joint combat and ten-minute phases",
);
// All pines, including perimeter and edge cells, with every conditional obstacle active.
const woodland = create("Normal", 16);
Object.assign(woodland.flags, { gate: true, generator: true });
const lumberjack = woodland.crew[2];
const trees = base.filter((b) => ["tree", "pine"].includes(b.kind));
for (const tree of trees) {
  Object.assign(lumberjack, { x: 29, y: 33 });
  assert(assign(woodland, lumberjack, "Chop", tree), tree.id);
  for (let step = 0; step < 600 && lumberjack.task === "Chop"; step++)
    worker(woodland, lumberjack, 0.2, quiet);
  const pile = woodland.items.at(-1);
  assert.equal(pile.id, "logs-" + tree.id);
  assert(dist(lumberjack, tree) <= 1.43);
  assert(passable(tree.x, tree.y, woodland));
  assert(assign(woodland, lumberjack, "Idle"));
  const porter = woodland.crew[4];
  assert(assign(woodland, porter, "Pick up", pile));
  woodland.stock.wood = 0;
  for (let step = 0; step < 600 && porter.task !== "Idle"; step++)
    worker(woodland, porter, 0.2, quiet);
  assert.equal(woodland.stock.wood, 18);
  assert(!assign(woodland, lumberjack, "Chop", tree));
  delete woodland.flags["cut" + tree.id];
}
console.log(
  "Verified all",
  trees.length,
  "pine nodes and loose log collection",
);
const field = create("Normal", 8);
const [, doc, hunter, , carpenter] = field.crew;
assert(!assign(field, doc, "Surgery"));
field.flags.clinic = true;
assert(!assign(field, doc, "Surgery"));
assert(!assign(field, doc, "Medical kit"));
field.stock.water = 2;
field.stock.food = 1;
finish(field, doc, "Medical kit");
assert.equal(field.stock.kits, 1);
assert.equal(field.stock.water, 0);
assert.equal(field.stock.food, 0);
hunter.health = 20;
carpenter.health = 10;
doc.patient = hunter.id;
assert(assign(field, doc, "Surgery"));
for (let i = 0; i < 600 && !doc.progress; i++) tick(field, 1 / 30, idle);
assert(doc.progress);
for (const c of [doc, hunter]) {
  assert.equal(c.visit?.phase, "inside");
  assert.equal(dist(c, landmark("clinic")), 0);
}
assert.equal(field.stock.kits, 1);
const resumed = hydrate(JSON.parse(JSON.stringify(field)));
run(resumed, 55);
assert.equal(resumed.crew[2].task, "Idle");
assert.equal(resumed.crew[1].task, "Idle");
assert.equal(resumed.crew[1].y, 30);
assert.equal(resumed.stock.kits, 0);
assert(resumed.crew[2].health > 75 && resumed.crew[4].health < 15);
assign(field, hunter, "Idle");
run(field, 2);
assert.equal(doc.task, "Idle");
assert.equal(field.stock.kits, 1);
finish(field, doc, "Treat");
assert.equal(field.stock.kits, 0);
assert(carpenter.health > 40);
field.stock.medicine = 2;
finish(field, doc, "Surgery");
assert.equal(field.stock.medicine, 0);
assert(hunter.health > 75);
const interrupted = create("Easy", 23);
interrupted.flags.clinic = true;
interrupted.stock.medicine = 2;
const surgeon = interrupted.crew[1];
assert(assign(interrupted, surgeon, "Surgery"));
run(interrupted, 10);
interrupted.stock.medicine = 0;
run(interrupted, 55);
assert(interrupted.crew.every((c) => c.task === "Idle" && !c.visit));
assert(interrupted.log.some((l) => l.includes("Need 2 medicine")));
const orphan = create("Normal", 15);
const [backup, medic] = orphan.crew;
for (const member of orphan.crew.slice(2)) {
  member.health = 0.001;
  member.hunger = 99;
}
run(orphan, 1);
assert(orphan.crew.slice(2).every((p) => !p.health));
finish(orphan, backup, "Chop");
finish(orphan, backup, "Mine");
finish(orphan, backup, "Light fire");
finish(orphan, backup, "Bunks");
finish(orphan, backup, "Explore");
assert(orphan.flags.camp && orphan.flags.bunks);
orphan.ammo = 3;
finish(orphan, backup, "Hunt");
assert(orphan.stock.food >= 16);
medic.health = 0;
for (const n of ["Surgery", "Self care", "Treat"])
  assert(!assign(orphan, backup, n));
backup.health = 60;
finish(orphan, backup, "Warm up");
assert(backup.health > 60);
const barrier = create("Easy", 9);
barrier.stock.wood = 3;
finish(barrier, barrier.crew[4], "Fence", { x: 30, y: 33, id: "site" });
assert.equal(barrier.stock.wood, 0);
assert.equal(
  hydrate(JSON.parse(JSON.stringify(barrier))).defenses[0].kind,
  "fence",
);
for (const arm of ["pistol", "bow", "rifle"]) {
  const hunt = create("Normal", 4);
  while (hunt.hunt.load) rollHunt(hunt);
  const shooter = hunt.crew[2];
  assert(!assign(hunt, shooter, "Hunt"));
  hunt.ammo = 1;
  shooter.pistol = false;
  assert(!assign(hunt, shooter, "Hunt"));
  shooter.pistol = true;
  if (arm === "rifle") shooter.gun = true;
  if (arm === "bow") {
    shooter.bow = true;
    shooter.wear = 100;
    hunt.stock.arrows = 1;
  }
  assert(assign(hunt, shooter, "Hunt"));
  for (let i = 0; i < 2400 && !shooter.shot; i++) tick(hunt, 1 / 30, idle);
  assert.equal(shooter.shot?.weapon, arm);
  assert.equal(hunt.ammo, arm === "bow" ? 1 : 0);
  assert.equal(hunt.stock.arrows, 0);
  run(hunt, 60);
  assert.equal(hunt.stock.food, 22);
}
const room = create("Normal", 1);
room.flags.bunks = true;
for (const c of room.crew) assert(assign(room, c, quarters));
run(room, 20);
assert(
  room.crew.every(
    (c) => c.visit?.phase === "inside" && !dist(c, landmark("bunks")),
  ),
);
run(room, 510);
assert(room.crew.every((c) => c.task === "Idle" && passable(c.x, c.y, room)));
console.log(
  "Passed clinic admissions, kits, surgery, interruptions, reassignment, fences, ranged hunts and bunks",
);

function campaign(mode, seed, plan) {
  const g = create(mode, seed),
    [m, e, v, s, n] = g.crew;
  let snapshot;
  const crossing = ["north", "missing"].includes(plan);
  let slept = 0,
    sent = false;
  const order = (p, j) => {
    if (p.health && p.action === "Idle") assign(g, p, j);
  };
  // Play at 10 simulation steps per second for week-long sweeps.
  for (let i = 0; i < 85000 && !g.ending; i++) {
    if (
      plan === "keeper" &&
      process.argv.includes("--snapshots") &&
      g.day === 6 &&
      g.minute === 0
    )
      writeFileSync(join(tmpdir(), "bz-reassign.json"), JSON.stringify(g));
    if (g.day === 7)
      g.decision = crossing || plan === "lost" ? "North" : "Stay";
    if (
      process.argv.includes("--snapshots") &&
      mode === "Normal" &&
      seed === 1 &&
      (plan === "idle"
        ? i % 100 === 0
        : g.day === 7 && g.minute > 1436 && !snapshot)
    )
      snapshot = JSON.stringify(g);
    if (plan !== "idle" && i % 30 === 0) {
      const f = g.flags,
        r = g.stock;
      if (plan === "keeper" && g.day >= 4) {
        for (const c of [s, e, m, n])
          if (c.health && c.y > 14 && !c.path.length) {
            select(g, g.crew.indexOf(c));
            moveTo(g, landmark("relay"));
          }
        if (slept !== g.day && g.minute >= 790) {
          assign(g, v, quarters);
          slept = g.day;
        }
        if (slept !== g.day) {
          if (r.wood < 19) order(v, "Chop");
          else if (r.food < 10) order(v, "Hunt");
          else if (r.water < 8) order(v, "Water");
          else if (v.warmth < 65) order(v, "Warm up");
        }
        tick(g, 0.1, idle);
        continue;
      }
      if (
        (plan === "missing" || plan === "light") &&
        g.day >= 2 &&
        g.minute < 600
      ) {
        let target = !f.ivan
          ? "ivan"
          : plan === "light"
            ? ""
            : !f.aya
              ? "aya"
              : !f.ren
                ? "ren"
                : "";
        if (target) {
          const b = guests(g).find((c) => c.id === target);
          if (target === "ren" && r.fuel < 3) order(s, "Supplies");
          else if (dist(s, b) <= 1.55) help(g, target);
          else if (!s.path.length && s.task === "Idle") {
            select(g, 3);
            moveTo(g, b);
          }
        }
      }
      if (g.minute >= 790 && slept !== g.day) {
        for (const p of g.crew)
          if (p.health) assign(g, p, f.bunks ? quarters : "Sleep");
        slept = g.day;
      }
      if (slept !== g.day) {
        if (!f.logs1 && g.day === 1) order(n, "Logs");
        else if (!f.fire) order(n, "Light fire");
        else if (!f.bunks && r.wood >= 11) order(n, "Bunks");
        else if (!f.workshop && r.wood >= 11 && r.iron >= 3)
          order(n, "Workshop");
        else if (!f.gate && r.wood >= 13) order(n, "Palisade");
        else if (!f.clinic && r.wood >= 11 && r.iron >= 2) order(n, "Clinic");
        if (r.wood < 17 && !(plan === "cold" && g.day >= 4)) order(v, "Chop");
        else if (!f["hunt" + g.day] && (g.ammo || g.hunt.load))
          order(v, "Hunt");
        else if (!r.food && !g.ammo && r.iron >= 3) order(v, "Forage");
        else if (r.iron < 8) order(v, "Mine");
        if (r.water < 15) order(e, "Water");
        else if (
          plan === "missing" &&
          !f.aya &&
          r.medicine < 2 &&
          e.action === "Idle"
        )
          assign(
            g,
            e,
            "Pick up",
            g.items.find((b) => b.id === "aid" && !b.gone),
          );
        else if (!r.medicine) order(e, "Supplies");
        else if (dist(e, landmark("fire")) > 3 && f.fire) order(e, "Warm up");
        if (s.warmth < 55 || (f.north && dist(s, landmark("fire")) > 3))
          order(s, "Warm up");
        else if (!f.north) order(s, "Explore");
        for (const person of [n, m, v])
          if (f.fire && person.warmth < 60) order(person, "Warm up");
        if (f.workshop && g.ammo < 24) order(m, "Rounds");
        else if (f.workshop && !f.heater) order(m, "Heater");
        else if (plan === "light" && f.workshop) {
          if (f.broken) order(m, "Repair");
          else if (!r.parts) order(m, "Parts");
          else if (!f.generator) order(m, "Generator");
          else if (!f.tower) order(m, "Radio");
        }
        if (g.crew.some((p) => p.health && p.health < 64)) order(e, "Treat");
      }
      if (crossing && g.day === 7 && g.minute > 1330 && !sent) {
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
  if (snapshot) writeFileSync(join(tmpdir(), "bz-" + plan + ".json"), snapshot);
  return g;
}
const paths = {
  lost: "Lost in the crossing",
  cold: "The cold took Outpost 07",
  keeper: "Last keeper",
  light: "A light in the storm",
  missing: "The missing eight",
};
for (const [plan, title] of Object.entries(paths))
  assert.equal(campaign("Normal", 1, plan).ending, title);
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
