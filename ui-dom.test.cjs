// Runtime wiring smoke test using a minimal DOM harness. Not a layout/browser test.
const test = require("node:test"),
  a = require("node:assert/strict"),
  vm = require("node:vm"),
  fs = require("node:fs");
class Element {
  constructor() {
    this.children = [];
    this.value = "";
    this.valueAsNumber = NaN;
    this.style = {};
    this.dataset = {};
    this.textContent = "";
    this.hidden = false;
    this.listeners = {};
  }
  append(...x) {
    this.children.push(...x);
  }
  replaceChildren(...x) {
    this.children = x;
  }
  addEventListener(k, fn) {
    this.listeners[k] = fn;
  }
  focus() {}
  click() {
    this.listeners.click?.();
    return this.onclick?.();
  }
}
test("standalone page wiring renders a baseline and reruns all four judge paths", async () => {
  const html = fs.readFileSync("SignalDesk.html", "utf8");
  const ids = new Map(
    [...html.matchAll(/ id="([^"]+)"/g)].map((m) => [m[1], new Element()]),
  );
  const buttons = ["verified", "macro", "rumor", "embedded"].map((x) =>
    Object.assign(new Element(), { dataset: { example: x } }),
  );
  const $ = (id) => ids.get(id);
  $("mode").value = "demo";
  for (const [id, value] of Object.entries({
    peak: 100000,
    equity: 100000,
    stock: 0,
    sector: 0,
  }))
    $(id).valueAsNumber = value;
  const doc = {
    getElementById: $,
    createElement: () => new Element(),
    createTextNode: (x) => x,
    querySelectorAll: () => buttons,
  };
  const host = {
    document: doc,
    location: { protocol: "file:" },
    window: { addEventListener() {} },
    setTimeout,
    Intl,
    Date,
  };
  const c = vm.createContext(host);
  for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g))
    vm.runInContext(m[1], c);
  a.equal($("prob").textContent, "46%");
  for (const [i, p, n] of [
    [0, "61%", 0],
    [1, "39%", 0],
    [2, "46%", 1],
    [3, "61%", 1],
  ]) {
    await buttons[i].click();
    await $("run").click();
    a.equal($("prob").textContent, p);
    a.equal($("count").textContent, n);
  }
  a.equal($("history").children.length, 4);
  $("equity").valueAsNumber = 95000;
  await $("run").click();
  a.equal($("risk").children[0].children[1].textContent, "Drawdown freeze");
});
