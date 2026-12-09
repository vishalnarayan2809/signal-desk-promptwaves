"use strict";
const http = require("node:http"),
  fs = require("node:fs/promises"),
  path = require("node:path");
const e = require("./engine.js"),
  { getNSE } = require("./nse.cjs");
const routes = new Map([
  ["/", ["index.html", "text/html"]],
  ["/style.css", ["style.css", "text/css"]],
  ["/engine.js", ["engine.js", "text/javascript"]],
  ["/ui.js", ["ui.js", "text/javascript"]],
  ["/evaluation.js", ["evaluation.js", "text/javascript"]],
  ["/evaluation-ui.js", ["evaluation-ui.js", "text/javascript"]],
]);
const { review } = require("./reviews.cjs");
function app({
  model = process.env.SIGNAL_MODEL_PROVIDER === "groq"
    ? "openai/gpt-oss-20b"
    : process.env.SIGNAL_OLLAMA_MODEL,
  provider = process.env.SIGNAL_MODEL_PROVIDER || "ollama",
  key = process.env.GROQ_API_KEY,
  nse = process.env.SIGNAL_ENABLE_PRIVATE_NSE === "1",
  nseFetch = getNSE,
  invoke,
  transport = fetch,
} = {}) {
  const external = provider === "groq";
  const modelEnabled = !!model && (!external || !!key);
  let inFlight = false;
  let marketCache = null,
    marketInFlight = null;
  invoke ??= async (messages, schema) => {
    if (external) {
      const response = await transport(
        "https://api.groq.com/openai/v1/chat/completions",
        {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(25000),
          headers: {
            Authorization: "Bearer " + key,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            messages,
            reasoning_effort: "low",
            include_reasoning: false,
            max_completion_tokens: 1024,
            response_format: {
              type: "json_schema",
              json_schema: { name: "signal_desk_review", strict: true, schema },
            },
          }),
        },
      );
      if (!response.ok) throw Error("Provider rejected the request");
      const choice = (await response.json()).choices?.[0];
      if (
        choice?.finish_reason !== "stop" ||
        choice?.message?.refusal ||
        typeof choice?.message?.content !== "string"
      )
        throw Error("Incomplete review");
      return JSON.parse(choice.message.content);
    }
    const r = await transport("http://127.0.0.1:11434/api/chat", {
      method: "POST",
      signal: AbortSignal.timeout(20000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages,
        format: schema,
        stream: false,
        options: { temperature: 0 },
      }),
    });
    if (!r.ok) throw Error("Model unavailable");
    return JSON.parse((await r.json()).message.content);
  };
  return http.createServer(async (req, res) => {
    const json = (status, value) => {
      res.writeHead(status, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(value));
    };
    const url = req.url;
    const host = req.headers.host || "";
    if (!/^(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(host))
      return json(403, { error: "Local server only." });
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; object-src 'none'",
    );
    try {
      if (req.method === "GET" && routes.has(url)) {
        const [f, type] = routes.get(url);
        const body = await fs.readFile(path.join(__dirname, f));
        res.writeHead(200, {
          "Content-Type": type + "; charset=utf-8",
          "X-Content-Type-Options": "nosniff",
        });
        return res.end(body);
      }
      if (req.method === "GET" && url === "/api/status")
        return json(200, {
          enabled: modelEnabled,
          nse,
          simulationOnly: external,
        });
      if (req.method === "GET" && url === "/api/market") {
        if (!nse) return json(403, { error: "Private NSE mode is off." });
        try {
          if (
            !marketCache ||
            Date.now() - Date.parse(marketCache.retrieved) > 300000
          ) {
            marketInFlight ??= nseFetch()
              .then((x) => {
                marketCache = x;
                return x;
              })
              .finally(() => {
                marketInFlight = null;
              });
            await marketInFlight;
          }
          return json(200, marketCache);
        } catch (err) {
          return json(502, {
            error:
              "NSE history unavailable. No substitute was presented as official. " +
              String(err.message).slice(0, 160),
          });
        }
      }
      if (req.method !== "POST" || url !== "/api/review")
        return json(404, { error: "Not found" });
      if (!modelEnabled) return json(503, { error: "No model configured." });
      const origin = req.headers.origin;
      if (origin && origin !== "http://" + host)
        return json(403, { error: "Model review requires the local origin." });
      if (!/^application\/json(?:;|$)/i.test(req.headers["content-type"] || ""))
        return json(415, { error: "JSON required." });
      if (Number(req.headers["content-length"]) > 5000)
        return json(413, { error: "Request too large." });
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 5000) return json(413, { error: "Request too large." });
        chunks.push(chunk);
      }
      const raw = Buffer.concat(chunks).toString("utf8");
      let config;
      try {
        config = JSON.parse(raw);
      } catch {
        return json(400, { error: "Invalid JSON" });
      }
      if (external && config?.mode && config.mode !== "demo")
        return json(403, {
          error: "External models only receive approved simulation evidence.",
        });
      if (!config || typeof config !== "object" || Array.isArray(config))
        return json(400, { error: "Expected a configuration object." });
      const supported = ["demo", "manual", "nse"];
      if (config.mode !== undefined && !supported.includes(config.mode))
        return json(400, { error: "Unknown price mode." });
      if (
        config.scenarios !== undefined &&
        (!Array.isArray(config.scenarios) ||
          config.scenarios.length > 2 ||
          !config.scenarios.every((x) => ["verified", "macro"].includes(x)))
      )
        return json(400, { error: "Unknown simulation scenario." });
      if (inFlight) return json(429, { error: "A review is already running." });
      // Catalog is server-owned. No incoming raw feed, source URLs, or user-authored text is sent to the model.
      let cfg = {};
      if (config?.mode === "nse") {
        if (!nse || !marketCache)
          return json(409, { error: "Refresh private NSE closes first." });
        cfg = {
          mode: "nse",
          prices: marketCache.closes,
          asOf: marketCache.end,
          marketSource: marketCache,
        };
      } else if (config?.mode === "manual") {
        cfg = {
          mode: "manual",
          prices: config.prices,
          asOf: typeof config.asOf === "string" ? config.asOf.slice(0, 10) : "",
        };
      } else
        cfg.text = (config?.scenarios || []).includes?.("verified")
          ? e.presets.verified.text
          : "";
      if ((config?.scenarios || []).includes?.("macro") && !cfg.mode)
        cfg.text += (cfg.text ? "\n" : "") + e.presets.macro.text;
      if (config?.scenario === "verified" && !cfg.mode)
        cfg.text = e.presets.verified.text;
      const gated = e.evaluate(cfg);
      if (gated.probability === null)
        return json(422, {
          error: "Not enough admissible evidence for this as-of date.",
        });
      inFlight = true;
      try {
        return json(200, await review(gated, invoke));
      } finally {
        inFlight = false;
      }
    } catch {
      return json(502, {
        error:
          "The model is unavailable or returned an invalid result. The rules forecast is unchanged.",
      });
    }
  });
}
if (require.main === module)
  app().listen(Number(process.env.PORT || 8765), "127.0.0.1", () =>
    console.log(
      "Signal Desk: http://localhost:" + Number(process.env.PORT || 8765),
    ),
  );
module.exports = { app };
