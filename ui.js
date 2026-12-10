"use strict";
const $ = (id) => document.getElementById(id);
const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
const mk = (type, value, cls) => {
  const e = document.createElement(type);
  e.textContent = value;
  if (cls) e.className = cls;
  return e;
};
const cash = (x) => money.format(x);
let revision = 0,
  market = null,
  history = [],
  modelReady = false,
  nseReady = false,
  simulationOnly = false,
  last = null;
let authorizedReady = false, hasApprovedCloses = false;
function evidenceRows(evidence) {
  $("evidence").replaceChildren(...evidence.map(s => {
    const box = mk("details", "", "entry");
    box.id = "source-" + s.id;
    box.append(mk("summary", s.id + " · " + s.title), mk("p", s.date + " · " + s.locator), mk("p", s.text));
    if (s.url) {
      const link = mk("a", "Open source");
      link.href = s.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      box.append(link);
    }
    return box;
  }));
}
function showRisk(a) {
  $("risk").replaceChildren(...[
    ["Decision", a.rule], ["New paper allocation", cash(a.add)],
    ["Cash after allocation", cash(a.cash)],
    ["Position / sector exposure", a.stockPct+"% / "+a.sectorPct+"%"],
    ["Drawdown from peak", a.drawdown+"%"],
    ["Loss if INFY falls 12%", cash(a.stockShock)],
    ["Loss if IT sector falls 8%", cash(a.sectorShock)],
  ].map(([k,v])=>{
    const el=mk("div","","riskline");
    el.append(mk("span",k),mk("strong",v));
    return el;
  }),...a.violations.map(v=>mk("p",v,"warning")));
}
function result() {
  revision++;
  $("aiResult").hidden = true;
  const mode = $("mode").value;
  $("ai").hidden = !modelReady || (simulationOnly && mode !== "demo");
  if (mode === "authorized") {
    last = null;
    $("prob").textContent = "—";
    $("bar").style.width = "0%";
    $("modeLabel").textContent = hasApprovedCloses ? "Historical closes · Groq" : "Market context · Groq";
    $("delta").textContent = "No agent result yet";
    $("explain").textContent = hasApprovedCloses ? "Run the desk to request a real Groq review of authorized historical closes." : "Run the desk for a real Groq review of dated issuer evidence and licensed market mood, not a price feed.";
    $("runStatus").textContent = $("date").textContent = $("verdict").textContent = "";
    $("error").hidden = true;
    $("count").textContent = "0";
    for (const id of ["debate", "evidence", "excluded", "risk"]) $(id).replaceChildren();
    return;
  }
  try {
    const r = SignalDesk.evaluate({
      mode,
      text: $("feed").value,
      prices:
        mode === "nse"
          ? market?.closes
          : ["s0", "s1", "i0", "i1"].map((id) => $(id).value),
      asOf: mode === "nse" ? market?.end : $("asof").value,
      marketSource: mode === "nse" ? market : null,
      ...Object.fromEntries(
        ["peak", "equity", "stock", "sector"].map((id) => [
          id,
          $(id).valueAsNumber,
        ]),
      ),
    });
    $("error").hidden = true;
    $("modeLabel").textContent =
      mode === "demo"
        ? "Simulation"
        : mode === "nse"
          ? "Private NSE · EOD"
          : "Manual · unverified";
    const n = r.probability,
      delta = n === null || r.baseline === null ? null : n - r.baseline;
    $("prob").textContent = n === null ? "—" : n + "%";
    $("delta").textContent =
      n === null
        ? "No forecast"
        : delta === null
          ? "Estimated probability of outperformance"
          : delta === 0
            ? "Baseline unchanged"
            : (delta > 0 ? "+" : "") +
              delta +
              " percentage points vs. baseline";
    $("bar").style.width = (n ?? 0) + "%";
    $("explain").textContent =
      n === null
        ? "The desk abstains without usable benchmark data and as-of evidence."
        : n >= 55
          ? "The combined evidence leans toward INFY outperforming, but there is substantial uncertainty."
          : n <= 45
            ? "The combined evidence leans against INFY outperforming."
            : "The evidence is mixed. The desk does not have a strong view.";
    $("verdict").textContent =
      n === null
        ? "Judge abstained."
        : "Judge weights: " +
          r.judge.contributions
            .map((x) => x.role + " " + Math.round(x.weight * 100) + "%")
            .join(" · ") +
          ".";
    $("date").textContent = r.asOf
      ? "As of " + r.asOf + " · paper research only"
      : "No verified as-of date";
    $("debate").replaceChildren(
      ...r.reviewers.map((c) => {
        const box = mk("article", "", "card");
        box.append(
          mk("strong", c.role),
          mk("span", c.view, "tag"),
          mk("p", c.reason),
        );
        for (const id of c.ids) {
          const a = mk("a", id);
          a.href = "#source-" + id;
          box.append(a, document.createTextNode(" "));
        }
        return box;
      }),
    );
    evidenceRows(r.evidence);
    $("count").textContent = r.rejected.length;
    $("excluded").replaceChildren(
      ...(r.rejected.length
        ? r.rejected.map((a) => {
            const el = mk("article", "", "entry");
            el.append(mk("p", a.why, "warning"), mk("p", a.text));
            return el;
          })
        : [mk("p", "Nothing quarantined in this run.", "muted")]),
    );
    const a = r.allocation;
    last = {
      mode,
      asOf: r.asOf,
      probability: r.probability,
      benchmark: "NIFTY 50",
      horizonSessions: 5,
      decision: a.rule,
      rejected: r.rejected.length,
      sourceIds: r.evidence.map((x) => x.id),
      judge: r.judge,
      allocation: a,
    };
    $("runStatus").textContent =
      (r.corroborated.length
        ? r.corroborated.length +
          " existing passage match(es); no duplicate counted. "
        : "") +
      (mode === "demo"
        ? "Synthetic market inputs. Historical issuer documents are linked below."
        : mode === "nse"
          ? "Private end-of-day data. Do not redistribute."
          : "Manually entered prices. Source not independently verified.");
    showRisk(a);
  } catch (e) {
    $("prob").textContent = "—";
    $("bar").style.width = "0%";
    $("delta").textContent = "No forecast";
    $("explain").textContent = "Fix the inputs before running this scenario.";
    $("date").textContent = "";
    $("verdict").textContent = "";
    $("runStatus").textContent = "";
    for (const id of ["debate", "evidence", "excluded", "risk"])
      $(id).replaceChildren();
    $("count").textContent = "0";
    last = null;
    $("error").textContent = e.message;
    $("error").hidden = false;
  }
}
for (const b of document.querySelectorAll("[data-example]"))
  b.addEventListener("click", () => {
    $("feed").value = SignalDesk.presets[b.dataset.example].text;
    $("feed").focus();
  });
async function runAuthorized() {
  result();
  const started = revision;
  const {rejected}=SignalDesk.evaluate({mode:"manual", text:$("feed").value});
  $("count").textContent=String(rejected.length);
  $("excluded").replaceChildren(...(rejected.length ? rejected.map(({text,why})=>{
    const node=mk("article","","entry");
    node.append(mk("p",why,"warning"),mk("p",text));
    return node;
  }) : [mk("p","Nothing quarantined in this run.","muted")]));
  const code=$("judgePass").value;
  if (!authorizedReady || !code) {
    $("error").textContent = "The Groq backend must be configured and a judge access code entered.";
    $("error").hidden=false;
    return;
  }
  $("run").disabled=true;
  $("runStatus").textContent="Three reviewers are reading their evidence. The judge follows.";
  try {
    const riskInputs=["peak","equity","stock","sector"].map(id=>$(id).valueAsNumber);
    SignalDesk.risk(0,...riskInputs);
    const response=await fetch("/api/authorized-review",{method:"POST",
      headers:{"Content-Type":"application/json","X-Signal-Judge-Code":code},body:"{}"});
    const flow=await response.json();
    if (revision!==started || $("mode").value !== "authorized") return;
    if (!response.ok) throw Error(flow.error || "The review did not complete.");
    const {probability,reviewers,include,evidence,asOf,windowStart,model,mode}=flow;
    const a=SignalDesk.risk(probability ?? 0,...riskInputs);
    $("prob").textContent=probability===null?"—":probability+"%";
    $("bar").style.width=(probability??0)+"%";
    $("delta").textContent=probability===null?"Judge abstained":"Groq reviewer and judge estimate";
    $("date").textContent="As of "+asOf+" · five-session outlook · paper research only";
    $("explain").textContent=probability===null?"The review yielded no eligible forecast.":"This is a heuristic, not calibrated investment advice. The portfolio must independently pass the paper risk rules.";
    $("verdict").textContent="Judge included "+include.length+" of "+reviewers.length+" reviews.";
    $("runStatus").textContent = "Groq · "+model+" · "+(mode === "authorized-historical" ? "Historical closes " : "Issuer filings and ChartMine market mood; no closing prices. Market observations: ")+windowStart+" to "+asOf+". Not a live price feed.";
    $("debate").replaceChildren(...reviewers.map((review,i)=>{
      const box=mk("article","","card");
      box.append(mk("strong",review.role),mk("span",review.stance,"tag"),mk("p",include.includes(i)?"Admitted by judge.":"Not admitted by judge."));
      for(const id of review.citations){const a=mk("a",id);a.href="#source-"+id;box.append(a);}
      return box;
    }));
    evidenceRows(evidence);
    showRisk(a);
  } catch(err) {
    if(revision===started){
      $("runStatus").textContent="No agent forecast was produced.";
      $("error").textContent=err.message;
      $("error").hidden=false;
    }
  } finally { $("run").disabled=false; }
}
async function run() {
  const started = revision;
  const mode = $("mode").value;
  if (mode === "authorized") return runAuthorized();
  if (mode === "nse") {
    $("run").disabled = true;
    $("nseStatus").hidden = false;
    $("nseStatus").textContent = "Loading aligned sessions from NSE…";
    market = null;
    try {
      const r = await fetch("/api/market");
      const obj = await r.json();
      if (!r.ok) throw Error(obj.error);
      market = obj;
      $("nseStatus").textContent =
        "Aligned close window: " +
        obj.first +
        " to " +
        obj.end +
        " · private use only.";
    } catch (e) {
      $("nseStatus").textContent =
        e.message + " Switch to Simulation to continue without exchange data.";
    } finally {
      $("run").disabled = false;
    }
    if (revision !== started || $("mode").value !== mode) return;
  }
  last = null;
  result();
  if (last) {
    history.unshift({ at: new Date().toISOString(), ...last });
    history = history.slice(0, 25);
    $("history").replaceChildren(
      ...history.map((x) =>
        mk(
          "li",
          (x.probability === null ? "Abstained" : x.probability + "%") +
            " · " +
            x.mode +
            " · " +
            x.decision +
            " · " +
            x.rejected +
            " quarantined",
        ),
      ),
    );
  }
}
$("run").onclick = run;
$("export").onclick = () => {
  const approved = history.filter((x) => x.mode !== "nse");
  if (!approved.length) {
    $("history").replaceChildren(
      mk(
        "li",
        "Run a simulation or manual scenario to create an export. Private NSE results are not exported.",
      ),
    );
    return;
  }
  const url = URL.createObjectURL(
    new Blob(
      [
        JSON.stringify(
          { product: "Signal Desk", purpose: "education", runs: approved },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    ),
  );
  const a = mk("a", "");
  a.href = url;
  a.download = "signal-desk-audit.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$("reset").onclick = () => {
  $("feed").value = "";
  market = null;
  history = [];
  $("history").replaceChildren();
  $("peak").value = 100000;
  $("equity").value = 100000;
  $("stock").value = 0;
  $("sector").value = 0;
  result();
};
$("mode").onchange = () => {
  const mode = $("mode").value;
  $("prices").hidden = mode !== "manual";
  $("judgeAccess").hidden = mode !== "authorized";
  $("examples").hidden = mode !== "demo";
  $("nseStatus").hidden = mode !== "nse";
  $("feed").value = "";
  result();
};
window.addEventListener("hashchange", () => {
  const d = document.getElementById(location.hash.slice(1));
  if (d?.tagName === "DETAILS") d.open = true;
});
result();
if (
  (location.protocol === "http:" || location.protocol === "https:") &&
  document.documentElement.dataset.runtime === "server"
)
  fetch("/api/status")
    .then((r) => r.json())
    .then((s) => {
      authorizedReady = !!s.authorizedReady;
      const modeRow = $("mode").querySelector("[value=authorized]");
      hasApprovedCloses = !!s.priceDataReady;
      if (modeRow) {
        modeRow.hidden = !authorizedReady;
        modeRow.textContent = hasApprovedCloses ? "Authorized historical closes + Groq" : "Groq · licensed market context";
      }
      if (authorizedReady) {
        $("mode").value = "authorized";
        $("mode").onchange();
        $("connection").textContent = "Groq · historical research";
        return;
      }
      if (s.authorizedMode) {
        $("connection").textContent = "Simulation · live setup pending";
        return;
      }
      modelReady = !!s.enabled;
      nseReady = !!s.nse;
      simulationOnly = !!s.simulationOnly;
      $("ai").hidden =
        !modelReady || (simulationOnly && $("mode").value !== "demo");
      $("mode").querySelector("[value=nse]").hidden = !nseReady;
      $("connection").textContent = modelReady
        ? simulationOnly
          ? "External AI · simulation only"
          : "Local AI configured"
        : "Rules engine";
    })
    .catch(() => {});
$("ai").onclick = async () => {
  const runVersion = revision;
  const target = $("aiResult");
  target.hidden = false;
  target.textContent = "Reviewers are reading admitted evidence…";
  const mode = $("mode").value;
  if (!modelReady) return;
  $("ai").disabled = true;
  try {
    const q = SignalDesk.evaluate({ text: $("feed").value });
    const r = await fetch("/api/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode,
        scenarios: q.accepted.map((a) =>
          a.id === "R-01" ? "macro" : "verified",
        ),
        prices:
          mode === "manual"
            ? ["s0", "s1", "i0", "i1"].map((id) => $(id).value)
            : undefined,
        asOf: mode === "manual" ? $("asof").value : undefined,
      }),
    });
    const a = await r.json();
    if (runVersion !== revision) return;
    if (!r.ok) throw Error(a.error);
    target.replaceChildren(
      mk("h3", "Optional AI review"),
      mk(
        "p",
        a.probability === null
          ? "Judge abstained."
          : "Judge accepted " +
              a.include.length +
              " reviewer decision(s); educational estimate " +
              a.probability +
              "%. The rules forecast and paper controls above are unchanged.",
      ),
    );
    for (const [i, v] of a.reviewers.entries())
      target.append(
        mk(
          "div",
          v.role +
            ": " +
            v.stance +
            " · " +
            (v.citations.join(", ") || "no evidence") +
            " · " +
            (a.include.includes(i) ? "admitted" : "not admitted"),
          "entry",
        ),
      );
  } catch (e) {
    if (runVersion === revision)
      target.textContent = e.message || "AI review unavailable.";
  } finally {
    $("ai").disabled = false;
  }
};
