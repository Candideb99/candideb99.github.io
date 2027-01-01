#!/usr/bin/env node
/**
 * The faults found in the rounds of 28 and 29 December 2026, read from their logs while the newsroom was paused. Each
 * case failed on the code of that day. Stand-ins for the model: no call and no network. In the gate.
 */
import assert from "node:assert/strict";
import http from "node:http";
import { judgeRewrite } from "../pipeline/lib/copydesk.mjs";
import * as sizes from "../pipeline/lib/sizecheck.mjs";
import * as commons from "../pipeline/lib/commons.mjs";
import * as images from "../pipeline/lib/images.mjs";
import * as style from "../pipeline/lib/style.mjs";
import * as charts from "../pipeline/lib/datacharts.mjs";

let failed = 0;
async function check(name, fn) {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL ${name}: ${String(error.message).split("\n").slice(0, 24).join(" ")}`);
  }
}
const words = (n, w = "كلمة") => Array.from({ length: n }, () => w).join(" ");

// ------------------------------------------------------------------ the desk and the 300-word floor
// Egypt's factory output, 28 December: the desk's lede and body together came to 296 words, both were refused, and the
// lede, refused only for the body's length, was never tried again beside the longer body the desk then wrote.
const story = { title: "عنوان", subtitle: "عنوان فرعي للخبر", whyItMatters: "", lede: `${words(40)}.`, body: `${words(290)}.` };
await check("the floor takes back only the field that brings the story over it", () => {
  const r = judgeRewrite(story, { lede: `${words(30, "لفظة")}.`, body: `${words(265, "لفظة")}.` }, ["lede", "body"], { minWords: 300 });
  assert.deepEqual([Object.keys(r.accepted), r.rejected.map((x) => x.field)], [["body"], ["lede"]]);
});
await check("a body that falls under the floor whatever the lede is refused, and the lede beside it stays", () => {
  const r = judgeRewrite(story, { lede: `${words(36, "لفظة")}.`, body: `${words(245, "لفظة")}.` }, ["lede", "body"], { minWords: 300 });
  assert.deepEqual([Object.keys(r.accepted), r.rejected.map((x) => x.field)], [["lede"], ["body"]]);
});
await check("over the floor both stand", () => {
  const r = judgeRewrite(story, { lede: `${words(36, "لفظة")}.`, body: `${words(275, "لفظة")}.` }, ["lede", "body"], { minWords: 300 });
  assert.deepEqual([Object.keys(r.accepted).sort(), r.rejected.length], [["body", "lede"], 0]);
});

// The desk itself, on a stand-in for the model.
{
  const replies = [];
  let asked = 0;
  const server = http.createServer((req, res) => {
    req.resume();
    req.on("end", () => {
      asked += 1;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(replies.shift() ?? {}) }, finish_reason: "stop" }], usage: {} }));
    });
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const kept = Object.fromEntries(["KHAZENDAR_PROVIDER", "DASHSCOPE_API_KEY", "DASHSCOPE_BASE_URL"].map((k) => [k, process.env[k]]));
  Object.assign(process.env, { KHAZENDAR_PROVIDER: "qwen", DASHSCOPE_API_KEY: "test", DASHSCOPE_BASE_URL: `http://127.0.0.1:${server.address().port}/v1` });
  try {
    const { copyEdit } = await import("../pipeline/lib/copydesk.mjs");
    // A story a few words over the floor, as Egypt's was.
    const near = { ...story, body: `${words(262)}.` };
    const desk = async (...answers) => {
      asked = 0;
      replies.length = 0;
      replies.push(...answers.map((a) => ({ title: story.title, subtitle: story.subtitle, lede: story.lede, whyItMatters: "", changes: [], ...a })));
      return copyEdit({ draft: near, includeBody: true, minWords: 300, log: () => {} });
    };
    await check("a lede refused for the story's length is tried again beside the body's second version", async () => {
      // Either old field back beside the new one leaves under 300 words; the second body leaves room for both.
      const r = await desk({ lede: `${words(30, "لفظة")}.`, body: `${words(250, "لفظة")}.` }, { body: `${words(275, "لفظة")}.` });
      assert.deepEqual([asked, r.applied.sort(), r.rejected.map((x) => `${x.field}: ${x.reason}`), r.thin ?? null], [2, ["body", "lede"], [], null]);
    });
    await check("a body the desk cannot keep over the floor says how many words the story is worth", async () => {
      const r = await desk({ body: `${words(240, "لفظة")}.` }, { body: `${words(249, "لفظة")}.` });
      assert.deepEqual([asked, r.applied, r.thin], [2, [], 289]);
    });
  } finally {
    server.closeAllConnections();
    server.close();
    for (const [k, v] of Object.entries(kept)) v === undefined ? delete process.env[k] : (process.env[k] = v);
  }
}
await check("such a story is revised short when the day has room, and only then", () => {
  const route = (over = {}) => style.thinRoute({ thin: 289, floor: 300, room: true, short: false, ...over });
  assert.deepEqual([route(), route({ room: false }), route({ thin: null }), route({ short: true }), route({ thin: 310 })], [true, false, false, false, false]);
});

// ------------------------------------------------------------------ the parts of a whole
// Sharjah's budget, 29 December: 35%, 29%, 24%, 16% and 13% of one budget, 117% of it, each as its source prints it.
const SPLIT = "وبحسب أوجه الصرف، تبلغ حصة المشاريع الرأسمالية 35%، تليها الرواتب والأجور بنسبة 29%، ثم المصروفات التشغيلية بنسبة 24%، فالدعم والمساعدات بنحو 16%. أما خدمة الدين فتعادل 13% من الموازنة، وقد زادت نحو 8% على 2026.";
const budget = { title: "الشارقة تعتمد أكبر موازنة", subtitle: "", lede: "أصدر الحاكم القانون.", whyItMatters: "", keyFacts: [{ label: "حصة خدمة الدين", value: "13%" }], body: `وتستهدف الموازنة النمو.\n\n${SPLIT}` };
const part = (value, quote) => ({ label: "بند", value, quote });
const PARTS = [part(35, "المشاريع الرأسمالية 35%"), part(29, "الرواتب والأجور بنسبة 29%"), part(24, "المصروفات التشغيلية بنسبة 24%"), part(16, "الدعم والمساعدات بنحو 16%"), part(13, "خدمة الدين فتعادل 13% من الموازنة")];
const stand = (...answers) => { const f = async ({ validate }) => { f.calls += 1; const data = { lists: answers[Math.min(f.calls, answers.length) - 1] }; validate(data); return { data, model: "test" }; }; f.calls = 0; return f; };
const read = async (body, chatWith) => sizes.shareCheck({ story: { ...budget, keyFacts: [], body }, chatWith });
await check("the parts of one budget that come to 117% are found, in each sentence that gives them", async () => {
  const model = stand([{ passage: 1, whole: "الموازنة", parts: PARTS }]);
  const r = await read(budget.body, model);
  assert.equal(model.calls, 2, "read twice before it counts");
  assert.deepEqual(r.findings.map((f) => [f.field, f.status, /117%/.test(f.quote), SPLIT.includes(f.sentence)]), [["body", "confirmed", true, true], ["body", "confirmed", true, true]]);
});
await check("the model's word alone is nothing: parts not printed, printed once and counted twice, or within the whole", async () => {
  const none = async (parts, body = budget.body) => (await read(body, stand([{ passage: 1, whole: "x", parts }]))).findings.length;
  assert.deepEqual([
    await none([...PARTS.slice(0, 3), part(40, "الدعم والمساعدات بنحو 40%")]),
    await none([PARTS[0], PARTS[0], PARTS[0]]),
    await none(PARTS.slice(0, 3)),
    await none([part(35, "المشاريع الرأسمالية"), ...PARTS.slice(1)]),
    await none([part(33.4, "33.4%"), part(33.4, "33.4%"), part(33.4, "33.4%"), part(1, "1%")], "تبلغ الحصص 33.4% و33.4% و33.4% و1% من الإجمالي."),
  ], [0, 0, 0, 0, 0]);
});
await check("shown once and not again, the figures stand; a reading that cannot run stops nothing", async () => {
  assert.equal((await read(budget.body, stand([{ passage: 1, whole: "x", parts: PARTS }], []))).findings.length, 0);
  assert.equal((await read(budget.body, async () => { throw new Error("timed out"); })).failed, "timed out");
  const spent = Object.assign(new Error("limit"), { meta: { quota: true } });
  await assert.rejects(read(budget.body, async () => { throw spent; }), (e) => e === spent);
});
await check("no call for a story whose percentages cannot be such a list", async () => {
  const model = stand([]);
  for (const body of [
    "ارتفعت الأرباح 40% والإيرادات 50% والأصول 60%.",
    "واستحوذت النساء على 30% من المبيعات مقابل 70% للرجال.",
    "تبلغ حصة النفط 40% والصناعة 35% والخدمات 25% من الناتج.",
    "تبلغ حصة النفط 60% من الناتج.\n\nوتبلغ حصة البنك 55% من السوق، وحصة منافسه 20%.",
  ]) assert.equal((await read(body, model)).read, 0, body);
  assert.equal(model.calls, 0);
});
await check("the check before publication asks both questions at once", async () => {
  const asked = [];
  const chatWith = async ({ system, validate }) => { const data = /parts of one whole/i.test(system) ? { lists: [{ passage: 1, whole: "x", parts: PARTS }] } : { totals: [] }; asked.push(Object.keys(data)[0]); validate(data); return { data, model: "test" }; };
  const r = await sizes.sizeCheck({ story: { ...budget, body: `بلغت النفقات 53.8 مليار درهم.\n\n${SPLIT}` }, sources: [{ n: 1, name: "x", title: "t", url: "u", text: "t" }], chatWith });
  assert.deepEqual([asked.sort(), r.read, r.findings.length], [["lists", "lists", "totals"], 2, 2]);
});

// ------------------------------------------------------------------ a caption cut in the middle of a name
// «…The towers of Sheikh Zayed Road can be seen», cut at 200 characters to «Sheikh Za», was read as a person called Za.
const BRIDGE = "This is a photo showing the construction of the Floating Bridge over Dubai Creek in Dubai, United Arab Emirates. This photo was taken from a boat in the Creek on 31 May 2007. The towers of Sheikh Zayed Road can be seen in the distance.";
await check("a description is cut between words and says it was", () => {
  const cut = commons.clipDescription(BRIDGE);
  assert.ok(cut.length <= 201 && cut.endsWith("…") && BRIDGE.startsWith(cut.slice(0, -1)) && /\s/.test(BRIDGE[cut.length - 1]), cut.slice(-30));
  assert.equal(commons.clipDescription("A bridge."), "A bridge.");
});
await check("a name the cut leaves unfinished is no person; a whole one still is", () => {
  const people = (description) => images.namedPeople({ title: "Bridge.jpg", description });
  assert.deepEqual([people(commons.clipDescription(BRIDGE)), people("The towers of Sheikh Zayed…"), people("A meeting with President Joko Widodo in Jakarta…")], [[], [], [["joko", "widodo"]]]);
});

// ------------------------------------------------------------------ a forecast is no figure of a chart
// The explainer on Saudi borrowing, 1 January 2027: its debt chart ended on 2026, which the IMF had only forecast.
{
  const real = globalThis.fetch;
  const years = (from, to, f) => Object.fromEntries(Array.from({ length: to - from + 1 }, (_, i) => [String(from + i), f(from + i)]));
  const imf = { values: { GGXWDG_NGDP: Object.fromEntries(["SAU", "EGY", "ARE"].map((c) => [c, years(2010, 2031, (y) => y - 1990)])) } };
  // The World Bank has no figure yet for 2026, and says so.
  const wb = [{}, ["SAU", "EGY", "ARE"].flatMap((c) => Object.entries(years(2010, 2026, (y) => (y === 2026 ? null : y - 1990))).map(([date, value]) => ({ countryiso3code: c, date, value })))];
  globalThis.fetch = async (url) => new Response(JSON.stringify(String(url).includes("imf.org") ? imf : wb), { status: 200, headers: { "content-type": "application/json" } });
  const last = async (spec, day) => {
    const chart = await charts.buildDataChart(spec, { now: new Date(`${day}T12:00:00Z`) });
    return chart.type === "bar" ? chart.title.slice(-4) : chart.categories.at(-1);
  };
  const debt = { indicator: "debt", shape: "trend", countries: ["SAU"] };
  await check("an IMF series stops before the year it only forecasts, until the April outlook has closed it", async () => {
    const seen = [];
    for (const day of ["2026-12-31", "2027-01-01", "2027-04-30", "2027-05-01", "2027-12-31", "2028-01-01"]) seen.push(await last(debt, day));
    assert.deepEqual(seen, ["2025", "2025", "2025", "2026", "2026", "2026"]);
  });
  await check("asked for the forecast year by name, or for countries side by side, it still stops there", async () => {
    assert.deepEqual([await last({ ...debt, to: 2026 }, "2027-01-01"), await last({ ...debt, to: 2030 }, "2027-01-01"), await last({ indicator: "debt", shape: "compare", countries: ["SAU", "EGY", "ARE"] }, "2027-01-01")], ["2025", "2025", "2025"]);
  });
  await check("a World Bank series still ends on its last reported year, and keeps its eight points", async () => {
    const trade = { indicator: "trade", shape: "trend", countries: ["SAU"] };
    assert.equal(await last(trade, "2027-01-01"), "2025");
    assert.equal((await charts.buildDataChart(debt, { now: new Date("2027-01-01T12:00:00Z") })).categories.length, 8);
  });
  globalThis.fetch = real;
}

console.log(failed ? `\n${failed} check(s) failed` : "\nall checks of 29 December pass");
process.exitCode = failed ? 1 : 0;
