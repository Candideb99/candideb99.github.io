#!/usr/bin/env node
/**
 * The explainers' and analyses' rules of 2026-12-22, each on the published piece that asked for it (the owner, moving the
 * newsroom to Opus 5.6: the explainers, "was it too wordy? it could only draw demand-offer type of graphs? wrong
 * explanations?"). No model call and no network. In the gate.
 */
import { readFileSync } from "node:fs";
import { assumedResults, contributions, diagramFaults, groundWorked, lessonResults, normalizeDiagram, normalizeWorked, pointsTold, workedRefusal } from "../pipeline/lib/lesson.mjs";
import { WORKED_LOST, cutToSources, offPlan, programmaticChecks, sumsIn } from "../pipeline/lib/verify.mjs";
import { structural, styleIssues, titleEcho } from "../pipeline/lib/style.mjs";
import { judgeRewrite } from "../pipeline/lib/copydesk.mjs";
import { olderNews } from "../pipeline/lib/article.mjs";
import { ANALYST_SYSTEM, keepDataChart, writeWeekly } from "../pipeline/lib/write.mjs";
import { marketWeek } from "../pipeline/lib/weekly.mjs";
import { figureStories, figuresInStories } from "../pipeline/lib/select.mjs";
import { buildDataChart, halfYears, readBis } from "../pipeline/lib/datacharts.mjs";
import { drawFigure, partsInPoints } from "../src/lib/figures.mjs";
import { counted, workingOf } from "../src/lib/worked.mjs";
import { rangeUnits } from "../pipeline/lib/util.mjs";
import { placeLessonParts } from "../src/lib/lesson-layout.mjs";

let failed = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : ` (expected ${JSON.stringify(want)})`}`);
}
const words = (n) => Array.from({ length: n }, (_, i) => ["المستورد", "يشتري", "الدولار", "ليدفع", "ثمن", "القمح", "في", "الميناء"][i % 8]).join(" ");

// ------------------------------------------------------------------ the calculator
{
  // «اقتصاد إيران انكمش 10.8% ومن دون النفط 4% فقط، فكم هوى نفطها؟», 18 December: the answer had no form to go in.
  const iran = { title: "كم هبط قطاع النفط؟", formula: "x", op: "weighted_part", terms: [{ label: "انكماش الاقتصاد كله", value: 10.8, unit: "%" }, { label: "انكماش الاقتصاد من دون النفط", value: 4, unit: "%" }, { label: "حصة النفط من الناتج", value: 20, unit: "%", assumed: true }], result: { label: "هبوط قطاع النفط" }, vary: [10, 20, 7.3, 50] };
  const w = normalizeWorked(iran);
  check("one part of a whole from the whole, the rest and an assumed share, and again under another share", [w?.result, w?.vary, workingOf(w)], [{ label: "هبوط قطاع النفط", unit: "%", value: 38 }, [{ value: 10, result: 72 }], "4 + (10.8 − 4) ÷ 20% = 38%"]);
  check("a share too small for the figures is refused, with the reason", /أصغر من أن تحتمل/.test(workedRefusal({ ...iran, terms: iran.terms.map((t, i) => (i === 2 ? { ...t, value: 5 } : t)) }) ?? ""), true);
  check("a rise may pass 100% where a fall may not", normalizeWorked({ ...iran, vary: null, terms: [{ label: "نمو الصادرات", value: 30, unit: "%" }, { label: "نمو الصادرات غير النفطية", value: 5, unit: "%" }, { label: "حصة النفط", value: 20, unit: "%", assumed: true }] })?.result.value, 130);
  check("what each side gave to the total", contributions(w), [3.2, 7.6]);

  // The yen lesson of 19 December: «subtract» was refused for its name, 0.25 for being printed as a quarter and as 25 basis points.
  const gap = { title: "كم يزيد عائد الدولار؟", formula: "الفارق = فائدة الدولار − فائدة الين", op: "subtract", terms: [{ label: "فائدة الدولار", value: 4, unit: "%" }, { label: "فائدة الين", value: 1.5, unit: "%" }], result: { label: "الفارق", unit: "نقطة مئوية" } };
  check("a plain synonym of an operation is that operation; an unknown one is told the list", [normalizeWorked(gap)?.op, normalizeWorked(gap)?.result.value, /difference، sum/.test(workedRefusal({ ...gap, op: "" }) ?? ""), workedRefusal({ ...gap, op: "constructor" }) !== null], ["difference", 2.5, true, true]);
  const yen = ["رفع بنك اليابان سعر فائدته الرئيسي 25 نقطة أساس إلى 1.5%.", "صوّتت اللجنة على رفع الفائدة ربع نقطة مئوية إلى نطاق بين 4% و4.25%."];
  check("a move in points is read under its other names, and only a move", [pointsTold(0.25, "نقطة مئوية", yen), pointsTold(25, "نقطة أساس", yen), pointsTold(0.5, "نقطة مئوية", yen), pointsTold(0.25, "مليار دولار", yen)], [true, true, false, false]);
  const move = normalizeWorked({ title: "t", formula: "f", op: "difference", terms: [{ label: "أ", value: 1.5, unit: "نقطة مئوية" }, { label: "ب", value: 0.25, unit: "نقطة مئوية" }], result: { label: "ر" } });
  check("so the example stands", [Boolean(groundWorked(move, yen).worked), Boolean(groundWorked({ ...move, terms: [move.terms[0], { ...move.terms[1], value: 0.75 }] }, yen).worked)], [true, false]);

  // Its answer may be said where the sentence carries its assumption, and nowhere else.
  const stories = [{ title: "اقتصاد إيران ينكمش 10.8%", text: "انكمش الناتج 10.8% على أساس سنوي، ومن دون النفط 4%.", summary: "", lang: "ar" }];
  const lesson = (last) => ({ title: "اقتصاد إيران انكمش 10.8% ومن دون النفط 4%، فكم هوى نفطها؟", subtitle: "النفط صنع معظم الانكماش", slug: "x", lede: "انكمش الناتج 10.8% ومن دون النفط 4%.", body: `النفط جزء من الاقتصاد.\n\n${last}`, whyItMatters: "", keyFacts: [], tags: [], worked: structuredClone(w) });
  const loose = (last) => programmaticChecks(lesson(last), stories, { minWords: 0, explainer: true }).issues.filter((i) => i.includes("أرقام لا تظهر"));
  check("the computed answer passes under its condition, and is a figure of no source without one", [loose("إذا كان النفط خُمس الاقتصاد فقد هوى نحو 38%، وإن كان عُشره فنحو 72%.").length, loose("هوى نفط إيران 38%.").length, loose("إذا كان النفط خُمس الاقتصاد فقد هوى نحو 41%.").length], [0, 1, 1]);
  check("the last cut leaves it where it stood", cutToSources(lesson("إذا كان النفط خُمس الاقتصاد فقد هوى نحو 38%. وبلغت الخسارة 99 مليار دولار."), stories, { news: false, explainer: true })?.cut, ["وبلغت الخسارة 99 مليار دولار."]);
  check("«على افتراض أن…» announces a hypothesis as «بافتراض» does", loose("فعلى افتراض أن الحصة عُشر الناتج، يكون الهبوط 72%.").length, 0);
  check("only an assumed term makes a result conditional", [assumedResults(w).includes(38), assumedResults(normalizeWorked(gap)), lessonResults(w)], [true, [], []]);
}

// ------------------------------------------------------------------ the figures
{
  const yen = ["رفع بنك اليابان سعر فائدته الرئيسي 25 نقطة أساس إلى 1.5%.", "رفعت اللجنة الفائدة ربع نقطة مئوية إلى نطاق بين 4% و4.25%."];
  const rates = { type: "gap", title: "الفارق قبل القرارين وبعدهما", unit: "%", low: "اليابان", high: "الولايات المتحدة", points: [{ label: "قبل", low: 1.25, high: 3.75 }, { label: "بعد", low: 1.5, high: 4 }], caption: "رفع البنكان بالقدر نفسه فبقي الفارق." };
  const g = normalizeDiagram(rates);
  check("two levels before and after, the distance computed", g?.points.map((p) => p.gap), [2.5, 2.5]);
  check("the level before a printed move is the stories'; another is not", [diagramFaults(g, null, yen), diagramFaults(normalizeDiagram({ ...rates, points: [{ label: "قبل", low: 1.1, high: 3.75 }, rates.points[1]] }), null, yen)], [[], [1.1]]);
  check("a pair named the wrong way round, or one level alone, is no gap", [normalizeDiagram({ ...rates, points: [{ label: "x", low: 4, high: 1.5 }] }), normalizeDiagram({ ...rates, high: "" })], [null, null]);

  const w = normalizeWorked({ title: "t", formula: "f", op: "weighted_part", terms: [{ label: "انكماش الكل", value: 10.8, unit: "%" }, { label: "انكماش الباقي", value: 4, unit: "%" }, { label: "الحصة", value: 20, unit: "%", assumed: true }], result: { label: "ر" } });
  const parts = { type: "parts", title: "من أين جاء الانكماش", unit: "%", whole: { label: "الاقتصاد كله", value: 10.8 }, parts: [{ label: "من دون النفط", value: 3.2 }, { label: "النفط", value: null }] };
  const p = normalizeDiagram(parts);
  const told = ["انكمش الناتج 10.8% ومن دون النفط 4%."];
  check("a total and its parts, the open one found as what is left", p?.parts, [{ label: "من دون النفط", value: 3.2 }, { label: "النفط", value: 7.6, rest: true }]);
  check("a part the assumed sum gives is let in and marked so; without the sum it is a figure of no source", [diagramFaults(p, w, told), p.assumed, diagramFaults(normalizeDiagram(parts), null, told)], [[], true, [3.2]]);
  check("parts that do not make the whole, or pull against it, are refused", [normalizeDiagram({ ...parts, parts: [{ label: "أ", value: 3 }, { label: "ب", value: 4 }] }), normalizeDiagram({ ...parts, parts: [{ label: "أ", value: 12 }, { label: "ب", value: null }] })], [null, null]);

  // The reviser is shown the lesson with what code filled in, and sends it back whole.
  const goods = normalizeDiagram({ ...parts, unit: "مليار ريال", title: "الصادرات", whole: { label: "الصادرات", value: 10.8 }, parts: [{ label: "النفط", value: 6.5 }, { label: "غير النفط", value: null }] });
  const again = normalizeDiagram(structuredClone(goods));
  check("a remainder code found, sent back filled in, is still code's; a part of no source that is no remainder is not", [diagramFaults(again, null, ["الصادرات 10.8 مليار ريال منها 6.5 مليار للنفط."]), again.parts[1].rest, diagramFaults(normalizeDiagram({ ...goods, parts: [{ label: "النفط", value: 6.1 }, { label: "غير النفط", value: 4.7 }] }), null, ["الصادرات 10.8 مليار ريال منها 6.5 مليار للنفط."])], [[], true, [6.1, 4.7]]);
  const varied = normalizeWorked({ title: "t", formula: "f", op: "weighted_part", terms: w.terms, vary: [10], result: w.result });
  check("a sum's other values come back with their results and are kept", [varied.vary.length, normalizeWorked(structuredClone(varied)).vary], [1, varied.vary]);
  check("a fall written with its sign in the sum and without it in the figure is one fall", diagramFaults(normalizeDiagram(parts), normalizeWorked({ title: "t", formula: "f", op: "weighted_part", terms: w.terms.map((t, i) => (i < 2 ? { ...t, label: "تغير", value: -t.value } : t)), result: { label: "ر" } }), told), []);
  check("a price in dinars keeps its three decimals, and its gap", normalizeDiagram({ ...rates, unit: "دينار", points: [{ label: "اليوم", low: 0.306, high: 0.309 }] }).points[0], { label: "اليوم", low: 0.306, high: 0.309, gap: 0.003 });
  const shares = normalizeDiagram({ ...parts, title: "من يشتري الذهب", whole: { label: "الطلب كله", value: 100 }, parts: [{ label: "المجوهرات", value: 44 }, { label: "البنوك المركزية", value: 20 }, { label: "الاستثمار", value: null }] });
  check("a hundred percent needs no source, and shares are percent where a contraction's parts are points", [diagramFaults(shares, null, ["المجوهرات 44% والبنوك المركزية 20%."]), partsInPoints(shares), partsInPoints(p)], [[], false, true]);

  const path = (shape, more = {}) => normalizeDiagram({ type: "path", shape, title: "الدولار قبل القرار", y: "سعر الدولار", news: "تلميح الفيدرالي", event: "قرار يناير", ...more });
  const at = (fig) => drawFigure(fig).facts; // y grows downward: a smaller y is a higher price
  const [priced, gradual, over, fade, down] = [at(path("priced_in")), at(path("gradual")), at(path("overshoot")), at(path("fade")), at(path("priced_in", { direction: "down" }))];
  check("a price already moved does not move again at the event", [priced.atNews < priced.before, priced.atEvent === priced.atNews], [true, true]);
  check("a gradual one is only on its way at the news", [gradual.atNews === gradual.before, gradual.atEvent < gradual.atNews], [true, true]);
  check("one that overshoots comes back part of the way; one that fades gives most of it back", [over.end > over.atNews && over.end < over.before, fade.atEvent > fade.atNews && fade.end < fade.before], [true, true]);
  check("the other way round when it falls", [down.atNews > down.before, down.atEvent === down.atNews], [true, true]);
  check("every point stays inside the drawing", [priced, gradual, over, fade, down].every((f) => f.points.every(([x, y]) => x >= 80 && x <= 612 && y >= 40 && y <= 350)), true);
  check("an unknown shape or a missing moment is no figure", [path("zigzag"), path("fade", { event: "" })], [null, null]);
  check("a gap prints after the paragraph about its levels", placeLessonParts("<p>المدخر يسأل عن الأسعار.</p><p>تدفع الولايات المتحدة 4% واليابان 1.5%، والفارق 2.5 نقطة.</p><p>ثم مضى الأسبوع.</p>", { diagram: g })?.map((x) => ("part" in x ? x.part : x.html.length > 60 ? "text" : "tail")), ["text", "diagram", "tail"]);
}

// ------------------------------------------------------------------ how a lesson and an analysis are built
{
  const built = (d, kind) => structural(styleIssues({ subtitle: "", whyItMatters: "", keyFacts: [], ...d }, { kind }).warnings);
  const title = "لماذا يشتري المستورد الدولار في الميناء قبل وصول القمح؟";
  const good = `${words(120)}.\n\n## المستورد يحسب ثمن الانتظار\n\n${words(120)}.\n\nيشتري المستورد الدولار قبل وصول القمح لأن انتظاره قد يكلفه أكثر.`;
  check("a lesson of 300 words that ends on its answer passes", built({ title, lede: words(40), body: good }, "explainer"), []);
  check("one past 650 words is sent back for its length", built({ title, lede: words(40), body: `${words(320)}.\n\n${words(330)}.\n\nيشتري المستورد الدولار قبل وصول القمح.` }, "explainer").map((f) => /الشرح \d+ كلمة/.test(f)), [true]);
  check("an idea piece keeps its own length", built({ title, lede: words(40), lessonPlan: { idea: "x" }, body: `${words(320)}.\n\n${words(330)}.\n\nيشتري المستورد الدولار قبل وصول القمح.` }, "explainer"), []);
  check("two sections that open on a question are a list of questions", built({ title, lede: words(40), body: `هل السعر مرتفع فعلاً؟ ${words(60)}.\n\n## المستورد يدفع\n\nوإذا كان السعر قائماً، فلماذا يشتري؟ ${words(60)}.\n\nيشتري المستورد الدولار قبل وصول القمح.` }, "explainer").map((f) => f.includes("تبدأ بسؤال")), [true]);
  // The ending of 5 November under «لماذا هبط النفط 8% بعد فوز الديمقراطيين بالكونغرس الأمريكي؟», and Iran's of 18 December.
  const oil = built({ title: "لماذا هبط النفط 8% بعد فوز الديمقراطيين بالكونغرس الأمريكي؟", lede: words(40), body: `${words(200)}.\n\nوأعلن الحرس الثوري الإيراني الخميس اندلاع حرائق في ناقلتين وقاطرة بحرية في المضيق، وقال إن إحداهما ارتطمت بلغم بحري.` }, "explainer");
  const iran = built({ title: "اقتصاد إيران انكمش 10.8% ومن دون النفط 4% فقط، فكم هوى نفطها؟", lede: words(40), body: `${words(200)}.\n\nويتوقف مقدار ما هوى به نفط إيران على حصة النفط من الاقتصاد قبل أن انكمش.` }, "explainer");
  check("an ending on another event, or a question of size with no size, is no answer", [oil.map((f) => f.includes("لا تجيب")), iran.map((f) => f.includes("الرقم الذي يسأل عنه"))], [[true], [true]]);

  const tenth = built({ title: "كم يخسر المستورد إذا هبط الجنيه 10% أمام الدولار؟", lede: words(40), body: `${words(200)}.\n\nيخسر المستورد عُشر قيمة بضاعته إذا هبط الجنيه أمام الدولار.` }, "explainer");
  check("a size said in words answers «كم»", tenth, []);

  const news = ["المؤشر السعودي يهبط نحو 2% دون 10 آلاف نقطة مع امتداد بيع «وول ستريت»", "أرباح «علم» السعودية ترتفع 39% إلى 778 مليون ريال في الربع الثالث"];
  check("an analysis headline that says a news headline again is found; one that shares a country and a quarter is not", [titleEcho("البنوك السعودية تقود هبوط «تاسي» دون 10 آلاف نقطة مع امتداد بيع «وول ستريت»", news), titleEcho("الإيرادات النفطية السعودية تهبط 23% في الربع الثالث رغم صعود أرباح أرامكو", news)], [news[0], null]);
  check("an analysis past 780 words is sent back", built({ title: "كلفة الشحن تقع على المستورد", lede: words(40), body: `${words(400)}.\n\n${words(400)}.` }, "analysis").map((f) => /التحليل \d+ كلمة/.test(f)), [true]);
}

// ------------------------------------------------------------------ a news card and its counts
{
  const base = { title: "بنك يستحوذ على بنك", subtitle: "الصفقة مشروطة بموافقة المصرف المركزي", lede: "أقر المساهمون الصفقة السبت.", body: "وتشمل الصفقة إصدار 3,486,284,330 سهماً جديداً للبنك البائع.", whyItMatters: "تنتقل الملكية إلى البنك الأكبر.", keyFacts: [] };
  const warned = (d) => styleIssues(d, { kind: "news" }).warnings.filter((w) => /^السطر التمهيدي \d|^«لماذا يهمّ» \d|^عدد بخاناته/.test(w)).length;
  check("a dek past 26 words, a box past 60 and a ten-digit count are each the desk's to mend", [warned(base), warned({ ...base, subtitle: words(31), whyItMatters: words(79) }), warned({ ...base, body: "وتشمل الصفقة نحو 3.49 مليار سهم، أي 1,250 سهماً لكل مساهم." })], [1, 3, 0]);
  const rounded = judgeRewrite(base, { body: "وتشمل الصفقة إصدار نحو 3.49 مليار سهم جديد للبنك البائع." }, ["body"]);
  check("the desk's guard takes the rounded count for the same fact", [Object.keys(rounded.accepted), rounded.rejected], [["body"], []]);
}

// ------------------------------------------------------------------ an invented example past its first paragraph
{
  const sources = [{ url: "https://x.com/a", title: "Yen", text: "The Bank of Japan raised its rate to 1.25 percent on Friday. The yen traded at 158 per dollar." }];
  const piece = (body) => ({ title: "لماذا بقي الين ضعيفاً؟", subtitle: "رفع بنك اليابان الفائدة إلى 1.25%", lede: "رفع بنك اليابان الفائدة إلى 1.25% وبقي الين عند 158 للدولار.", body, keyFacts: [], worked: null });
  const cut = (body) => cutToSources(piece(body), sources, { news: false, explainer: true })?.cut ?? null;
  const missing = (body) => programmaticChecks(piece(body), sources, { explainer: true }).issues.filter((i) => i.startsWith("أرقام لا تظهر"));
  const first = "لنفترض أن مدّخراً يشتري الدولار بـ92 سنتاً، ثم يصير السعر 94 سنتاً.";
  const kept = [`${first}\n\nالمدّخر الذي دفع 92 سنتاً ربح، ومن دفع 94 سنتاً اشترى متأخراً.`, "في مثال افتراضي، يشتري مدّخر الدولار بـ92 سنتاً. ثم يصير السعر 94 سنتاً.", "لنفترض أن شركة تقترض مئة دولار بفائدة 3%.\n\nإذا ارتفعت الفائدة إلى 7% دفعت الشركة 7 دولارات بدلاً من 3.", `${first}\n\n## الخلاصة\n\nوفي المثال دفع من تأخر 94 سنتاً.`];
  check("an invented example keeps its second paragraph, its label and its condition", [kept.map(cut), kept.flatMap(missing)], [[null, null, null, null], []]);
  const claims = [`${first}\n\nوفي السوق صعد الدولار إلى 97 سنتاً.`, `${first}\n\nوبلغ الدولار 94 سنتاً يوم الجمعة، بحسب رويترز.`, `${first}\n\n## السوق\n\nيتداول الدولار عند 94 سنتاً.`];
  check("another figure, a report and another section are claims still", claims.map((b) => cut(b)?.length), [1, 1, 1]);
  const reported = ["وارتفع الدولار الخميس إلى 94 سنتاً في سوق لندن.", "وصعد الدولار أمس إلى 94 سنتاً.", "ووصل الدولار بعد القرار الأخير إلى 94 سنتاً.", "إن البنك المركزي الأوروبي رفع الفائدة إلى 7%، والسوق توقعت ذلك."];
  check("an example's figure told as the week's news is a claim: a day named, a price that moved, «إنّ» and not «إذا»", reported.map((s) => cut(`${first}\n\n${s}`)?.length ?? 0), [1, 1, 1, 1]);
  check("«على سبيل المثال» names no example of ours, and «حتى لو» licenses nothing after its own paragraph", [`${first}\n\n## مصر\n\nوفي مصر على سبيل المثال ارتفع الدولار إلى 94 جنيهاً.`, "يبقى الدولار قوياً حتى لو بلغت فائدة أوروبا 3.75%.\n\nوالفائدة في أوروبا اليوم عند 3.75%."].map((b) => cut(b)?.length ?? 0), [1, 1]);
  check("a condition on what a price reaches reports nothing", [`${first}\n\nفإذا بلغ السعر 96 سنتاً بعد شهر، ربح من اشترى مبكراً.`, `${first}\n\nومن انتظر حتى سجّل الدولار 94 سنتاً دفع أكثر، والفارق بين الاثنين سنتان.`].map(cut), [null, null]);
  const price = (a, b, more = {}) => ({ title: "كم يدفع المشتري الثاني زيادة؟", formula: "الفرق = السعر الجديد − السعر القديم", op: "difference", hypothetical: true, terms: [{ label: "السعر الجديد", value: a, unit: "سنت", ...more }, { label: "السعر القديم", value: b, unit: "سنت" }], result: { label: "الفرق", unit: "سنت" } });
  check("an example invented whole may hold two near prices; false precision, and an unround guess beside real figures, may not",
    [normalizeWorked(price(94, 92))?.result.value, normalizeWorked(price(94.37, 92)), normalizeWorked({ ...price(94, 92, { assumed: true }), hypothetical: false })], [2, null, null]);
}

// ------------------------------------------------------------------ an example worked on in a later section
// The Saudi expropriation lesson of 2026-12-23: a house of a million riyals supposed in one section, what its owner is paid
// and keeps in the next, and a figure of the two, all "in no source". The text lost its amounts, the page its figure.
{
  const sources = [{ url: "https://x.com/a", title: "نزع الملكية", text: "تحتسب اللائحة التعويض بالقيمة السوقية مضافاً إليها 20% من هذه القيمة." }];
  const opened = "## الأول\n\nولنأخذ مثالاً مفترضاً: بيت قيمته السوقية مليون ريال، ولا يقبل صاحبه أن يبيعه بأقل من 1.15 مليون ريال.\n\n## الثاني\n\n";
  const piece = (body, diagram = null) => ({ title: "لماذا يحصل المالك على 20% فوق سعر السوق؟", subtitle: "", lede: "تحتسب اللائحة التعويض بالقيمة السوقية مضافاً إليها 20%.", body, keyFacts: [], worked: null, diagram });
  const faults = (body) => programmaticChecks(piece(body), sources, { explainer: true }).issues.filter((i) => i.startsWith("أرقام لا تظهر")).length + (cutToSources(piece(body), sources, { news: false, explainer: true })?.cut.length ?? 0);
  const workedOn = `${opened}فإذا عُوّض بمليون ريال خسر 150 ألف ريال. ومع زيادة الـ20% يتسلم 1.2 مليون ريال، فيبقى له 50 ألفاً.`;
  check("an example's own sums are said in the next section", faults(workedOn), 0);
  check("a wrong sum, a count of homes, an amount repeated alone, a report and a price that moved are claims still",
    ["ومع زيادة الـ20% يتسلم 1.3 مليون ريال.", "وستنزع الهيئة ملكية 150 ألف وحدة سكنية.", "ويباع البيت في الرياض بنحو 1.15 مليون ريال.", "وبلغ متوسط التعويض 1.2 مليون ريال، بحسب الهيئة.", "وارتفع متوسط الأسعار إلى 1.2 مليون ريال."].map((s) => faults(opened + s)), [2, 2, 2, 2, 2]);
  const gap = (low, high, unit) => ({ type: "gap", title: "سعر السوق وما يُدفع", caption: "الزيادة", section: 1, unit, low: "سعر السوق", high: "التعويض", points: [{ label: "البيت", low, high, gap: high - low }] });
  const drawn = (g) => { const d = piece(workedOn, g); programmaticChecks(d, sources, { explainer: true }); return d.diagram && Boolean(d.diagram.supposed); };
  check("the example's two amounts are drawn and marked as supposed; another amount and a rate are not", [gap(1000000, 1200000, "ريال"), gap(1, 1.2, "مليون ريال"), gap(1000000, 1350000, "ريال"), gap(10, 12, "%")].map(drawn), [true, true, null, null]);
}

// The review of the same night, each case one it walked through the first version of the rule.
{
  const sources = [{ url: "https://x.com/a", title: "نزع الملكية", text: "تحتسب اللائحة التعويض بالقيمة السوقية مضافاً إليها 20% من هذه القيمة. ويعمل في القطاع 30% من السكان و70% من الشركات، والمؤشر عند 100." }];
  const opened = "## الأول\n\nولنفترض أن بيتاً قيمته السوقية مليون ريال، ولا يقبل صاحبه بأقل من 1.15 مليون ريال، وتضاف إليه 20%.\n\n## الثاني\n\n";
  const piece = (body, diagram = null) => ({ title: "لماذا يحصل المالك على 20% فوق سعر السوق؟", subtitle: "", lede: "تحتسب اللائحة التعويض بالقيمة السوقية مضافاً إليها 20%.", body, keyFacts: [], worked: null, diagram });
  const refused = (body) => programmaticChecks(piece(body), sources, { explainer: true }).issues.some((i) => i.startsWith("أرقام لا تظهر"));
  check("an example's sum told as the world's is refused: a sale, an estimate, a source, a year, another currency, a contrast", [
    "ويباع البيت المتوسط في الرياض بنحو 1.2 مليون ريال، ويدفع المشتري 150 ألف ريال رسوماً.", "وتقدّر الهيئة متوسط السعر بنحو 1.2 مليون ريال.", "ويبلغ متوسط السعر 1.2 مليون ريال وفقا للهيئة.",
    "وفي 2025 دفع المشترون 1.2 مليون ريال في المتوسط.", "ويشتري المصنع في مثالنا إسمنتاً بنحو 1.2 مليون دولار شهرياً.", "وعلى خلاف المثال المفترض، يباع البيت المتوسط بنحو 3.7 مليون ريال، وترتفع الأسعار 14% سنوياً.",
    "وفي المثال المفترض يتسلم المالك 1.35 مليون ريال.", "ويتسلم المالك في مثالنا 1.2 مليون ريال. وبنت الهيئة 1,200 وحدة."].map((s) => refused(opened + s)), Array(8).fill(true));
  check("the example named, or a condition, and what follows in its paragraph, are the example's", [
    "وفي مثالنا يتسلم المالك 1.2 مليون ريال، فيبقى له 50 ألفاً.", "ويعوَّض المالك في المثال بـ1.2 مليون ريال.", "فإذا عُوّض بمليون ريال خسر 150 ألف ريال. ومع زيادة الـ20% يتسلم 1.2 مليون ريال."].map((s) => refused(opened + s)), [false, false, false]);
  check("a day of يناير, a length, a count of workers and a number said in words are no amounts", sumsIn("في 15 يناير قيس 20 سنتيمتراً، ويعمل ألف عامل، ومعه خمسين ألف ريال ومليون ونصف مليون ريال، ودفع ١٫٢ مليون ريال").map((a) => [a.value, a.money]), [[1200000, "ريال"]]);
  const parts = (unit, whole, a, b) => ({ type: "parts", title: "الثمن وما يتكون منه", caption: "الرسوم", section: 1, unit, whole: { label: "الثمن", value: whole }, parts: [{ label: "الأرض", value: a }, { label: "البناء", value: b }] });
  const lira = "## الأول\n\nولنفترض أن سلعة تكلف 100 ليرة، منها 30 ليرة أجور و70 ليرة لما عداها.";
  const mark = (body, g) => { const d = piece(body, g); programmaticChecks(d, sources, { explainer: true }); return d.diagram && Boolean(d.diagram.supposed); };
  check("a figure of the example is marked though its numbers stand in the stories as rates; barrels, points and another currency are not its unit", [mark(lira, parts("ليرة", 100, 30, 70)), mark(lira, parts("مليون برميل", 109, 39, 70)), mark(lira, parts("نقطة أساس", 109, 39, 70)), mark(opened, { type: "gap", title: "السعران", caption: "", section: 1, unit: "مليون دولار", low: "السوق", high: "التعويض", points: [{ label: "البيت", low: 1, high: 1.2 }] })], [true, null, null, null]);
  const first = piece(lira, parts("ليرة", 100, 30, 70));
  programmaticChecks(first, sources, { explainer: true });
  programmaticChecks({ ...first, body: "## الأول\n\nنص بلا مثال." }, sources, { explainer: true });
  check("a copy checked without the example leaves the draft's figure its mark", first.diagram?.supposed, true);
  const chained = cutToSources(piece("## الأول\n\nولنفترض أن بيتاً ثمنه مليون ريال.\n\n## الثاني\n\nوفي مثالنا يدفع المشتري رسماً نسبته 7%. فيصبح ثمنه عليه 1.07 مليون ريال. والرسم على المشتري."), sources, { news: false, explainer: true });
  check("a cut goes on until nothing hangs on what it took", [chained?.cut.length, chained?.draft.body.endsWith("والرسم على المشتري.")], [2, true]);
}

// ------------------------------------------------------------------ an effect told for each 10%, on a rise of 30%
// Turkey's minimum wage, 2026-12-23: «1.2 × 3» was refused (no story prints 3), and with it the answer, 2.4 to 3.6 points; so was
// the drawing of the lesson's own example, a cost of 109 lira made of 39 and 70.
{
  const texts = ["رفعت تركيا الحد الأدنى للأجور 30%. وخلصت دراسة إلى أن كل زيادة نسبتها 10% ترفع التضخم بما يتراوح بين 0.8 و1.2 نقطة مئوية. وتموّل البنوك بسعر 39%."];
  const sum = (more = {}) => ({ title: "ما تضيفه الزيادة إلى التضخم", formula: "الأثر = 1.2 × 3", op: "scaled", terms: [{ label: "أثر كل 10%", value: 1.2, unit: "نقطة مئوية" }, { label: "الزيادة التي قُدِّر لها", value: 10, unit: "%" }, { label: "الزيادة المقررة", value: 30, unit: "%" }], result: { label: "ما يضاف إلى التضخم", unit: "" }, vary: [0.8], section: 3, ...more });
  const held = groundWorked(normalizeWorked(sum()), texts).worked;
  check("the effect on the rise that happened, both ends of the study's range, and its working", [held?.result, held?.vary, workingOf(held)], [{ label: "ما يضاف إلى التضخم", unit: "نقطة مئوية", value: 3.6 }, [{ value: 0.8, result: 2.4 }], "1.2 × 30 ÷ 10 = 3.6"]);
  check("both results may be said in the text; an end of the range no story gives is not printed", [lessonResults(held), groundWorked(normalizeWorked(sum({ vary: [0.5] })), texts).worked?.vary ?? null], [[3.6, 2.4], null]);
  check("a step and a change in two units are refused, and «× 3» is told its form", [normalizeWorked(sum({ terms: sum().terms.map((x, i) => (i === 2 ? { ...x, unit: "ليرة" } : x)) })), /scaled/.test(groundWorked(normalizeWorked(sum({ op: "product", vary: null, terms: [sum().terms[0], { label: "عدد الأمثال", value: 3, unit: "" }] })), texts).reason ?? "")], [null, true]);
  const times = (effect, step, taken, unit = "نقطة مئوية") => { const w = normalizeWorked(sum({ vary: null, terms: [{ label: "الأثر", value: effect, unit }, { label: "لكل", value: step, unit: "%" }, { label: "الفعلي", value: taken, unit: "%" }] })); return w && workingOf(w); };
  check("the line it prints is true, and the step is not said twice", [times(5, 10, 25), times(3, 10, 45), times(1.2, 10, 30, "نقطة مئوية لكل 10%"), normalizeWorked(sum({ terms: [{ label: "الأثر", value: 1.2, unit: "نقطة مئوية لكل 10%" }, ...sum().terms.slice(1)] }))?.result.unit], ["5 × 25 ÷ 10 = 12.5", "3 × 45 ÷ 10 = 13.5", "1.2 × 30 ÷ 10 = 3.6", "نقطة مئوية"]);
  const inBasis = ["رفعت تركيا الحد الأدنى للأجور 30%، وترفع كل زيادة قدرها 10% التضخم ما بين 80 و120 نقطة أساس."];
  check("a range in basis points keeps its other end; a title that says an end no story gives is refused with it", [groundWorked(normalizeWorked(sum()), inBasis).worked?.vary, groundWorked(normalizeWorked(sum({ vary: [0.5], title: "من 1.5 إلى 3.6 نقطة" })), texts).worked], [[{ value: 0.8, result: 2.4 }], null]);
  const carried = normalizeWorked({ title: "ما يبقى للتاجر", formula: "الربح = سعر البيع − سعر الشراء − كلفة النقل", op: "difference", terms: [{ label: "برنت", value: 93.63, unit: "دولار" }, { label: "الأمريكي", value: 84.43, unit: "دولار" }, { label: "النقل", value: 8, unit: "دولار", assumed: true }], result: { label: "ربح البرميل", unit: "دولار" } });
  check("a margin after two costs is one difference of three terms", [carried?.result.value, carried && workingOf(carried)], [1.2, "93.63 − 84.43 − 8 = 1.2"]);
  const body = "## الأول\n\nولنفترض أن سلعة تكلف 100 ليرة، منها 30 ليرة أجور و70 ليرة لكل ما عداها. إذا ارتفعت الأجور 30% صارت 39 ليرة، فتبلغ الكلفة 109 ليرات.";
  const drawn = (whole, wages, unit = "ليرة") => {
    const d = { title: "هل ترفع الزيادة الأسعار بالقدر نفسه؟", subtitle: "", lede: "رفعت تركيا الحد الأدنى للأجور 30%.", body, keyFacts: [], worked: null, diagram: { type: "parts", title: "كلفة السلعة بعد الزيادة", caption: "تزيد الأجور وحدها", section: 1, unit, whole: { label: "الكلفة", value: whole }, parts: [{ label: "الأجور", value: wages }, { label: "ما عداها", value: whole - wages }] } };
    programmaticChecks(d, [{ url: "https://x.com/a", title: "الأجور", text: texts[0] }], { explainer: true });
    return d.diagram && Boolean(d.diagram.supposed);
  };
  check("the example's cost is drawn from its parts; other amounts and percentages are not", [drawn(109, 39), drawn(120, 45), drawn(109, 39, "%")], [true, null, null]);
}

// ------------------------------------------------------------------ material and data
{
  const story = (slug, days, importance = 6, more = {}) => ({ slug, kind: "news", publishedAt: new Date(Date.UTC(2026, 11, 19) - days * 86400000).toISOString(), quality: { importance }, ...more });
  const all = [story("boj", 1, 8), story("small", 5), story("fed", 9, 8), story("draft", 6, 9, { draft: true }), story("old", 40, 9), story("later", -1, 9)];
  check("older news for one figure: three weeks back from the piece, the weighty first, never a draft or what is shown", olderNews(all, [all[0]], { at: Date.UTC(2026, 11, 19) }).map((a) => a.slug), ["fed", "small"]);
  const csv = 'FREQ,REF_AREA,COMPILATION,TIME_PERIOD,OBS_VALUE\nM,JP,"From 2026: around 1.25, encouraged",2026-05,0.75\nM,JP,x,2026-11,1.25\nM,US,"a ""b"", c",2026-05,3.625\nM,US,x,2026-11,3.875\nM,US,x,2026-12,4.125\nM,US,x,2026-10,\n';
  const read = readBis(csv);
  check("the BIS's file, its quoted notes and empty cells", read, { JP: { "2026-05": 0.75, "2026-11": 1.25 }, US: { "2026-05": 3.625, "2026-11": 3.875, "2026-12": 4.125 } });
  // Egypt's rate is not in the BIS's file: the chart asked for came back as America's alone. No request is made.
  check("a comparison with a country the source does not carry is no chart", await buildDataChart({ indicator: "policyrate", countries: ["EGY", "USA"], shape: "trend" }), null);
  check("half-years back from the last month both have", halfYears(read, ["JP", "US"]), ["2026-05", "2026-11"]);
}

// ------------------------------------------------------------------ an analysis argued from figures, not from guesses
// 2026-12-23: the drones and the missile-warning radar (two figures, nine guesses in 544 words), and the Egyptian subsidy, whose last
// section was three possible futures.
{
  const story = "بلغ معدل الفقر 36.6% في 2023-2024 بعد 33.5% في البحث السابق، وقدّره الجهاز بنحو 46.9% من دون الدعم. ".repeat(9);
  const about = (body) => (styleIssues({ title: "الدعم يحدّ من الفقر في مصر", subtitle: "", lede: "ارتفع معدل الفقر في مصر إلى 36.6%.", body, keyFacts: [], whyItMatters: "" }, { kind: "analysis" }).warnings ?? []).map((w) => (/عبارات ترجيح/.test(w) ? "guesses" : /جمل تبدأ بشرط/.test(w) ? "conditions" : null)).filter(Boolean);
  const guesses = "وقد يعجز الرادار عن رصد المسيّرات. وربما تحتاج المواقع إلى وسائل أقرب. ويُرجَّح أن ترتفع الكلفة. وقد تبقى الحقول مكشوفة. ومن المحتمل أن تتأخر الصفقة. وقد يتغير الطلب.";
  const forks = "## ثلاثة مسارات\n\nإذا رُبطت التحويلات بأسعار الغذاء احتفظت الأسر بقدرتها. وإذا رُبطت بالتضخم العام توقفت النتيجة على الفجوة. أما إذا بقيت ثابتة خفضت الأسر إنفاقها.";
  check("six guesses in a short argument go back; the same figures without them do not", [about(`${story}\n\n${guesses}`), about(story)], [["guesses"], []]);
  check("one or two guesses, and «قد» before a past verb, are a writer's own", about(`${story}\n\nوقد أعلن الجهاز الأرقام، وقد ترتفع النسبة إن زاد الغلاء. وقد بلغ التضخم ذروته، وقد تراجع بعدها، وقد تجاوزت الأسعار ضعفها، وقد تقلص الدعم، وقد تضاعفت الكلفة.`), []);
  const opening = (lede) => programmaticChecks({ title: "صعود الليرة السورية يرفع قيمة إيرادات «زين» المنتظرة وكلفة إنفاقها المحلي", subtitle: "", lede, body: story, whyItMatters: "", keyFacts: [] }, [], { analysis: true }).warnings.filter((w) => /مقدمة التحليل/.test(w)).length;
  check("an opening of the week's facts goes back for the argument; one that says it stays", [
    "وقّعت «زين سورية» الثلاثاء رخصة المشغّل الثاني باستثمارات معلنة تتجاوز 800 مليون دولار، من دون موعد نهائي لإطلاق خدماتها. وجاء التوقيع بعد أيام من هبوط الدولار في السوق الموازية من نحو 158 ليرة إلى 138 ليرة للمبيع السبت.",
    "وقّعت «زين سورية» الثلاثاء رخصة المشغّل الثاني بعد أيام من صعود الليرة السورية. ويزيد صعودها ما ستساويه إيرادات الشركة بالدولار، لكنه يرفع منذ الآن كلفة كل ما تنفقه محلياً."].map(opening), [1, 0]);
  const past = "وقد نما الاقتصاد. وقد نشرت الهيئة الأرقام. وقد تحسّن الدخل. وقد تبيّن الأثر. وقد تغيّر المؤشر. وفقد نحو 5% من قيمته. وقد تعافى الطلب. وقد نجحت الخطة.";
  check("verbs in the past are told, not guessed; «إذاً» and «إنّ» open no condition", [about(`${story}\n\n${past}`), about(`${story}\n\n## قسم\n\nإذاً، ارتفع المعدل. إنّ تراجع الدخل واضح. وإن تكلفة الغذاء زادت كثيراً.`)], [[], []]);
  check("a section of possible futures goes back; one condition does not", [about(`${story}\n\n${forks}`), about(`${story}\n\nإذا رُبطت التحويلات بأسعار الغذاء احتفظت الأسر بقدرتها.`)], [["conditions"], []]);
  check("the figures an analysis rests on stand in its stories", figuresInStories(["معدل الفقر 36.6%", "46.9%", "46.9%", "12.4%", "ارتفاع كبير"], [{ title: "الفقر", body: story, keyFacts: [] }]), ["معدل الفقر 36.6%", "46.9%"]);
  check("one figure under two names is one, and a scale the story does not write is another figure", figuresInStories(["معدل الفقر 36.6%", "نسبة الفقر 36.6%", "38 مليار فقير", "38 مليون فقير"], [{ title: "الفقر 36.6%", body: "ويبلغ عدد الفقراء 38 مليون فقير." }]), ["معدل الفقر 36.6%", "38 مليون فقير"]);
  // Syria, 2026-12-23: Zain's licence beside the first step towards the European development bank, whose story counts nothing.
  const zain = { title: "«زين» الكويتية تدخل سوق المحمول السورية باستثمارات تتجاوز 800 مليون دولار", body: "فازت بمزايدة قيمتها 747 مليون دولار، وتملك 75% من الشركة الجديدة، وتنفذ الاستثمارات على مدى 10 سنوات." };
  const bank = { title: "البنك الأوروبي لإعادة الإعمار يوافق على المرحلة الأولى من انضمام سوريا إليه", body: "وكانت دمشق قد قدّمت طلب الانضمام رسمياً في أكتوبر 2026، على أن يُبحث التمويل بعد اكتمال العضوية." };
  const brent = { title: "برنت يتجاوز 93 دولاراً مع امتداد الهجمات على الناقلات", body: "صعد برنت 3.33% إلى 93.63 دولار للبرميل." };
  const gas = { title: "هجومان على ناقلتين يرفعان أسعار الغاز في أوروبا بما يصل إلى 2.6%", body: "بلغت العقود الأوروبية 71.94 يورو لكل ميغاواط ساعة." };
  check("an analysis whose every figure is one story's has nothing to join; two stories that each bring one do", [figureStories(["أكثر من 800 مليون دولار", "747 مليون دولار", "75%"], [zain, bank]), figureStories(["93.63 دولار", "3.33%", "2.6%"], [brent, gas])], [1, 2]);
  check("a date is no figure to join them by", [figuresInStories(["أكتوبر 2026", "عام 2026"], [bank]), figureStories(["أكثر من 800 مليون دولار", "طلب الانضمام في أكتوبر 2026"], [zain, bank])], [[], 1]);
  // What a review of the same day tried on it: the same digits of another thing, a figure that names both stories, an amount that looks like a year.
  const fig = ["استثمارات 800 مليون دولار", "مزايدة 747 مليون دولار"];
  const other = (body) => ({ title: "البنك الأوروبي يوافق على انضمام سوريا", body });
  check("the same digits of another thing join no two stories: 75 countries and 75%, 10 October and ten years, 800 staff, a day", [["حصة 75%", "يضم البنك 75 دولة."], ["مدة 10 سنوات", "قُدّم الطلب في 10 أكتوبر."], ["حصة 75%", "يعمل في البنك 800 موظف."], ["الموعد 15/12/2026", "يجتمع البنك في 15/12/2026."], ["اجتماع 15 من ديسمبر", "يجتمع البنك في 15 من ديسمبر."]].map(([f, b]) => figureStories([...fig, f], [zain, other(b)])), [1, 1, 1, 1, 1]);
  check("the same thing in another number or case does", [["مدة 10 سنوات", "يمتد البرنامج 10 سنوات."], ["قدرة 12 ألف برميل", "تكرر المصفاة 12 ألف برميل."]].map(([f, b]) => figureStories([...fig, f], [{ ...zain, body: `${zain.body} قدرتها 12 ألف برميل.` }, other(b)])), [2, 2]);
  const cairo = { title: "المركزي المصري يثبت الفائدة", body: "أبقى الفائدة عند 20%، والتضخم 12.5%، ونما الاقتصاد 5.3% هذا العام." }, ankara = { title: "المركزي التركي يخفض الفائدة", body: "خفض الفائدة إلى 38%، والتضخم 31%." };
  check("a figure that names both stories counts for both, and a year its story leaves out does not hide it", [figureStories(["الفائدة المصرية 20% والتركية 38%", "التضخم 12.5% في مصر و31% في تركيا"], [cairo, ankara]), figureStories(["نمو اقتصاد مصر 5.3% في 2026", "الفائدة التركية 38%"], [cairo, { ...ankara, body: `${ankara.body} وتمتد التوقعات إلى 2026.` }])], [2, 2]);
  check("an amount between 1900 and 2099 is an amount", figuresInStories(["قدرة المحطة 2000 ميغاواط", "سعر الهاتف 1999 دولاراً", "حتى 2026"], [{ title: "محطة", body: "قدرة المحطة 2000 ميغاواط حتى 2026، وسعر الهاتف 1999 دولاراً." }]), ["قدرة المحطة 2000 ميغاواط", "سعر الهاتف 1999 دولاراً"]);
}

// ------------------------------------------------------------------ an analysis works out its own differences
// Basra, 2026-12-23: the drop in shipments that eats the day's gain, its one argument from figures, was cut as "in no source", and
// «وبالحساب نفسه لا يمحوها إلا…» stood on the page with no sum before it.
{
  const sources = [{ url: "https://x.com/b", title: "برنت", text: "صعد برنت إلى 93.63 دولار للبرميل، من 90.61 دولار عند الإغلاق السابق، وزاد نحو 10 دولارات خلال أسبوع. وارتفع معدل الفقر إلى 36.6% من 33.5%." }];
  const piece = (body) => ({ title: "هجمات البصرة تهدد مكسب العراق", subtitle: "", lede: "صعد برنت إلى 93.63 دولار للبرميل.", body, whyItMatters: "", keyFacts: [] });
  const refused = (body) => programmaticChecks(piece(body), sources, { analysis: true }).issues.some((i) => i.startsWith("أرقام لا تظهر"));
  check("a difference and a percentage of two of the stories' figures stand when the paragraph prints all three", [
    "وصعد السعر من 90.61 إلى 93.63 دولار، أي 3.02 دولار.", "فالسعر صعد من 90.61 دولار إلى 93.63 دولار، ويمحو المكسب تراجع في الشحنات نسبته 3.2%.", "وارتفع المعدل من 33.5% إلى 36.6%، أي 3.1 نقطة مئوية."].map(refused), [false, false, false]);
  check("a wrong one, one whose figures stand in another paragraph, a mix of kinds and an invented base do not", [
    "فالسعر صعد من 90.61 دولار إلى 93.63 دولار، ويمحو المكسب تراجع نسبته 4.7%.", "وصعد السعر من 90.61 دولار إلى 93.63 دولار.\n\nويمحو المكسب تراجع نسبته 3.2%.", "وارتفع المعدل من 33.5% إلى 36.6%، أي 3.1 دولار.", "وصعد السعر من 88.20 دولار إلى 93.63 دولار، أي 5.43 دولار."].map(refused), [true, true, true, true]);
  // The level before a move (the practice piece of that afternoon, on what the tanker attacks added to oil and to gas).
  const gas = [{ url: "https://x.com/g", title: "الغاز", text: "ارتفعت العقود الأوروبية بما يصل إلى 2.6% إلى 71.94 يورو لكل ميغاواط ساعة، ثم قلصت مكاسبها إلى 71.44 يورو. وصعد برنت من 90.61 إلى 93.63 دولار، وزاد نحو 10 دولارات خلال أسبوع. وهبطت الأسهم 5.4% إلى 9,460 نقطة، وانخفض السعر 5% إلى 57.00 دولاراً." }];
  const gasRefused = (body) => programmaticChecks(piece(body), gas, { analysis: true }).issues.filter((i) => i.startsWith("أرقام لا تظهر")).map((i) => i.match(/المصادر: ([^.]*(?:\.\d[^.]*)*)\./)?.[1] ?? i);
  check("the level before a move, what is left of the rise and its percentage stand; so does a worked figure in the next paragraph", [
    "فبلغ الغاز 71.94 يورو لكل ميغاواط ساعة بعد ارتفاع وصل إلى 2.6%، ما يضع نقطة انطلاقه عند نحو 70.12 يورو. ثم تراجع إلى 71.44 يورو، فبقي من الزيادة نحو 1.3 يورو، أو 1.9%.", "وانخفض السعر 5% إلى 57.00 دولاراً، من 60 دولاراً.", "فبلغ الغاز 71.94 يورو بعد ارتفاع وصل إلى 2.6%، من نحو 70 يورو.", "وصعد برنت من 90.61 إلى 93.63 دولار، أي 3.02 دولار.\n\nوزاد الخام نحو 10 دولارات خلال أسبوع، ومنها زيادة الثلاثاء وهي 3.02 دولار، أي نحو 30%."].map(gasRefused), [[], [], [], []]);
  check("a wrong level, one in another unit, one with no percentage beside it, and one taken the wrong way do not", [
    "فبلغ الغاز 71.94 يورو بعد ارتفاع وصل إلى 2.6%، من نحو 69.40 يورو.", "فبلغ الغاز 71.94 يورو بعد ارتفاع وصل إلى 2.6%، من نحو 70.12 دولار.", "فبلغ الغاز 71.94 يورو، من نحو 70.12 يورو.", "وانخفض السعر 5% إلى 57.00 دولاراً، من 54.29 دولاراً.", "فبلغ الغاز 71.94 يورو بعد ارتفاع وصل إلى 2.6%، من نحو 73.86 يورو.", "وانخفض السعر إلى 57.00 دولاراً بنسبة 5%، من 54.29 دولاراً."].map((b) => gasRefused(b).length), [1, 1, 1, 1, 1, 1]);
  // Eight faults of the first version, found by an agent that had not written it. A percentage belongs to the level it is told with.
  const told = (body, text) => programmaticChecks({ ...piece(body), title: "أثر الزيادة في الدخل", lede: "مقدمة قصيرة." }, [{ url: "https://x.com/m", title: "خبر", text }], { analysis: true }).issues.filter((i) => i.startsWith("أرقام لا تظهر")).map((i) => i.match(/المصادر: (.*?)\. احذف/)[1]).join();
  const firm = "بلغت إيرادات الشركة 500 مليون دولار، ويشكل النفط 20% منها. وحصلت مصر على قرض بقيمة 800 مليون دولار بفائدة 4.5%. وصعد برنت 3.33% إلى 93.63 دولار للبرميل، وارتفع الذهب 1.2%. وبلغت الصادرات غير النفطية 32.4 مليار ريال وتراجعت النفطية 5.6% إلى 74.8 مليار ريال.";
  check("a share, an interest rate and another thing's move give no earlier level", ["وبلغت إيرادات الشركة 500 مليون دولار، يأتي 20% منها من النفط، مقابل 625 مليون دولار في العام السابق.", "وحصلت مصر على قرض بقيمة 800 مليون دولار بفائدة 4.5%، بعد قرض سابق بلغ 766 مليون دولار.", "وصعد برنت إلى 93.63 دولار للبرميل من 92.52 دولار، وارتفع الذهب 1.2%.", "وبلغت الصادرات غير النفطية 32.4 مليار ريال، من 34.3 مليار ريال، بينما تراجعت النفطية 5.6% إلى 74.8 مليار ريال."].map((b) => told(b, firm)), ["625", "766", "92.52", "34.3"]);
  check("a figure worked out of one thing gives another no new amount", told("وصعد برنت من 90.61 إلى 93.63 دولار، أي 3.02 دولار.\n\nوارتفع الخام الأمريكي 3.02 دولار إلى 89.50 دولار، من 86.48 دولار.", "صعد برنت من 90.61 إلى 93.63 دولار، وبلغ الخام الأمريكي 89.50 دولار."), "86.48");
  const truths = [["وقفزت الأرباح 150% إلى 250 مليون دولار، من 100 مليون دولار.", "قفزت أرباح الشركة 150% إلى 250 مليون دولار."], ["وتراجع المؤشر السعودي 2.1% إلى 9,870 نقطة، بعدما كان عند 10,082 نقطة.", "تراجع المؤشر السعودي 2.1% إلى 9,870 نقطة."], ["وارتفعت الإيرادات 3.3% إلى 7.25 مليار دولار، من 7.02 مليار دولار.", "ارتفعت الإيرادات 3.3% إلى 7.25 مليار دولار."], ["وارتفعت الصادرات 12% إلى 75 مليار دولار، من نحو 67 مليار دولار.", "ارتفعت الصادرات 12% إلى 75 مليار دولار."], ["وارتفعت الصادرات 12% من 67.3 إلى 75.4 مليار دولار.", "ارتفعت الصادرات 12% إلى 75.4 مليار دولار."], ["وبلغت صادرات «أرامكو» 75.4 مليار دولار، بزيادة 12% على 67.3 مليار دولار.", "ارتفعت صادرات «أرامكو» 12% إلى 75.4 مليار دولار."]];
  check("a rise past 100%, an index in points, a level near a whole, one of two digits, a range and «بزيادة» are read", truths.map(([b, t]) => told(b, t)), ["", "", "", "", "", ""]);
  // Amounts of a thing, a share and a multiple (the second test piece of that night, on Majnoon and West Qurna 2).
  const oil = [{ url: "https://x.com/o", title: "حقول العراق", text: "ينتج العراق 4.5 مليون برميل يومياً ويسعى إلى 10 ملايين. وتبلغ طاقة الحقلين 1.8 مليون برميل يومياً. ويملك الأسطول 56 طائرة، ومنها 15 طائرة مستأجرة، وفي الميناء 9 ناقلات. وبلغت الإيرادات 3.2 مليار دولار ثم 4.1 مليار دولار." }];
  const lost = (body) => programmaticChecks({ ...piece(body), title: "حقلان لا يكفيان العراق", lede: "تبلغ طاقة الحقلين 1.8 مليون برميل يومياً." }, oil, { analysis: true }).issues.filter((i) => i.startsWith("أرقام لا تظهر")).map((i) => i.match(/المصادر: ([^ء-ي]+)\./)?.[1]);
  check("so do an amount of oil or planes, one whose unit is left out, a share, a multiple and the step after", [
    "يحتاج العراق للانتقال من 4.5 مليون برميل يومياً إلى 10 ملايين إلى 5.5 مليون إضافية. ويعطي الحقلان 1.8 مليون برميل يومياً، فيبقى نحو 3.7 مليون.", "وتعادل طاقة الحقلين، وهي 1.8 مليون برميل يومياً، 40% من 4.5 مليون برميل تنتجها البلاد.",
    "ومن 56 طائرة تستأجر الشركة 15 طائرة، فتملك 41 طائرة.", "وزادت الإيرادات من 3.2 مليار دولار إلى 4.1 مليار، أي 0.9 مليار دولار.", "والهدف، وهو 10 ملايين برميل يومياً، يعادل 5.6 أضعاف طاقة الحقلين البالغة 1.8 مليون برميل."].map(lost), [[], [], [], [], []]);
  check("a wrong one, a thing taken from another and barrels told in dollars do not", ["ويعطي الحقلان 1.8 مليون برميل يومياً من 10 ملايين، فيبقى نحو 7.6 مليون برميل.", "وفي الأسطول 56 طائرة، وفي الميناء 15 ناقلة، والفارق 41.5 طائرة.", "ومن 10 ملايين برميل يعطي الحقلان 1.8 مليون برميل، والباقي 8.2 مليون دولار."].map((b) => lost(b).length), [1, 1, 1]);
  const cut = cutToSources(piece("ويمحو المكسب تراجع نسبته 4.7% في الشحنات.\n\nأما الأسبوع فهامشه أوسع. وبالحساب نفسه لا يمحوه إلا تراجع أكبر. والسعر عند 93.63 دولار."), sources, { news: false, analysis: true });
  const same = cutToSources(piece("ويمحو المكسب تراجع نسبته 4.7% في الشحنات. ويسهل على بغداد تأخير الناقلات. وبالحساب نفسه يحتاج الأسبوع إلى تراجع أكبر. والسعر عند 93.63 دولار."), sources, { news: false, analysis: true });
  const method = cutToSources(piece("ويمحو المكسب تراجع نسبته 4.7% في الشحنات.\n\nوبالطريقة نفسها هوجمت ناقلة ثانية. والسعر عند 93.63 دولار."), sources, { news: false, analysis: true });
  check("in its own paragraph too; «وبالطريقة نفسها» is no sum", [same?.draft.body.trim(), method?.draft.body.trim()], ["ويسهل على بغداد تأخير الناقلات. والسعر عند 93.63 دولار.", "وبالطريقة نفسها هوجمت ناقلة ثانية. والسعر عند 93.63 دولار."]);
  check("«وبالحساب نفسه» goes with the sum it points to", cut?.draft.body.trim(), "أما الأسبوع فهامشه أوسع. والسعر عند 93.63 دولار.");
}

// ------------------------------------------------------------------ what a review of the rules above found, the same day
// An agent that had not written them tried each on lines it made up. The figure an analysis works out had been licensed as
// bare digits for the whole piece, two rates' distance ignored which way each went, and a year before «إلى» was an amount.
{
  const sources = [{ url: "/articles/a/", title: "العراق", lang: "ar", text: "يحتاج العراق إلى إضافة 5.5 مليون برميل يومياً. ويعطي الحقلان 1.8 مليون برميل يومياً. وانكمش الاقتصاد 0.5% في 2025 ونما 2% في 2026. وهبط التضخم من 5% إلى 3%. وبلغت الإيرادات 188.66 مليون ريال في الأشهر التسعة الأولى من 2026." }];
  const refused = (body, more = {}) => programmaticChecks({ title: "عنوان", subtitle: "", lede: "مقدمة.", body, keyFacts: [], whyItMatters: "", ...more }, sources, { analysis: true }).issues.some((i) => i.startsWith("أرقام لا تظهر"));
  const left = "ينقص العراق 5.5 مليون برميل يومياً، ويعطي الحقلان منها 1.8 مليون برميل يومياً، فيبقى 3.7 مليون برميل يومياً.";
  check("a figure worked out may be said again as what it is, never as a rate or a sum of money", [refused(`${left}\n\nوتلك الـ3.7 مليون برميل هي السؤال.`, { subtitle: "يبقى على العراق 3.7 مليون برميل يومياً" }), refused(`${left}\n\nوتراجعت صادرات البصرة 3.7% في الأسبوع.`), refused(`${left}\n\nوخسرت بغداد 3.7 مليار دولار في ديسمبر.`)], [false, true, true]);
  check("a fall and a rise stand their sum apart; a level that fell to another, their difference", ["انكمش الاقتصاد 0.5% في 2025 ونما 2% في 2026، فتحسّن بنحو 2.5 نقطة مئوية.", "انكمش الاقتصاد 0.5% في 2025 ونما 2% في 2026، فتحسّن بنحو 1.5 نقطة مئوية.", "هبط التضخم من 5% إلى 3%، أي بمقدار 2.0 نقطة مئوية."].map((b) => refused(b)), [false, true, false]);
  check("a year before «إلى» is no amount, and no growth comes of it", ["9", "9.3", "974"].map((p) => refused(`وارتفعت الإيرادات في الأشهر التسعة الأولى من 2026 إلى 188.66 مليون ريال، بزيادة ${p}%.`)), [true, true, true]);
  check("…a price of that size is", [rangeUnits("من 2026 إلى 188.66 مليون ريال"), rangeUnits("بين 2000 و2500 دولار")], ["من 2026 إلى 188.66 مليون ريال", "بين 2000 دولار و2500 دولار"]);
  const cut = cutToSources({ title: "العراق", subtitle: "", lede: "ينقص العراق النفط.", body: "وتوظف الشركة 77 ألف عامل.\n\nوبالحساب نفسه ينقص العراق 5.5 مليون برميل يومياً.", keyFacts: [], whyItMatters: "" }, sources, { news: false, analysis: true });
  check("«وبالحساب نفسه» stays when what was cut held no sum", cut?.cut, ["وتوظف الشركة 77 ألف عامل."]);
}
{
  const sources = [{ url: "https://x.com/a", title: "نزع الملكية", text: "تحتسب اللائحة التعويض بالقيمة السوقية مضافاً إليها 20% من هذه القيمة." }];
  const opened = "## الأول\n\nولنفترض أن بيتاً قيمته السوقية مليون ريال، ولا يقبل صاحبه بأقل من 1.15 مليون ريال، وتضاف إليه 20%.\n\n## الثاني\n\n";
  const refused = (said) => programmaticChecks({ title: "لماذا يحصل المالك على 20% فوق سعر السوق؟", subtitle: "", lede: "تحتسب اللائحة التعويض مضافاً إليه 20%.", body: opened + said, keyFacts: [], worked: null }, sources, { explainer: true }).issues.some((i) => i.startsWith("أرقام لا تظهر"));
  const paid = "وفي مثالنا يتسلم المالك 1.2 مليون ريال.";
  check("the example goes on in what follows from it", [`${paid} فيبقى له 50 ألف ريال.`, `${paid} والفرق عن السوق 200 ألف ريال. ويبقى له فوق ما طلبه 50 ألف ريال.`].map(refused), [false, false]);
  check("…not in what the market is said to do after it, nor in a distance from a sum never told", [`${paid} ويباع البيت الجديد في الرياض بـ1.38 مليون ريال.`, `${paid} ودفعت الدولة 1.38 مليون ريال لكل مالك العام الماضي.`, "وإذا باع المالك في السوق حصل على 920 ألف ريال، وهو سعر البيت في جدة.", `${paid} فيبقى له 350 ألف ريال.`].map(refused), [true, true, true, true]);
  // A second review, the same day: a list of the openings that carry an example on had cut its own plain next sentence.
  const plain = ["ويكسب المالك 50 ألف ريال فوق ما طلب.", "وإجمالي الزيادة 200 ألف ريال.", "ثم يطرح ما طلبه فيبقى 50 ألف ريال.", "ويبلغ ربحه 50 ألف ريال."].map((s) => `${paid} ${s}`);
  check("an example's next sentence is its own, whatever word opens it", [...plain, "وفي مثالنا تضاف 20% إلى قيمة البيت. ويتسلم المالك 1.2 مليون ريال."].filter(refused), []);
  check("…a sum told in letters gives the next, and a currency's nationality names no place", ["وفي مثالنا يتسلم المالك مليوناً ومئتي ألف ريال، فيبقى له 50 ألف ريال.", "وفي مثالنا يتسلم المالك 1.2 مليون ريال سعودي. فيبقى له 50 ألف ريال سعودي.", "وإذا دفعت الحكومة السعودية التعويض تسلم المالك 1.2 مليون ريال."].filter(refused), []);
  check("…a sum it never comes to stays refused", refused(`${paid} ويكسب المالك 70 ألف ريال فوق ما طلب.`), true);
}
{
  // The second review of 2026-12-23: directions in the present and by sign, levels, figures said again, amounts that look like years.
  const says = (text, more = {}) => (body) => programmaticChecks({ title: "عنوان", subtitle: "", lede: "مقدمة.", body, keyFacts: [], whyItMatters: "", ...more }, [{ url: "/articles/a/", title: "قصة", lang: "ar", text }], { analysis: true }).issues.some((i) => i.startsWith("أرقام لا تظهر"));
  const growth = says("انكمش الاقتصاد 0.5% في 2025، وينمو 2% في 2026. وبلغ التضخم 5.9% ثم 3.4%. ونما الإقراض الإسلامي 8.4% والتقليدي 5.2%. وبلغ الرصيد −4% ثم −1.3%.");
  check("a fall and a rise are read in the present, the future and by their sign", ["انكمش الاقتصاد 0.5% في 2025، ويُتوقع أن ينمو 2% في 2026، أي بتحسن قدره 2.5 نقطة مئوية.", "انكمش الاقتصاد 0.5% في 2025، ويُتوقع أن ينمو 2% في 2026، أي بتحسن قدره 1.5 نقطة مئوية.", "تحوّل النمو من −0.5% إلى 2%، أي 2.5 نقطة مئوية.", "تحوّل النمو من −0.5% إلى 2%، أي 1.5 نقطة مئوية.", "تحسن الرصيد من −4% إلى −1.3%، أي بنحو 2.7 نقطة مئوية."].map(growth), [false, true, false, true, false]);
  check("…a level reached is no move, and «التقليدي» is no fall", ["ارتفع التضخم في يناير ليبلغ 5.9%، ثم تراجع في ديسمبر ليبلغ 3.4%، أي بفارق 2.5 نقطة مئوية.", "ارتفع التضخم في يناير ليبلغ 5.9%، ثم تراجع في ديسمبر ليبلغ 3.4%، أي بفارق 9.3 نقطة مئوية.", "نما الإقراض الإسلامي 8.4% والإقراض التقليدي 5.2%، والفارق 3.2 نقطة مئوية."].map(growth), [false, true, false]);
  const text = "ينقص العراق 5.5 مليون برميل يومياً، ويقدم الحقلان 1.8 مليون برميل يومياً. وتراجع العائد من 4.42% إلى 4%.";
  const told = "ينقص العراق 5.5 مليون برميل يومياً، ويقدم الحقلان 1.8 مليون برميل يومياً، فيبقى 3.7 مليون برميل يومياً.\n\n";
  check("a figure worked out is said again beside the one that carries its unit, never of another thing", ["ويتراوح النقص بين 3.7 و5.5 مليون برميل يومياً.", "والناقص 3.7 من أصل 5.5 مليون برميل.", "وتراجعت الصادرات 3.7%.", "ودفع بين 3.7 و5.5 مليار دولار."].map((s) => says(text)(told + s)), [false, false, true, true]);
  check("…in the box, by its label's unit", ["النقص بعد الحقلين (مليون برميل يومياً)", "الخسارة (مليار دولار)"].map((label) => says(text, { keyFacts: [{ label, value: "3.7" }] })(told)), [false, true]);
  check("…«تلك الـ42 نقطة» after 42 basis points", says(text)("تراجع العائد من 4.42% إلى 4%، أي 42 نقطة أساس.\n\nوتلك الـ42 نقطة تخفض كلفة الدين."), false);
  const prices = says("بلغت كلفة الحاوية 2000 دولار ثم 950 دولاراً، وعلى خط آخر 2050 دولاراً ثم 5200 دولار. وبلغت الإيرادات 1950 مليون ريال ثم 2300 مليون ريال.");
  check("a cost of 2,000 dollars is no year", ["هبطت كلفة الحاوية من 2000 إلى 950 دولاراً، أي بمقدار 1050 دولاراً.", "قفزت الكلفة من 2050 إلى 5200 دولار، أي بزيادة 3150 دولاراً.", "ارتفعت الإيرادات من 1950 إلى 2300 مليون ريال، بزيادة 17.9%."].filter(prices), []);
  const cut = (body) => cutToSources({ title: "العراق", subtitle: "", lede: "ينقص العراق النفط.", body, keyFacts: [], whyItMatters: "" }, [{ url: "/articles/a/", title: "قصة", text }], { news: false, analysis: true })?.cut.length;
  check("a sum that went takes «وبالحساب نفسه» with it, though it printed its result alone; a count and its year do not", [cut("ويبقى على العراق إذن 4.9 مليون برميل يومياً.\n\nوبالحساب نفسه لا يسدّها الحقلان وحدهما."), cut("وتوظف الشركة 77 ألف عامل منذ 2024.\n\nوبالحساب نفسه ينقص العراق 5.5 مليون برميل يومياً.")], [2, 1]);
  check("a price before a word of its terms keeps its tanween", [[25, "جنيه بأسعار أول العام"], [25, "دولار مقابل البرميل"], [25, "دولار كل شهر"], [25, "برميل نفط"]].map(([v, u]) => counted(v, u)), ["25 جنيهاً بأسعار أول العام", "25 دولاراً مقابل البرميل", "25 دولاراً كل شهر", "25 برميل نفط"]);
}
{
  const effect = (unit, step = "%") => normalizeWorked({ title: "أثر الرفع", formula: "-", op: "scaled", terms: [{ label: "الأثر المقدَّر", value: 0.8, unit }, { label: "الخطوة", value: 10, unit: step }, { label: "الفعلية", value: 30, unit: step }], result: { label: "ما يضيفه الرفع" } })?.result.unit;
  check("the step an effect is told for leaves its unit, however it is said; a price's own measure stays", [effect("نقطة مئوية لكل زيادة قدرها 10%"), effect("نقطة مئوية عن كل عشر نقاط"), effect("نقطة مئوية لكل عشرة دولارات", "دولار"), effect("يورو لكل ميغاواط ساعة لكل 10%"), effect("دولار لكل برميل", "برميل")], ["نقطة مئوية", "نقطة مئوية", "نقطة مئوية", "يورو لكل ميغاواط ساعة", "دولار"]);
  check("a counted unit agrees with what follows it", [[25, "متر مكعب"], [3, "متر مكعب"], [25, "برميل نفط"], [5, "برميل نفط"], [15, "يوم عمل"], [5, "يوم عمل"], [5, "عامل أجنبي"], [25, "موظف حكومي"], [4, "قدم مكعبة"]].map(([v, u]) => counted(v, u)), ["25 متراً مكعباً", "3 أمتار مكعبة", "25 برميل نفط", "5 براميل نفط", "15 يوم عمل", "5 أيام عمل", "5 عامل أجنبي", "25 موظفاً حكومياً", "4 أقدام مكعبة"]);
  // The lesson on Turkey's minimum wage, 2026-12-23: what 36,521 liras are worth after a year of 21% inflation.
  const wage = (terms, over = {}) => ({ title: "ما يشتريه الأجر في آخر العام", formula: "", op: "real_value", terms, result: { label: "قيمته بأسعار أول العام" }, ...over });
  const pay = { label: "الأجر الجديد", value: 36521, unit: "ليرة" };
  const rise = { label: "ارتفاع الأسعار", value: 21, unit: "%" };
  const real = normalizeWorked(wage([pay, rise]));
  check("a sum of money after prices rose: divided, in its own unit, whichever term comes first", [workingOf(real), counted(real.result.value, real.result.unit), normalizeWorked(wage([rise, pay]))?.result.value, normalizeWorked(wage([pay, { ...rise, value: 20, assumed: true }], { vary: [10, 30] }))?.vary.map((v) => v.result)], ["36,521 × 100 ÷ (100 + 21) = 30,183", "30,183 ليرة", 30183, [33201, 28093]]);
  const part = (rate, amount) => normalizeWorked({ title: "ما ينقص الأجر", formula: "الناقص = النسبة × الأجر", op: "percent_of", terms: [{ label: "الارتفاع المتوقع", value: rate, unit: "%" }, { label: "الأجر", value: amount, unit: "ليرة" }], result: { label: "ما ينقص الأجر" } })?.result.value;
  check("a rate of thousands is told as they are, a small one keeps its decimals", [part(21, 36521), part(5, 1250), part(7, 22104.5), part(12.5, 1250)], [7669, 62.5, 1547.3, 156.25]);
  check("…of an amount and a rate only", [workedRefusal(wage([pay, { ...rise, unit: "ليرة" }])) !== null, workedRefusal(wage([rise, rise])) !== null, readFileSync("src/content.config.ts", "utf8").includes('"real_value"')], [true, true, true]);
}

// ------------------------------------------------------------------ a value and its unit, as Arabic counts
// The lesson on Iraq's contracts, 2026-12-23: «10 مليون برميل يومياً» in the sum under «10 ملايين» in the text, and «2,130» over «2130».
check("a value's unit is counted as Arabic counts it", [
  [10, "مليون برميل يومياً"], [4.5, "مليون برميل يومياً"], [25, "مليون برميل"], [93, "دولار للبرميل"], [93.63, "دولار للبرميل"], [5, "نقطة مئوية"], [200, "دولار"], [105, "دولار"], [2130, "جنيه للفرد شهرياً"], [12500, "عامل"], [10, "درهم إماراتي"], [25, "درهم إماراتي"], [36.6, "%"], [-3, "نقطة أساس"], [15, "مليار درهم إماراتي"], [7, ""], [3, "غيغاواط"],
].map(([v, u]) => counted(v, u)), ["10 ملايين برميل يومياً", "4.5 مليون برميل يومياً", "25 مليون برميل", "93 دولاراً للبرميل", "93.63 دولار للبرميل", "5 نقاط مئوية", "200 دولار", "105 دولارات", "2130 جنيهاً للفرد شهرياً", "12,500 عامل", "10 دراهم إماراتية", "25 درهماً إماراتياً", "36.6%", "−3 نقاط أساس", "15 مليار درهم إماراتي", "7", "3 غيغاواط"]);

// ------------------------------------------------------------------ the week's review
{
  // Its table is computed from the board's closes, where it had repeated the figures of its own paragraphs.
  const now = Date.parse("2026-12-23T12:00:00Z");
  const week = (from, to, more = {}) => ({ decimals: 2, history: [{ d: "2026-12-14", c: from }, { d: "2026-12-15", c: from }, { d: "2026-12-22", c: to }], ...more });
  const quotes = [
    { id: "brent", ...week(80, 88) },
    { id: "gold", ...week(3700, 3607.3) },
    { id: "spx", ...week(50744.3, 50744.3) },
    { id: "usdegp", ...week(54, 53.77) },
    { id: "us10y", ...week(4.839, 5.011, { decimals: 3, changeMode: "abs" }) },
  ];
  // The Saudi index's record has no close from 23 November to 17 December: three weeks are no week.
  const hole = { id: "tasi", decimals: 2, history: [{ d: "2026-11-23", c: 9937.26 }, { d: "2026-12-17", c: 9831.03 }, { d: "2026-12-22", c: 9889.85 }] };
  const market = marketWeek({ quotes: [...quotes, hole, { id: "dfm", stale: true, ...week(6900, 6830) }, { id: "egx30", decimals: 1, history: [{ d: "2026-12-07", c: 50000 }, { d: "2026-12-14", c: 50100 }] }] }, now);
  check("the week's table: the last close and its move in seven days, a yield in basis points; a hole, a stale price and an old one left out",
    market?.table.rows.map((r) => r.slice(1)), [["88.00", "+10.0%"], ["3607.30", "−2.5%"], ["50,744.30", "0.0%"], ["53.77", "−0.4%"], ["5.011", "+17 نقطة أساس"]]);
  check("four prices are no table", marketWeek({ quotes: quotes.slice(0, 4) }, now), null);
  const still = marketWeek({ quotes: [{ id: "brent", decimals: 2, history: [{ d: "2026-12-15", c: 90 }, { d: "2026-12-22", c: 89.99 }] }, ...quotes.slice(1)] }, now);
  check("a move too small to print has no sign", still.table.rows[0].slice(1), ["89.99", "0.0%"]);

  const event = (i) => `أعلنت وزارة المالية في الدولة ${["الأولى", "الثانية", "الثالثة", "الرابعة", "الخامسة", "السادسة"][i]} أن صادراتها بلغت ${i + 11}.5 مليار دولار في نوفمبر، بعد أن رفعت الموانئ طاقتها وعادت السفن إلى مسارها المعتاد عبر المضيق. وقالت الوزارة إن العقود الجديدة مع المشترين في آسيا تفسر معظم الزيادة، وإن الشحنات تكفي الطلب حتى نهاية الشتاء.`;
  const articles = Array.from({ length: 6 }, (_, i) => ({ slug: `s${i}`, kind: "news", section: "economy", title: `صادرات الدولة ${i + 1}`, lede: event(i), body: event(i), tags: ["الصادرات"], publishedAt: "2026-12-20T10:00:00Z" }));
  const filler = "وتدفع الشركات المستوردة ثمن القمح والوقود بالدولار، فتزيد كلفة الشحن على البضاعة قبل أن تصل إلى الميناء، ثم يحمّلها التاجر على السعر الذي يدفعه المشتري في السوق المحلية. ";
  const answer = (over = {}) => ({
    claim: "ادعاء", title: "حصاد الأسبوع: المستورد العربي يدفع أكثر لشحن القمح والوقود", subtitle: "الصادرات زادت في ست دول والكلفة على المشتري", slug: "x",
    lede: "زادت صادرات ست دول هذا الأسبوع، وبلغت في الأولى 11.5 مليار دولار، ويدفع المستورد العربي كلفة الشحن.",
    events: Array.from({ length: 6 }, (_, i) => ({ stories: [i + 1], paragraph: event(i) })), region: `${filler.repeat(3)}\n\n${filler.repeat(2)}`, ahead: filler.repeat(2), why_it_matters: filler, tags: ["حصاد الأسبوع", "الصادرات", "الشحن"], regions: ["عالمي"], image_queries: ["cargo ship", "grain port"], ...over,
  });
  let weekHand = null;
  const write = async (data) => {
    try {
      return (await writeWeekly({ articles, calendarText: "", market, date: "2026-12-25", log: () => {}, chatWith: async ({ validate, system }) => { weekHand = system; validate(data); return { data, model: "offline" }; } })).draft;
    } catch (error) {
      return error.message;
    }
  };
  const draft = await write(answer());
  check("the week's review keeps the analyst's hand, not the single argument's", weekHand === ANALYST_SYSTEM, true);
  check("the review's three parts stand under the site's subheads, its headline without the kicker, its table code's", [draft.title, (String(draft.body).match(/^## .+$/gm) ?? []), draft.table?.title, draft.dataTable], ["المستورد العربي يدفع أكثر لشحن القمح والوقود", ["## أبرز ما جرى", "## ما يعنيه للمنطقة", "## ما ننتظره الأسبوع المقبل"], "الأسواق في سبعة أيام", true]);
  const moved = async (move) => { const a = answer(); a.events[0].paragraph += ` وتحرك خام برنت ${move} في سبعة أيام.`; const got = await write(a); return typeof got === "string" ? got.slice(0, 8) : "written"; };
  check("a paragraph may take a move from the week's table, and no other", [await moved("10.0%"), await moved("12.7%")], ["written", "event 1:"]);
  const twice = answer();
  twice.events[5] = { stories: [2, 6], paragraph: event(5) };
  check("one event told in two paragraphs is asked again", await write(twice), "events 2 and 6 both tell story 2: one event is one paragraph");
  const lent = answer();
  lent.events[5] = { stories: [6, 2], paragraph: event(5) };
  check("…and a story that lends a second one a fact is no second telling", (await write(lent)).dataTable, true);
  check("a reviser's own table never replaces it", keepDataChart(draft, { title: "x", table: { title: "أرقام الأسبوع", columns: ["أ"], rows: [["1"]] } }).table.title, "الأسواق في سبعة أيام");
  const seen = programmaticChecks({ ...draft }, [{ title: "قصص الأسبوع", text: articles.map((a) => a.body).join("\n"), summary: "", lang: "ar" }], { minWords: 0, weekly: true });
  check("its table is not dropped for figures its stories do not print", [seen.warnings.some((w) => w.startsWith("table dropped")), seen.issues.filter((i) => i.includes("أرقام لا تظهر"))], [false, []]);
}

// ------------------------------------------------------------------ what the prompts and the run carry
{
  const [run, write, select] = ["../pipeline/run.mjs", "../pipeline/lib/write.mjs", "../pipeline/lib/select.mjs"].map((f) => readFileSync(new URL(f, import.meta.url), "utf8"));
  check("the reviser of a lesson is shown the operations and figures it may answer with", /"worked" and "diagram" take these fields[\s\S]{0,80}\$\{LESSON_SCHEMA\}/.test(write), true);
  check("a lesson's construction findings reach its revision and its mend", [offPlan(["البناء: قسمان يبدآن بسؤال", `${WORKED_LOST} سبب`, "«حيث» مكررة"], "explainer").length, (run.match(/\.\.\.sentBack\(checks\)/g) ?? []).length], [2, 2]);
  check("a hub piece's revision and mend lose three faulty sentences at most, not the whole round of corrections", [(run.match(/= sentenceCut\(/g) ?? []).length, (run.match(/= sentenceCut\([^\n]*max: 3/g) ?? []).length], [4, 2]);
  check("the week's review is written from its news by weight, then its analyses, the order its sources are printed in", /weekStories\(existing\)\.sort\(\(x, y\) => \(x\.kind === "analysis"\) - \(y\.kind === "analysis"\)\)/.test(run), true);
  check("an analysis is chosen with what it adds", /"adds" is empty/.test(select), true);
  check("and with what its answer is counted in and three figures, which its writer is given", [/"measure" is empty/.test(select), /found < ANALYSIS_FIGURES/.test(select), /WHAT THE ANSWER IS COUNTED IN: \$\{topic\.measure\}/.test(write), /Frame every forecast as a scenario/.test(write)], [true, true, true, false]);
  check("its figures come from two of its stories, or it is chosen again", /figureStories\(d\.figures, related\) < 2\) throw/.test(select), true);
  check("its question goes with it to both critics, the revision and the mend", [(run.match(/critique\(\{ draft, sources: checkSources, \.\.\.flags, brief,/g) ?? []).length, (run.match(/reviseArticle\(\{ draft(?:: from)?, sources: checkSources[^\n]*notes, brief/g) ?? []).length, /\n {6}brief: topic,/.test(run)], [2, 2, true]);
}

// ------------------------------------------------------------------ an analysis's question through its corrections
// The Syria analysis was asked how much money the country can count on. Neither of the hands that sent it back was told so, and it
// went out on a third argument. What each is sent is read here, from a stand-in for the model.
{
  const { createServer } = await import("node:http");
  const seen = [];
  const answer = { title: "عنوان يكفي طوله للفحص في هذا الاختبار", subtitle: "وصف", slug: "a-b-c-d", lede: "مقدمة قصيرة.", body: "فقرة أولى من المتن. ".repeat(130), key_facts: [], why_it_matters: "سطر.", tags: ["النفط"], regions: ["العالم"], image_queries: ["oil"] };
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d)).on("end", () => {
      const said = JSON.parse(body).messages.map((m) => m.content).join("\n");
      seen.push(said);
      const reply = /DRAFT ARTICLE \(JSON\)/.test(said) ? { score: 7, verdict: "revise", issues: ["ملاحظة"], summary: "خلاصة", reader: { holds: true, stops_at: "", why: "السبب.", repair: "" } } : answer;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(reply) }, finish_reason: "stop" }], usage: {} }));
    });
  });
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  const kept = Object.fromEntries(["KHAZENDAR_PROVIDER", "DASHSCOPE_API_KEY", "DASHSCOPE_BASE_URL"].map((k) => [k, process.env[k]]));
  Object.assign(process.env, { KHAZENDAR_PROVIDER: "qwen", DASHSCOPE_API_KEY: "test", DASHSCOPE_BASE_URL: `http://127.0.0.1:${server.address().port}/v1` });
  try {
    const { critique } = await import("../pipeline/lib/verify.mjs");
    const { reviseArticle, ANALYSIS_WORDS } = await import("../pipeline/lib/write.mjs");
    const brief = { question_ar: "ما حجم التمويل الذي تعوّل عليه سوريا الآن؟", measure: "تمويل بالدولار", figures: ["747 مليون دولار"], adds: "إضافة" };
    const draft = { title: "عنوان", subtitle: "", slug: "s", lede: "مقدمة.", body: "متن.", keyFacts: [], whyItMatters: "", tags: ["النفط"], regions: ["العالم"] };
    const sources = [{ sourceName: "خازندار", sourceNameEn: "Khazendar", lang: "ar", title: "خبر", url: "/articles/x/", text: "نص الخبر." }];
    const log = () => {};
    await critique({ draft, sources, analysis: true, brief, log });
    await critique({ draft, sources, analysis: true, log });
    await reviseArticle({ draft, sources, issues: ["ملاحظة"], log, wordLimits: ANALYSIS_WORDS, kind: "analysis", brief });
    await reviseArticle({ draft, sources, issues: ["ملاحظة"], log, wordLimits: ANALYSIS_WORDS, kind: "analysis" });
  } catch (error) {
    seen.push(`failed: ${error.message}`);
  } finally {
    server.closeAllConnections();
    server.close();
    for (const [k, v] of Object.entries(kept)) v === undefined ? delete process.env[k] : (process.env[k] = v);
  }
  check("the critic and the reviser of an analysis are told its question; a piece without one is asked as before", [seen.length, ...seen.map((t) => t.includes("ما حجم التمويل الذي تعوّل عليه سوريا الآن؟")), seen.some((t) => /undefined|failed:/.test(t))], [4, true, false, true, false, false]);
}

if (failed) {
  console.log(`\n${failed} case(s) failed: an explainer or analysis rule behaves wrongly.`);
  process.exit(1);
}
console.log("\nEvery explainer and analysis rule behaves as specified on its known cases.");
