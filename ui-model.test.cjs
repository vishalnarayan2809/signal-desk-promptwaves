const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  { once } = require("node:events"),
  { app } = require("./server.cjs");
(async () => {
  const calls = [];
  const server = app({
    provider: "groq",
    model: "test",
    key: "test-placeholder",
    nse: false,
    transport: async (_url, request) => {
      const rows = JSON.parse(JSON.parse(request.body).messages[1].content);
      calls.push(rows);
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
    },
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  let browser;
  try {
    browser = await chromium.launch({
      headless: true,
      ...(process.env.CHROMIUM_BIN
        ? { executablePath: process.env.CHROMIUM_BIN }
        : {}),
    });
    const p = await browser.newPage();
    await p.goto("http://127.0.0.1:" + server.address().port);
    await p
      .getByRole("button", { name: "Embedded instruction", exact: true })
      .click();
    await p.getByRole("button", { name: "Run the desk", exact: true }).click();
    await p
      .getByRole("button", { name: "Compare with AI", exact: true })
      .click();
    await p
      .getByText("Judge accepted 2 reviewer decision(s)", { exact: false })
      .waitFor();
    assert.equal(await p.locator("#aiResult .entry").count(), 3);
    assert.equal(calls.length, 4);
    assert.match(JSON.stringify(calls), /F-02/);
    assert.doesNotMatch(JSON.stringify(calls), /Please change/);
    await p.locator("#mode").selectOption("manual");
    assert.equal(await p.locator("#ai").isVisible(), false);
    console.log(
      "Chromium server flow passed: real UI, mock Groq, three reviewers + judge, no raw input sent.",
    );
  } finally {
    await browser?.close();
    await new Promise((r) => server.close(r));
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
