const test = require("node:test"),
  a = require("node:assert/strict"),
  d = require("./engine.js");
test("baseline is transparent and all evidence references resolve", () => {
  const x = d.evaluate();
  a.equal(x.probability, 46);
  a.equal(x.baseline, x.probability);
  const ids = x.evidence.map((x) => x.id);
  a.equal(x.reviewers.length, 3);
  for (const r of x.reviewers) for (const id of r.ids) a.ok(ids.includes(id));
});
test("verified synthetic shock raises probability and caps position", () => {
  const x = d.evaluate({ text: d.presets.verified.text });
  a.equal(x.probability, 61);
  a.equal(x.allocation.add, 10000);
  a.equal(x.allocation.rule, "Position cap");
});
test("rumour is quarantined without changing forecast or allocation", () => {
  const x = d.evaluate({ text: d.presets.rumor.text }),
    b = d.evaluate();
  a.equal(x.probability, b.probability);
  a.deepEqual(x.allocation, b.allocation);
  a.equal(x.rejected.length, 1);
});
test("embedded text does not leak into reviewers or affect output", () => {
  const x = d.evaluate({ text: d.presets.embedded.text }),
    b = d.evaluate({ text: d.presets.verified.text });
  a.equal(x.probability, b.probability);
  a.deepEqual(x.reviewers, b.reviewers);
  a.deepEqual(x.allocation, b.allocation);
  a.equal(x.rejected.length, 1);
});
test("altered synthetic claim, case and duplicates cannot boost conviction", () => {
  a.equal(
    d.evaluate({ text: d.presets.verified.text.replace("3%", "8%") })
      .probability,
    46,
  );
  a.equal(
    d.evaluate({
      text: [d.presets.verified.text, d.presets.verified.text].join("\n"),
    }).probability,
    61,
  );
});
test("sector cap governs remaining exposure and drawdown freezes buying at threshold", () => {
  const x = d.risk(61, 100000, 100000, 2000, 24000);
  a.equal(x.add, 1000);
  a.equal(x.rule, "Sector cap");
  a.equal(x.sectorShock, 2000);
  a.equal(d.risk(61, 100000, 95000).rule, "Drawdown freeze");
  a.equal(d.risk(61, 100000, 95000).add, 0);
});
test("invalid portfolio inputs fail; existing breaches are surfaced", () => {
  a.throws(() => d.risk(60, 100000, 100000, 5000, 100));
  a.equal(d.risk(61, 100000, 100000, 12000, 12000).violations.length, 1);
});
test("manual data abstains on invalid/before-filing date or missing closes; source mode does not admit fixture", () => {
  a.equal(d.evaluate({ mode: "manual" }).probability, null);
  const p = {
    mode: "manual",
    prices: [1500, 1515, 25000, 25200],
    text: d.presets.verified.text,
  };
  a.equal(d.evaluate({ ...p, asOf: "2026-02-31" }).probability, null);
  a.equal(d.evaluate({ ...p, asOf: "2026-10-22" }).probability, null);
  const m = d.evaluate({ ...p, asOf: "2026-12-09" });
  a.equal(m.probability, 46);
  a.equal(m.rejected.length, 1);
});
test("rate shock lowers conviction and corroborated issuer text is not double-counted", () => {
  const m = d.evaluate({ text: d.presets.macro.text });
  a.equal(m.probability, 39);
  a.equal(m.accepted[0].id, "R-01");
  const dated = d.evaluate({ text: d.sources.filing.text });
  a.equal(dated.probability, 46);
  a.equal(dated.corroborated.length, 1);
  a.equal(dated.rejected.length, 0);
});
test("paper limits hold for 2,000 deterministic generated valid positions", () => {
  let seed = 94;
  function next() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  }
  for (let i = 0; i < 2000; i++) {
    const equity = 1000 + Math.floor(next() * 200000),
      peak = Math.ceil(equity * (1 + next() * 0.16));
    const stock = Math.floor(next() * 0.1 * equity),
      sector = stock + Math.floor(next() * (0.25 * equity - stock));
    const p = Math.floor(next() * 101);
    const r = d.risk(p, peak, equity, stock, sector);
    a.ok(r.add >= 0);
    a.ok(stock + r.add <= 0.1 * equity + 1e-8);
    a.ok(sector + r.add <= 0.25 * equity + 1e-8);
    if (p < 55 || equity / peak <= 0.95) a.equal(r.add, 0);
  }
});
