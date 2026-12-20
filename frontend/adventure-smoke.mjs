import { chromium } from "playwright";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(7000);
  const errors = [],
    requests = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("response", (r) => {
    if (r.url().includes("/api/")) requests.push([r.url(), r.status()]);
    if (r.url().includes("/api/"))
      console.log(r.request().method(), r.status());
  });
  const shot = async (name) =>
    p.screenshot({ path: join(tmpdir(), name + ".png") });
  const state = () =>
    p.evaluate(() => JSON.parse(localStorage.getItem("below-zero:signal:1")));
  if (process.argv.includes("--fallback"))
    await p.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...opts) {
        return kind.startsWith("webgl") ? null : get.call(this, kind, ...opts);
      };
    });
  await p.goto("http://localhost:5173");
  await p.getByText("New expedition").waitFor();
  await p.waitForTimeout(1500);
  await shot("below-start");
  await p.getByText("New expedition").click();
  await p.waitForTimeout(1500);
  await shot("below-live");
  await p.keyboard.down("d");
  await p.waitForTimeout(550);
  await p.keyboard.up("d");
  await p.keyboard.press("Escape");
  assert((await state()).crew[0].x > 32);
  await p.keyboard.press("Escape");
  await p.keyboard.press("t");
  await p.getByText("Repair", { exact: true }).click();
  for (let i = 1; i <= 5; i++) {
    await p.keyboard.press(String(i));
    assert.equal((await state()).selected, i - 1);
  }
  await p.getByTitle("Tab · Survivors").click();
  await p.getByLabel("Meal portions").selectOption("Extra");
  assert.equal((await state()).rations, "Extra");
  await p.keyboard.press("Escape");
  await p.keyboard.press("m");
  await shot("below-map");
  await p.keyboard.press("Escape");
  await p.getByTitle("Time speed").click();
  await p.getByTitle("Time speed").click();
  await p.waitForTimeout(5200);
  await p.keyboard.press("Escape");
  const before = await state();
  console.log(
    before.day,
    before.minute,
    before.stock,
    before.crew.map((s) => [s.name, s.action, s.rank, s.health]),
  );
  assert(before.flags.heater);
  await p.reload();
  await p.getByText(/Continue · Day/).click();
  await p.getByTitle("Time speed").waitFor();
  assert.equal((await state()).id, before.id);
  assert.equal((await state()).rations, "Extra");
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(500);
  await shot("below-mobile");
  if (process.argv.includes("--campaign")) {
    await p.setViewportSize({ width: 1200, height: 800 });
    await p.getByTitle("Time speed").click();
    await p.getByTitle("Time speed").click();
    await p.waitForTimeout(8000);
    await shot("below-fire");
    await p.getByText("Hold Outpost 07").waitFor({ timeout: 225000 });
    await p.getByText("Hold Outpost 07").click();
    await p
      .getByText("Shelter until dawn", { exact: true })
      .waitFor({ timeout: 45000 });
    await shot("below-end");
    const end = await state();
    assert.equal(end.day, 7);
    assert.equal(end.wave, 3);
    assert(end.flags.cabin && end.heat);
    console.log(
      end.ending,
      end.score,
      end.crew.map((c) => c.health),
    );
    assert(
      requests.some(([url, status]) => url.endsWith("/fire") && status === 200),
    );
  }
  assert.deepEqual(errors, []);
  assert(
    requests.some(
      ([url, status]) => url.includes("adventure/") && status === 200,
    ),
  );
  assert(!requests.some(([, status]) => status >= 400));
} finally {
  await browser.close();
}
