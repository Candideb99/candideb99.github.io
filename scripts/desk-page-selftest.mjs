// The desk's own page, run whole: scripts/newsroom/index.html with its real scripts, its buttons pressed as a click
// presses them, every request answered here (no control room, no GitHub, no browser, no key). Until 2026-12-23 no test
// ran this page: they read its source lines, and from 21 to 23 December every button that says «…ing» threw at the
// click while the gate passed. scripts/newsroom-selftest.mjs tests the server behind it.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { parseHTML } from "linkedom";

const source = (f) => readFileSync(new URL(`newsroom/${f}`, import.meta.url), "utf8");
const PAGE = source("index.html");
const SCRIPT = PAGE.match(/<script>([\s\S]*?)<\/script>/)[1];
const PARTS = { boot: `var TOKEN="t";var LIVE_URL="https://live.example";var SECTION={economy:"اقتصاد"};var DOTS="…";`, activity: source("activity.js"), app: source("app.js") };
const settle = async () => { for (let i = 0; i < 12; i++) await new Promise((ok) => setImmediate(ok)); };
const story = (slug, publishedAt, more = {}) => ({ slug, file: `${slug}.md`, title: `خبر ${slug}`, subtitle: "", section: "economy", kind: "news", where: "section", sources: [], score: 8, publishedAt, ...more });
const message = (key, at, topic) => ({ key, at, topic, name: "", email: "", message: "نص الرسالة" });

/** Opens the desk. `serve(url, method)` answers a request with an object, a string, or undefined for no answer yet. */
async function openDesk({ store = {}, serve = () => undefined, hash = "" } = {}) {
  const { window, document } = parseHTML(PAGE.replace(/<script>[\s\S]*?<\/script>/, ""));
  // What a browser gives a page and linkedom does not.
  const define = (tag, name, get, set) => Object.defineProperty(Object.getPrototypeOf(document.createElement(tag)), name, { configurable: true, get, set });
  define("select", "value", function () { const all = [...this.options]; return (all.find((o) => o.__chosen) ?? (this.__none ? null : all.find((o) => o.hasAttribute("selected")) ?? all[0]))?.getAttribute("value") ?? ""; },
    function (v) { let hit = false; for (const o of this.options) { o.__chosen = !hit && (o.getAttribute("value") ?? "") === String(v); hit ||= o.__chosen; } this.__none = !hit; });
  for (const e of document.querySelectorAll("*")) { e.focus ??= () => {}; e.close ??= () => {}; e.showModal ??= () => {}; }
  const kept = new Map(Object.entries(store));
  const storage = (m) => ({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k) });
  const posts = [];
  const errors = [];
  const listeners = {};
  const location = { origin: "http://127.0.0.1:1", href: "http://127.0.0.1:1/", hash, reload() { posts.push("RELOAD"); } };
  const fetch = async (url, options = {}) => {
    const method = options.method ?? "GET";
    if (method === "POST") posts.push(String(url));
    const answer = serve(String(url), method);
    if (answer === undefined) return new Promise(() => {});
    return new Response(typeof answer === "string" ? answer : JSON.stringify(answer), { status: 200 });
  };
  const globals = {
    document, location, localStorage: storage(kept), sessionStorage: storage(new Map()), fetch, Headers, URL, Response, console: { ...console, error: (...a) => errors.push(a.map((x) => x?.stack?.split("\n").slice(0, 2).join(" ") ?? String(x)).join(" ")) },
    setTimeout: () => 1, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: () => 0, scrollTo() {}, navigator: { clipboard: { writeText: async () => {} } },
    URLSearchParams, AbortSignal: { timeout: () => undefined }, EventSource: class { addEventListener() {} close() {} }, matchMedia: () => ({ matches: false, addEventListener() {} }), getComputedStyle: () => ({ getPropertyValue: () => "" }), addEventListener: (type, run) => (listeners[type] ??= []).push(run), removeEventListener() {},
  };
  // A page's script reaches an element by its id.
  for (const e of document.querySelectorAll("[id]")) if (/^\w+$/.test(e.id) && !(e.id in globals)) globals[e.id] = e;
  const context = vm.createContext(globals);
  context.window = context;
  let script = SCRIPT;
  for (const [name, text] of Object.entries(PARTS)) script = script.replace(`{{${name}}}`, () => text);
  vm.runInContext(script, context, { filename: "desk-page.js" });
  await settle();
  const run = (code) => vm.runInContext(code, context);
  const act = async (element, attribute) => {
    assert.ok(element, "the control is on the page");
    if (element.disabled) return;
    context.__element = element;
    run(`(function(event){${element.getAttribute(attribute)}}).call(__element,{target:__element,preventDefault(){},stopPropagation(){}})`);
    await settle();
  };
  const desk = {
    document, posts, errors, run,
    byId: (id) => document.getElementById(id),
    click: (element) => act(element, "onclick"),
    choose: async (id, value) => { document.getElementById(id).value = value; await act(document.getElementById(id), "onchange"); },
    go: async (tab) => { location.hash = `#${tab}`; for (const listener of listeners.hashchange ?? []) listener(); await settle(); },
    reopen: (more = {}) => openDesk({ store: Object.fromEntries(kept), serve, ...more }),
  };
  opened.push(desk);
  return desk;
}

let failed = 0;
let opened = [];
const strays = [];
process.on("unhandledRejection", (error) => strays.push(error.stack.split("\n").slice(0, 2).join(" ")));
async function check(name, run) {
  try {
    opened = [];
    strays.length = 0;
    await run();
    // A button can send its request and throw after it: an error the page met on the way is a failure of its own.
    assert.deepEqual([...opened.flatMap((desk) => desk.errors), ...strays], [], "the page met an error");
    console.log(`ok   ${name}`); } catch (error) { failed += 1; console.log(`FAIL ${name}\n     ${String(error.message).split("\n").slice(0, 6).join("\n     ")}`); }
}

const state = (more = {}) => ({ job: { running: false, log: [], progress: [] }, live: [], drafts: [], coverage: [], schedule: [], modelsUsed: [], quality: null, health: null, lessons: null, lastRun: null, unsent: 0, ...more });
const health = (cloud) => ({ cloud, activeProvider: "claude", providers: { claude: { id: "claude", name: "Anthropic Claude", active: true, tokenSet: true, keySet: false, model: "claude-opus-5-6", models: ["claude-opus-5-6"] } }, light: { level: "ok", text: "Live" }, site: {}, checks: [] });

// ---- messages: read is kept for each one
const inbox = { messages: [message("k3", "2026-12-23T09:00:00Z", "correction"), message("k2", "2026-12-23T08:00:00Z", "business"), message("k1", "2026-12-20T08:00:00Z", "correction")], checkedAt: "2026-12-23T10:00:00Z" };
const post = { serve: (url) => (url === "/messages" ? inbox : url === "/api/state" ? state() : undefined) };
const shown = (desk) => desk.document.querySelectorAll("#msgs .msg").length;
const fresh = (desk) => desk.document.querySelectorAll("#msgs .msg.fresh").length;
const unread = (desk) => desk.byId("n-msgs").textContent;

await check("messages read subject by subject bring the count down to none", async () => {
  const desk = await openDesk(post);
  assert.equal(unread(desk), "3");
  desk.byId("msgs-topic").value = "correction";
  await desk.go("messages");
  assert.equal(shown(desk), 2);
  assert.equal(unread(desk), "1", "the business message is not on the screen");
  await desk.choose("msgs-topic", "business");
  assert.equal(shown(desk), 1);
  assert.equal(unread(desk), "0", "every message has been shown");
  assert.equal(fresh(desk), 1, "its dot stays until the next visit");
});
await check("what was read stays read when the desk is opened again, and a newer message is new", async () => {
  const desk = await openDesk(post);
  await desk.go("messages");
  assert.equal(unread(desk), "0");
  const more = { ...inbox, messages: [message("k4", "2026-12-23T11:00:00Z", "other"), ...inbox.messages] };
  const again = await desk.reopen({ serve: (url) => (url === "/messages" ? more : undefined) });
  assert.equal(unread(again), "1");
  await again.go("messages");
  assert.equal(fresh(again), 1);
});
await check("what the old single time had marked read stays read", async () => {
  const desk = await openDesk({ ...post, store: { "desk-msgs-seen": "2026-12-20T08:00:00Z" } });
  assert.equal(unread(desk), "2");
});
await check("a message on another pane is not read", async () => {
  const desk = await openDesk(post);
  await desk.go("stories");
  assert.equal(unread(desk), "3");
});

// ---- the months of the stories list
await check("a month that comes while the desk is open joins the filter, and his choice is kept", async () => {
  let live = [story("dec", "2026-12-20T10:00:00Z"), story("nov", "2026-11-20T10:00:00Z")];
  const desk = await openDesk({ serve: (url) => (url === "/api/state" ? state({ live }) : undefined) });
  const months = () => [...desk.byId("f-month").options].map((o) => o.getAttribute("value")).join(",");
  assert.equal(months(), ",2026-12,2026-11");
  await desk.choose("f-month", "2026-11");
  assert.match(desk.byId("f-count").textContent, /^1 of 2/);
  live = [story("jan", "2027-01-02T10:00:00Z"), ...live];
  await desk.run("refresh()");
  await settle();
  assert.equal(months(), ",2027-01,2026-12,2026-11");
  assert.equal(desk.byId("f-month").value, "2026-11");
  assert.match(desk.byId("f-count").textContent, /^1 of 3/);
  live = live.filter((a) => a.slug !== "nov");
  await desk.run("refresh()");
  await settle();
  assert.equal(desk.byId("f-month").value, "", "a month with no story left is no filter");
  assert.equal(desk.byId("f-count").textContent, "2 stories");
});

// ---- the review setting
const cached = { store: { "desk-cloud": JSON.stringify({ known: true, paused: false, review: false }) } };
await check("the setting kept from the last visit is shown and cannot be applied before GitHub answers; Pause can be", async () => {
  const desk = await openDesk({ ...cached, serve: (url) => (url === "/api/state" ? state() : undefined) });
  assert.equal(desk.byId("reviewSel").disabled, true);
  assert.equal(desk.byId("apply-review").disabled, true);
  await desk.click(desk.byId("apply-review"));
  assert.deepEqual(desk.posts.filter((p) => p.startsWith("/review")), []);
  assert.equal(desk.byId("pauseBtn").style.display, "", "the band and its button show at once (the owner, 2026-12-20)");
  assert.equal(desk.byId("pauseBtn").disabled, false);
});
await check("GitHub's answer sets the choice and opens it; an answer that it cannot say closes it", async () => {
  let cloud = { known: true, paused: false, review: true };
  const desk = await openDesk({ ...cached, serve: (url) => (url === "/api/state" ? state() : url === "/health" ? health(cloud) : url.startsWith("/review") ? "ok" : undefined) });
  assert.equal(desk.byId("reviewSel").value, "1");
  assert.equal(desk.byId("apply-review").disabled, false);
  await desk.click(desk.byId("apply-review"));
  assert.deepEqual(desk.posts, ["/review?value=1"]);
  cloud = { known: false };
  desk.run("loadHealth()");
  await settle();
  assert.equal(desk.byId("apply-review").disabled, true);
});

// ---- every button that sends something, pressed
const working = { serve: (url, method) => (url === "/api/state" ? state({ drafts: [story("d1", "2026-12-23T08:00:00Z")], live: [story("dec", "2026-12-20T10:00:00Z")], unsent: 1 }) : url === "/health" ? health({ known: true, paused: false, review: false }) : url === "/messages" ? inbox : method === "POST" ? "Publishing 1 story." : undefined) };
const button = (desk, call) => [...desk.document.querySelectorAll("button")].find((b) => (b.getAttribute("onclick") ?? "").startsWith(call));
for (const [call, request, twice] of [
  ["publish(", "/publish?file=d1.md"], ["publishAll(", "/publish-all"], ["discard(", "/discard?file=d1.md&slug=d1", true], ["stopJob(", "/stop"], ["unpublish(", "/unpublish?file=dec.md", true],
  ["saveSettings(", "/settings"], ["publishChanges(", "/publish-changes"], ["undoChanges(", "/undo", true], ["togglePause(", "/pause?value=1"], ["saveReview(", "/review?value=0"], ["run('pull'", "/run?kind=pull&limit=4"],
]) await check(`the button «${call}…)» sends ${request}${twice ? ", at the second click" : ""}`, async () => {
  const desk = await openDesk(working);
  const b = button(desk, call);
  await desk.click(b);
  if (twice) { assert.deepEqual(desk.posts, [], "the first click only asks"); await desk.click(b); }
  assert.equal(desk.posts[0], request);
  assert.equal(b.disabled || false, false, "the button is given back");
});

console.log(failed ? `\n${failed} of the desk page's checks failed.` : "\nThe desk's page: every check passed.");
process.exit(failed ? 1 : 0);
