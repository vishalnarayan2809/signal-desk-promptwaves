const test = require("node:test"),
  a = require("node:assert/strict"),
  { app } = require("./server.cjs"),
  { once } = require("node:events");
async function run(opts, fn) {
  const s = app(opts).listen(0, "127.0.0.1");
  await once(s, "listening");
  try {
    await fn("http://127.0.0.1:" + s.address().port);
  } finally {
    await new Promise((r) => s.close(r));
  }
}
const post = (url, body) =>
  fetch(url + "/api/review", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
test("mock local model: raw input excluded, structured evidence validated, judge selects", async () => {
  const calls = [];
  await run(
    {
      model: "mock",
      invoke: async (m) => {
        calls.push(m);
        const records = JSON.parse(m[1].content);
        return "id" in records[0]
          ? { stance: "constructive", citations: [records[0].id] }
          : { include: [0, 1] };
      },
    },
    async (url) => {
      const r = await post(url, {
        scenario: "verified",
        rawText: "unadmitted fixture",
      });
      a.equal(r.status, 200);
      const j = await r.json();
      a.equal(calls.length, 4);
      a.equal(j.probability, 63);
      a.ok(!JSON.stringify(calls).includes("unadmitted fixture"));
    },
  );
});
test("mock local model: invented citation fails closed", async () => {
  await run(
    {
      model: "mock",
      invoke: async () => ({ stance: "constructive", citations: ["FAKE"] }),
    },
    async (url) => a.equal((await post(url, {})).status, 502),
  );
});
test("actual HTTP pipeline wires aligned private history into model reviewers without trusting client prices", async () => {
  const calls = [];
  await run(
    {
      model: "mock",
      nse: true,
      nseFetch: async () => ({
        closes: [1500, 1515, 25000, 25200],
        first: "2026-12-02",
        end: "2026-12-09",
        provider: "NSE official MCP · end-of-day history",
        retrieved: new Date().toISOString(),
      }),
      invoke: async (m) => {
        const records = JSON.parse(m[1].content);
        calls.push(records);
        return "id" in records[0]
          ? { stance: "constructive", citations: [records[0].id] }
          : { include: [0, 1] };
      },
    },
    async (url) => {
      a.equal((await post(url, { mode: "nse" })).status, 409);
      const quoted = await (await fetch(url + "/api/market")).json();
      a.equal(quoted.end, "2026-12-09");
      a.equal(
        (await post(url, { mode: "nse", prices: [1, 99999, 1, 1] })).status,
        200,
      );
      const market = calls.flat().find((x) => x.id === "M-02");
      a.match(market.text, /1500.*1515/);
      a.ok(!market.text.includes("99999"));
    },
  );
});
test("NSE and local AI are unavailable by default, without leaking an instrument feed", async () => {
  await run({ model: "", nse: false }, async (url) => {
    a.equal((await fetch(url + "/api/market")).status, 403);
    a.equal((await post(url, {})).status, 503);
  });
});
test("optional hosted provider serializes only admitted simulation evidence and never follows redirects", async () => {
  const calls = [];
  const transport = async (url, req) => {
    const data = JSON.parse(req.body);
    calls.push({ url, data });
    a.equal(url, "https://api.groq.com/openai/v1/chat/completions");
    a.equal(req.headers.Authorization, "Bearer test-placeholder");
    a.equal(req.redirect, "error");
    a.equal(data.reasoning_effort, "low");
    a.equal(data.include_reasoning, false);
    a.ok(!("store" in data));
    a.equal(data.response_format.json_schema.strict, true);
    const rows = JSON.parse(data.messages[1].content);
    const content =
      "id" in rows[0]
        ? { stance: "constructive", citations: [rows[0].id] }
        : { include: [0, 1] };
    return {
      ok: true,
      json: async () => ({
        choices: [
          {
            finish_reason: "stop",
            message: { content: JSON.stringify(content) },
          },
        ],
      }),
    };
  };
  await run(
    {
      provider: "groq",
      model: "mock",
      key: "test-placeholder",
      transport,
      nse: true,
    },
    async (url) => {
      a.equal(
        (await post(url, { mode: "manual", prices: [1, 2, 3, 4] })).status,
        403,
      );
      a.equal((await post(url, { mode: "nse" })).status, 403);
      a.equal(
        (
          await fetch(url + "/api/review", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              origin: "https://unrelated.example",
            },
            body: "{}",
          })
        ).status,
        403,
      );
      const response = await post(url, {
        mode: "demo",
        scenarios: ["verified"],
        rawText: "user-only data",
      });
      a.equal(response.status, 200);
      a.equal((await response.json()).probability, 63);
      a.equal(calls.length, 4);
      a.ok(!JSON.stringify(calls).includes("user-only data"));
    },
  );
});
test("a hosted model without a key does not activate", async () => {
  await run({ provider: "groq", model: "mock", key: "" }, async (url) => {
    a.equal((await (await fetch(url + "/api/status")).json()).enabled, false);
    a.equal((await post(url, {})).status, 503);
  });
});
test("invalid content, oversized bodies, and unknown scenarios never invoke reviewers", async () => {
  let calls = 0;
  await run(
    {
      model: "mock",
      invoke: async () => {
        calls++;
        throw Error("unexpected");
      },
    },
    async (url) => {
      const invalid = async (body, contentType = "application/json") =>
        (
          await fetch(url + "/api/review", {
            method: "POST",
            headers: { "Content-Type": contentType },
            body,
          })
        ).status;
      a.equal(await invalid("{}", "text/plain"), 415);
      a.equal(await invalid('{"x":"' + "x".repeat(5001) + '"}'), 413);
      a.equal(await invalid("{"), 400);
      a.equal(await invalid(JSON.stringify({ scenarios: "verified" })), 400);
      a.equal(await invalid(JSON.stringify({ mode: "other" })), 400);
      a.equal(calls, 0);
    },
  );
});
test("server only serves explicit routes and uses a restrictive CSP", async () => {
  await run({ model: "", nse: false }, async (url) => {
    const page = await fetch(url + "/");
    a.equal(page.status, 200);
    a.match(page.headers.get("content-security-policy"), /default-src 'none'/);
    const probe = await fetch(url + "/reviews.cjs");
    a.equal(probe.status, 404);
  });
});
test("invalid judge decisions fail closed and release the single-review lock", async () => {
  let good = false;
  await run(
    {
      model: "mock",
      invoke: async (m) => {
        const rows = JSON.parse(m[1].content);
        return "id" in rows[0]
          ? { stance: "constructive", citations: [rows[0].id] }
          : { include: good ? [0, 1] : [0, 0] };
      },
    },
    async (url) => {
      a.equal((await post(url, {})).status, 502);
      good = true;
      a.equal((await post(url, {})).status, 200);
    },
  );
});
