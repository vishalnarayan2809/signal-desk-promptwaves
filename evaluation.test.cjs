const test = require("node:test"),
  assert = require("node:assert/strict");
const { parseCloses, replay, demoCloses } = require("./evaluation.js");
test("walk-forward scoring matches binary Brier loss and a fair-coin baseline", () => {
  const scored = replay(demoCloses());
  assert.equal(scored.count, 4);
  assert.equal(scored.benchmark, 0.25);
  assert.equal(
    scored.brier,
    scored.windows.reduce(
      (s, x) => s + (x.probability / 100 - x.outcome) ** 2,
      0,
    ) / 4,
  );
  assert.deepEqual(
    [...new Set(scored.windows.map((w) => w.outcome))].sort(),
    [0, 1],
  );
  assert.ok(scored.windows.every((w) => w.asOf < w.horizonEnd));
});
test("changing future closes changes the outcome, not the earlier forecast", () => {
  const a = demoCloses().split("\n");
  const b = a.slice();
  const row = b[11].split(",");
  row[1] = "500";
  b[11] = row.join(",");
  const x = replay(a.join("\n")).windows[0],
    y = replay(b.join("\n")).windows[0];
  assert.equal(x.probability, y.probability);
  assert.notEqual(x.outcome, y.outcome);
});
test("bad and duplicate dates, unsupported numbers and incomplete windows fail closed", () => {
  const rows = demoCloses().split("\n");
  assert.throws(() => parseCloses(rows.slice(0, 10).join("\n")));
  for (const bad of [
    "2026-02-31,1,2",
    "2026-12-04,0,2",
    "2026-12-04,NaN,2",
    "2026-12-04,1,2,3",
  ]) {
    assert.throws(() => parseCloses([...rows.slice(0, 11), bad].join("\n")));
  }
  assert.throws(() => parseCloses([...rows.slice(0, 11), rows[10]].join("\n")));
});
test("as-of checks prevent retrospective use of a future filing", () => {
  const original = demoCloses().split("\n").slice(1, 12);
  const csv = [
    "date,infy,nifty50",
    ...original.map((line) => line.replace("2026-11-", "2026-09-")),
  ].join("\n");
  const result = replay(csv);
  assert.equal(result.count, 0);
  assert.equal(result.abstained, 1);
  assert.equal(result.brier, null);
});
