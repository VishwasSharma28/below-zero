import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(8000);
  p.on("pageerror", console.error);
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 250));
  });
  await p.route("**/api/game/create", (r) =>
    r.continue({ url: r.request().url() + "?seed=24" }),
  );
  await p.goto("http://localhost:5173/?classic");
  await p.waitForTimeout(1500);
  await p.screenshot({ path: "/tmp/menu.png" });
  console.log("canvas", await p.locator("canvas").count());
  await p.getByText("New campaign").click();
  for (let day = 1; day <= 7; day++) {
    if (day === 3) {
      await p.reload();
      await p.getByText("Continue campaign").click();
    }
    await p.getByText("Day " + day + " / 7").waitFor();
    if (day === 1) {
      for (const [name, job] of Object.entries({
        Marcus: "Repair",
        Elena: "Treat",
        Victor: "Hunt",
        Sofia: "Explore",
        Noah: "Gather",
      })) {
        await p.getByLabel(name + " assignment").selectOption(job);
      }
      await p.getByLabel("Shelter traveller").check();
      await p.screenshot({ path: "/tmp/camp.png" });
    }
    if (day === 4) {
      await p.setViewportSize({ width: 390, height: 844 });
      await p.screenshot({ path: "/tmp/mobile.png", fullPage: true });
    }
    assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
    const res = p.waitForResponse(
      (r) => r.url().endsWith("/next-day") && r.request().method() === "POST",
    );
    await p.getByText("End day " + day).click();
    const g = await (await res).json();
    console.log(day, g.status, g.history?.at(-1)?.source, g.resources);
    if (day === 7) assert.equal(g.status, "victory");
  }
  await p.getByText("victory", { exact: true }).waitFor();
  await p.getByLabel("Main menu").click();
  p.on("dialog", (d) => d.accept());
  await p.getByText("New campaign").click();
  for (let d = 1; d <= 7; d++) {
    await p.getByText("Day " + d + " / 7").waitFor();
    for (const k of ["rations", "wood", "fuel"]) {
      const less = p.getByLabel("Less " + k);
      while (await less.isEnabled()) await less.click();
    }
    const res = p.waitForResponse(
      (r) => r.url().endsWith("/next-day") && r.request().method() === "POST",
    );
    await p.getByText("End day " + d).click();
    const g = await (await res).json();
    if (g.status === "defeat") {
      console.log("Defeat confirmed on day", d);
      break;
    }
  }
  await p.getByText("defeat", { exact: true }).waitFor();
} finally {
  await browser.close();
}
