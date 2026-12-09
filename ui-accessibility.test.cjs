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
  });
  try {
    for (const width of [1280, 390, 320]) {
      const page = await browser.newPage({
        viewport: { width, height: 850 },
        reducedMotion: "reduce",
      });
      await page.goto(
        pathToFileURL(path.join(__dirname, "SignalDesk.html")).href,
      );
      await page.keyboard.press("Tab");
      assert.equal(
        await page.locator(":focus").textContent(),
        "Skip to research desk",
      );
      await page.keyboard.press("Enter");
      assert.equal(
        await page.locator(":focus").getAttribute("id"),
        "mainContent",
      );
      await page.getByText("Open evaluation lab", { exact: true }).click();
      await page
        .getByRole("button", { name: "Run evaluation", exact: true })
        .click();
      assert.match(
        await page.locator("#historyStatus").textContent(),
        /Synthetic exercise.*4 completed forecasts/,
      );
      assert.equal(await page.locator("#historyRows tr").count(), 4);
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
        true,
      );
      await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
      const audit = await page.evaluate(
        async () =>
          await window.axe.run(document, {
            runOnly: {
              type: "tag",
              values: [
                "wcag2a",
                "wcag2aa",
                "wcag21a",
                "wcag21aa",
                "best-practice",
              ],
            },
          }),
      );
      assert.deepEqual(
        audit.violations.map((v) => ({
          id: v.id,
          target: v.nodes.map((n) => n.target),
        })),
        [],
        "axe failures at " + width + "px",
      );
      await page
        .getByLabel("Aligned INFY and NIFTY 50 closes (CSV)")
        .fill("date,infy,nifty50\ninvalid");
      await page
        .getByRole("button", { name: "Run evaluation", exact: true })
        .click();
      assert.match(
        await page.locator("#historyStatus").textContent(),
        /11–250/,
      );
      assert.equal(await page.locator("#historyRows tr").count(), 0);
      await page.close();
    }
    console.log(
      "Keyboard, replay validation, no page overflow and no axe violations at 1280, 390 and 320px.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
