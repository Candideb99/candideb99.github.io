/**
 * Codex's review of 10a2afff, 2026-12-23: ten findings, all real. The pipeline's seven are here (the desk page's three
 * are in desk-page-selftest.mjs), with the two guards that had the same fault and that it did not name: the repair
 * before publication and the copy desk's. No network and no paid call.
 *
 * The faults were of one kind: a figure judged by its digits, its unit, sign or scale left out. A case for each would
 * hold those cases alone, so the second half makes its own: the same amount in every unit and spelling the code knows,
 * against the answer worked out here. The numbers come from a fixed seed, so a failure can be run again.
 */
import { spawn } from "node:child_process";
import { once } from "node:events";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";
import * as copydesk from "../pipeline/lib/copydesk.mjs";
import * as lesson from "../pipeline/lib/lesson.mjs";
import * as precheck from "../pipeline/lib/precheck.mjs";
import * as sizecheck from "../pipeline/lib/sizecheck.mjs";
import * as util from "../pipeline/lib/util.mjs";
import * as verify from "../pipeline/lib/verify.mjs";
import { workingOf } from "../src/lib/worked.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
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

// ---------------------------------------------------------------- the worked example's units
const example = (op, [a, unitA], [b, unitB], unit = "") => ({ title: "مثال", formula: "الجزء ÷ الكل", op, terms: [{ label: "الجزء", value: a, unit: unitA }, { label: "الكل", value: b, unit: unitB }], result: { label: "النتيجة", unit } });
const worked = (...args) => { const w = lesson.normalizeWorked(example(...args)); return w ? `${workingOf(w)} ${w.result.unit}`.trim() : "refused"; };
await check("a share is one share whatever each unit calls its currency", () => [
  worked("share", [500, "مليون دولار"], [2, "مليار دولار"]), worked("share", [500, "مليون دولار"], [2, "مليار دولار أمريكي"]), worked("share", [500, "مليون"], [2, "مليار دولار"]), worked("ratio", [500, "مليون دولار"], [2, "مليار دولار أمريكي"]),
], ["500 ÷ 2000 × 100 = 25% %", "500 ÷ 2000 × 100 = 25% %", "500 ÷ 2000 × 100 = 25% %", "500 ÷ 2000 = 0.25"]);
await check("points are set against a percentage at their own size", () => [
  worked("share", [25, "نقطة أساس"], [5, "%"]), worked("share", [25, "نقطة أساس"], [1, "نقطة مئوية"]), worked("ratio", [25, "نقطة أساس"], [5, "%"]), worked("share", [1.2, "نقطة مئوية"], [10, "%"]), worked("share", [17, "نقطة أساس"], [25, "نقطة أساس"]),
], ["25 ÷ 500 × 100 = 5% %", "25 ÷ 100 × 100 = 25% %", "25 ÷ 500 = 0.05", "1.2 ÷ 10 × 100 = 12% %", "17 ÷ 25 × 100 = 68% %"]);
await check("two currencies, or a rate of an amount, are no share, and the refusal says why", () => [
  ["share", [500, "مليون ريال"], [2, "مليار دولار"]], ["share", [500, "مليون دولار أمريكي"], [2, "مليار دولار كندي"]], ["share", [5, "%"], [200, "مليار ريال"]],
].map((args) => [worked(...args), Boolean(lesson.workedRefusal(example(...args)))]), Array(3).fill(["refused", true]));
await check("an amount for each keeps the scale its result is said in", () => [
  worked("ratio", [500, "مليون دولار"], [5, "مصانع"], "مليون دولار"), worked("ratio", [2, "مليار دولار"], [10, "ملايين برميل"], "دولار للبرميل"), worked("ratio", [30, "مليار دولار"], [20, "%"], "مليار دولار"), worked("ratio", [57.5, "مليار دولار"], [22.5, "مليار دولار سنوياً"], "سنة"),
  worked("ratio", [12, "دولار لكل مليون وحدة حرارية"], [4, "دولار لكل مليون وحدة حرارية"], "مرة"),
], ["500 ÷ 5 = 100 مليون دولار", "2000 ÷ 10 = 200 دولار للبرميل", "30 ÷ 0.2 = 150 مليار دولار", "57.5 ÷ 22.5 = 2.6 سنة", "12 ÷ 4 = 3 مرة"]);
await check("a ratio with no unit given is a number where both are one thing, the first's own unit where the second only counts, and refused where neither can be told", () => [
  worked("ratio", [500, "مليون"], [2, "مليار"]), worked("ratio", [300, "ألف برميل"], [2, "مليون برميل"]), worked("ratio", [500, "مليون دولار"], [5, "مصانع"]), worked("ratio", [2, "مليار دولار"], [10, "ملايين برميل"]), worked("ratio", [120, "مليار دولار"], [40, "مليار دولار"], "مليار دولار"),
], ["500 ÷ 2000 = 0.25", "300 ÷ 2000 = 0.15", "500 ÷ 5 = 100 مليون دولار", "refused", "refused"]);
await check("…and a result said for each unit of something is divided by as many of them; points are no share of a whole", () => [
  worked("ratio", [150, "مليار جنيه"], [2, "نقطة مئوية"], "مليار جنيه للنقطة المئوية"), worked("ratio", [150, "مليار جنيه"], [2, "نقطة مئوية"], "مليار جنيه"), worked("ratio", [500, "مليون دولار"], [25, "نقطة أساس"], "مليون دولار لكل نقطة أساس"), worked("ratio", [50, "نقطة أساس"], [2, "%"], "نقطة أساس لكل 1%"),
  worked("ratio", [50, "نقطة أساس"], [10, "دولار"], "نقطة أساس لكل دولار"), worked("ratio", [500, ""], [5, "مصانع"], "مليون دولار"), worked("ratio", [12, "دولار لكل مليون وحدة حرارية"], [4, "دولار لمليون وحدة حرارية"], "مرة"), worked("ratio", [72, "سنة"], [6, "%"], "سنة"), worked("ratio", [30, "مليار دولار"], [20, "%"], "تريليون دولار"), worked("ratio", [500, ""], [2, "مليار دولار"], "مرة"),
], ["150 ÷ 2 = 75 مليار جنيه للنقطة المئوية", "150 ÷ 2 = 75 مليار جنيه", "500 ÷ 25 = 20 مليون دولار لكل نقطة أساس", "50 ÷ 2 = 25 نقطة أساس لكل 1%", "50 ÷ 10 = 5 نقطة أساس لكل دولار", "500 ÷ 5 = 100 مليون دولار", "12 ÷ 4 = 3 مرة", "72 ÷ 6 = 12 سنة", "0.03 ÷ 0.2 = 0.15 تريليون دولار", "refused"]);
await check("a ratio of one thing asked for in percent is a share, and the goods' nationality is not the money's", () => [
  worked("ratio", [40, "مليار دولار"], [100, "مليار دولار"], "%"), worked("ratio", [10, "%"], [2, "سنوات"], "%"), worked("share", [10, "مليار دولار صادرات مصرية"], [40, "مليار دولار تجارة سعودية"]), worked("share", [10, "مليار دولار كندي"], [40, "مليار دولار أمريكي"]),
], ["40 ÷ 100 × 100 = 40% %", "10 ÷ 2 = 5 %", "10 ÷ 40 × 100 = 25% %", "refused"]);
await check("an amount over its rate is the whole, said for each share or barrel too; a number over a number is no share", () => [
  worked("ratio", [1.5, "دولار للسهم"], [5, "%"], "دولار للسهم"), worked("ratio", [30, "دولار للبرميل"], [25, "%"], "دولار للبرميل"), worked("ratio", [10, "مليون برميل"], [20, "%"], "مليون برميل"), worked("ratio", [10, "مليون برميل"], [20, "%"], ""),
  worked("ratio", [5, ""], [0.2, ""], "%"), worked("ratio", [40, "مليار دولار"], [100, "مليار دولار"], "%"), worked("ratio", [2, "نقطة مئوية"], [400, "نقطة أساس"], "نقطة مئوية لكل 100 نقطة أساس"),
], ["1.5 ÷ 0.05 = 30 دولار للسهم", "30 ÷ 0.25 = 120 دولار للبرميل", "10 ÷ 0.2 = 50 مليون برميل", "refused", "5 ÷ 0.2 = 25 %", "40 ÷ 100 × 100 = 40% %", "200 ÷ 400 = 0.5 نقطة مئوية لكل 100 نقطة أساس"]);
await check("a ratio is a percentage only as a share of one thing, or as a rate over a number", () => [
  worked("ratio", [40, "مليار دولار"], [100, ""], "%"), worked("ratio", [40, "مليون برميل"], [100, "مليون طن"], "%"), worked("ratio", [40, "مليار دولار"], [100, "مليار يورو"], "%"), worked("ratio", [40, ""], [100, "مليار دولار"], "%"),
  worked("ratio", [40, "مليون برميل"], [100, "مليون برميل"], "%"), worked("ratio", [5, "%"], [5, "سنوات"], "%"),
], ["refused", "refused", "refused", "refused", "40 ÷ 100 × 100 = 40% %", "5 ÷ 5 = 1 %"]);
await check("a product is said in the scale its amount has, or refused", () => ["مليون دولار", "مليار دولار", ""].map((unit) => worked("product", [5, "مليون دولار"], [3, "مصانع"], unit)), ["5 × 3 = 15 مليون دولار", "refused", "refused"]);

// ---------------------------------------------------------------- a total too large: the same sentence twice, the unit as printed
{
  const story = { title: "شركة تعلن نتائجها", subtitle: "", lede: "بلغت إيرادات الشركة 5 مليارات دولار في الربع الأول.", body: "بلغت ديون الشركة 5 مليارات دولار في نهاية الربع.", whyItMatters: "", keyFacts: [], tags: [] };
  const [revenue, debt] = sizecheck.largeTotals(story);
  const sources = [{ n: 1, name: "A", title: "t", text: "The company sold 1000 units at 1000 dollars each.", url: "https://a.example/" }];
  const shows = (sentence) => ({ totals: [{ id: sentence.id, total: 5e9, verdict: "impossible", inputs: [{ what: "u", value: 1000, unit: "units", quote: "sold 1000 units at 1000 dollars each" }, { what: "p", value: 1000, unit: "dollars", quote: "sold 1000 units at 1000 dollars each" }] }] });
  const read = async (...answers) => { let calls = 0; const { findings } = await sizecheck.sizeCheck({ story, sources, log() {}, chatWith: async ({ validate }) => { const data = shows(answers[calls]); calls += 1; validate(data); return { data }; } }); return [calls, findings.map((f) => f.sentence)]; };
  await check("one reading's word on the debt never confirms another's on the revenue; two on one sentence do",
    async () => [await read(revenue, revenue), await read(revenue, debt, revenue), (await read(revenue, debt, debt))[1]],
    [[2, [revenue.text]], [3, [revenue.text]], [debt.text]]);
  await check("…and a total printed in two sentences is taken out of both, though the second reading named one", async () => {
    const both = { totals: [revenue, debt].flatMap((s) => shows(s).totals) };
    const answers = [both, shows(revenue), both];
    let calls = 0;
    const { findings } = await sizecheck.sizeCheck({ story, sources, log() {}, chatWith: async ({ validate }) => { const data = answers[calls]; calls += 1; validate(data); return { data }; } });
    return [calls, findings.map((f) => f.sentence).sort()];
  }, [3, [revenue.text, debt.text].sort()]);
  await check("…and three readings that never agree on a sentence find nothing", async () => {
    const third = { ...story, title: "بلغت أصول الشركة 5 مليارات دولار" };
    const list = sizecheck.largeTotals(third);
    let calls = 0;
    const { findings } = await sizecheck.sizeCheck({ story: third, sources, log() {}, chatWith: async ({ validate }) => { const data = shows(list[calls]); calls += 1; validate(data); return { data }; } });
    return [list.length, calls, findings.length];
  }, [3, 3, 0]);
  const judge = (total, sentence, ...inputs) => sizecheck.judgeTotal({ verdict: "impossible", total, inputs: inputs.map(([value, unit, quote]) => ({ value, unit, quote })) }, { text: sentence }, inputs.map((i) => i[2])).impossible;
  const units = [100e6, "units", "sold 100 million units"];
  await check("fifty dollars called a percentage never makes a true total impossible; a printed percentage is still one", () => [
    judge(5e9, "بلغت الإيرادات 5 مليارات دولار", units, [50, "%", "at 50 dollars each"]), judge(5e9, "بلغت الإيرادات 5 مليارات دولار", units, [50, "%", "at $50 each"]), judge(5e9, "بلغت الإيرادات 5 مليارات دولار", units, [50, "dollars", "at $50 each"]),
    ...["50% of its sales", "50 percent of its sales", "50 per cent of its sales", "50 في المئة من مبيعاتها", "٥٠٪ من مبيعاتها", "%50 of its sales", "50 pct of its sales"].map((quote) => judge(5e9, "بلغت الأرباح 5 مليارات دولار", [2e9, "dollars", "sales of 2 billion dollars"], [50, "%", quote])),
  ], [false, false, false, true, true, true, true, true, true, true]);
  await check("a total in rupees is not measured by inputs in dollars alone; beside its rate it is", () => [
    judge(80e9, "بلغت الإيرادات 80 مليار روبية", [1e9, "dollars", "sales of 1 billion dollars"]),
    judge(80e9, "بلغت الإيرادات 80 مليار روبية", [10e6, "dollars", "sales of 10 million dollars"], [85, "rupees", "85 rupees to the dollar"]),
  ], [false, true]);
}

// ---------------------------------------------------------------- figures in letters
{
  const stands = (n, text) => { const draft = { title: "هجمات", subtitle: "", lede: "", body: "", whyItMatters: "", keyFacts: [], tags: [], regions: [], chart: null, table: { title: "حصيلة الهجمات", columns: ["البلد", "عدد السفن"], rows: [["إيران", String(n)], ["عُمان", "2"]] } }; verify.programmaticChecks(draft, [{ title: "هجمات", text }]); return Boolean(draft.table); };
  const wrong = [[6, "sixteen ships were hit"], [6, "sixty ships"], [6, "twenty-six ships"], [4, "fourteen ships"], [4, "forty ships"], [7, "seventy ships"], [8, "eighty ships"], [9, "nineteen ships"], [3, "thirteen ships"], [5, "fifty ships"], [10, "the company tendered"], [9, "it often"], [3, "three hundred ships"],
    [6, "وقال إن الأسعار ستتراجع"], [4, "يوم الأربعاء"], [5, "يوم الخميس"], [6, "ستة عشر سفينة"], [6, "ست وعشرون سفينة"], [6, "ستون سفينة"], [6, "ستمئة سفينة"], [10, "خمس عشرة سفينة"], [10, "عشرات السفن"], [4, "أربعون سفينة"], [8, "ثمانون سفينة"], [3, "الثلاثاء"], [7, "سبعون سفينة"], [9, "تسعمائة سفينة"], [5, "خمس مئة سفينة"]];
  await check("a small count stands on its own word in the source, never on a longer one that opens with it", () => wrong.filter(([n, text]) => stands(n, text)).map(([n, text]) => `${n}: ${text}`), []);
  const right = [[3, "three ships"], [3, "ranked third"], [6, "Six ships"], [10, "ten ships"], [12, "twelve ships"], [3, "ثلاث سفن"], [3, "المرتبة الثالثة"], [6, "وست سفن"], [6, "سِتّ سفن"], [4, "بأربع ناقلات"], [5, "الخامسة عالمياً"], [8, "ثماني سفن"], [8, "ثمانية بحّارة"], [10, "عشر سفن"], [10, "عشرة بحّارة"], [11, "إحدى عشرة سفينة"], [12, "اثنتي عشرة سفينة"], [7, "للسبع سفن"], [9, "تسعاً من السفن"]];
  await check("…and it does stand on it, with its article, its attached letters and its vowel marks", () => right.filter(([n, text]) => !stands(n, text)).map(([n, text]) => `${n}: ${text}`), []);
}

// ---------------------------------------------------------------- the corrections editor, run whole
{
  const dir = mkdtempSync(path.join(tmpdir(), "khz-dec23-"));
  const put = (file, text) => { mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); writeFileSync(path.join(dir, file), text); };
  cpSync(path.join(ROOT, "src/data"), path.join(dir, "src/data"), { recursive: true });
  const story = (slug, data, body) => put(`content/articles/${slug}.md`, `---\n${YAML.stringify({ slug, section: "economy", publishedAt: new Date(Date.now() - 5 * 36e5).toISOString(), kind: "news", ...data })}---\n\n${body}\n`);
  const lede = "ارتفعت أرباح المصنع 5% في الربع الثالث.";
  const body = "أعلن المصنع نتائجه أمس.\n\nوقال إن الطلب المحلي قاد الزيادة، ولا يتوقع تباطؤاً.\n\nوتوقّع أن يستمر الطلب حتى نهاية العام.";
  const base = { title: "أرباح المصنع ترتفع في الربع الثالث", subtitle: "الطلب المحلي يقود الزيادة", lede, whyItMatters: "تقيس الأرباح طلب السوق المحلية.", keyFacts: [], sources: [{ name: "نتائج المصنع", title: "نتائج المصنع", url: "/articles/source/" }] };
  story("source", { title: "نتائج المصنع", lede }, `${lede}\n\nوقال إن الطلب المحلي قاد الزيادة.`);
  const answer = (over) => ({ correct: false, title: base.title, subtitle: base.subtitle, lede, whyItMatters: base.whyItMatters, keyFacts: [], body, note: "", ...over });
  const note = "صُحّحت نسبة نمو الأرباح.";
  const cases = {
    language: {
      minus: { lede: "ارتفعت أرباح المصنع −5% في الربع الثالث." }, dollars: { lede: "ارتفعت أرباح المصنع 5 ملايين دولار في الربع الثالث." }, points: { lede: "ارتفعت أرباح المصنع 5 نقاط مئوية في الربع الثالث." }, fell: { lede: "تراجعت أرباح المصنع 5% في الربع الثالث." }, denied: { body: body.replace("ولا يتوقع", "ويتوقع") },
      slip: { lede: "ارتفعت أرباح المصنع في الربع الثالث 5%." }, spelled: { lede: "ارتفعت أرباح المصنع 5 في المئة في الربع الثالث." },
      sign: { from: "تراجعت أرباح المصنع بنسبة -5% في الربع الثالث إلى 100 الف دولار.", lede: "تراجعت أرباح المصنع 5% في الربع الثالث إلى 100 ألف دولار." }, shrank: { from: "سجّلت أرباح المصنع نمواً سالباً بنسبة 5% في الربع الثالث.", lede: "انكمشت أرباح المصنع 5% في الربع الثالث." },
    },
    fact: { small: { lede: lede.replace("5%", "27%"), note }, twelve: { lede: lede.replace("5%", "12%"), note }, inNote: { lede: lede.replace("5%", "أكثر من 5%"), note: "صُحّحت النسبة إلى 27%." }, day: { lede: "ارتفعت أرباح المصنع 5% في الربع الثالث، بحسب نتائج 27 أكتوبر.", note } },
  };
  const answers = {};
  for (const [mode, list] of Object.entries(cases)) for (const [name, over] of Object.entries(list)) { const { from, ...said } = over; story(`${mode}-${name.toLowerCase()}`, from ? { ...base, lede: from } : base, body); answers[`REPORT-${mode}-${name}:`] = answer(said); }
  const server = http.createServer((request, response) => {
    let sent = "";
    request.on("data", (d) => (sent += d));
    request.on("end", () => {
      const text = JSON.parse(sent).messages.map((m) => m.content).join("\n");
      const key = Object.keys(answers).find((k) => text.includes(k));
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answers[key] ?? {}) }, finish_reason: "stop" }] }));
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const env = { ...process.env, KHAZENDAR_PROVIDER: "qwen", KHAZENDAR_MODEL: "stand-in", DASHSCOPE_API_KEY: "stand-in", DASHSCOPE_BASE_URL: `http://127.0.0.1:${server.address().port}`, GITHUB_STEP_SUMMARY: "", GITHUB_OUTPUT: "" };
  const outcome = {};
  try {
    // Each case in a process of its own, side by side: the editor waits between two stories.
    await Promise.all(Object.entries(cases).flatMap(([mode, list]) => Object.keys(list).map((name) => [mode, name])).map(async ([mode, name]) => {
      const slug = `${mode}-${name.toLowerCase()}`;
      put(`${slug}.json`, JSON.stringify([{ slug, issue: `REPORT-${mode}-${name}: a slip` }]));
      const child = spawn(process.execPath, [path.join(ROOT, "pipeline/correct.mjs"), `--file=${slug}.json`, ...(mode === "language" ? ["--language"] : []), `--report=${slug}-report.json`], { cwd: dir, env, windowsHide: true });
      let said = "";
      for (const out of [child.stdout, child.stderr]) out.on("data", (d) => (said += d));
      await once(child, "exit");
      try { for (const item of JSON.parse(readFileSync(path.join(dir, `${slug}-report.json`), "utf8")).items) outcome[item.slug] = item.outcome; } catch { outcome[slug] = said.slice(-400); }
    }));
  } finally {
    server.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
  const of = (mode, ...names) => names.map((name) => outcome[`${mode}-${name}`] ?? "no report");
  await check("a language fix changes no sign, unit, direction or negation", () => of("language", "minus", "dollars", "points", "fell", "denied"), Array(5).fill("refused"));
  await check("…and still mends an order of words and a spelling of the percent sign", () => of("language", "slip", "spelled"), ["corrected", "corrected"]);
  await check("…a hamza, a minus sign a word of falling already says, and «نمو سالب» for a contraction", () => of("language", "sign", "shrank"), ["corrected", "corrected"]);
  await check("a correction's small percentage, or its note's, is held to the sources as a large one is", () => of("fact", "small", "twelve", "innote"), Array(3).fill("refused"));
  await check("…and a day of the month still passes", () => of("fact", "day"), ["corrected"]);
}

// ---------------------------------------------------------------- the two guards beside it
{
  const draft = { title: "أرباح المصنع ترتفع في الربع الثالث", subtitle: "الطلب المحلي يقود الزيادة", lede: "ارتفعت أرباح المصنع 5% في الربع الثالث.", whyItMatters: "تقيس الأرباح طلب السوق المحلية.", keyFacts: [], tags: [], regions: [], body: "أعلن المصنع نتائجه أمس.\n\nوقال إن الطلب المحلي قاد الزيادة.\n\nوتوقّع أن يستمر الطلب حتى نهاية العام." };
  const desk = (lede, from = draft.lede) => copydesk.judgeRewrite({ ...draft, lede: from }, { lede }, ["lede"]).rejected.length === 0;
  await check("the copy desk gives no figure another sign, unit or direction", () => ["ارتفعت أرباح المصنع −5% في الربع الثالث.", "ارتفعت أرباح المصنع 5 نقاط مئوية في الربع الثالث.", "ارتفعت أرباح المصنع 5 ملايين دولار في الربع الثالث.", "تراجعت أرباح المصنع 5% في الربع الثالث."].map((t) => desk(t)), Array(4).fill(false));
  await check("…and rewords as before: a synonym, a fall for its minus sign, the percent sign in words, a sentence that goes both ways", () => [
    desk("صعدت أرباح المصنع 5% في الربع الثالث."), desk("سجّل المصنع نمواً بنسبة 5% في أرباح الربع الثالث."), desk("ارتفعت أرباح المصنع 5 في المئة في الربع الثالث."),
    desk("تراجعت أرباح المصنع 5% في الربع الثالث.", "بلغ التغير في أرباح المصنع −5% في الربع الثالث."), desk("تراجعت الخسائر فارتفعت أرباح المصنع 5% في الربع الثالث.", "ارتفعت أرباح المصنع 5% مع تراجع الخسائر في الربع الثالث."),
  ], Array(5).fill(true));
  // A figure the story prints with two meanings, or once with none, decides nothing.
  const twice = (body, lede, own = draft.lede) => copydesk.judgeRewrite({ ...draft, lede: own, body: `${draft.body}\n\n${body}` }, { lede }, ["lede"]).rejected.length === 0;
  await check("…nor refuses a meaning the story gives the same digits elsewhere", () => [
    twice("وزادت حصته في السوق 5 نقاط مئوية.", "زادت حصة المصنع 5 نقاط مئوية في الربع الثالث."), twice("وبلغت حصته 7 نقاط مئوية.", "زادت حصة المصنع 5 نقاط مئوية في الربع الثالث."),
    twice("وكان التغير −5% قبل عام.", "بلغ التغير في أرباح المصنع −5% في الربع الثالث."), twice("وله 5 خطوط إنتاج.", "ارتفعت أرباح المصنع 5 نقاط مئوية في الربع الثالث."), twice("وتراجعت مبيعاته 5% في الخارج.", "تراجعت أرباح المصنع 5% في الربع الثالث."),
    twice("", "بلغت أرباح المصنع 5 دولارات أسترالية للسهم.", "بلغت أرباح المصنع 5 دولارات كندية للسهم."), twice("", "بلغت أرباح المصنع 5 دولارات للسهم.", "بلغت أرباح المصنع 5 دولارات أمريكية للسهم."),
  ], [true, false, true, true, true, false, true]);
  const meaning = (before, after) => (copydesk.changedMeaning(before, after) ? "refused" : "kept");
  await check("a figure's direction is its own clause's: the rest of the sentence, and words that may mean either, decide nothing", () => [
    ["ارتفع المؤشر العام 2%، وتراجعت عوائد السندات.", "أضاف المؤشر العام 2%، مع تراجع عوائد السندات."], ["تراجع سهم الشركة 5%. وجاء ذلك بعد ارتفاع أسعار الفائدة.", "فقد سهم الشركة 5%، بعد ارتفاع أسعار الفائدة."], ["سجّل الاقتصاد نمواً سالباً بنسبة 0.5%.", "انكمش الاقتصاد 0.5%."],
    ["تراجعت وتيرة التوسع الاقتصادي إلى 2%.", "تباطأ نمو الاقتصاد إلى 2%."], ["تباطأ نمو الاقتصاد إلى 2%.", "تراجعت وتيرة التوسع الاقتصادي إلى 2%."], ["نما الاقتصاد 2%.", "تباطأ الاقتصاد إلى 2%."], ["ارتفع السهم 5%.", "فقد ارتفع السهم 5%."], ["الأرباح ترتفع\nتراجعت المبيعات 5%.", "هبطت المبيعات 5%."], ["انخفض العجز 5%.", "لم يرتفع العجز بل نقص 5%."], ["بلغ التغير −5%.", "هوى السهم 5%."],
  ].map((pair) => meaning(...pair)), Array(10).fill("kept"));
  await check("…and a rise told as a loss, or two figures that changed places, is caught", () => [
    ...["فقد السهم 5%.", "هوى السهم 5%.", "انهار السهم 5%.", "خسر السهم، بحسب البيان، 5%."].map((after) => meaning("ارتفع السهم 5%.", after)), meaning("ارتفعت المبيعات 20%، وتراجعت الأرباح 10%.", "ارتفعت المبيعات 10%، وتراجعت الأرباح 20%."), meaning("ارتفعت الإيرادات في 2025 بنسبة 5%.", "انخفضت الإيرادات في 2025 بنسبة 5%."),
  ], Array(6).fill("refused"));
  await check("…while a loss that rises, a currency's other side, prices beside inflation and a cause set between commas are no reversal", () => [
    ["ارتفعت خسائر الشركة إلى 5 مليارات دولار.", "خسرت الشركة 5 مليارات دولار."], ["خسرت الشركة 5 مليارات دولار.", "ارتفعت خسائر الشركة إلى 5 مليارات دولار."], ["انخفض الجنيه المصري إلى 48.5 جنيه للدولار.", "صعد الدولار إلى 48.5 جنيه."], ["تراجع التضخم السنوي إلى 11.7%.", "ارتفعت أسعار المستهلكين 11.7% على أساس سنوي، بوتيرة أبطأ."],
    ["ارتفعت أرباح البنك، رغم تراجع الفائدة، 5%.", "ارتفعت أرباح البنك 5% رغم تراجع الفائدة."], ["ارتفعت أرباح البنك (رغم تراجع الفائدة) 5%.", "ارتفعت أرباح البنك 5% رغم تراجع الفائدة."], ["سجل الاقتصاد نمواً سلبياً بنسبة 0.3%.", "انكمش الاقتصاد 0.3%."], ["بلغ الفائض 5 ملايين، وهبط العائد −3%.", "بلغ الفائض 5 ملايين، والعائد −3%."],
    ["بلغت التدفقات النقدية الحرة السلبية 5.4 مليار دولار.", "بلغت التدفقات النقدية الحرة سالب 5.4 مليار دولار."], ["قلّص السهم مكاسبه إلى 17%.", "أغلق السهم عند 96.75 دولاراً، أي بارتفاع 17%."], ["نقل التلفزيون أن نمو الناتج «بلغ سالب 10.8%».", "انكمش الاقتصاد 10.8%."], ["انكمش الاقتصاد 10.8%.", "نقل التلفزيون أن نمو الناتج «بلغ سالب 10.8%»."],
  ].filter((pair) => meaning(...pair) === "refused").map((pair) => pair[1]), []);
  await check("…and the same thing sent the other way is one, before the figure or after it, whatever stands between", () => [
    ["هبط خام برنت دون 80 دولاراً.", "ارتفع خام برنت فوق 80 دولاراً."], ["سجلت الشركة 20% نمواً في إيراداتها.", "سجلت الشركة 20% تراجعاً في إيراداتها."], ["ارتفعت الأسعار بأسرع وتيرة منذ عامين عند 5%.", "تراجعت الأسعار بأسرع وتيرة منذ عامين عند 5%."], ["ارتفع برنت 3%.", "فقد برنت 3%."], ["ارتفع السهم 3%.", "تهاوى السهم 3%."], ["ارتفع السهم 3%.", "انزلق السهم 3%."],
    ["ارتفع العجز 5%.", "تراجع العجز 5%."], ["ارتفع سهم الشركة 5%.", "تراجع السهم 5%."], ["قفزت أسعار الذهب 2%.", "هبط الذهب 2%."], ["ارتفع الإنتاج 5 ملايين برميل.", "تراجع الإنتاج 5 ملايين برميل."], ["بلغ التغير −5%، ثم −5% بعد شهر.", "بلغ التغير 5%."], ["بلغ التغير في الأرباح 5%.", "بلغ التغير في الأرباح −5%."],
  ].filter((pair) => meaning(...pair) === "kept").map((pair) => pair[1]), []);
  await check("…two figures that changed places are caught, and told in another order they are not", () => [
    ["ارتفعت المبيعات 20% وتراجعت الأرباح 10% وهبطت الديون 5%.", "ارتفعت المبيعات 10% وتراجعت الأرباح 20% وهبطت الديون 5%."], ["ارتفع التضخم إلى 5%.", "تراجع التضخم 5%."],
    ["ارتفعت المبيعات 20% وتراجعت الأرباح 10%.", "تراجعت الأرباح 10% وارتفعت المبيعات 20%."], ["ارتفعت خسائر الشركة 5%، وهبط سهم المصرف 10%.", "تراجعت نتائج الشركة 5%، وهبط سهم المصرف 10%."],
    ["ارتفعت الصادرات 20% وتراجعت الواردات 10%، ثم ارتفعت الصادرات 10% في مايو.", "ارتفعت الصادرات 10% في مايو بعد 20%، وتراجعت الواردات 10%."],
  ].map((pair) => meaning(...pair)), ["refused", "refused", "kept", "kept", "kept"]);
  await check("what a figure's own clause says: its way, what moves, whether it is a level, its minus", () => [
    "خسرت الشركة 5 مليارات دولار.", "ارتفعت خسائر الشركة إلى 5 مليارات دولار.", "هبط سعر خام برنت 3%.", "ارتفعت أرباح البنك، رغم تراجع الفائدة، 5%.", "سجلت 20% نمواً في الإيرادات.", "تغير المؤشر 5%-.", "بلغ العائد سالب 5%.", "لم ترتفع الأسعار 5%.", "بلغ الفائض 5 ملايين دولار.",
  ].map((t) => util.writtenFigures(t).map((f) => [f.value, f.way, f.of.join("+"), f.level ? "level" : "", f.minus ? "minus" : ""].join(" ").replace(/\s+/g, " ").trim()).join("; ")), [
    "5 -1 شركة", "5 1 خسائر level", "3 -1 سعر+خام", "5 1 ارباح", "20 1 ايرادات", "5 -1 minus", "5 -1 minus", "5 0", "5 0",
  ]);
  await check("one figure said two ways is one figure, and a rise is never a fall", () => [
    ["100 الف", "100 ألف"], ["5$", "5 دولارات"], ["3-5%", "من 3 إلى 5%"], ["3-5 ملايين دولار", "من 3 إلى 5 ملايين دولار"], ["تراجع بنسبة -0.1%", "تراجع 0.1%"], ["3 مِليارات", "3 مليارات"], ["انحدر 5%", "تراجع 5%"],
    ["ارتفع 5%", "تراجع 5%"], ["بلغ التغير -5%", "ارتفع 5%"], ["5 مليارات", "5 ملايين"], ["2025-2026", "من 2025 إلى 2026"],
  ].map(([a, b]) => { const [x, y] = [a, b].map(util.writtenFigures); return x.length === y.length && x.every((f, i) => util.sameFigure(f, y[i])); }), [true, true, true, true, true, true, true, false, false, false, true]);
  await check("a rise is turned into a fall only when one word goes and the other comes", () => [
    ["ارتفعت الأرباح وتراجعت الخسائر", "زادت الأرباح وتراجعت الخسائر"], ["ارتفعت الأرباح بعد زيادة الطلب", "ارتفعت الأرباح مع الطلب"], ["ارتفعت الأرباح", "تراجعت الأرباح"], ["هبطت الأسهم", "صعدت الأسهم"], ["إرتفعت الأرباح", "ارتفعت الأرباح"], ["عرضت الشركة نماذج لنزلاء الفنادق منكم", "عرضت الشركة سيارات لضيوف الفنادق"],
  ].map((pair) => util.movesTurned(...pair)), [false, false, true, true, false, false]);
  await check("a figure the story already had is never new, and one that comes back in another unit is held to the sources", () => [
    util.ungroundedAdditions("ارتفعت الأرباح 5%.", "صعدت الأرباح 5 في المئة.", ["Nothing here."]), util.ungroundedAdditions("ارتفعت الأرباح 5%.", "بلغت الأرباح 5 ملايين دولار.", ["Profit was 7 million dollars."]), util.ungroundedAdditions("بلغت الأرباح 5 ملايين دولار.", "بلغت الأرباح 5 ملايين دولار من 5 مصانع.", ["Nothing here."]),
  ], [[], ["5"], []]);
  await check("an amount of three to ten millions is a figure, not a day of the month", () => ["بلغت الأرباح 5 ملايين دولار.", "بلغ السهم 8 دنانير.", "بلغ الإنفاق 12 تريليون دولار.", "افتتحت الشركة 5 مصانع في 8 ديسمبر."].map((t) => util.ungroundedNumbers(t, ["Nothing but 77 here."])), [["5"], ["8"], ["12"], []]);
  await check("…and stands on a source that says it in letters, of the same unit", () => [
    ["6 ملايين برميل", "Output fell by six million barrels."], ["5 مليارات دولار", "بين خمسة وستة مليارات دولار"], ["2 مليار دولار", "بلغت ملياري دولار"], ["3%", "down more than three percent"], ["7 دولارات", "at seven dollars a share"],
    ["6 ملايين برميل", "It took six weeks."], ["6 مليارات دولار", "It cost six million dollars."], ["6%", "It cost six million dollars."], ["6 ملايين و6 مليارات", "six million of them"],
  ].map(([t, source]) => util.ungroundedNumbers(t, [source]).length === 0), [true, true, true, true, true, false, false, false, false]);
  await check("…never on a longer count, another unit or a word that opens like it", () => [
    ["ارتفع الدين 1%", "Debt as a percentage of GDP rose"], ["زاد 5%", "rose twenty-five per cent"], ["زاد 4%", "أربعة وعشرين في المئة"], ["زاد 3%", "مئة وثلاثة في المئة"], ["خطة بقيمة 5 مليارات دولار", "Five billionaires backed the plan"], ["بلغ 5 دولارات", "five riyals"],
    ["زاد 5%", "five percentage points"], ["زاد 5 نقاط أساس", "خمس نقاط في بيانه"], ["بلغ 4 ملايين", "twenty-four million"], ["بلغ 1 مليون", "half a million"], ["بلغ 1 مليار", "half-a-billion"], ["%7 زيادة", "x"],
    ["ارتفع السهم 2 دولار", "بلغ السهم 75.40 دولاراً"], ["2 مليون طن", "30 مليوناً"], ["2 مليون طن", "ثلاثين مليونا"], ["10 مليارات دولار", "ثلاثة عشر مليار دولار"], ["5 ملايين", "yirmi beş milyon"], ["5 ملايين", "vingt-cinq millions"], ["5 ملايين", "treinta y cinco millones"], ["5 ملايين", "trinta e cinco milhões"], ["5 آلاف", "cinco mil millones"], ["10 ملايين", "weighed on millions of users"],
    ["25 نقطة أساس", "three-quarters of a percentage point"], ["50 نقطة أساس", "one and a half percentage points"], ["50 سنتاً للسهم", "0.5 percentage points"], ["25 نقطة أساس", "fell 10.25% on the year"], ["25 مليون سنت", "$0.25 per share"], ["13 مليار دولار", "a billion dollars"],
  ].filter(([t, source]) => !util.ungroundedNumbers(t, [source]).length).map(([t]) => t), []);
  await check("…and on its cents, its fraction of a point, and the other languages of the feeds", () => [
    ["25 سنتاً للسهم", "$0.25 per share"], ["25 قرشاً", "0.25 جنيه"], ["7 سنتات", "seven cents"], ["7 سنتات", "سبعة سنتات"], ["5 روبيات", "five rupees"], ["5 قروش", "خمسة قروش"], ["12 ليرة", "اثنتي عشرة ليرة"], ["5 مليارات", "بين أربعة وخمسة مليارات"], ["2 مليون طن", "مليوني طن"],
    ["5 ملايين برميل", "beş milyon varil"], ["5 ملايين برميل", "cinco millones de barriles"], ["5 ملايين برميل", "cinq millions de barils"], ["25 نقطة أساس", "cut by a quarter of a percentage point"], ["25 نقطة أساس", "ربع نقطة مئوية"], ["25 نقطة أساس", "0.25 percentage points"], ["50 نقطة أساس", "a half-point cut"], ["0.5 نقطة مئوية", "50 basis points"],
    ["25 نقطة أساس", "خفض الفائدة 0.25%"], ["25 نقطة أساس", "by a quarter of one percent to 2.75%"], ["75 نقطة أساس", "three-quarters of a percentage point"], ["100 نقطة أساس", "raised by a full percentage point"], ["100 نقطة أساس", "نقطة مئوية واحدة"], ["50 سنتاً", "$0.50 a share"], ["10 ملايين", "on milyon ton"], ["5 مليارات", "cinco mil millones"], ["2 مليون", "deux millions"], ["2 مليون", "مليونا برميل"], ["12 مليون", "اثني عشر مليون"], ["6 ملايين", "шесть миллионов"],
  ].filter(([t, source]) => util.ungroundedNumbers(t, [source, "Nothing but 77 here."]).length).map(([t, source]) => `${t} | ${source}`), []);
  await check("an example goes on from a new whole amount of its own money, and no report beside it does", () => {
    const body = (line) => `ولنفترض أن سلعة تكلف 100 ليرة، منها 30 ليرة أجور.\n\nويوازن البائع بين خسارتين.\n\n${line}`;
    const missing = (line) => verify.programmaticChecks({ title: "سؤال", subtitle: "", lede: "", body: body(line), whyItMatters: "", keyFacts: [], tags: [], regions: [] }, [{ title: "x", text: "Nothing but 77 here." }], { explainer: true, minWords: 0 }).issues.some((i) => i.startsWith("أرقام لا تظهر"));
    return ["فإذا رفع السعر 6 ليرات، دفع المشتري الزيادة.", "فإذا رفع السعر 600 ليرة، دفع المشتري الزيادة.", "فإذا رفع السعر 6 دولارات، دفع المشتري الزيادة.", "ورفعت الشركة السعر أمس 6 ليرات.", "فإذا بلغ سعر الدولار 48 ليرة، زادت الكلفة.", "فإذا ارتفع سعر الدولار إلى 48 ليرة، زادت الكلفة.", "فإذا رفع السعر 60 ليرة، دفع المشتري الزيادة."].map(missing);
  }, [false, true, true, true, true, true, false]);
  await check("a small count stands when one source of several gives it in letters", () => verify.ungroundedCells(["6", "4"], ["No count here.", "Six ships were hit.", "أصيبت سفن."]), ["4"]);
  const repaired = async (lede) => { const r = await precheck.repair({ draft, refusal: "", found: [{ class: "figure", sentence: draft.lede, field: "lede", source: 1, quote: "profit rose 6%", why: "" }], sources: [{ n: 1, name: "A", title: "Results", text: "The plant's profit rose 6% in the third quarter." }], chatWith: async ({ validate }) => { const data = { title: draft.title, subtitle: draft.subtitle, lede, whyItMatters: draft.whyItMatters, keyFacts: [], body: draft.body }; validate?.(data); return { data }; }, log() {} }); return r?.draft ? "repaired" : "refused"; };
  await check("the repair before publication takes the source's figure and no other, however small", async () => [await repaired("ارتفعت أرباح المصنع 6% في الربع الثالث."), await repaired("ارتفعت أرباح المصنع 27% في الربع الثالث."), await repaired("ارتفعت أرباح المصنع 12% في الربع الثالث.")], ["repaired", "refused", "refused"]);
}

// ================================================================ made up here, from a fixed seed
let seed = 20261223;
const random = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const pick = (list) => list[Math.floor(random() * list.length)];
const amount = () => pick([() => 1 + Math.floor(random() * 999), () => Math.round(random() * 9990 + 10) / 10, () => Math.round(random() * 9900 + 100) / 100])();
const faults = (count, make) => { const bad = []; for (let i = 0; i < count && bad.length < 5; i += 1) { const fault = make(); if (fault) bad.push(fault); } return bad; };
/** Whether a printed result says `truth`, to the decimals it prints. */
const says = (value, truth) => Math.abs(value - truth) <= 0.5 * 10 ** -(String(value).split(".")[1]?.length ?? 0) + 1e-9;
const SCALES = [["", 1], ["ألف ", 1e3], ["مليون ", 1e6], ["مليار ", 1e9]];
const RATES = [["%", 1], ["نقطة مئوية", 1], ["نقطة أساس", 0.01]];
/** The printed working, worked out as a reader with a calculator would. */
const recomputed = (w) => { const n = workingOf(w).replace(/,/g, "").match(/^([\d.]+) ÷ ([\d.]+)( × 100)? = ([\d.]+)/); return n ? (Number(n[1]) / Number(n[2])) * (n[3] ? 100 : 1) : NaN; };

await check("3,000 made-up prices, costs and rates for each unit of something, in every scale of the three units", () => faults(3000, () => {
  const [[sa, fa], [sb, fb], [sr, fr]] = [pick(SCALES), pick(SCALES), pick(SCALES)];
  const [a, b] = [amount(), amount()];
  const [unitA, unitB, one, size] = pick([
    [`${sa}دولار`, `${sb}برميل`, pick(["للبرميل", "لكل برميل"]), fb], [`${sa}دولار`, `${sb}وحدة`, "لكل مليون وحدة", fb / 1e6],
    [`${sa}دولار`, "%", "لكل 1%", 1], [`${sa}دولار`, "نقطة أساس", "لكل نقطة أساس", 1], [`${sa}دولار`, "نقطة أساس", "لكل نقطة مئوية", 0.01], [`${sa}دولار`, "نقطة مئوية", "للنقطة المئوية", 1], [`${sa}دولار`, "سنة", "لكل سنة", 1],
  ]);
  const truth = (a * fa) / (b * size) / fr;
  if (truth > 5000 || truth < 0.01) return null;
  const made = example("ratio", [a, unitA], [b, unitB], `${sr}دولار ${one}`);
  const w = lesson.normalizeWorked(made);
  if (!w) return `${a} ${unitA} / ${b} ${unitB} → ${made.result.unit}: refused (${lesson.workedRefusal(made)})`;
  return says(w.result.value, truth) && Math.abs(recomputed(w) - truth) < 1e-6 * truth ? null : `${a} ${unitA} / ${b} ${unitB} → ${made.result.unit}: ${workingOf(w)}, and it is ${truth}`;
}), []);

await check("3,000 shares and ratios of made-up amounts: the result is the true one and its working comes to it", () => faults(3000, () => {
  const rates = random() < 0.3;
  const thing = pick(["دولار", "ريال", "برميل", "طن"]);
  const named = () => (rates ? pick(RATES) : (([scale, factor]) => [`${scale}${thing}${thing === "دولار" && random() < 0.4 ? " أمريكي" : ""}`, factor])(pick(SCALES)));
  const [[unitA, fa], [unitB, fb]] = [named(), named()];
  const [a, b, op] = [amount(), amount(), pick(["share", "ratio"])];
  const truth = ((a * fa) / (b * fb)) * (op === "share" ? 100 : 1);
  if (truth > 5000 || truth < 0.01) return null;
  const w = lesson.normalizeWorked(example(op, [a, unitA], [b, unitB]));
  if (!w) return `${op} ${a} ${unitA} / ${b} ${unitB}: refused (${lesson.workedRefusal(example(op, [a, unitA], [b, unitB]))})`;
  return says(w.result.value, truth) && says(w.result.value, recomputed(w)) ? null : `${op} ${a} ${unitA} / ${b} ${unitB}: ${workingOf(w)}, truly ${truth}`;
}), []);

const SAYS = { "%": ["%", " في المئة", " في المائة", "٪", " %"], points: [" نقطة مئوية", " نقاط مئوية"], basis: [" نقطة أساس", " نقاط أساس"], "دولار": [" دولار", " دولاراً", " دولار أمريكي"], "ريال": [" ريال", " ريالاً"] };
const SCALED = { 1: [""], 1e3: [" ألف", " آلاف"], 1e6: [" مليون", " ملايين"], 1e9: [" مليار", " مليارات"] };
const meaning = () => { const kind = pick(Object.keys(SAYS)); return { kind, value: amount(), scale: ["دولار", "ريال"].includes(kind) ? pick([1, 1e3, 1e6, 1e9]) : 1, minus: kind === "%" && random() < 0.4 }; };
const written = (m) => `${m.minus ? pick(["-", "−"]) : ""}${m.value}${pick(SCALED[m.scale])}${pick(SAYS[m.kind])}`;
const name = (text) => util.writtenFigures(`بلغ التغير ${text} في الربع الثالث.`).map(util.figureName).join(" | ");
await check("3,000 made-up figures: one meaning is one figure however it is written, and another meaning is another", () => faults(3000, () => {
  const m = meaning();
  const [one, two] = [written(m), written(m)];
  if (name(one) !== name(two)) return `«${one}» and «${two}» are read as two`;
  const other = pick([{ ...m, value: Math.round(m.value * 100 + 7) / 100 }, { ...m, kind: pick(Object.keys(SAYS).filter((k) => k !== m.kind)) }, ...(m.kind === "%" ? [{ ...m, minus: !m.minus }] : []), ...(["دولار", "ريال"].includes(m.kind) ? [{ ...m, scale: m.scale === 1 ? 1e6 : 1 }] : [])]);
  const changed = written(other);
  return name(one) === name(changed) ? `«${one}» and «${changed}» are read as one` : null;
}), []);

await check("every percentage from 1 to 60 that no source gives is refused as a new figure, and passes when one does", () => {
  const bad = [];
  for (let n = 1; n <= 60; n += 1) for (const sign of SAYS["%"]) {
    if (n === 5) continue;
    const [before, after] = ["ارتفعت الأرباح 5%.", `ارتفعت الأرباح ${n}${sign}.`];
    if (!util.ungroundedAdditions(before, after, ["Profit rose 5% on the year."]).length) bad.push(`${n}${sign} passed`);
    if (util.ungroundedAdditions(before, after, [`Profit rose ${n}% on the year.`]).length) bad.push(`${n}${sign} refused though given`);
  }
  return bad.slice(0, 5);
}, []);

console.log(failed ? `\n${failed} of the checks for the review of 23 December failed.` : "\nThe review of 23 December: every check passed.");
process.exit(failed ? 1 : 0);
