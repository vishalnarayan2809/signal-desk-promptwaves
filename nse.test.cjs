const { test } = require("node:test"),
  a = require("node:assert/strict"),
  n = require("./nse.cjs");
test("NSE protocol fixture discovers schema, requests only two bounded read tools, aligns closes", async () => {
  const schema = {
    properties: {
      symbol: { type: "string" },
      from_date: { type: "string" },
      to_date: { type: "string" },
    },
    required: ["symbol", "from_date", "to_date"],
  };
  const got = [];
  const run = await n.getNSE({
    now: new Date("2026-12-09T10:00:00Z"),
    fetchImpl: async (url, opt) => {
      const p = JSON.parse(opt.body);
      got.push(p);
      if (p.method.startsWith("notifications/"))
        return new Response(null, { status: 202 });
      const result =
        p.method === "initialize"
          ? { protocolVersion: "2025-06-18" }
          : p.method === "tools/list"
            ? {
                tools: ["get_stock_history", "get_index_history"].map(
                  (name) => ({ name, inputSchema: schema }),
                ),
              }
            : {
                structuredContent: {
                  data: [2, 3, 4, 7, 8, 9].map((d) => ({
                    date: "2026-12-0" + d,
                    close:
                      (p.params.arguments.symbol === "INFY" ? 1500 : 25000) + d,
                  })),
                },
              };
      return new Response(
        "data: " +
          JSON.stringify({ jsonrpc: "2.0", id: p.id, result }) +
          "\n\n",
        {
          headers: {
            "content-type": "text/event-stream",
            "mcp-session-id": "fixture",
          },
        },
      );
    },
  });
  a.deepEqual(run.closes, [1502, 1509, 25002, 25009]);
  a.equal(run.first, "2026-12-02");
  a.equal(run.window.length, 6);
  a.equal(got.filter((p) => p.method === "tools/call").length, 2);
  a.equal(got.at(-1).params.arguments.symbol, "NIFTY 50");
});
test("NSE parsing rejects ambiguity and mismatched date ranges", () => {
  a.throws(
    () =>
      n.records({
        structuredContent: [
          { date: "2026-12-09", close: 90 },
          { date: "2026-12-09", close: 95 },
        ],
      }),
    /Ambiguous/,
  );
  a.throws(
    () => n.align(new Map(), new Map(), "2026-11-01", "2026-12-09"),
    /six aligned/,
  );
  a.throws(
    () =>
      n.mapArgs(
        { required: ["sessionId"], properties: {} },
        "stock",
        "2026-11-01",
        "2026-12-09",
      ),
    /changed/,
  );
});
