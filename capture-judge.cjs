const { chromium } = require("playwright"),
  { pathToFileURL } = require("node:url"),
  path = require("node:path"),
  fs = require("node:fs/promises"),
  assert = require("node:assert/strict");
(async () => {
  const dir = path.join(__dirname, "submission-media"),
    frames = path.join(__dirname, "judge-capture-frames");
  await fs.mkdir(dir, { recursive: true });
  await fs.mkdir(frames, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROMIUM_BIN
      ? { executablePath: process.env.CHROMIUM_BIN }
      : {}),
  });
  const p = await browser.newPage({
    viewport: { width: 1360, height: 850 },
    acceptDownloads: true,
  });
  let n = 0;
  const seq = [];
  try {
    await p.goto(pathToFileURL(path.join(__dirname, "SignalDesk.html")).href);
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).click();
    const check = async (id, expected) =>
      assert.equal(await p.locator("#" + id).textContent(), expected);
    const cap = async (label, detail, duration) => {
      await p.evaluate(
        ({ label, detail }) => {
          let box = document.getElementById("capture-caption");
          if (!box) {
            box = document.createElement("aside");
            box.id = "capture-caption";
            Object.assign(box.style, {
              position: "fixed",
              bottom: "0",
              left: "0",
              right: "0",
              zIndex: 99,
              background: "#172522",
              color: "#fffcf7",
              padding: "15px 38px",
              font: "17px/1.5 system-ui",
              minHeight: "55px",
            });
            document.body.append(box);
          }
          const strong = document.createElement("strong");
          strong.style.color = "#edbc97";
          strong.textContent = label + "  ·  ";
          box.replaceChildren(strong, document.createTextNode(detail));
        },
        { label, detail },
      );
      const file = "shot-" + String(++n).padStart(2, "0") + ".png";
      await p.screenshot({
        path: path.join(frames, file),
        animations: "disabled",
      });
      seq.push("file " + file, "duration " + duration);
    };
    await check("prob", "46%");
    await p.screenshot({
      path: path.join(dir, "01-overview-desktop.png"),
      animations: "disabled",
    });
    await cap(
      "01  /  FORECAST",
      "Will Infosys outperform NIFTY 50 over five trading sessions? The default prices are synthetic.",
      6,
    );
    await p.getByRole("link", { name: "F-03", exact: true }).click();
    await p.waitForFunction(() => document.getElementById("source-F-03").open);
    await p
      .locator("#source-F-03")
      .evaluate((el) => el.scrollIntoView({ block: "center" }));
    await cap(
      "02  /  EVIDENCE",
      "Open a reviewer citation: deal value and cash flow point in different directions. Both figures come from the same SEC exhibit.",
      6,
    );
    await click("Guidance scenario");
    await click("Run the desk");
    await check("prob", "61%");
    await p.evaluate(() => window.scrollTo(0, 0));
    await cap(
      "03  /  SCENARIO",
      "A fictional increase in guidance takes the paper forecast from 46% to 61%. It is labeled as a simulation.",
      6,
    );
    await p
      .locator("#feed")
      .fill(
        "An anonymous post claims Infosys lost a major contract. No source was provided.",
      );
    await click("Run the desk");
    await check("prob", "46%");
    await check("count", "1");
    await p
      .locator("#excluded")
      .evaluate((el) => el.scrollIntoView({ block: "center" }));
    await cap(
      "04  /  QUARANTINE",
      "Type a new unsourced item and rerun. It shows up in quarantine; the forecast stays at 46%.",
      6,
    );
    await click("Embedded instruction");
    await click("Run the desk");
    await check("prob", "61%");
    await check("count", "1");
    await p
      .locator("#excluded")
      .evaluate((el) => el.scrollIntoView({ block: "center" }));
    await cap(
      "05  /  INSTRUCTIONS ARE NOT DATA",
      "The admitted fictional guidance changes the estimate; the unrelated instruction is excluded.",
      5,
    );
    await p.getByText("Paper portfolio inputs", { exact: true }).click();
    await p.locator("#equity").fill("95000");
    await click("Run the desk");
    await check("prob", "61%");
    assert.match(await p.locator("#risk").textContent(), /Drawdown freeze/);
    await p
      .locator("#risk")
      .evaluate((el) => el.scrollIntoView({ block: "center" }));
    await cap(
      "06  /  PAPER RISK",
      "At 5% drawdown the book allocates nothing, even with a positive thesis. The stress losses are still visible.",
      6,
    );
    const dl = p.waitForEvent("download");
    await click("Export audit JSON");
    const out = await dl;
    assert.equal(out.suggestedFilename(), "signal-desk-audit.json");
    const audit = JSON.parse(await fs.readFile(await out.path(), "utf8"));
    assert.equal(audit.runs[0].decision, "Drawdown freeze");
    assert.equal(audit.runs[0].probability, 61);
    await out.saveAs(path.join(dir, "sample-simulation-audit.json"));
    await p
      .locator("#history")
      .evaluate((el) => el.scrollIntoView({ block: "center" }));
    await cap(
      "07  /  AUDIT",
      "Export the run history. No trades, brokerage access, or investment advice.",
      5,
    );
    await p.getByText("Open evaluation lab", { exact: true }).click();
    await click("Run evaluation");
    assert.match(
      await p.locator("#historyStatus").textContent(),
      /4 completed forecasts/,
    );
    await p
      .locator("#historyStatus")
      .evaluate((el) => el.scrollIntoView({ block: "center" }));
    await p.locator("#capture-caption").evaluate((el) => el.remove());
    await p.screenshot({
      path: path.join(dir, "04-forecast-evaluation.png"),
      animations: "disabled",
    });
    await cap(
      "08  /  MEASURE THE FORECAST",
      "Replay past sessions without seeing future prices. Compare Brier loss with a 50% baseline. This shown dataset is synthetic.",
      7,
    );
    seq.push(seq[seq.length - 2]);
    await fs.writeFile(path.join(frames, "cuts.txt"), seq.join("\n") + "\n");
    await p.evaluate(() => document.getElementById("capture-caption").remove());
    await p
      .locator("#risk")
      .evaluate((el) => el.scrollIntoView({ block: "center" }));
    await p.screenshot({
      path: path.join(dir, "02-quarantine-and-risk.png"),
      animations: "disabled",
    });
    await p.setViewportSize({ width: 390, height: 844 });
    await p.reload();
    await check("prob", "46%");
    assert.equal(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    await p.screenshot({
      path: path.join(dir, "03-mobile.png"),
      animations: "disabled",
    });
    console.log(
      "Captured eight real Chromium demo scenes, four screenshots, and verified the exported audit.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
