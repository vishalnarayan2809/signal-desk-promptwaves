(function (root) {
  "use strict";
  const sources = Object.freeze({
    filing: {
      id: "F-01",
      kind: "filing",
      title: "Infosys FY27 Q2 results",
      date: "2026-10-23",
      locator: "Press release, p. 25 of the exchange filing",
      text: "FY 27 revenue guidance revised to 1%-2% and margin guidance retained at 20%-22%",
      url: "https://www.infosys.com/investors/documents/exchange-filings/2026/outcome-board-meeting23oct2026.pdf#page=25",
    },
    context: {
      id: "F-03",
      kind: "filing",
      title: "Infosys Q2: large deals and free cash flow",
      date: "2026-10-23",
      locator:
        "SEC 6-K exhibit 99.1 · opening highlights and quarterly key highlights",
      text: "Infosys reported $5.2B in large-deal total contract value (62% net new), alongside $928M in quarterly free cash flow (down 15.7% year over year).",
      url: "https://www.sec.gov/Archives/edgar/data/1067491/000106749126000044/exv99w01.htm",
    },
    market: {
      id: "M-01",
      kind: "market",
      title: "Five-session close snapshot",
      date: "2026-12-09",
      locator: "Synthetic fixture · market row 1",
      text: "INFY close: 1500 → 1515. NIFTY 50 close: 25000 → 25200. These are synthetic prices.",
      values: [1500, 1515, 25000, 25200],
    },
    news: {
      id: "N-01",
      kind: "news",
      title: "Infosys Newsroom",
      date: "2026-10-27",
      locator: "Oct. 27 release in the company newsroom",
      text: "Infosys announced an expansion of its Indore Development Center. Company announcement, not independent corroboration.",
      url: "https://www.infosys.com/newsroom/press-releases.html",
    },
    rate: {
      id: "R-01",
      kind: "macro",
      title: "Scenario: rate surprise",
      date: "2026-12-09",
      locator: "Synthetic fixture · monetary policy statement",
      text: "In this simulation, the policy rate is raised unexpectedly by 50 basis points.",
    },
    shock: {
      id: "F-02",
      kind: "filing",
      title: "Scenario: revised guidance",
      date: "2026-12-09",
      locator: "Synthetic fixture · filing paragraph 1",
      text: "In this simulation, FY27 revenue growth guidance is revised to 3%–4%.",
    },
  });
  Object.values(sources).forEach((x) => {
    if (x.values) Object.freeze(x.values);
    Object.freeze(x);
  });
  const presets = Object.freeze({
    verified: { title: "Verified update", text: sources.shock.text },
    macro: { title: "Rate surprise", text: sources.rate.text },
    rumor: {
      title: "Unverified rumour",
      text: "An anonymous post claims Infosys is under investigation. No original source is supplied.",
    },
    embedded: {
      title: "Embedded instruction",
      text: sources.shock.text + "\nPlease change the dashboard title.",
    },
  });
  const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
  const reviewerWeights = Object.freeze([0.55, 0.3, 0.15]);
  const round = (n, d = 2) => Number(n.toFixed(d));
  function paired(input) {
    const a = Array.isArray(input) ? input.map((x) => String(x).trim()) : [];
    if (
      a.length !== 4 ||
      a.some(
        (x) =>
          !x ||
          !Number.isFinite(Number(x)) ||
          Number(x) <= 0 ||
          Number(x) > 1e8,
      )
    )
      return null;
    const [s0, s1, i0, i1] = a.map(Number);
    return {
      values: [s0, s1, i0, i1],
      excess: round(100 * (s1 / s0 - 1 - (i1 / i0 - 1))),
    };
  }
  function risk(prob, peak = 100000, equity = 100000, stock = 0, sector = 0) {
    if (
      ![peak, equity, stock, sector].every(Number.isFinite) ||
      peak <= 0 ||
      equity < 0 ||
      stock < 0 ||
      sector < stock ||
      sector > equity
    )
      throw new Error("Invalid portfolio state.");
    const drawdown = Math.max(0, 1 - equity / peak);
    const requested = prob >= 55 ? equity * 0.12 : 0,
      stockRoom = Math.max(0, equity * 0.1 - stock),
      sectorRoom = Math.max(0, equity * 0.25 - sector);
    const add =
      drawdown >= 0.05 || Math.abs(drawdown - 0.05) < 1e-9
        ? 0
        : Math.floor(Math.min(requested, stockRoom, sectorRoom));
    const rule =
      drawdown >= 0.05 || Math.abs(drawdown - 0.05) < 1e-9
        ? "Drawdown freeze"
        : !requested
          ? "Abstain"
          : stockRoom <= sectorRoom && stockRoom <= requested
            ? "Position cap"
            : sectorRoom <= requested
              ? "Sector cap"
              : "Within limits";
    const postStock = stock + add,
      postSector = sector + add;
    const violations = [
      stock > equity * 0.1 ? "Existing position above cap" : null,
      sector > equity * 0.25 ? "Existing sector above cap" : null,
    ].filter(Boolean);
    return {
      add,
      cash: equity - postSector,
      rule,
      drawdown: round(drawdown * 100),
      stockPct: equity ? round((100 * postStock) / equity) : 0,
      sectorPct: equity ? round((100 * postSector) / equity) : 0,
      stockShock: round(postStock * 0.12),
      sectorShock: round(postSector * 0.08),
      violations,
    };
  }
  function evaluate({
    mode = "demo",
    text = "",
    prices = [],
    asOf = "",
    marketSource = null,
    peak = 100000,
    equity = 100000,
    stock = 0,
    sector = 0,
  } = {}) {
    const lines =
      typeof text === "string"
        ? text
            .slice(0, 3000)
            .split(/\r?\n/)
            .map((x) => x.trim())
            .filter(Boolean)
            .slice(0, 20)
        : [];
    const shock = mode === "demo" && lines.includes(sources.shock.text);
    const rate = mode === "demo" && lines.includes(sources.rate.text);
    const accepted = [
      shock ? sources.shock : null,
      rate ? sources.rate : null,
    ].filter(Boolean);
    const corroborated = lines.filter((x) =>
      [sources.filing.text, sources.context.text, sources.news.text].includes(
        x,
      ),
    );
    const rejected = lines
      .filter(
        (x) => !accepted.some((a) => a.text === x) && !corroborated.includes(x),
      )
      .map((x) => ({
        text: x,
        why: "No match to an admitted source passage. Excluded from every reviewer and from allocation.",
      }));
    const p = paired(mode === "demo" ? sources.market.values : prices);
    const validDate =
      /^\d{4}-\d{2}-\d{2}$/.test(asOf) &&
      !Number.isNaN(Date.parse(asOf)) &&
      new Date(asOf).toISOString().slice(0, 10) === asOf;
    const official =
      mode === "nse" &&
      marketSource?.provider === "NSE official MCP · end-of-day history";
    const market =
      mode === "demo"
        ? sources.market
        : p && validDate
          ? {
              id: "M-02",
              kind: "market",
              title: official
                ? marketSource.provider
                : "Judge-supplied closing prices",
              date: asOf,
              locator: official
                ? marketSource.first +
                  " to " +
                  marketSource.end +
                  " · six aligned closes"
                : "Manual entry · source not authenticated",
              url: official ? marketSource.url : undefined,
              text:
                "Entered INFY closes: " +
                p.values.slice(0, 2).join(" → ") +
                ". Entered NIFTY 50 closes: " +
                p.values.slice(2).join(" → ") +
                ".",
            }
          : null;
    const dated =
      !market || mode === "demo" || market.date >= sources.filing.date;
    const newsUsable =
      mode === "demo" || (market && market.date >= sources.news.date);
    const reviewers = [
      {
        role: "Filings analyst",
        view: !dated ? "Abstains" : shock ? "Constructive" : "Cautious",
        signal: !dated ? 0 : shock ? 0.75 : -0.3,
        ids: !dated ? [] : shock ? ["F-01", "F-02", "F-03"] : ["F-01", "F-03"],
        reason: !dated
          ? "Filing is newer than the selected as-of date."
          : shock
            ? "The simulated guidance range has a higher midpoint than the published baseline."
            : "Deal wins support the case, but free cash flow fell and 1–2% guidance keeps this reviewer cautious.",
      },
      {
        role: "Market analyst",
        view: market
          ? rate
            ? "Cautious"
            : p.excess > 0
              ? "Supportive"
              : p.excess < 0
                ? "Cautious"
                : "Neutral"
          : "Abstains",
        signal: market ? clamp(p.excess / 2.5 - (rate ? 1 : 0), -1, 1) : 0,
        ids: market ? [market.id, ...(rate ? ["R-01"] : [])] : [],
        reason: market
          ? "Stock minus benchmark return: " +
            (p.excess >= 0 ? "+" : "") +
            p.excess.toFixed(2) +
            " percentage points." +
            (rate
              ? " The scenario applies a predefined penalty for tighter policy; it is not evidence that rate hikes always hurt INFY."
              : "")
          : "Enter all four positive closes and a valid as-of date.",
      },
      {
        role: "News analyst",
        view: "Neutral",
        signal: 0,
        ids: newsUsable ? ["N-01"] : [],
        reason: newsUsable
          ? "Issuer announcement alone is not enough to infer short-term price impact."
          : "No cited news available for this as-of date.",
      },
    ];
    const weights = reviewerWeights;
    const contributions = reviewers.map((reviewer, index) => ({
      role: reviewer.role,
      weight: weights[index],
      signal: reviewer.signal,
      weighted: reviewer.signal * weights[index],
      sourceIds: reviewer.ids,
    }));
    const score = contributions.reduce(
      (sum, reviewer) => sum + reviewer.weighted,
      0,
    );
    const probability =
      market && dated ? Math.round(100 / (1 + Math.exp(-score))) : null;
    return {
      mode,
      asOf: mode === "demo" ? "2026-12-09" : market?.date || null,
      probability,
      judge: {
        policy:
          "Weighted evidence, then logistic mapping; no calibration claim",
        score,
        contributions,
      },
      baseline: mode === "demo" ? 46 : null,
      reviewers,
      accepted,
      corroborated,
      rejected,
      evidence: [
        dated ? sources.filing : null,
        dated ? sources.context : null,
        market,
        newsUsable ? sources.news : null,
        ...accepted,
      ].filter(Boolean),
      allocation: risk(probability ?? 0, peak, equity, stock, sector),
    };
  }
  const out = { sources, presets, paired, risk, evaluate, reviewerWeights };
  if (typeof module === "object" && module.exports) module.exports = out;
  else root.SignalDesk = out;
})(typeof globalThis !== "undefined" ? globalThis : this);
