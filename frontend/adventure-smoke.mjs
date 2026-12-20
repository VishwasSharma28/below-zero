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
  p.on("pageerror", (e) => console.log(e.message));
  p.on("response", (r) => {
    if (r.url().includes("/api/"))
      console.log(r.request().method(), r.status());
  });
  const shot = async (name) =>
    p.screenshot({ path: join(tmpdir(), name + ".png") });
  const state = () =>
    p.evaluate(() => JSON.parse(localStorage.getItem("below-zero:signal:1")));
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
  await p.keyboard.press("t");
  await p.getByText("Repair", { exact: true }).click();
  for (let i = 1; i <= 5; i++) {
    await p.keyboard.press(String(i));
    assert.equal((await state()).selected, i - 1);
  }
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
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(500);
  await shot("below-mobile");
} finally {
  await browser.close();
}
