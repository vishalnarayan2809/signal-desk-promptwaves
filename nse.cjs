"use strict";
const URL = "https://mcp.nseindia.in/bhavcopy/cm/mcp";
function envelope(raw, contentType, id) {
  const rows = contentType.includes("text/event-stream")
    ? raw.split(/\r?\n\r?\n/).flatMap((event) => {
        const data = event
          .split(/\r?\n/)
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trimStart())
          .join("\n");
        try {
          return data ? [JSON.parse(data)] : [];
        } catch {
          return [];
        }
      })
    : [JSON.parse(raw)];
  const r = rows.find((x) => x.id === id);
  if (!r || r.error || r.result?.isError)
    throw Error("NSE did not return a usable " + id + " response.");
  return r.result;
}
function mapArgs(schema, kind, from, to) {
  const args = {};
  let hasSymbol = false,
    hasFrom = false,
    hasTo = false;
  for (const [name, p] of Object.entries(schema?.properties || {})) {
    const n = name.replace(/[_-]/g, "").toLowerCase();
    if (
      /^(symbol|ticker|stock|stocksymbol|index|indexname|indexsymbol|indices|symbols|stockname|securitysymbol)$/.test(
        n,
      )
    ) {
      const value = kind === "stock" ? "INFY" : "NIFTY 50";
      args[name] = p.type === "array" ? [value] : value;
      hasSymbol = true;
    } else if (/^(from|start|startdate|fromdate|datefrom)$/.test(n)) {
      args[name] = from;
      hasFrom = true;
    } else if (/^(to|end|enddate|todate|dateto)$/.test(n)) {
      args[name] = to;
      hasTo = true;
    } else if (n === "limit" && p.type === "integer")
      args[name] = Math.min(p.maximum ?? 30, Math.max(p.minimum ?? 1, 30));
  }
  if (
    !hasSymbol ||
    !hasFrom ||
    !hasTo ||
    (schema.required ?? []).some((k) => !(k in args))
  )
    throw Error(
      "NSE history schema changed; use the authorized manual import.",
    );
  return args;
}
function records(result) {
  const values = [
    result?.structuredContent,
    ...(result?.content ?? [])
      .filter((x) => x.type === "text")
      .map((x) => {
        try {
          return JSON.parse(x.text);
        } catch {
          return null;
        }
      }),
  ];
  const all = [];
  function scan(x, depth) {
    if (!x || typeof x !== "object" || depth > 6) return;
    if (Array.isArray(x)) {
      for (const v of x) scan(v, depth + 1);
      return;
    }
    const normalized = Object.fromEntries(
      Object.entries(x).map(([k, v]) => [
        k.toLowerCase().replace(/[_ -]/g, ""),
        v,
      ]),
    );
    const date =
      normalized.date ??
      normalized.tradedate ??
      normalized.timestamp ??
      normalized.chtradetimestamp ??
      normalized.historicaldate ??
      normalized.tradingdate ??
      normalized.chdate ??
      normalized.eodtimestamp;
    const value =
      normalized.close ??
      normalized.closingprice ??
      normalized.closeprice ??
      normalized.chclosingprice ??
      normalized.indexclose ??
      normalized.eodcloseindexval;
    if (
      typeof date === "string" &&
      (typeof value === "number" || typeof value === "string")
    ) {
      let day = date.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
      if (!day) {
        const t = Date.parse(date + " UTC");
        if (Number.isFinite(t)) day = new Date(t).toISOString().slice(0, 10);
      }
      const close = Number(String(value).replaceAll(",", ""));
      if (day && Number.isFinite(close) && close > 0) all.push({ day, close });
    }
    for (const v of Object.values(x)) scan(v, depth + 1);
  }
  for (const v of values) scan(v, 0);
  if (!all.length) throw Error("NSE returned no structured dated closes.");
  const byDay = new Map();
  for (const { day, close } of all) {
    if (byDay.has(day) && byDay.get(day) !== close)
      throw Error("Ambiguous NSE closing price.");
    byDay.set(day, close);
  }
  return byDay;
}
function align(stock, index, from, to) {
  const days = [...stock.keys()]
    .filter((k) => k >= from && k <= to && index.has(k))
    .sort();
  if (days.length < 6)
    throw Error(
      "Need six aligned trading-session closes for a five-session return.",
    );
  const window = days.slice(-6),
    first = window[0],
    end = window.at(-1);
  return {
    first,
    end,
    window,
    closes: [
      stock.get(first),
      stock.get(end),
      index.get(first),
      index.get(end),
    ],
  };
}
async function getNSE({ fetchImpl = fetch, now = new Date() } = {}) {
  const end = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const start = new Date(now.getTime() - 30 * 86400000)
    .toISOString()
    .slice(0, 10);
  let seq = 0,
    session,
    version;
  async function request(method, params, notify = false) {
    const id = ++seq,
      payload = { jsonrpc: "2.0", method, params, ...(notify ? {} : { id }) };
    const r = await fetchImpl(URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        ...(session ? { "MCP-Session-Id": session } : {}),
        ...(version ? { "MCP-Protocol-Version": version } : {}),
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(9000),
      redirect: "error",
    });
    if (!r.ok) throw Error("NSE returned HTTP " + r.status);
    session = r.headers.get("mcp-session-id") || session;
    if (notify) return;
    return envelope(
      (await r.text()).slice(0, 600000),
      r.headers.get("content-type") || "",
      id,
    );
  }
  const init = await request("initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "SignalDesk", version: "2.0.0" },
  });
  version = init.protocolVersion;
  await request("notifications/initialized", {}, true);
  const { tools = [] } = await request("tools/list", {});
  const names = ["get_stock_history", "get_index_history"];
  const result = await Promise.all(
    names.map((name, i) => {
      const t = tools.find((t) => t.name === name);
      if (!t) throw Error("Official NSE tool unavailable: " + name);
      return request("tools/call", {
        name,
        arguments: mapArgs(t.inputSchema, i ? "index" : "stock", start, end),
      });
    }),
  );
  return {
    ...align(...result.map(records), start, end),
    provider: "NSE official MCP · end-of-day history",
    url: "https://www.nseindia.in/nse-mcp",
    retrieved: now.toISOString(),
  };
}
module.exports = { getNSE, mapArgs, records, align, envelope };
