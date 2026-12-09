(function () {
  "use strict";
  const get = (id) => document.getElementById(id);
  let provenance = "synthetic";
  function put(tag, text) {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  }
  function loadExample() {
    provenance = "synthetic";
    get("historyCsv").value = SignalEvaluation.demoCloses();
    get("historyOrigin").textContent =
      "Synthetic exercise. Not market observations.";
    get("historyStatus").textContent =
      "Example loaded. Run the replay to evaluate it.";
    get("historyRows").replaceChildren();
  }
  function runReplay() {
    const table = get("historyRows");
    table.replaceChildren();
    try {
      const score = SignalEvaluation.replay(get("historyCsv").value);
      const source =
        provenance === "synthetic"
          ? "Synthetic exercise"
          : "Unverified user-supplied data";
      get("historyStatus").textContent = !score.count
        ? source +
          " · No eligible forecasts for these dates. Abstentions: " +
          score.abstained +
          "."
        : source +
          " · " +
          score.count +
          " completed forecasts, " +
          score.abstained +
          " abstentions. Brier loss " +
          score.brier.toFixed(4) +
          " vs. 0.2500 for a 50% forecast. Lower is better; this sample is not a performance claim.";
      for (const row of score.windows) {
        const tr = put("tr", "");
        const date = put("th", row.asOf);
        date.scope = "row";
        tr.append(
          date,
          put("td", row.horizonEnd),
          put("td", row.probability + "%"),
          put("td", row.outcome ? "Outperformed" : "Did not outperform"),
          put("td", row.excessPp.toFixed(2) + " pp"),
        );
        table.append(tr);
      }
    } catch (error) {
      get("historyStatus").textContent = error.message;
    }
  }
  get("historyCsv").addEventListener("input", () => {
    provenance = "manual";
    get("historyOrigin").textContent =
      "Manual input, unverified. Use only prices you have permission to use.";
    get("historyStatus").textContent =
      "Input changed. Run the replay for a fresh result.";
    get("historyRows").replaceChildren();
  });
  get("loadHistory").onclick = loadExample;
  get("runHistory").onclick = runReplay;
  loadExample();
})();
