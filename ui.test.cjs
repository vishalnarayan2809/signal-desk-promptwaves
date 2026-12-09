const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
(async () => {
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROMIUM_BIN
      ? { executablePath: process.env.CHROMIUM_BIN }
      : {}),
    args: ["--no-sandbox"],
  });
  try {
    const page = await browser.newPage({
        viewport: { width: 1320, height: 1050 },
      }),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(
      pathToFileURL(path.join(__dirname, "SignalDesk.html")).href,
    );
    const read = (id) => page.locator("#" + id).textContent();
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).click();
    assert.equal(await read("prob"), "46%");
    for (const [fixture, prob, reject] of [
      ["Guidance scenario", "61%", "0"],
      ["Unverified rumour", "46%", "1"],
      ["Embedded instruction", "61%", "1"],
    ]) {
      await click(fixture);
      await click("Run the desk");
      assert.equal(await read("prob"), prob);
      assert.equal(await read("count"), reject);
    }
    await page.getByRole("link", { name: "F-02", exact: true }).click();
    await page.waitForFunction(
      () => document.getElementById("source-F-02").open,
    );
    assert.match(await read("risk"), /10,000/);
    await page.screenshot({
      path: "signal-desk-demo.png",
      fullPage: true,
      animations: "disabled",
    });
    await page
      .locator("summary", { hasText: "Paper portfolio inputs" })
      .click();
    await page.locator("#equity").fill("95000");
    await click("Run the desk");
    assert.match(await read("risk"), /Drawdown freeze/);
    await page.locator("#mode").selectOption("manual");
    assert.equal(await read("prob"), "—");
    for (const [id, value] of Object.entries({
      s0: "1500",
      s1: "1515",
      i0: "25000",
      i1: "25200",
      asof: "2026-12-09",
    }))
      await page.locator("#" + id).fill(value);
    await click("Run the desk");
    assert.equal(await read("prob"), "46%");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator("#mode").selectOption("demo");
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      true,
    );
    assert.deepEqual(errors, []);
    console.log(
      "Browser smoke passed: 3 shock flows, citation jump, drawdown freeze, manual closes, 390px viewport.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
