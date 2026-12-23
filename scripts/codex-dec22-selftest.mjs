/**
 * Codex's review of the whole website and newsroom, 2026-12-22: twenty-six findings, twenty-four of them faults. No
 * network and no paid call: the corrections editor and the second look run whole, in a folder of their own, against a
 * stand-in model on this machine. What only a browser or GitHub could show is held by its source line and said so.
 */
import { spawn } from "node:child_process";
import { once } from "node:events";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import YAML from "yaml";
// Whole modules, so that a name missing from the code fails its own check and not the file.
import * as verify from "../pipeline/lib/verify.mjs";
import * as precheck from "../pipeline/lib/precheck.mjs";
import * as deskLib from "./desk-lib.mjs";
import * as priceChart from "../src/lib/price-chart.mjs";
import { settleChanged, storySentences } from "../pipeline/lib/factcheck.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const secondLook = await import("../pipeline/lib/second-look.mjs").catch(() => ({}));
let failed = 0;
async function check(name, got, want) {
  let value;
  try {
    value = typeof got === "function" ? await got() : got;
  } catch (error) {
    value = `threw: ${error.message}`;
  }
  const ok = JSON.stringify(value) === JSON.stringify(want);
  if (!ok) failed += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `\n     got  ${JSON.stringify(value)}\n     want ${JSON.stringify(want)}`}`);
}
const source = (file) => readFileSync(path.join(ROOT, file), "utf8").replace(/\r\n/g, "\n");
const has = (file, ...parts) => { const text = source(file); return parts.filter((p) => (p instanceof RegExp ? !p.test(text) : !text.includes(p))).map(String); };

// ---------------------------------------------------------------- the checks before publication
await check("a critic's verdict is read whatever its case, spacing or full stop, and a word that is none is no yes",
  () => ["reject ", "Rejected.", "REVISE!", "publish", "do not publish", ""].map((verdict) => verify.normalizeCritique({ score: 9, verdict, issues: [] }).verdict),
  ["reject", "reject", "revise", "publish", "revise", "publish"]);
{
  const chart = (values, unit = "%", name = "التغير السنوي") => ({ type: "bar", title: "صادرات المصنع", unit, categories: ["2025", "2026"], series: [{ name, values }] });
  await check("a chart's value is held to the source's direction, and a day of the month is no evidence about a percentage", () => [
    verify.wrongSigns(chart([4.1, -29.7]), ["Exports rose 29.7% in 2026, after a 4.1% gain in 2025."]),
    verify.wrongSigns(chart([4.1, 29.7]), ["Change: 4.1% in 2025; -29.7% in 2026."]),
    verify.wrongSigns(chart([4.1, -29.7]), ["Exports fell 29.7% in 2026, after a 4.1% gain in 2025."]),
    verify.wrongSigns(chart([4.1, -29.7]), ["تراجعت الصادرات 29.7% في 2026 بعد ارتفاعها 4.1% في 2025."]),
    verify.wrongSigns(chart([4.1, -2]), ["The company said on 2 November that exports rose 4.1%."]),
  ], [["-29.7"], ["29.7"], [], [], []]);
  // The review of the fix, 2026-12-23: brackets, a dash between words and a range are no minus, and a source that gives
  // no direction, or gives it far off, in another word or another language, denies nothing.
  await check("a sound chart is not refused for its source's punctuation or wording", () => [
    [[7, 6.1], "The highest annual rates were recorded in Romania (7.0%) and Lithuania (6.1%)."],
    [[4.4, 4.7], "Unemployment: Saudi Arabia – 4.4%, Egypt – 4.7%"], [[4.4, 4.7], "البطالة: السعودية - 4.4%، مصر - 4.7%"], [[4.4], "- 4.4% in Jordan"], [[3, 5], "Growth of 3 - 5% is expected."],
    [[-2.1, -0.7], "تراجعت مؤشرات الأسواق الخليجية في ختام تعاملات أمس مع هبوط أسعار النفط وترقب قرار الفائدة الأمريكية: السعودي 2.1%، دبي 1.4%، أبوظبي 0.9%، قطر 0.7%."],
    [[-5.4], "يتوقع الصندوق نمو المنطقة 2%، على أن ينكمش اقتصاد البلد 5.4%."], [[-0.5], "خفّض البنك توقعات النمو 0.5% بعد ارتفاع التضخم."], [[-29.7], "Shares plummeted 29.7% after rising for a year."], [[-2.5], "Ekonomi yılın ikinci çeyreğinde %2,5 küçüldü, 2.5% daraldı."], [[-29.7], "Exports: 29.7%"],
  ].map(([values, text]) => verify.wrongSigns({ ...chart(values), categories: values.map(String) }, [text]).length), Array(11).fill(0));
  await check("a header's rank column is known by its first word, and «عام 2026» is a column of values", () => verify.figureCells({ columns: ["البلد", "الترتيب العالمي", "عام 2026"], rows: [["أ", "9", "27"]] }), ["27"]);
  await check("a table's count stands on its word in the source, and a bare figure nobody gave still drops the table", () => [["3", "2"], ["27", "2"]].map((cells) => {
    const draft = { title: "هجمات على ناقلات", subtitle: "", lede: "", body: "", whyItMatters: "", keyFacts: [], tags: [], regions: [], chart: null, table: { title: "حصيلة الهجمات", columns: ["البلد", "عدد الناقلات", "القتلى"], rows: [["إيران", ...cells]] } };
    verify.programmaticChecks(draft, [{ title: "هجمات", text: "أصابت الهجمات ثلاث ناقلات وقتلت بحّارين." }]);
    return Boolean(draft.table);
  }), [true, false]);
  await check("the table's bare figures are found, and its names, days and ranks are not among them",
    () => verify.figureCells({ columns: ["الشركة", "الإيرادات", "المرتبة", "التاريخ"], rows: [["مصنع 9", "27", "3", "12"], ["مصنع 4", "+4.2%", "1", "14"], ["مصنع 2", "ارتفع 5%", "2", "15"]] }), ["27", "+4.2%"]);
}

// ---------------------------------------------------------------- the second look's rules
{
  const now = Date.parse("2026-12-23T00:00:00Z");
  const all = [{ slug: "oil", corrections: [{ date: "2026-12-22T10:00:00Z", note: "" }] }, { slug: "old", corrections: [{ date: "2026-09-26T10:00:00Z", note: "" }] }, { slug: "plain" }, { slug: "odd", corrections: [{ note: "" }] }];
  const piece = { sources: [{ url: "/articles/oil/" }, { url: "/articles/old/" }, { url: "/articles/plain/" }, { url: "/articles/odd/" }, { url: "https://example.org/articles/oil/" }] };
  await check("a piece citing a story of ours corrected since it was read is read again; one read after it, or a correction months old, is not",
    () => ["2026-12-20T00:00:00Z", "2026-12-22T11:00:00Z"].map((since) => secondLook.correctedSince(piece, all, since, { now })), [["oil"], []]);
  await check("a proved error left in print is taken up again, once corrections are made again",
    () => [[{ outcome: "flagged" }, true], [{ outcome: "flagged" }, false], [{ outcome: "corrected", verified: { secondCorrection: "deferred" } }, true], [{ outcome: "corrected", verified: { secondCorrection: "corrected" } }, true], [undefined, true]].map(([e, correcting]) => secondLook.leftInPrint(e, { correcting })),
    [true, false, true, false, false]);
  await check("…and when its correction never ran, the story goes back to where it stood, or is read afresh",
    () => { const stories = { a: { outcome: "flagged", n: 2 }, b: { outcome: "flagged", n: 2 }, c: { outcome: "flagged" } }; secondLook.putBack(stories, "a", { outcome: "correction-failed", n: 1 }); secondLook.putBack(stories, "b", { outcome: "flagged", n: 1 }); secondLook.putBack(stories, "c", { outcome: "clean" }); return stories; },
    { a: { outcome: "correction-failed", n: 1 }, b: { outcome: "flagged", n: 1 } });
  const said = "عاد التدفق إلى 18 مليون برميل يومياً.";
  await check("a figure no page carries since we corrected the story it came from is an error here; one a paper's page dropped stays drift", async () => {
    const { settleCorrected } = await import("../pipeline/lib/factcheck.mjs");
    const drift = { sentence: said, status: "drift", class: "figure", source: 1, atPublication: "carried" };
    return [settleCorrected([drift], [{ corrected: true }])[0].status, settleCorrected([drift], [{}])[0].status, settleCorrected([{ ...drift, class: "cause" }], [{ corrected: true }])[0].status];
  }, ["confirmed", "drift", "drift"]);
  await check("a correction left half done is taken up once more, twelve hours on, and then left to a person", () => {
    const at = "2026-12-22T00:00:00Z";
    const verified = { at, resolved: true, newFound: [{}] };
    return [{ verified: { ...verified, secondCorrection: "refused" } }, { verified }, { verified: { at, error: "x" } }, { again: 1, verified: { ...verified, secondCorrection: "refused" } }, { verified: { ...verified, at: "2026-12-22T20:00:00Z", secondCorrection: "failed" } }, { verified: { ...verified, secondCorrection: "corrected" } }, { verified: { at, resolved: true, newFound: [] } }].map((e) => secondLook.leftInPrint({ outcome: "corrected", ...e }, { now }));
  }, [true, true, true, false, false, false, false]);
  const proved = { sentence: said, status: "confirmed", source: 1, quote: "18 مليون برميل يوم الثلاثاء وحده" };
  const page = (corrected) => [{ n: 1, url: "/articles/oil/", ...(corrected ? { corrected } : {}) }];
  await check("a cited story's page changed by our own correction is an error here; any other page rewritten since is drift, as before",
    () => [true, false].map((corrected) => settleChanged([proved], [{ sentence: said, status: "supported", source: 1, quote: said }], [said], [{ url: "/articles/oil/" }], page(corrected))[0].status), ["confirmed", "drift"]);
}

// ---------------------------------------------------------------- the week's figures
await check("every round's new errors are counted, each once", () => [
  precheck.errorsFound([{ found: [{ class: "figure", quote: "a  b" }] }, { found: [{ class: "figure", quote: "a b" }, { class: "period", quote: "c" }] }]),
  precheck.errorsFound([{ found: [{ class: "figure", quote: "" , sentence: "x" }, { class: "figure", quote: "", sentence: "x" }] }]),
  precheck.errorsFound(undefined),
], [2, 2, 0]);
await check("a second correction nobody has read again is not «read clean»",
  () => [{ verified: { resolved: true, newFound: [] } }, { verified: { resolved: true, newFound: [{}], secondCorrection: "corrected" } }, { verified: { resolved: false, newFound: [] } }, { verified: { resolved: true, newFound: [{}], secondCorrection: "refused" } }, { verified: { error: "x" } }, {}].map((e) => precheck.correctionState(e)),
  ["clean", "unread", "stuck", "stuck", "unread", "unread"]);
await check("…and the morning's report counts by those two", has("scripts/harvest.mjs", "n + errorsFound(e.rounds), 0)", 'correctionState(e) === "clean").length', 'correctionState(e) === "unread"'), []);

// ---------------------------------------------------------------- the market records
{
  const day = (n) => new Date(Date.parse("2026-12-22") - n * 864e5).toISOString().slice(0, 10);
  const series = (ages) => ages.map((n) => ({ d: day(n), c: 1 })).reverse();
  const weekdays = (count, skip = () => false) => { const out = []; for (let n = 0; out.length < count; n += 1) if (![0, 6].includes(new Date(day(n)).getUTCDay()) && !skip(n)) out.push(n); return series(out); };
  const said = (list) => priceChart.periodsOf(list).map((p) => `${p.id}:${p.sessions}`).join(" ");
  await check("a month is a month: a record with a hole in it offers the periods it covers, a whole one what it always did", () => [
    said(weekdays(260)), said(weekdays(70)), said(weekdays(37, (n) => n > 4 && n < 29)), said(weekdays(70, (n) => n > 8 && n < 20)),
  ], ["m1:22 m3:66 m6:130 y1:260", "m1:22 m3:70", "all:37", "m1:15 m3:70"]);
  await check("…a month cut by a hole keeps only its own days", () => { const list = weekdays(70, (n) => n > 8 && n < 20); const m = priceChart.periodsOf(list).find((p) => p.id === "m1"); return !m || (Date.parse(list.at(-1).d) - Date.parse(list.at(-m.sessions).d)) / 864e5 <= 31; }, true);
}
await check("the instrument's page and its chart use them (source lines)", [
  ...has("src/components/PriceChart.astro", "periodsOf(closes, closesDaily(q))"),
  ...has("src/pages/markets/data/[id].astro", "if (i === 0 && priced)", "> 10 * 864e5) return null"),
  ...has("src/components/Chart.astro", "const label = (v: number) => `${exact(v)}"),
], []);

{
  const { interactiveFaults } = await import("./site-furniture.mjs");
  const pchart = (days) => `<section data-pchart data-series="${JSON.stringify({ c: [1, 2], d: ["22 نوفمبر", "22 ديسمبر"], periods: [{ id: "m1", sessions: 2, days }] }).replace(/"/g, "&quot;")}"></section>`;
  const page = (head, row) => `<p class="q"><bdi class="inst__price" dir="ltr">9.20</bdi><bdi>${head}</bdi></p><table class="closes ui" data-x><tbody data-x> <tr data-x><th>22 ديسمبر</th><td><bdi>9.20</bdi></td><td><bdi>${row}</bdi></td></tr></tbody></table>`;
  const front = (name) => `<main><section class="wrap cover" data-cover><p data-front="lead"></p><a href="/articles/a/"></a><i data-front="digest"></i></section><section class="wrap row new"${name}><a href="/articles/b/"></a></section></main>`;
  await check("the built site is held to it: a month that lasts, one move for one price, a front whose parts have names",
    () => [pchart(30), pchart(57), page("−0.20%", "−0.20%"), page("−0.20%", "−0.15%"), front(' data-front="desks"'), front(""), "<main data-cover></main>"].map((html) => interactiveFaults(html).length), [0, 1, 0, 1, 0, 1, 1]);
}

// ---------------------------------------------------------------- the desk
{
  const calls = [];
  const lists = new Map();
  const run = async (program, args) => {
    calls.push(args.join(" "));
    if (args[0] === "run" && args[1] === "list") {
      const workflow = args[3];
      const nth = (lists.get(workflow) ?? 0) + 1;
      lists.set(workflow, nth);
      const runs = workflow === deskLib.PAUSED_WORKFLOWS[0] ? [{ databaseId: 1, status: "in_progress" }, ...(nth > 1 ? [{ databaseId: 2, status: "queued" }] : [])] : [];
      return { ok: true, out: JSON.stringify(runs) };
    }
    return { ok: true, out: "" };
  };
  await check("Pause stops a run that began while the switch was being set, and asks no run to stop twice", async () => {
    await deskLib.setPaused(true, { run, repo: "o/r" });
    return calls.filter((c) => c.startsWith("run cancel")).map((c) => c.split(" ")[2]).sort();
  }, ["1", "2"]);
}
await check("one action over the desk's files at a time", () => { const lock = deskLib.deskLock(); return [lock.take("a"), lock.take("b"), lock.holder, lock.free(), lock.take("b")].map((v) => v ?? null); }, [true, false, "a", null, true]);
await check("a story's place is the first part of the live front page that links to it", () => {
  const page = '<header><a href="/articles/menu/">x</a></header><main><article data-front="lead"><a href="/articles/one/">1</a></article><ul data-front="digest"><li><a href="/articles/two/">2</a><li><a href="/articles/one/">1</a></ul><section data-front="desks"><a href="/articles/three/#story-chart">3</a></section></main>';
  return [Object.fromEntries(deskLib.frontPlaces(page)), deskLib.frontPlaces("<main><a href='/articles/one/'>1</a></main>"), deskLib.frontPlaces("")];
}, [{ one: "lead", two: "digest", three: "desks" }, null, null]);
{
  const app = source("scripts/newsroom/app.js");
  const where = app.match(/var WHERE=(\{[^}]*\})/)?.[1] ?? "{}";
  const named = new Set([...source("src/pages/index.astro").matchAll(/data-front="([^"]+)"/g), ...["Cover", "Front", "FigureCards"].flatMap((f) => [...source(`src/components/${f}.astro`).matchAll(/data-front="([^"]+)"/g)])].map((m) => m[1]).concat("lead", "cover 2", "cover 5"));
  await check("every part of the front has its words at the desk", () => { const words = Function(`return ${where}`)(); return [named.size >= 11, [...named].filter((n) => !words[n])]; }, [true, []]);
  // The desk's page is one script: two of its names alike and the later wins as the page loads. «busy», the function every
  // button calls, had been set to null by the chat's own `var busy` since 22 December, and no button worked.
  const functions = [...app.matchAll(/^(?:async )?function (\w+)/gm)].map((m) => m[1]);
  const variables = [...app.matchAll(/(?:^|;)\s*(?:var|let|const) (\w+)/gm)].filter((m) => !/^\s/.test(m[0].replace(/^;/, ""))).map((m) => m[1]);
  await check("no name of the desk's page is a function and a variable at once", functions.filter((n) => variables.includes(n)), []);
  const link = app.match(/^var link=(function\(u\)\{.*\});?$/m)?.[1];
  await check("a source that is a story of ours opens on the live site", () => { const f = Function("LIVE_URL", `return ${link.replace(/;$/, "")}`)("https://live.example"); return ["/articles/oil/", "https://a.example/x", "javascript:alert(1)", "//evil.example/"].map(f); }, ["https://live.example/articles/oil/", "https://a.example/x", "#", "#"]);
  await check("the review setting shows the cloud's own, and a message filtered out of sight stays unread (source lines)", has("scripts/newsroom/app.js", "if (REVIEW_SHOWN !== review)", "if(topic&&MSGS.messages.some(", /msgsShown\(\);msgBadge\(\)/), []);
}
await check("the cloud is given the thinking budget the desk sets, in every step that calls the model", (source(".github/workflows/newsroom.yml").match(/KHAZENDAR_THINKING_BUDGET: \$\{\{ vars\.KHAZENDAR_THINKING_BUDGET \|\| '-1' \}\}/g) ?? []).length, 3);

// ---------------------------------------------------------------- the reader's side (source lines; seen in a browser on 23 December)
await check("the search asks again for what did not load, and says when it cannot", has("src/pages/search.astro", "function renew()", "return readAll(slice)", 'throw new Error("no result loaded")', "تعذّر تحميل المزيد"), []);
await check("the contact form is held while its message goes", has("src/pages/contact.astro", "hold(true);", "hold(false);", "body: letter"), []);

// ---------------------------------------------------------------- the corrections editor and the second look, whole
const dir = mkdtempSync(path.join(tmpdir(), "khazendar-corrections-"));
const put = (file, text) => { mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); writeFileSync(path.join(dir, file), text); };
const story = (slug, data, body) => put(`content/articles/${slug}.md`, `---\n${YAML.stringify({ slug, section: "economy", publishedAt: new Date(Date.now() - 5 * 36e5).toISOString(), kind: "news", ...data })}---\n\n${body}\n`);
// The desks read their lists from the folder they work in.
cpSync(path.join(ROOT, "src/data"), path.join(dir, "src/data"), { recursive: true });
const answers = [];
const asked = [];
const server = http.createServer((req, res) => {
  let body = "";
  req.on("data", (d) => { body += d; });
  req.on("end", () => {
    const user = JSON.parse(body).messages.at(-1).content;
    asked.push(user);
    const answer = answers.find((a) => user.includes(a.when));
    if (!answer || answer.status) { res.writeHead(answer?.status ?? 401, { "content-type": "application/json" }); return res.end(JSON.stringify({ error: { message: "Invalid API key" } })); }
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(typeof answer.say === "function" ? answer.say(user) : answer.say) }, finish_reason: "stop" }], usage: {} }));
  });
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const env = { ...process.env, KHAZENDAR_PROVIDER: "qwen", KHAZENDAR_MODEL: "stand-in", DASHSCOPE_API_KEY: "stand-in", DASHSCOPE_BASE_URL: `http://127.0.0.1:${server.address().port}`, GITHUB_STEP_SUMMARY: "", GITHUB_OUTPUT: "" };
const node = async (...args) => {
  const child = spawn(process.execPath, args, { cwd: dir, env, windowsHide: true });
  let out = "";
  child.stdout.on("data", (d) => { out += d; });
  child.stderr.on("data", (d) => { out += d; });
  await once(child, "close");
  return out;
};
try {
  const facts = "ارتفعت مبيعات المصنع 20% إلى 340 مليون درهم في الربع الثالث.";
  const base = {
    title: "مبيعات المصنع ترتفع 20% في الربع الثالث", subtitle: "بلغت 340 مليون درهم", lede: facts, whyItMatters: "تقيس المبيعات طلب السوق المحلية على مواد البناء.",
    keyFacts: [{ label: "المبيعات", value: "340 مليون درهم" }], sources: [{ name: "خازندار", title: "نتائج المصنع", url: "/articles/source/" }],
  };
  const body = "أعلن المصنع نتائجه أمس.\n\nوقال إن الطلب المحلي قاد الزيادة.\n\nوتوقّع أن يستمر الطلب حتى نهاية العام.";
  story("source", { title: "نتائج المصنع", lede: facts }, `${facts}\n\nوتراجع الربح 10% إلى 50 مليون درهم.`);
  const table = { title: "المبيعات والربح", columns: ["البند", "القيمة"], rows: [["المبيعات", "340"], ["الربح", "50"]] };
  for (const slug of ["same", "invented", "note", "good", "spent", "after"]) story(slug, { ...base, table }, body);
  const fields = { correct: false, title: base.title, subtitle: base.subtitle, lede: base.lede, whyItMatters: base.whyItMatters, keyFacts: base.keyFacts, body };
  answers.push(
    { when: "REPORT-same", say: { ...fields, note: "صُحّح عنوان الجدول.", table } },
    { when: "REPORT-note", say: { ...fields, body: body.replace("أمس", "الأربعاء"), note: "صُحّح يوم الإعلان، وكانت الزيادة 37% لا كما ورد." } },
    { when: "REPORT-good", say: { ...fields, body: body.replace("أمس", "الأربعاء"), note: "صُحّح يوم الإعلان عن النتائج." } },
    { when: "REPORT-invented", say: { ...fields, body: body.replace("نتائجه أمس.", "نتائجه أمس. ورحّب المستثمرون بهذه النتائج في السوق."), note: "" } },
    { when: "REPORT-spent", status: 401 },
  );
  const items = (...slugs) => { put("items.json", JSON.stringify(slugs.map((slug) => ({ slug, issue: `REPORT-${slug}: day` })))); return "--file=items.json"; };
  const correct = async (...args) => {
    await node(path.join(ROOT, "pipeline/correct.mjs"), ...args, "--report=report.json");
    return Object.fromEntries(JSON.parse(readFileSync(path.join(dir, "report.json"), "utf8")).items.map((i) => [i.slug, [i.outcome, i.problems?.[0]?.replace(/:? .*/, "") ?? ""].filter(Boolean).join(": ")]));
  };
  await check("a correction that changes nothing, or whose note carries a figure nobody gave, is refused; the plan's refusal is waited out, for it and for all after it",
    () => correct(items("same", "note", "good", "spent", "after")), { same: "refused: nothing", note: "refused: figures", good: "corrected", spent: "deferred", after: "deferred" });
  await check("a language fix adds no sentence", () => correct("--language", items("invented")), { invented: "refused: 1" });

  // The second look over the same folder: a story listed while nothing was corrected, one whose correction the plan
  // refuses, and an analysis citing a story corrected an hour ago.
  put("pipeline/correct.mjs", `import ${JSON.stringify(pathToFileURL(path.join(ROOT, "pipeline/correct.mjs")).href)};\n`);
  rmSync(path.join(dir, "content/articles"), { recursive: true });
  const wrong = { ...base, lede: "تراجعت مبيعات المصنع 20% إلى 340 مليون درهم في الربع الثالث.", quality: { precheck: "clean" } };
  const hour = (n) => new Date(Date.now() - n * 36e5).toISOString();
  story("steady", { title: "نتائج المصنع في وثيقة", lede: facts }, facts);
  story("source", { title: "نتائج المصنع", lede: facts, corrections: [{ date: hour(1), note: "صُحّح اتجاه المبيعات." }] }, `${facts}\n\nوتراجع الربح 10% إلى 50 مليون درهم.`);
  story("listed", { ...wrong, title: "قصة مدرجة عن المصنع", sources: [{ name: "خازندار", title: "نتائج المصنع", url: "/articles/steady/" }] }, body);
  // Its figure is what the cited story said before it was corrected: no page carries it now.
  story("citing", { ...wrong, kind: "analysis", title: "قراءة في نتائج المصنع", lede: "ارتفعت مبيعات المصنع 20% إلى 440 مليون درهم في الربع الثالث.", subtitle: "نتائج الربع الثالث", keyFacts: [] }, body);
  put("pipeline/state/factcheck.json", JSON.stringify({ version: 1, stories: { source: { at: hour(0.5), outcome: "clean" }, steady: { at: hour(3), outcome: "clean" }, listed: { at: hour(3), outcome: "flagged" }, citing: { at: hour(3), outcome: "clean" } } }));
  answers.length = 0;
  asked.length = 0;
  answers.push({ when: "THE ERROR, AS REPORTED", status: 401 });
  // The checker's answer: every sentence borne out but the lede, the third, which has the direction wrong.
  const readBy = (story) => ({ checks: Array.from({ length: storySentences({ ...story, body }).length }, (_, i) => (i === 2
    ? { id: 3, verdict: "contradicted", class: "figure", source: 1, quote: "ارتفعت مبيعات المصنع 20% إلى 340 مليون درهم", correction: "ارتفعت لا تراجعت" }
    : { id: i + 1, verdict: "supported", source: 1, quote: "ارتفعت مبيعات المصنع 20% إلى 340 مليون درهم" })) });
  answers.push({ when: "تراجعت مبيعات المصنع 20%", say: readBy(wrong) }, { when: "440 مليون درهم", say: readBy({ ...wrong, keyFacts: [] }) });
  const out = await node(path.join(ROOT, "pipeline/recheck.mjs"), "--min-age=2", "--limit=6", "--backlog=0");
  const corrections = asked.filter((u) => u.includes("THE ERROR, AS REPORTED")).length;
  const ledger = JSON.parse(readFileSync(path.join(dir, "pipeline/state/factcheck.json"), "utf8")).stories;
  await check("the second look takes up the listed story and the analysis whose source was corrected, and when the plan refuses the corrections editor both wait their turn, no try spent", [
    ["listed", "citing", "steady"].map((slug) => ledger[slug]?.outcome ?? "to be read again"), asked.filter((u) => !u.includes("THE ERROR, AS REPORTED")).length, corrections, /citing: cites 1 story of ours corrected/.test(out),
  ], [["flagged", "to be read again", "clean"], 2, 1, true]);
  if (failed) console.log(out.split("\n").slice(-40).join("\n"));
} finally {
  server.close();
  rmSync(dir, { recursive: true, force: true });
}

if (failed) {
  console.log(`\n${failed} check(s) failed`);
  process.exit(1);
}
console.log("\nThe review of 22 December: every check passed");
