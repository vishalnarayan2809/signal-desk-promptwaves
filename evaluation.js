(function (root) {
  "use strict";
  const desk =
    typeof module === "object" && module.exports
      ? require("./engine.js")
      : root.SignalDesk;
  const WINDOW = 5;
  const HEADER = "date,infy,nifty50";
  const PRICE = /^(?:[0-9]+)(?:\.[0-9]{1,6})?$/;

  function parseCloses(csv) {
    if (typeof csv !== "string" || csv.length > 12000)
      throw new Error("Use a CSV of at most 12,000 characters.");
    const [header, ...lines] = csv.trim().split(/\r?\n/);
    if (header?.trim() !== HEADER || lines.length < 11 || lines.length > 250) {
      throw new Error(
        "Use date,infy,nifty50, then 11–250 matched trading sessions.",
      );
    }
    let last = "";
    return lines.map((line, i) => {
      const fields = line.split(",").map((x) => x.trim());
      const [date, stock, benchmark] = fields;
      if (
        fields.length !== 3 ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        Number.isNaN(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date ||
        date <= last ||
        ![stock, benchmark].every((v) => PRICE.test(v) && +v > 0 && +v <= 1e8)
      ) {
        throw new Error(
          "Invalid or out-of-order close on CSV row " + (i + 2) + ".",
        );
      }
      last = date;
      return { date, stock: Number(stock), benchmark: Number(benchmark) };
    });
  }

  function relativeReturn(start, end) {
    return end.stock / start.stock - 1 - (end.benchmark / start.benchmark - 1);
  }

  function replay(csv) {
    const closes = parseCloses(csv);
    const forecasts = [];
    let abstained = 0;
    for (let t = WINDOW; t + WINDOW < closes.length; t += WINDOW) {
      const start = closes[t - WINDOW],
        today = closes[t],
        end = closes[t + WINDOW];
      const result = desk.evaluate({
        mode: "manual",
        asOf: today.date,
        prices: [start.stock, today.stock, start.benchmark, today.benchmark],
      });
      if (result.probability === null) {
        abstained++;
        continue;
      }
      const actual = relativeReturn(today, end);
      const outperformed = actual > 0;
      forecasts.push({
        asOf: today.date,
        horizonEnd: end.date,
        probability: result.probability,
        outcome: outperformed ? 1 : 0,
        excessPp: actual * 100,
        sourceIds: result.evidence.map((s) => s.id),
      });
    }
    const count = forecasts.length;
    return {
      count,
      abstained,
      windows: forecasts,
      benchmark: count ? 0.25 : null,
      brier: count
        ? forecasts.reduce(
            (sum, r) => sum + (r.probability / 100 - r.outcome) ** 2,
            0,
          ) / count
        : null,
    };
  }

  // Designed only to exercise multiple outcomes in the UI. These are not exchange prices.
  function demoCloses() {
    const shifts = [0, 0.011, -0.009, 0.006, -0.014, 0.013];
    let stock = 1500,
      index = 25000;
    const lines = [HEADER];
    let sessions = 0;
    for (let day = 2; day <= 30 && sessions < 26; day++) {
      const dt = new Date(Date.UTC(2026, 10, day));
      if (dt.getUTCDay() === 0 || dt.getUTCDay() === 6) continue;
      const phase = Math.floor(sessions / 5);
      stock *= 1 + shifts[phase] / 5;
      index *= 1.0003;
      lines.push(
        [
          dt.toISOString().slice(0, 10),
          stock.toFixed(2),
          index.toFixed(2),
        ].join(","),
      );
      sessions++;
    }
    for (let day = 2; sessions < 26; day++) {
      const dt = new Date(Date.UTC(2026, 11, day));
      if (dt.getUTCDay() === 0 || dt.getUTCDay() === 6) continue;
      const phase = Math.floor(sessions / 5);
      stock *= 1 + shifts[phase] / 5;
      index *= 1.0003;
      lines.push(
        [
          dt.toISOString().slice(0, 10),
          stock.toFixed(2),
          index.toFixed(2),
        ].join(","),
      );
      sessions++;
    }
    return lines.join("\n");
  }

  const api = { WINDOW, parseCloses, replay, demoCloses };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.SignalEvaluation = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
