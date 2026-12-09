// Uses installed Playwright Chromium. Generates actual browser screenshots and a silent demo WebM.
const { chromium } = require("playwright"),
  fs = require("node:fs/promises"),
  path = require("node:path"),
  { pathToFileURL } = require("node:url");
(async () => {
  const dir = path.join(__dirname, "submission-media");
  await fs.mkdir(dir, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROMIUM_BIN
      ? { executablePath: process.env.CHROMIUM_BIN }
      : {}),
  });
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1050 },
      recordVideo: { dir, size: { width: 1440, height: 1050 } },
    });
    const p = await context.newPage();
    const v = p.video();
    await p.goto(pathToFileURL(path.join(__dirname, "SignalDesk.html")).href);
    const steps = [
      ["", "46%", "01-baseline"],
      ["Guidance scenario", "61%", "02-cited-update"],
      ["Unverified rumour", "46%", "03-quarantine"],
      ["Rate surprise", "39%", "04-rate-stress"],
      ["Embedded instruction", "61%", "05-ignored-instruction"],
    ];
    for (const [label, value, name] of steps) {
      if (label) {
        await p.getByRole("button", { name: label, exact: true }).click();
        await p
          .getByRole("button", { name: "Run the desk", exact: true })
          .click();
      }
      await p.waitForFunction(
        (expected) => document.querySelector("#prob").textContent === expected,
        value,
      );
      await p.screenshot({
        path: path.join(dir, name + ".png"),
        fullPage: true,
        animations: "disabled",
      });
      await p.waitForTimeout(4500);
      if (label) {
        await p
          .locator(
            label === "Unverified rumour" || label === "Embedded instruction"
              ? "#excluded"
              : "#risk",
          )
          .scrollIntoViewIfNeeded();
        await p.waitForTimeout(2100);
        await p.evaluate(() => window.scrollTo(0, 0));
      }
    }
    await context.close();
    await v.saveAs(path.join(dir, "signal-desk-demo.webm"));
    await fs.unlink(await v.path()).catch(() => {});
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
