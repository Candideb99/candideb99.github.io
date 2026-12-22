#!/usr/bin/env node
/**
 * A total too large to be true (lib/sizecheck.mjs, 2026-12-22), on the case that asked for it: 60 billion dollars said to
 * be what two months of lower output cost Iraq, printed by a wire report, copied by a story of ours and then by an
 * analysis, and called supported by every check. Stand-ins for the model: no call and no network. In the gate.
 */
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { earlierLines, judgeTotal, largeTotals, marketHighs, sizeCheck } from "../pipeline/lib/sizecheck.mjs";
import { precheck } from "../pipeline/lib/precheck.mjs";
import { verifiedMistakes } from "../pipeline/lib/lessons.mjs";
import { scaledCounts } from "../pipeline/lib/util.mjs";

let failed = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `: ${JSON.stringify(got)} (expected ${JSON.stringify(want)})`}`);
}

const LOST = "وتراجع الإنتاج لفترة وجيزة في أبريل ومايو إلى أدنى مستوى في 20 عاماً، فكلّف البلاد 60 مليار دولار.";
const OCTOBER = "وقدّر وزير الخارجية العراقي فؤاد حسين الأسبوع الماضي خسائر العراق بنحو 60 مليار دولار.";
const story = {
  slug: "iraq-now", title: "العراق يغري الشركات بعقود تقاسم الأرباح", subtitle: "", lede: "تفاوض بغداد شركتين أمريكيتين على حقول الجنوب.", whyItMatters: "",
  keyFacts: [{ label: "خسارة العراق من تراجع الإنتاج", value: "60 مليار دولار" }],
  body: `ينتج العراق نحو 4.5 مليون برميل يومياً. ${LOST} وتبلغ قيمة خط بانياس 15 مليار دولار.`,
  tags: ["العراق", "النفط"],
};
const sources = [{ n: 1, name: "Moneycontrol", title: "Iraq woos Exxon", url: "https://example.com/iraq", text: "Iraq pumps about 4.5 million barrels a day. Production briefly dropped to the lowest in 20 years in April and May, costing the country $60 billion. The pipeline would cost $15 billion." }];
const older = (slug, over = {}) => ({ slug, title: "صادرات نفط العراق تتجاوز 3.4 مليون برميل يومياً", subtitle: "", lede: "ارتفعت الصادرات في أكتوبر.", whyItMatters: "", keyFacts: [], body: OCTOBER, tags: ["العراق"], publishedAt: "2026-10-20T00:34:57Z", ...over });
const board = { quotes: [
  { id: "brent", name: "خام برنت", group: "commodities", unit: "دولار/برميل", history: [{ d: "2026-08-18", c: 91.02 }, { d: "2026-10-30", c: 117.64 }, { d: "2026-12-22", c: 91.38 }] },
  { id: "tasi", name: "تاسي", group: "indices", unit: null, history: [{ d: "2026-12-22", c: 10000 }] },
] };

// ------------------------------------------------------------------ what is read
check("a count keeps the word after it", scaledCounts("60 مليار دولار و1.5 مليار من الأمتار و4 ملايين").map((c) => c.unit), ["دولار", "الأمتار", ""]);
check("only totals of a billion or more", largeTotals(story).map((s) => [s.field, /60|15/.exec(s.text)[0]]), [["keyFacts", "60"], ["body", "60"], ["body", "15"]]);
check("a story of ours that told the same figure", earlierLines(story, [older("october")]).map((e) => [e.slug, e.text]), [["october", OCTOBER]]);
check("never another unit, another country, a draft, the story itself or one it cites", [
  earlierLines(story, [older("gas", { body: "بلغ الفاقد 60 مليار متر مكعب." })]),
  earlierLines(story, [older("other", { title: "بنك إسباني يشتري منافسه", tags: ["البنوك"], body: "بلغت قيمة الصفقة 60 مليار دولار." })]),
  earlierLines(story, [older("draft", { draft: true })]),
  earlierLines(story, [older("iraq-now")]),
  earlierLines(story, [older("october")], { cited: ["/articles/october/"] }),
].map((l) => l.length), [0, 0, 0, 0, 0]);
check("the board's highest close, commodities only", marketHighs(board), ["خام برنت: highest close from 2026-08-18 to 2026-12-22 was 117.64 دولار/برميل (2026-10-30)"]);

// ------------------------------------------------------------------ what code decides
const sentence = largeTotals(story)[1];
const texts = [story.body, sources[0].text, ...marketHighs(board)];
const OUTPUT = { what: "output", value: 4500000, unit: "barrels a day", quote: "ينتج العراق نحو 4.5 مليون برميل يومياً" };
const PRICE = { what: "price", value: 117.64, unit: "dollars a barrel", quote: marketHighs(board)[0] };
const answer = (over = {}) => ({ id: sentence.id, total: 6e10, verdict: "impossible", inputs: [OUTPUT, { what: "April and May", days: 61 }, PRICE], ...over });
const judged = judgeTotal(answer(), sentence, texts);
check("two months of all of Iraq's oil at the board's highest price are worth about half of it", [judged.impossible, Math.round(judged.most / 1e8) / 10], [true, 32.3]);
const why = (over, s = sentence) => judgeTotal(answer(over), s, texts).why;
check("a total within reach stands", judgeTotal(answer({ total: 1.5e10, inputs: [OUTPUT, { days: 28 }, PRICE] }), largeTotals(story)[2], texts), { impossible: false, why: "it fits: at most 14,822,640,000", most: 14822640000 });
check("the model's word alone is nothing", [
  why({ verdict: "possible" }), why({ inputs: [] }), why({ total: 7e10 }),
  why({ inputs: [{ ...OUTPUT, value: 450000 }, PRICE] }),
  why({ inputs: [{ ...OUTPUT, quote: "Iraq exported 4.5 million barrels a day last winter" }, PRICE] }),
  why({ inputs: [OUTPUT, { days: 30 }, { days: 31 }] }), why({ inputs: [{ days: 61 }] }),
], ["not called impossible", "0 inputs", "the total is not the sentence's", "the words quoted for 450000 do not print it", "the words quoted for 4500000 stand nowhere", "no period", "no printed input"]);
{
  const fee = { id: 1, field: "body", text: "جمعت المصارف رسوماً بلغت 1.2 مليار دينار." };
  const words = ["بلغت التحويلات 3 مليارات دينار، والرسوم عليها 2% من قيمتها."];
  const rate = judgeTotal({ total: 1.2e9, verdict: "impossible", inputs: [{ value: 3e9, unit: "dinars", quote: "بلغت التحويلات 3 مليارات دينار" }, { value: 2, unit: "%", quote: "والرسوم عليها 2% من قيمتها" }] }, fee, words);
  check("a rate is a hundredth part", [rate.impossible, rate.most], [true, 6e7]);
}
// A figure taken on the wrong scale made a true total look impossible: 4,500 barrels for «4.5 مليون».
check("a figure is read on the scale its words give, in either language", [
  why({ inputs: [{ ...OUTPUT, value: 4500 }, PRICE] }),
  why({ inputs: [{ ...OUTPUT, value: 4500, quote: "Iraq pumps about 4.5 million barrels a day" }, PRICE] }),
  judgeTotal(answer({ inputs: [{ ...OUTPUT, quote: "Iraq pumps about 4.5 million barrels a day" }, { days: 61 }, PRICE] }), sentence, texts).impossible,
], ["the words quoted for 4500 do not print it", "the words quoted for 4500 do not print it", true]);

// ------------------------------------------------------------------ the call
const reply = (totals) => async ({ validate }) => { const data = { totals }; validate(data); return { data, model: "test" }; };
const box = largeTotals(story)[0];
const TOLD = { source: "E1", quote: OCTOBER };
const RIGHT = "Give it as the foreign minister's estimate of all the country's losses.";
const both = [answer({ id: box.id }), answer({ told: TOLD, correction: RIGHT }), { id: largeTotals(story)[2].id, verdict: "untestable" }];
{
  const r = await sizeCheck({ story, sources, existing: [older("october")], board, chatWith: reply(both) });
  check("one figure has one account of it, in the box and in the body", r.findings.map((f) => [f.field, f.source, f.quote === OCTOBER, f.correction.endsWith(RIGHT)]), [["keyFacts", 2, true, true], ["body", 2, true, true]]);
  check("our earlier sentence becomes a source", r.earlier.map((e) => [e.n, e.url, e.text]), [[2, "/articles/october/", OCTOBER]]);
  const made = await sizeCheck({ story, sources, existing: [older("october")], board, chatWith: reply([answer({ told: { source: "E1", quote: "وقال الوزير إن الحرب كلها كلفت العراق هذا المبلغ" }, correction: RIGHT })]) });
  check("an account code cannot find is not used: the amount comes out", [made.findings[0].source, made.earlier.length, /take the amount out/.test(made.findings[0].correction)], [null, 0, true]);
}
{
  // The second reading: a month taken for a year in one of them, and the figure stands.
  const replies = [[answer({ told: TOLD, correction: RIGHT })], [answer({ verdict: "possible" })]];
  let n = 0;
  const once = await sizeCheck({ story, sources, existing: [older("october")], board, chatWith: (o) => reply(replies[n++])(o) });
  check("shown impossible once and not again, a figure stands", [once.findings.length, n], [0, 2]);
}
{
  let calls = 0;
  const none = await sizeCheck({ story: { ...story, keyFacts: [], body: "ارتفع الإنتاج 3% إلى 4.5 مليون برميل يومياً." }, sources, chatWith: async () => { calls += 1; } });
  check("no large total, no call", [none.read, calls], [0, 0]);
  const broken = await sizeCheck({ story, sources, chatWith: async () => { throw new Error("timed out"); } });
  check("a reading that cannot run stops nothing", [broken.findings.length, broken.failed], [0, "timed out"]);
  const spent = Object.assign(new Error("limit"), { meta: { quota: true } });
  check("a spent allowance stops the run, as everywhere", await sizeCheck({ story, sources, chatWith: async () => { throw spent; } }).catch((e) => e === spent), true);
}

// ------------------------------------------------------------------ the check before publication
{
  const seen = [];
  const verify = async ({ story: s, sources: src }) => { seen.push(src.length); return { counts: {}, checks: [{ id: 3, field: "body", sentence: s.body, verdict: "supported", status: "supported", source: 1, quote: "" }] }; };
  const repairWith = async ({ draft, found, sources: src }) => ({ draft: { ...draft, keyFacts: [], body: draft.body.replace(LOST, src.at(-1).text) }, problems: [], changed: found.length });
  let reads = 0;
  const sizeWith = (o) => { reads += 1; return sizeCheck({ ...o, chatWith: reply(largeTotals(o.story).length === 3 ? both : largeTotals(o.story).map((s) => ({ id: s.id, verdict: "untestable" }))) }); };
  const input = [{ sourceName: "Moneycontrol", title: "Iraq woos Exxon", url: "https://example.com/iraq", text: sources[0].text }];
  const before = await precheck({ draft: story, sources: input, verify, repairWith });
  check("the fact-check alone lets it out: a source says it", [before.ok, before.repairs, before.draft.body.includes(LOST)], [true, 0, true]);
  seen.length = 0;
  const after = await precheck({ draft: story, sources: input, verify, repairWith, sizeWith, size: { existing: [older("october")], board } });
  check("with the size check it is repaired from our own October story", [after.ok, after.repairs, after.draft.body.includes(LOST), after.draft.body.includes(OCTOBER)], [true, 1, false, true]);
  check("the repaired text is read against that sentence too, and its totals once more", [seen, reads, after.rounds.map((r) => r.totals)], [[1, 2], 2, [{ read: 3, impossible: 2 }, { read: 2, impossible: 0 }]]);
  check("which is kept as evidence", after.earlier.map((e) => e.url), ["/articles/october/"]);
  reads = 0;
  const sound = await precheck({ draft: story, sources: input, verify, repairWith, sizeWith: async () => { reads += 1; return { read: 3, findings: [], earlier: [] }; }, size: { existing: [], board: null } });
  check("a sound story is read once and goes as written", [sound.ok, sound.repairs, reads, sound.draft === story], [true, 0, 1, true]);
}

// ------------------------------------------------------------------ the lessons
{
  const dir = await mkdtemp(path.join(os.tmpdir(), "khazendar-size-"));
  const file = path.join(dir, "precheck.json");
  const c = (cls) => ({ class: cls, field: "body", sentence: `s ${cls}`, quote: "q", source: "x" });
  await writeFile(file, JSON.stringify({ stories: { a: { at: "2026-12-22T00:00:00Z", ok: true, repairs: 1, rounds: [{ repaired: {}, found: [c("size"), c("figure")] }] } } }));
  check("the source's error teaches the writer nothing", (await verifiedMistakes(path.join(dir, "none.json"), file)).map((m) => m.class), ["figure"]);
  await rm(dir, { recursive: true, force: true });
}

console.log(failed ? `\n${failed} check(s) failed` : "\nall size checks pass");
process.exit(failed ? 1 : 0);
