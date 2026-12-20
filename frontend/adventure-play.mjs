// Run node adventure-test.mjs --snapshots first. Use an isolated Chromium profile.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader"],
});
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
p.setDefaultTimeout(7000);
const errors = [];
p.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e.message);
});
p.on("response", (r) => {
  if (r.status() >= 400 && r.request().method() === "POST")
    errors.push(r.url() + " " + r.status());
});
const button = (name) => p.getByRole("button", { name });
const press = (k) => p.keyboard.press(k);
const snap = async (name) => {
  await p.waitForTimeout(500);
  await p.screenshot({ path: join(tmpdir(), "bz-" + name + ".png") });
};
const read = () => p.evaluate(() => window.session.world);
// Only accelerate elapsed time. Issue orders through the visible game controls.
const advance = async (seconds) =>
  p.evaluate((seconds) => {
    const s = window.session,
      w = s.world;
    for (let i = 0; i < seconds * 30; i++)
      window.sim.tick(w, 1 / 30, new Set());
    s.redraw();
    s.save(false);
  }, seconds);
async function order(i, task, patient) {
  await press(String(i));
  await press("t");
  if (patient) await p.getByLabel("Surgery patient").selectOption(patient);
  const b = button(new RegExp("^" + task + " "));
  assert(await b.isEnabled(), await b.textContent());
  await b.click();
  await p.getByTitle("Time speed").waitFor();
  console.log(i, task, (await read()).log[0]);
}
try {
  await p.goto("http://localhost:5173");
  await p.getByText("New expedition").click();
  await p.getByTitle("Time speed").waitFor();
  await p.evaluate(async () => {
    const get = async (file) =>
      import(
        performance
          .getEntriesByType("resource")
          .find((e) => e.name.includes("/adventure/" + file + ".ts")).name
      );
    window.session = await get("session");
    window.sim = await get("world");
  });
  await press("p");
  await order(5, "Logs");
  await order(3, "Chop");
  await order(4, "Explore");
  await order(2, "Water");
  await order(1, "Forage");
  await advance(8);
  await order(5, "Light fire");
  await advance(35);
  assert((await read()).flags.camp);
  await order(3, "Mine");
  await advance(40);
  await order(5, "Workshop");
  await order(3, "Chop");
  await advance(80);
  await order(1, "Rounds");
  await order(5, "Clinic");
  await advance(70);
  await order(2, "Medical kit");
  await advance(18);
  assert.equal((await read()).stock.kits, 1);
  await order(2, "Surgery", "Sofia");
  await advance(18);
  let g = await read();
  assert(g.crew[1].progress > 0 && g.crew[3].visit.phase === "inside");
  await snap("clinic");
  await advance(52);
  g = await read();
  assert.equal(g.stock.kits, 0);
  assert(g.crew[3].health > 98);
  await order(3, "Hunt");
  await advance(18);
  await snap("hunting");
  await advance(42);
  g = await read();
  assert(g.hunt.gone && g.stock.food > 10);
  if (g.hunt.kind === "bones" && g.hunt.load.qty === 22)
    assert.equal(g.ammo, 15);
  await order(5, "Fence");
  await p.waitForTimeout(650);
  for (const x of [830, 610, 950, 490, 720]) {
    await p.mouse.click(x, 525);
    if ((await read()).crew[4].task === "Fence") break;
  }
  assert.equal((await read()).crew[4].task, "Fence");
  await advance(25);
  assert.equal((await read()).defenses[0].kind, "fence");
  await order(5, "Bunks");
  await advance(75);
  await order(5, "Sleep in sleeping quarters");
  await order(4, "Sleep 500s");
  await advance(18);
  g = await read();
  assert(g.crew[4].visit.phase === "inside" && g.crew[3].target === "ground");
  await press("5");
  await snap("sleepers");
  console.log("Fresh browser expedition passed");
  const lone = JSON.parse(
    readFileSync(join(tmpdir(), "bz-reassign.json"), "utf8"),
  );
  lone.id = crypto.randomUUID();
  await p.goto("http://localhost:5173");
  await p.evaluate(
    (w) => localStorage.setItem("below-zero:camp:1", JSON.stringify(w)),
    lone,
  );
  await p.reload();
  await p.getByText(/Continue · Day/).click();
  await p.getByTitle("Time speed").waitFor();
  await press("3");
  await press("t");
  assert.equal(await button(/^Surgery /).count(), 0);
  await button(/^Fence /).waitFor();
  await button(/^Explore /).waitFor();
  await button(/^Rounds /).click();
  await p.getByTitle("Time speed").waitFor();
  await p.getByTitle("Time speed").click();
  await p.getByTitle("Time speed").click();
  await p.waitForFunction(
    (ammo) => JSON.parse(localStorage.getItem("below-zero:camp:1")).ammo > ammo,
    lone.ammo,
    { timeout: 16000 },
  );
  console.log("Last survivor can take over engineering, building and scouting");
  for (const [plan, title] of Object.entries({
    lost: "Lost in the crossing",
    cold: "The cold took Outpost 07",
    keeper: "Last keeper",
    light: "A light in the storm",
    missing: "The missing eight",
    stay: "Shelter until dawn",
    north: "Across the divide",
    idle: "The last fire went dark",
  })) {
    const saved = JSON.parse(
      readFileSync(join(tmpdir(), "bz-" + plan + ".json"), "utf8"),
    );
    saved.id = crypto.randomUUID();
    const decision = saved.decision;
    saved.decision = "";
    await p.goto("http://localhost:5173");
    await p.evaluate(
      (w) => localStorage.setItem("below-zero:camp:1", JSON.stringify(w)),
      saved,
    );
    await p.reload();
    await p.getByText(/Continue · Day/).click();
    if (decision)
      await button(
        decision === "Stay" ? "Hold Outpost 07" : "Cross the pass",
      ).click();
    await p
      .getByTitle("Time speed")
      .click()
      .catch(() => {});
    await p.getByRole("dialog", { name: title }).waitFor({ timeout: 16000 });
    console.log("Browser ending", title);
  }
  assert.deepEqual(errors, []);
} catch (e) {
  await snap("failure");
  const w = await read().catch(() => null);
  console.error(w?.stock, w?.log.slice(0, 8));
  throw e;
} finally {
  await browser.close();
}
