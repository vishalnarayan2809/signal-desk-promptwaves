"use strict";
const { timingSafeEqual, createHash } = require("node:crypto");
const e = require("./engine.js");
const { review } = require("./reviews.cjs");
const {source:contextSource,first:contextFirst,end:contextEnd} = require("./chartmine-context.cjs");
function chartmineContext() {
  // Only provider-calculated, licensed scores are packaged. No exchange closes are used.
  const evidence = [e.sources.filing,e.sources.context,contextSource,e.sources.news];
  if (evidence.some(x => x.date > contextEnd)) throw Error("Look-ahead in source catalog");
  return {evidence,reviewers:[
    {role:"Filings analyst",ids:["F-01","F-03"]},
    {role:"Market analyst",ids:["M-03"]},
    {role:"News analyst",ids:["N-01"]}
  ], marketPolicy:"Use dated broad market mood only as context. It cannot establish an INFY-versus-NIFTY price trend or show future performance. Prefer neutral or abstain without company-relative evidence."};
}

const model = "openai/gpt-oss-20b";
const json = (status, data) => Response.json(data, { status, headers: {
  "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer"
} });
const digest = (value) => createHash("sha256").update(value).digest();
const isoDate = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\d$/.test(value)) return false;
  const date = new Date(value);
  return !Number.isNaN(+date) && date.toISOString().slice(0,10) === value;
};
const safeLabel = (value) => typeof value === "string" && value.trim() === value && /^[\p{L}\p{N} ._()®,&+'/:–-]{3,100}$/u.test(value);
function validateSnapshot(raw, ack) {
  if (ack !== "yes" || !raw || raw.length > 16000) throw Error("Missing approved snapshot");
  const data = JSON.parse(raw);
  if (data.symbol !== "INFY" || data.benchmark !== "NIFTY 50" ||
      data.kind !== "historical-eod" || !safeLabel(data.source) ||
      !safeLabel(data.license) || !Array.isArray(data.rows) || data.rows.length !== 6)
    throw Error("Invalid snapshot");
  const url = new URL(data.sourceUrl);
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash ||
      !/\.[a-z]{2,}$/i.test(url.hostname) || url.href.length > 550)
    throw Error("Invalid source link");
  const {rows} = data;
  const latestRequired = [e.sources.filing.date, e.sources.context.date, e.sources.news.date].sort().at(-1);
  const now = new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  const oldestAllowedEnd = new Date(Date.parse(now) - 30 * 86400000).toISOString().slice(0,10);
  if (rows.some((r,i) => !isoDate(r.date) ||
       (i > 0 && r.date <= rows[i-1].date) || r.date > oldestAllowedEnd ||
       ![r.infy,r.nifty50].every(n => typeof n === "number" && Number.isFinite(n) && n > 0 && n < 1e8)) ||
      rows[0].date < latestRequired)
    throw Error("Invalid aligned dates/values");
  const first = rows[0], end = rows.at(-1), prices = [first.infy,end.infy,first.nifty50,end.nifty50];
  const source = { id:"M-02", kind:"market", date:end.date,
    title:data.source+" · authorized historical closes",
    locator:`${first.date} to ${end.date} · six aligned close dates · ${data.license}`,
    url:url.href,
    text:`INFY minus NIFTY 50 price return over five matched sessions: ${e.paired(prices).excess.toFixed(2)} percentage points (bounded derived statistic, not live quotes).`
  };
  return { first: first.date, end: end.date, source, prices };
}
function createHandler(get, transport = fetch) {
  let inFlight = false;
  return async (req) => {
    const path = new URL(req.url).pathname;
    if (path !== "/api/status" && path !== "/api/authorized-review") return json(404,{error:"Not found."});
    const key = get("GROQ_API_KEY"), pass = get("SIGNAL_JUDGE_CODE");
    const accessReady = typeof pass === "string" && pass.length >= 16 && pass.length <= 128;
    let market;
    try { market = validateSnapshot(get("SIGNAL_AUTHORIZED_CLOSES_JSON"), get("SIGNAL_DATA_RIGHTS_CONFIRMED")); } catch {}
    const ready = Boolean(key && accessReady);
    const dataMode = market ? "authorized-historical" : "licensed-market-context";
    if (path === "/api/status") {
      if (req.method !== "GET") return json(405,{error:"Method not allowed."});
      return json(200,{enabled:false,nse:false,authorizedReady:ready,authorizedMode:true,dataMode:ready?dataMode:null,priceDataReady:Boolean(ready&&market)});
    }
    if (req.method !== "POST") return json(405,{error:"Method not allowed."});
    if (!ready) return json(503,{error:"Real agent mode needs a server-side Groq key and judge access code. No simulation was substituted."});
    const origin = req.headers.get("origin");
    if (origin !== new URL(req.url).origin) return json(403,{error:"Same-origin request required."});
    if (!/^application\/json(?:;|$)/i.test(req.headers.get("content-type") || "")) return json(415,{error:"JSON required."});
    const supplied = req.headers.get("x-signal-judge-code") || "";
    if (supplied.length > 128 || !timingSafeEqual(digest(pass),digest(supplied))) return json(401,{error:"Enter a valid judge access code."});
    if (inFlight) return json(429,{error:"A run is already in progress."});
    // This request is intentionally fixed and contains no raw feed, market data, or model options.
    if (Number(req.headers.get("content-length")) > 64 || !req.body) return json(413,{error:"Request exceeds the allowed size."});
    const reader = req.body.getReader();
    let buffer = Buffer.alloc(0), body;
    try {
      while (true) {
        const {done,value} = await reader.read();
        if(done) break;
        if(buffer.length+value.length>64){ await reader.cancel(); return json(413,{error:"Request exceeds the allowed size."}); }
        buffer=Buffer.concat([buffer,value]);
      }
      body=JSON.parse(buffer.toString());
    } catch { return json(400,{error:"Invalid request."}); }
    if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).length !== 0)
      return json(400,{error:"This endpoint accepts an empty JSON object only."});
    if (inFlight) return json(429,{error:"A run is already in progress."});
    inFlight = true;
    try {
      const gated = market ? e.evaluate({mode:"manual",prices:market.prices,asOf:market.end}) : chartmineContext();
      if (market) gated.evidence = gated.evidence.map(s => s.id === "M-02" ? market.source : s);
      const softTimeout = AbortSignal.timeout(21500);
      const out = await review(gated, async (messages,schema) => {
        const response = await transport("https://api.groq.com/openai/v1/chat/completions", {
          method:"POST",redirect:"error",signal:softTimeout,
          headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},
          body:JSON.stringify({model,messages,reasoning_effort:"low",include_reasoning:false,max_completion_tokens:1024,
            response_format:{type:"json_schema",json_schema:{name:"signal_desk_review",strict:true,schema}}})
        });
        if (!response.ok) throw Error("Provider rejected");
        const choice = (await response.json()).choices?.[0];
        if (choice?.finish_reason !== "stop" || choice?.message?.refusal || typeof choice?.message?.content !== "string")
          throw Error("Incomplete review");
        return JSON.parse(choice.message.content);
      });
      return json(200,{...out, mode:dataMode, backend:"Groq", model, asOf:market?.end ?? contextEnd,
        windowStart:market?.first ?? contextFirst, evidence:gated.evidence});
    } catch {
      return json(502,{error:"Groq did not complete the review. No simulated result was substituted."});
    } finally { inFlight = false; }
  };
}
module.exports = { createHandler, validateSnapshot };
