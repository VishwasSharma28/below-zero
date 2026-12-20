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
    p.evaluate(() => JSON.parse(localStorage.getItem("below-zero:camp:1")));
  if (process.argv.includes("--fallback"))
    await p.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...opts) {
        return kind.startsWith("webgl") ? null : get.call(this, kind, ...opts);
      };
    });
  await p.addInitScript(() => {
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (dest, ...args) {
      if (dest === this.context.destination && !window.outputMeter) {
        const meter = (window.outputMeter = this.context.createAnalyser());
        connect.call(this, meter);
      }
      return connect.call(this, dest, ...args);
    };
  });
  await p.goto(
    "http://localhost:5173" +
      (process.argv.includes("--fallback") ? "?classic" : ""),
  );
  assert.equal(await p.locator("a[href*=classic]").count(), 0);
  await p.getByText("New expedition").waitFor();
  await p.waitForTimeout(1500);
  await shot("below-start");
  await p.getByText("New expedition").click();
  await p.waitForTimeout(1500);
  await shot("below-live");
  const loudness = () =>
    p.evaluate(() => {
      const a = window.outputMeter;
      const samples = new Float32Array(a.fftSize);
      a.getFloatTimeDomainData(samples);
      return Math.max(...samples.map(Math.abs));
    });
  assert((await loudness()) > 0.00001);
  await p.getByLabel("Audio", { exact: true }).click();
  await p.waitForTimeout(440);
  assert((await loudness()) < 0.00001);
  await p.getByLabel("Audio", { exact: true }).click();
  await p.getByRole("button", { name: "Resource map" }).click();
  await p.keyboard.press("Escape");
  await p.keyboard.down("d");
  await p.waitForTimeout(550);
  await p.keyboard.up("d");
  await p.keyboard.press("Escape");
  assert((await state()).crew[0].x > 32);
  await p.keyboard.press("Escape");
  async function order(i, task) {
    await p.keyboard.press(String(i));
    await p.keyboard.press("t");
    await p.getByRole("button", { name: new RegExp("^" + task + " ") }).click();
    await p.getByTitle("Time speed").waitFor();
  }
  await p.keyboard.press("2");
  await p.keyboard.press("t");
  assert.equal(await p.getByRole("button", { name: /^Chop/ }).count(), 0);
  await p.keyboard.press("Escape");
  await order(5, "Logs");
  await p.waitForFunction(
    () => JSON.parse(localStorage.getItem("below-zero:camp:1")).stock.wood >= 9,
  );
  await p.keyboard.press("i");
  await p.getByText("Community inventory", { exact: true }).waitFor();
  await p.keyboard.press("Escape");
  await order(5, "Light fire");
  await p.waitForFunction(
    () => JSON.parse(localStorage.getItem("below-zero:camp:1")).heat,
  );
  await p.keyboard.press("1");
  await p.keyboard.press("t");
  await p.getByLabel("Character name").fill("Ash");
  await p.getByRole("button", { name: "Rename" }).click();
  await p.keyboard.press("Escape");
  await p.keyboard.press("Tab");
  await p.getByText("Survivors", { exact: true }).waitFor();
  await p.keyboard.press("Escape");
  await p.keyboard.press("3");
  await p.keyboard.press("t");
  await p.getByLabel("Dispatch agent").selectOption("4");
  assert.equal(await p.getByRole("button", { name: /^Chop / }).count(), 0);
  await p.getByLabel("Dispatch agent").selectOption("2");
  await p.getByRole("button", { name: /^Chop / }).click();
  assert.equal((await state()).selected, 2);
  assert.equal((await state()).crew[2].task, "Chop");
  await p.keyboard.press("4");
  await p.keyboard.press("t");
  assert.equal(await p.getByRole("button", { name: /^Hunt / }).count(), 0);
  assert(
    await p
      .getByRole("button", { name: /^Sleep in sleeping quarters/ })
      .isDisabled(),
  );
  await p.getByRole("button", { name: /^Sleep 500s/ }).click();
  await p.waitForTimeout(380);
  await shot("below-sleep");
  await p.keyboard.press("j");
  await p.getByText("Field journal").waitFor();
  await p.keyboard.press("Escape");
  for (const rate of [3, 8, 1]) {
    await p.getByTitle("Time speed").click();
    assert((await p.getByTitle("Time speed").innerText()).includes(rate + "×"));
  }
  await p.getByTitle("Time speed").click();
  await p.getByTitle("Time speed").click();
  await p.waitForFunction(
    () =>
      JSON.parse(localStorage.getItem("below-zero:camp:1")).stock.wood >= 18,
    null,
    { timeout: 18000 },
  );
  await order(5, "Bunks");
  await p.keyboard.press("Escape");
  const before = await state();
  assert.equal(before.crew[4].task, "Bunks");
  await p.reload();
  await p.getByText(/Continue · Day/).click();
  await p.getByTitle("Time speed").waitFor();
  assert.equal((await state()).id, before.id);
  assert.equal((await state()).crew[4].task, "Bunks");
  await p.keyboard.press("Escape");
  await p.getByText("Save & return").click();
  await p.getByLabel("Save slot").selectOption("2");
  await p.getByText("New expedition").click();
  await p.getByTitle("Time speed").waitFor();
  const slot2 = await p.evaluate(() =>
    JSON.parse(localStorage.getItem("below-zero:camp:2")),
  );
  assert.notEqual(slot2.id, before.id);
  assert.equal((await state()).id, before.id);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(500);
  await shot("below-mobile");
  await p.keyboard.press("Escape");
  await p.waitForTimeout(500);
  await p.reload();
  await p.getByText(/Continue · Day/).waitFor();
  assert.equal(await p.getByLabel("Save slot").inputValue(), "2");
  await p.getByLabel("Save slot").selectOption("1");
  await p.getByText(/Continue · Day/).click();
  await p.getByTitle("Time speed").waitFor();
  assert.equal((await state()).id, before.id);
  assert.deepEqual(errors, []);
  assert(
    requests.some(([url, status]) => url.includes(before.id) && status === 200),
  );
  assert(!requests.some(([, status]) => status >= 400));
  assert.equal((await state()).crew[0].name, "Ash");
  assert.equal((await state()).tutorial, undefined);
  await p.keyboard.press("Escape");
  await p.getByLabel("effects", { exact: true }).fill("0.25");
  p.on("dialog", (dialog) => dialog.accept());
  await p.getByText("Restart expedition").click();
  await p.waitForFunction(
    (id) => JSON.parse(localStorage.getItem("below-zero:camp:1")).id !== id,
    before.id,
  );
  assert.equal((await state()).stock.wood, 0);
  await p.keyboard.press("Escape");
  await p.getByText("Save & return").click();
  await p.getByText("Delete slot 1").click();
  assert.equal(await state(), null);
  assert.equal(
    await p.evaluate(
      () => JSON.parse(localStorage.getItem("below-zero:camp:2")).id,
    ),
    slot2.id,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Browser passed role locks, timed construction, save/reload and slot isolation",
  );
} finally {
  await browser.close();
}
