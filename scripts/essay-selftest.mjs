#!/usr/bin/env node
/**
 * «الفكر الاقتصادي» as an essay, 2026-12-24 (the owner, on the Coase piece, scored 9: "poorly written with bad arabic (feels
 * machine written and not by an knowledgable author that can master his words and capture the reader)"). What each hand is
 * sent is read from a stand-in for the model; no paid call and no network. In the gate.
 *
 * The explainers and the analyses joined it on 2026-12-25 («Fix them too»): writers of their own, the same reading of their
 * prose, and a critic who answers first as their reader. A paper reading, the week's review and the news go as before.
 */
import { createServer } from "node:http";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { asksForWorked } from "../pipeline/lib/lesson.mjs";
import { choppedProse, styleIssues } from "../pipeline/lib/style.mjs";
import { derivedFigures, normalizeCritique, offPlan, programmaticChecks, straightOut } from "../pipeline/lib/verify.mjs";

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
const named = (body) => choppedProse(body).map((w) => (/مقطّع/.test(w) ? "chopped" : /بشرط/.test(w) ? "conditions" : w));
{
  const carried = text(28, 9, 31, 26, 14, 30, 8, 27, 33, 12, 25, 29, 10, 26);
  const chopped = text(12, 14, 9, 16, 15, 11, 18, 13, 10, 26, 14, 12, 17, 9);
  check("sentences that carry a thought pass, a row of statements is named", [named(carried), named(chopped)], [[], ["chopped"]]);
  const condition = (n) => `وإذا ${sentence(n)}`;
  check("four sentences in fourteen opening on a condition are named, one is not", [named(`${carried} ${condition(26)}`), named(`${carried} ${[26, 27, 28, 29].map(condition).join(" ")}`)], [[], ["conditions"]]);
  check("a text too short to have a rhythm is not judged", named(text(9, 10, 8, 12, 9)), []);
  const draft = (over) => ({ title: "لماذا تبيع المزرعة الحليب كما رأى كوس؟", subtitle: "", lede: "سأل كوس مديري المصانع.", body: chopped, whyItMatters: "", keyFacts: [], ...over });
  const prose = (d, kind) => styleIssues(d, { kind }).warnings.filter((w) => w.startsWith("النثر:")).length;
  check("it is read once for an essay, an explainer and an analysis, and for no other kind", [prose(draft({ lessonPlan: { idea: "x" } }), "explainer"), prose(draft({ lessonPlan: { insight: "x" } }), "explainer"), prose(draft({}), "analysis"), prose(draft({}), "news"), prose(draft({}), "paper")], [1, 1, 1, 0, 0]);
  const flagged = (flags) => programmaticChecks(draft({}), [{ sourceNameEn: "x", title: "t", lang: "ar", text: chopped }], { minWords: 0, ...flags }).warnings.filter((w) => w.startsWith("النثر:")).length;
  check("the week's review and «في العمق», checked as analyses, are not: their own brief asks for short sentences", [{ analysis: true }, { weekly: true }, { feature: true }].map(flagged), [1, 0, 0]);
  // «ولو باع السند بمبلغ 184…»: an example's amounts are known from reported ones by the condition in front.
  const supposed = `ولنفترض أن ${sentence(26)} ${[26, 27, 28].map(condition).join(" ")}\n\n${condition(29)} ${condition(26)}`;
  check("an invented example's conditions are its own, in its paragraph and the next", [named(`${carried}\n\n${supposed}`), named(`${carried}\n\n${supposed.replace("ولنفترض أن ", "")}`), named(`${carried}\n\n${supposed.replace("ولنفترض أن ", "على سبيل المثال، ")}`)], [[], ["conditions"], ["conditions"]]);
  // What the run sends to the revision and the mend beside the critic's findings.
  const sent = (lesson) => offPlan(["النثر: مقطّع", "خارج الخطة: 78", "البناء: ستة عناوين", "«حيث» مكررة"], lesson).map((w) => w.split(":")[0]);
  check("the finding on the prose goes to the revision and the mend, an analysis's and an essay's as an explainer's; the desk's trade does not", [sent("explainer"), sent("idea"), sent("analysis"), sent("news")], [["النثر", "خارج الخطة", "البناء"], ["النثر", "خارج الخطة", "البناء"], ["النثر", "البناء"], []]);
  const out = (warnings, kind, over = {}) => straightOut({ verdict: "publish", score: 9, ...over }, { ok: true, warnings }, kind);
  check("chopped prose keeps a piece from going out unrevised, whatever its score", [out(["النثر: مقطّع"], "analysis"), out(["النثر: مقطّع"], "idea"), out(["«حيث» مكررة"], "analysis"), out([], "analysis", { score: 5 }), out([], "analysis", { verdict: "revise" })], [false, false, true, false, false]);
  // A sentence is long at 46 words for all; only the news is told one idea a sentence, the rule that chopped the others.
  const cut = (kind) => styleIssues(draft({ body: `${carried} ${sentence(50)}` }), { kind }).issues.filter((i) => i.startsWith("جمل طويلة جداً (1)")).map((i) => /فكرة واحدة في كل جملة/.test(i));
  check("a sentence past 45 words goes back in every kind, with the news's rule for the news alone", [cut("news"), cut("explainer"), cut("analysis")], [[true], [false], [false]]);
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
  const judged = (reader, over = {}) => { const r = normalizeCritique({ ...said, ...over, reader }, { reads: true }); return [r.verdict, r.score, r.issues.length]; };
  check("an essay its reader would put down goes back at six, never lost for it", [judged(stops), judged(stops, { score: 4, verdict: "revise" }), judged(stops, { score: 3, verdict: "reject" })], [["revise", 6, 1], ["revise", 4, 1], ["reject", 3, 1]]);
  check("one that holds him keeps its score, and advice beside it holds nothing up", [judged({ holds: true, stops_at: "", why: "الزيارة.", repair: "" }), judged({ holds: true, why: "الزيارة.", repair: "تُقدَّم الزيارة على التعريف." })], [["publish", 9, 0], ["publish", 9, 1]]);
  check("the finding says where he stops and what should stand there", /لا يشدّ القارئ: يتوقف عند «وجوابه أن»؛ تعريفات متتابعة\. ما رآه في المصنع\./.test(normalizeCritique({ ...said, reader: stops }, { reads: true }).issues[0]), true);
  check("a reader's answer with words missing is read for what it says, never a crash", [judged({ holds: false }), judged({ holds: false, why: "سبب." }), judged(undefined)], [["revise", 6, 1], ["revise", 6, 1], ["publish", 9, 0]]);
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

// ------------------------------------------------------------------ a percentage of an amount
{
  // The test analysis of 2026-12-25: 7% of a family's spending of 132.6 thousand pounds was its answer, asked for by the
  // critic and refused by the check, and the last cut took it out.
  const story = ["بلغ إنفاق الأسرة 132.6 ألف جنيه ودخلها 136.5 ألف جنيه، والمستهدف تضخم عند 7% من 13.3%، وحصة الطعام 40.2%."];
  // Only what no story prints: the 7% itself comes back as 9.3 over 132.6.
  const worked = (body) => derivedFigures({ lede: "", body }, story).map((f) => f.raw).filter((raw) => !story[0].includes(raw));
  check("a percentage of an amount beside both, and a share of a rate in points", [worked("تعادل زيادة 7% على هذا الإنفاق نحو 9.3 ألف جنيه، لأن متوسطه بلغ 132.6 ألف جنيه."), worked("استحوذ الطعام على 40.2% من الإنفاق. وتضيف فاتورته نحو 5.3 نقطة مئوية عند تضخم 13.3%، ونحو 2.8 نقطة مئوية عند 7%.")], [["9.3"], ["5.3", "2.8"]]);
  check("never in another currency, away from both, or as what a rise of 7% to that level added", [worked("تعادل زيادة 7% على هذا الإنفاق نحو 9.3 ألف دولار، لأن متوسطه بلغ 132.6 ألف جنيه."), worked("بلغ الإنفاق 132.6 ألف جنيه. والمستهدف 7%. ويدفع الناس 9.3 ألف جنيه."), worked("ارتفع الإنفاق 7% إلى 132.6 ألف جنيه، أي بزيادة 9.3 ألف جنيه.")], [[], [], []]);
}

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
  const everything = []; // seen is emptied between the hands
  const replies = [];
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d)).on("end", () => {
      const messages = JSON.parse(body).messages;
      everything.push(...messages.map((m) => String(m.content)));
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
  const related = [{ title: "شركة تشتري قطيعاً", slug: "a", section: "companies", lede: "اشترت الشركة القطيع الأحد.", body: "تفاصيل.", publishedAt: "2026-12-20T00:00:00Z", keyFacts: [] }];
  const plan = { headline: "لماذا تشتري الشركة كما رأى كوس؟", idea: "للسوق كلفة", way_in: { from: "moment", told: "زار فورد", question: "لماذا؟" }, case: "القطيع", path: [{ bridge: "", question: "أ" }, { bridge: "", question: "ب" }], objection: { who: "ناقد", says: "قول", in_the_story: "في العقد" }, calculation: null, figure: null, left_out: [], ending: "ختام", checks: [] };
  const worked = { title: "كلفة الشراء", op: "difference", formula: "الثمن ناقص الكلفة", terms: [{ label: "الثمن", value: 10, unit: "ريال" }, { label: "الكلفة", value: 7, unit: "ريال" }], result_label: "الفارق", unit: "ريال", hypothetical: true };
  const answer = { title: plan.headline, subtitle: "رأى رونالد كوس عام 1937 أن لاستخدام السوق كلفة.", slug: "coase-firm-market-cost", lede: "زار رونالد كوس مصانع فورد. ثم سأل.", body: `${text(28, 9, 31, 26, 14, 30, 8, 27, 33, 12, 25, 29, 10, 26)}\n\n${text(28, 9, 31, 26, 14, 30, 8, 27, 33, 12, 25, 29, 10, 26)}`, key_facts: [], why_it_matters: "", tags: ["رونالد كوس", "الشركات", "الألبان"], regions: ["الخليج"], image_queries: ["Ronald Coase"], worked: null, diagram: null };
  const got = {};
  try {
    const { writeIdea, writeExplainer, writeAnalysis, reviseArticle, ANALYSIS_WORDS, WRITER_SYSTEM, ESSAY_SYSTEM, LESSON_SYSTEM, ANALYSIS_SYSTEM, ANALYST_SYSTEM, PAPER_SYSTEM } = await import("../pipeline/lib/write.mjs");
    const hands = [[ESSAY_SYSTEM, "essay"], [LESSON_SYSTEM, "lesson"], [ANALYSIS_SYSTEM, "analysis"], [WRITER_SYSTEM, "news"], [ANALYST_SYSTEM, "analyst"], [PAPER_SYSTEM, "paper"]];
    const hand = (s) => hands.find(([system]) => system && system === s.system)?.[1] ?? "other";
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
    got.prompts = [LESSON_SYSTEM, ANALYSIS_SYSTEM].map((s) => typeof s === "string" && s.length < 6000 && /none pass(?:es|) ?(?:past )?45 words|none past 45 words/.test(s) && !/one idea per sentence/.test(s));
    // The explainer: planner and writer; the analysis: its writer. Then each piece's reviser, the week's review among them.
    seen.length = replies.length = 0;
    replies.push({ headline: plan.headline, insight: "للسوق كلفة", picture: null, path: plan.path, ending: "" }, answer);
    await writeExplainer({ topic: { ...topic, concept_ar: "كلفة السوق", concept_en: "transaction cost" }, relatedArticles: related, log });
    const wrote = seen.map(hand);
    const argued = { ...answer, title: "شراء القطيع يخفض كلفة الحليب على الشركة", why_it_matters: "سطر.", body: `${text(28, 9, 31, 26, 14, 30, 8, 27, 33, 12, 25, 29, 10, 26)} `.repeat(2) };
    seen.length = replies.length = 0;
    replies.push(argued, argued, argued);
    await writeAnalysis({ topic: { theme_ar: "ث", theme_en: "t", question_ar: "س؟", hook: "", angle: "" }, relatedArticles: related, log });
    const revisedBy = async (kind, over = {}) => { seen.length = replies.length = 0; replies.push(argued, argued, argued); await reviseArticle({ draft: { ...draft, lessonPlan: undefined, ...over }, sources: references, issues: ["النثر: مقطّع"], log, wordLimits: kind === "explainer" ? undefined : ANALYSIS_WORDS, kind }).catch((error) => { if (!seen.length) throw error; }); return [hand(seen[0]), /answered by writing that passage again, whole/.test(seen[0].user)]; };
    got.hands = [wrote, hand(seen[0]), await revisedBy("explainer", { lessonPlan: { insight: "x", path: [] } }), await revisedBy("analysis"), await revisedBy("weekly"), await revisedBy("paper")];
    const revise = async (d, issues) => { seen.length = replies.length = 0; replies.push(answer, answer); const r = await reviseArticle({ draft: d, sources: references, issues, log, kind: "explainer" }); return [seen[0].system === ESSAY_SYSTEM, /within 600-850 words/.test(seen[0].user), /400-600 words/.test(seen[0].user), Boolean(r.draft.worked)]; };
    got.dropped = await revise(essay, ["حساب لا يفيد: أرقام مخترعة"]);
    got.keptSum = await revise(essay, ["جملة طويلة"]);
    got.lesson = await revise(lesson, ["حساب لا يفيد: أرقام مخترعة"]);

    const fields = { title: draft.title, subtitle: draft.subtitle, lede: draft.lede, body: draft.body, changes: [] };
    const desk = async (d, kind = "explainer", roundup = false) => { seen.length = replies.length = 0; replies.push(fields); await copyEdit({ draft: d, includeBody: true, kind, roundup, log }); return [/THIS PIECE IS AN? ([A-Z]+)/.exec(seen[0].user)?.[1] ?? "", /rule above is for news/.test(seen[0].user), /النثر:/.test(seen[0].user)]; };
    const rows = text(12, 14, 9, 16, 15, 11, 18, 13, 10, 26, 14, 12, 17, 9);
    got.desk = [await desk({ ...essay, body: rows }), await desk({ ...lesson, body: rows }), await desk({ ...lesson, lessonPlan: undefined, body: rows }, "analysis"), await desk({ ...lesson, lessonPlan: undefined, body: rows }, "news"), await desk({ ...lesson, lessonPlan: undefined, body: rows }, "analysis", true)];
    // A body refused is asked for once more: the second letter carries the note too, or the desk splits past 35 words.
    seen.length = replies.length = 0;
    replies.push({ ...fields, body: "زار 99 مصنعاً." }, { body: draft.body });
    await copyEdit({ draft: { ...lesson, lessonPlan: undefined }, includeBody: true, kind: "analysis", log });
    got.again = [seen.length, seen.every((s) => /THIS PIECE IS AN ANALYSIS/.test(s.user))];

    // A critic who does not answer as the reader is asked again; one who stops says where.
    const review = { score: 9, verdict: "publish", issues: [], summary: "خلاصة" };
    seen.length = replies.length = 0;
    replies.push({ ...review, reader: { holds: false } }, { ...review, reader: { holds: false, stops_at: "زار", why: "سبب.", repair: "اتجاه." } });
    const judged = await critique({ draft: essay, sources: references, explainer: true, idea: true, log });
    got.critic = [seen.length, judged.verdict, judged.score, /«بلا جدل:»/.test(seen[0].user), /«قائمة معترضين:»/.test(seen[0].user)];
    const asked = async (flags) => { seen.length = replies.length = 0; replies.push({ ...review, reader: { holds: false, stops_at: "زار", why: "سبب.", repair: "اتجاه." } }); const r = await critique({ draft: lesson, sources: references, ...flags, log }); return [seen.length, seen[0].user.includes('{"reader"'), /«نثر مقطّع:»/.test(seen[0].user), r.verdict, r.score]; };
    seen.length = replies.length = 0;
    replies.push(review, review, review);
    const silent = await critique({ draft: lesson, sources: references, analysis: true, log });
    got.silent = [seen.length, silent.verdict, silent.score, /and its score is the count above or 6, whichever is lower/.test(seen[0].user)];
    got.readers = [await asked({ explainer: true }), await asked({ analysis: true }), await asked({ paper: true }), await asked({ weekly: true })];
  } catch (error) {
    got.error = String(error.stack ?? error).slice(0, 400);
  } finally {
    server.closeAllConnections();
    got.unfilled = everything.filter((t) => /\$\{|undefined/.test(t)).map((t) => /.{0,40}(?:\$\{|undefined).{0,40}/.exec(t)[0]);
    server.close();
    for (const [k, v] of Object.entries(kept)) v === undefined ? delete process.env[k] : (process.env[k] = v);
  }
  check("no hand failed", got.error ?? "", "");
  check("nothing sent to the model holds a place left unfilled", [everything.length > 20, got.unfilled], [true, []]);
  check("the essay has a writer of its own, on a short brief", got.system, true);
  check("a plan with a row of critics is asked again, and planner and writer share the essayist's prompt", got.plan, [3, true, true]);
  check("a plan with no sum and no graph offers the writer neither; one with a sum does", [...got.brief ?? [], got.withSum], [true, false, true]);
  check("with no plan it is an essay still, and no figure is off a plan it never had", got.unplanned, [true, false]);
  check("the reviser writes as the essayist, at the essay's length, and a useless sum it drops stays dropped", got.dropped, [true, true, false, false]);
  check("the explainer's planner and writer and the analysis's writer have short prompts of their own, never the news desk's", [got.prompts, got.hands?.[0], got.hands?.[1]], [[true, true], ["lesson", "lesson"], "analysis"]);
  check("each is revised by the hand that wrote it and told to write a chopped passage again; the week's review and a reading as before", got.hands?.slice(2), [["lesson", true], ["analysis", true], ["analyst", false], ["paper", false]]);
  check("a sum nobody asked to drop is put back, and an explainer keeps its own length", [got.keptSum, got.lesson], [[true, true, false, true], [false, false, true, true]]);
  check("the desk knows an essay, an explainer and an analysis for what they are and is told where they are chopped; news as before", got.desk, [["ESSAY", true, true], ["EXPLAINER", true, true], ["ANALYSIS", true, true], ["", false, false], ["", false, false]]);
  check("the desk's second try at a body knows the kind too", got.again, [2, true]);
  check("the critic answers as the reader or is asked again", got.critic, [2, "revise", 6, true, true]);
  check("a critic of an analysis who never answers as its reader is asked three times, and the piece is not lost for it", got.silent, [3, "publish", 9, true]);
  check("the critic of an explainer and of an analysis answers as its reader too, and one he would put down goes back; a paper's and the week's as before", got.readers, [[1, true, true, "revise", 6], [1, true, true, "revise", 6], [1, false, false, "publish", 9], [1, false, false, "publish", 9]]);
}

if (failed) {
  console.log(`\n${failed} case(s) failed: an essay is not written, desked or judged as one.`);
  process.exit(1);
}
console.log("\nThe essay's rules behave as specified on their known cases.");
