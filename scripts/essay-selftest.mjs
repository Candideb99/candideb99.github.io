#!/usr/bin/env node
/**
 * «الفكر الاقتصادي» as an essay, 2026-12-24 (the owner, on the Coase piece, scored 9: "poorly written with bad arabic (feels
 * machine written and not by an knowledgable author that can master his words and capture the reader)"). What each hand is
 * sent is read from a stand-in for the model; no paid call and no network. In the gate.
 */
import { createServer } from "node:http";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { asksForWorked } from "../pipeline/lib/lesson.mjs";
import { choppedEssay, styleIssues } from "../pipeline/lib/style.mjs";
import { normalizeCritique, programmaticChecks } from "../pipeline/lib/verify.mjs";

let failed = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : ` (expected ${JSON.stringify(want)})`}`);
}

// ------------------------------------------------------------------ prose chopped into statements
// Sentences of a given length, and conditions, made up: the archive is the calibration, this is the rule.
const WORDS = ["المزرعة", "تبيع", "الحليب", "الذي", "تجمعه", "كل", "صباح", "من", "قطيعها", "الكبير", "إلى", "مصنع", "بعيد", "في", "الشمال"];
const sentence = (n, from = 0) => `${Array.from({ length: n }, (_, i) => WORDS[(i + from) % WORDS.length]).join(" ")}.`;
const text = (...sizes) => sizes.map((n, i) => sentence(n, i)).join(" ");
const named = (body) => choppedEssay(body).map((w) => (/مقطّع/.test(w) ? "chopped" : /بشرط/.test(w) ? "conditions" : w));
{
  const carried = text(28, 9, 31, 26, 14, 30, 8, 27, 33, 12, 25, 29, 10, 26);
  const chopped = text(12, 14, 9, 16, 15, 11, 18, 13, 10, 26, 14, 12, 17, 9);
  check("sentences that carry a thought pass, a row of statements is named", [named(carried), named(chopped)], [[], ["chopped"]]);
  const condition = (n) => `وإذا ${sentence(n)}`;
  check("four sentences in fourteen opening on a condition are named, one is not", [named(`${carried} ${condition(26)}`), named(`${carried} ${[26, 27, 28, 29].map(condition).join(" ")}`)], [[], ["conditions"]]);
  check("a text too short to have a rhythm is not judged", named(text(9, 10, 8, 12, 9)), []);
  const draft = (over) => ({ title: "لماذا تبيع المزرعة الحليب كما رأى كوس؟", subtitle: "", lede: "سأل كوس مديري المصانع.", body: chopped, whyItMatters: "", keyFacts: [], ...over });
  const prose = (d, kind) => styleIssues(d, { kind }).warnings.filter((w) => w.startsWith("النثر:")).length;
  check("it is read for the essay alone: an explainer and an analysis go as before", [prose(draft({ lessonPlan: { idea: "x" } }), "explainer"), prose(draft({ lessonPlan: { insight: "x" } }), "explainer"), prose(draft({}), "analysis")], [1, 0, 0]);
  // An essay may open where its author's question came to him, with no date of this week in the lede.
  const noNews = (d) => styleIssues(d, { kind: "explainer" }).issues.some((i) => i.includes("لا تذكر الخبر"));
  check("an essay may open on the moment of its idea; an explainer still opens on the news", [noNews(draft({ lessonPlan: { idea: "x" } })), noNews(draft({}))], [false, true]);
  // The piece he sent, while the archive holds it.
  const dir = new URL("../content/articles/", import.meta.url);
  const file = existsSync(dir) && readdirSync(dir).find((f) => f.startsWith("coase-why-firms-make-or-buy"));
  if (file) check("the piece the owner sent is named", named(readFileSync(new URL(file, dir), "utf8").replace(/\r/g, "").split(/^---$/m).slice(2).join("---")).includes("chopped"), true);
}

// ------------------------------------------------------------------ the critic as a reader
{
  const said = { score: 9, verdict: "publish", issues: [], summary: "خلاصة" };
  const stops = { holds: false, stops_at: "وجوابه أن", why: "تعريفات متتابعة.", repair: "ما رآه في المصنع." };
  const judged = (reader, over = {}) => { const r = normalizeCritique({ ...said, ...over, reader }, { idea: true }); return [r.verdict, r.score, r.issues.length]; };
  check("an essay its reader would put down goes back at six, never lost for it", [judged(stops), judged(stops, { score: 4, verdict: "revise" }), judged(stops, { score: 3, verdict: "reject" })], [["revise", 6, 1], ["revise", 4, 1], ["reject", 3, 1]]);
  check("one that holds him keeps its score, and advice beside it holds nothing up", [judged({ holds: true, stops_at: "", why: "الزيارة.", repair: "" }), judged({ holds: true, why: "الزيارة.", repair: "تُقدَّم الزيارة على التعريف." })], [["publish", 9, 0], ["publish", 9, 1]]);
  check("the finding says where he stops and what should stand there", /لا يشدّ القارئ: يتوقف عند «وجوابه أن»؛ تعريفات متتابعة\. ما رآه في المصنع\./.test(normalizeCritique({ ...said, reader: stops }, { idea: true }).issues[0]), true);
  check("no other kind is judged so", normalizeCritique({ ...said, reader: stops }, {}).score, 9);
}

// ------------------------------------------------------------------ the question and the name in the headline
{
  const { essayHeadline } = await import("../pipeline/lib/write.mjs");
  const record = { economists: [{ ar: "رونالد كوس", en: "Ronald Coase" }] };
  const written = "لماذا تنتج الشركات بعض ما تحتاج إليه بنفسها وتشتري بعضه من غيرها كما فسّر كوس؟";
  const better = "لماذا تنتج الشركة بعض ما تحتاج إليه وتشتري بعضه كما فسّر كوس؟";
  check("the desk may polish the headline, never drop the economist or ask another question", ["لماذا تنتج الشركة بعض ما تحتاج إليه وتشتري بعضه من غيرها؟", "كيف فسّر رونالد كوس أن تنتج الشركات بعض ما تحتاج إليه وتشتري بعضه؟", better].map((desked) => essayHeadline(written, desked, record) === desked), [false, false, true]);
}

// ------------------------------------------------------------------ a sum that shows nothing
check("asking for a useless sum to go is not asking for a sum", [asksForWorked(["حساب لا يفيد: المثال المحسوب بأرقام مخترعة"]), asksForWorked(["المثال المحسوب ناقص"])], [false, true]);

// ------------------------------------------------------------------ the plan's figures
{
  const plan = { idea: "للسوق كلفة", way_in: { from: "moment", told: "زار 30 مصنعاً" }, case: "عقد لمدة 45 شهراً", path: [{ question: "س" }], objection: { who: "ف", says: "ق", in_the_story: "شرط قيمته 64 مليوناً" } };
  const draft = { title: "لماذا تشتري الشركة كما رأى كوس؟", subtitle: "د", lede: "زار كوس 30 مصنعاً.", body: "مدة العقد 45 شهراً. وفيه شرط قيمته 64 مليوناً. وبلغت الأرباح 78 مليوناً.", keyFacts: [], whyItMatters: "", tags: ["كوس"], regions: [], lessonPlan: plan };
  const off = programmaticChecks(draft, [{ sourceNameEn: "x", title: "t", lang: "ar", text: "30 مصنعاً، 45 شهراً، 64 مليوناً، 78 مليوناً" }], { explainer: true, minWords: 0 }).warnings.filter((w) => w.startsWith("خارج الخطة")).join(" ");
  check("a figure of the way in, the case or the objection is on the plan, one of none is off it", ["30", "45", "64", "78"].map((n) => off.includes(n)), [false, false, false, true]);
}

// ------------------------------------------------------------------ what each hand is sent
{
  const seen = [];
  const replies = [];
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d)).on("end", () => {
      const messages = JSON.parse(body).messages;
      seen.push({ system: messages.find((m) => m.role === "system")?.content ?? "", user: messages.filter((m) => m.role !== "system").map((m) => m.content).join("\n") });
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(replies.shift()) }, finish_reason: "stop" }], usage: {} }));
    });
  });
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  const kept = Object.fromEntries(["KHAZENDAR_PROVIDER", "DASHSCOPE_API_KEY", "DASHSCOPE_BASE_URL"].map((k) => [k, process.env[k]]));
  Object.assign(process.env, { KHAZENDAR_PROVIDER: "qwen", DASHSCOPE_API_KEY: "test", DASHSCOPE_BASE_URL: `http://127.0.0.1:${server.address().port}/v1` });
  const log = () => {};
  const idea = { economists: [{ ar: "رونالد كوس", en: "Ronald Coase" }], year: 1937, work: "The Nature of the Firm", idea: "Using the market costs something.", school: "institutional" };
  const references = [{ sourceName: "ر", sourceNameEn: "Reference", lang: "en", title: "Coase", url: "https://example.org/", kind: "reference", text: "He visited Ford." }];
  const related = [{ title: "شركة تشتري قطيعاً", slug: "a", lede: "اشترت الشركة القطيع الأحد.", body: "تفاصيل.", publishedAt: "2026-12-20T00:00:00Z", keyFacts: [] }];
  const plan = { headline: "لماذا تشتري الشركة كما رأى كوس؟", idea: "للسوق كلفة", way_in: { from: "moment", told: "زار فورد", question: "لماذا؟" }, case: "القطيع", path: [{ bridge: "", question: "أ" }, { bridge: "", question: "ب" }], objection: { who: "ناقد", says: "قول", in_the_story: "في العقد" }, calculation: null, figure: null, left_out: [], ending: "ختام", checks: [] };
  const worked = { title: "كلفة الشراء", op: "difference", formula: "الثمن ناقص الكلفة", terms: [{ label: "الثمن", value: 10, unit: "ريال" }, { label: "الكلفة", value: 7, unit: "ريال" }], result_label: "الفارق", unit: "ريال", hypothetical: true };
  const answer = { title: plan.headline, subtitle: "رأى رونالد كوس عام 1937 أن لاستخدام السوق كلفة.", slug: "coase-firm-market-cost", lede: "زار رونالد كوس مصانع فورد. ثم سأل.", body: `${text(28, 9, 31, 26, 14, 30, 8, 27, 33, 12, 25, 29, 10, 26)}\n\n${text(28, 9, 31, 26, 14, 30, 8, 27, 33, 12, 25, 29, 10, 26)}`, key_facts: [], why_it_matters: "", tags: ["رونالد كوس", "الشركات", "الألبان"], regions: ["الخليج"], image_queries: ["Ronald Coase"], worked: null, diagram: null };
  const got = {};
  try {
    const { writeIdea, reviseArticle, WRITER_SYSTEM, ESSAY_SYSTEM } = await import("../pipeline/lib/write.mjs");
    const { copyEdit } = await import("../pipeline/lib/copydesk.mjs");
    const { critique } = await import("../pipeline/lib/verify.mjs");
    got.system = typeof ESSAY_SYSTEM === "string" && ESSAY_SYSTEM !== WRITER_SYSTEM && ESSAY_SYSTEM.length < 6000;
    const topic = { question_ar: plan.headline, answer_ar: "", link_ar: "" };
    const write = async (...answers) => { seen.length = replies.length = 0; replies.push(...answers); return writeIdea({ idea, topic, references, relatedArticles: related, log }); };

    // A row of critics is sent back in the plan's own call; one with no way in too.
    const { draft } = await write({ ...plan, objection: [plan.objection, plan.objection] }, plan, answer);
    got.plan = [seen.length, seen.every((s) => s.system === ESSAY_SYSTEM), /one "objection"/.test(seen[1].user)];
    const brief = seen.at(-1).user;
    got.brief = [/"worked": null, "diagram": null/.test(brief), brief.includes("weighted_part")];
    await write({ ...plan, calculation: "الثمن ناقص الكلفة" }, answer);
    got.withSum = seen.at(-1).user.includes("weighted_part");

    // A plan refused three times leaves the piece an essay all the same, with no plan to hold its figures to.
    const chatWith = async ({ role, validate }) => { if (role === "planner") throw new Error("refused"); validate(answer); return { data: answer, model: "stand-in" }; };
    const unplanned = (await writeIdea({ idea, topic, references, relatedArticles: related, log, chatWith })).draft;
    got.unplanned = [Boolean(unplanned.lessonPlan?.idea), programmaticChecks({ ...unplanned, body: `${unplanned.body}\n\nوبلغت الأرباح 78 مليوناً.` }, [{ sourceNameEn: "x", title: "t", lang: "ar", text: "78 مليوناً" }], { explainer: true, minWords: 0 }).warnings.some((w) => w.startsWith("خارج الخطة"))];

    const essay = { ...draft, worked, lessonPlan: plan };
    const lesson = { ...draft, worked, lessonPlan: { insight: "x", path: [] } };
    const revise = async (d, issues) => { seen.length = replies.length = 0; replies.push(answer, answer); const r = await reviseArticle({ draft: d, sources: references, issues, log, kind: "explainer" }); return [seen[0].system === ESSAY_SYSTEM, /within 600-850 words/.test(seen[0].user), /400-600 words/.test(seen[0].user), Boolean(r.draft.worked)]; };
    got.dropped = await revise(essay, ["حساب لا يفيد: أرقام مخترعة"]);
    got.keptSum = await revise(essay, ["جملة طويلة"]);
    got.lesson = await revise(lesson, ["حساب لا يفيد: أرقام مخترعة"]);

    const fields = { title: draft.title, subtitle: draft.subtitle, lede: draft.lede, body: draft.body, changes: [] };
    const desk = async (d) => { seen.length = replies.length = 0; replies.push(fields); await copyEdit({ draft: d, includeBody: true, kind: "explainer", log }); return [/THIS PIECE IS AN ESSAY/.test(seen[0].user), /THIS PIECE IS AN EXPLAINER/.test(seen[0].user), /النثر:/.test(seen[0].user)]; };
    const rows = text(12, 14, 9, 16, 15, 11, 18, 13, 10, 26, 14, 12, 17, 9);
    got.desk = [await desk({ ...essay, body: rows }), await desk({ ...lesson, body: rows })];

    // A critic who does not answer as the reader is asked again; one who stops says where.
    const review = { score: 9, verdict: "publish", issues: [], summary: "خلاصة" };
    seen.length = replies.length = 0;
    replies.push({ ...review, reader: { holds: false } }, { ...review, reader: { holds: false, stops_at: "زار", why: "سبب.", repair: "اتجاه." } });
    const judged = await critique({ draft: essay, sources: references, explainer: true, idea: true, log });
    got.critic = [seen.length, judged.verdict, judged.score, /«بلا جدل:»/.test(seen[0].user), /«قائمة معترضين:»/.test(seen[0].user)];
    seen.length = replies.length = 0;
    replies.push(review);
    await critique({ draft: lesson, sources: references, explainer: true, log });
    got.explainer = [seen.length, seen[0].user.includes('"reader"')];
  } catch (error) {
    got.error = String(error.stack ?? error).slice(0, 400);
  } finally {
    server.closeAllConnections();
    server.close();
    for (const [k, v] of Object.entries(kept)) v === undefined ? delete process.env[k] : (process.env[k] = v);
  }
  check("no hand failed", got.error ?? "", "");
  check("the essay has a writer of its own, on a short brief", got.system, true);
  check("a plan with a row of critics is asked again, and planner and writer share the essayist's prompt", got.plan, [3, true, true]);
  check("a plan with no sum and no graph offers the writer neither; one with a sum does", [...got.brief ?? [], got.withSum], [true, false, true]);
  check("with no plan it is an essay still, and no figure is off a plan it never had", got.unplanned, [true, false]);
  check("the reviser writes as the essayist, at the essay's length, and a useless sum it drops stays dropped", got.dropped, [true, true, false, false]);
  check("a sum nobody asked to drop is put back, and an explainer is revised as before", [got.keptSum, got.lesson], [[true, true, false, true], [false, false, true, true]]);
  check("the desk reads an essay as one and is told where it is chopped; an explainer as before", got.desk, [[true, false, true], [false, true, false]]);
  check("the critic answers as the reader or is asked again", got.critic, [2, "revise", 6, true, true]);
  check("an explainer's critic is asked nothing new", got.explainer, [1, false]);
}

// The run hands the finding to the revision and the mend (run.mjs starts a round when loaded, so its line is read).
check("the finding on the prose reaches the essay's revision and its mend", /startsWith\("خارج الخطة"\) \|\| w\.startsWith\(PROSE\)/.test(readFileSync(new URL("../pipeline/run.mjs", import.meta.url), "utf8")), true);

if (failed) {
  console.log(`\n${failed} case(s) failed: an essay is not written, desked or judged as one.`);
  process.exit(1);
}
console.log("\nThe essay's rules behave as specified on their known cases.");
