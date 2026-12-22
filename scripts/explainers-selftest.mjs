#!/usr/bin/env node
/**
 * The explainers' and analyses' rules of 2026-12-22, each on the published piece that asked for it (the owner, moving the
 * newsroom to Opus 5.6: the explainers, "was it too wordy? it could only draw demand-offer type of graphs? wrong
 * explanations?"). No model call and no network. In the gate.
 */
import { readFileSync } from "node:fs";
import { assumedResults, contributions, diagramFaults, groundWorked, lessonResults, normalizeDiagram, normalizeWorked, pointsTold, workedRefusal } from "../pipeline/lib/lesson.mjs";
import { cutToSources, programmaticChecks } from "../pipeline/lib/verify.mjs";
import { structural, styleIssues, titleEcho } from "../pipeline/lib/style.mjs";
import { judgeRewrite } from "../pipeline/lib/copydesk.mjs";
import { olderNews } from "../pipeline/lib/article.mjs";
import { buildDataChart, halfYears, readBis } from "../pipeline/lib/datacharts.mjs";
import { drawFigure, partsInPoints } from "../src/lib/figures.mjs";
import { workingOf } from "../src/lib/worked.mjs";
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

// ------------------------------------------------------------------ what the prompts and the run carry
{
  const [run, write, select] = ["../pipeline/run.mjs", "../pipeline/lib/write.mjs", "../pipeline/lib/select.mjs"].map((f) => readFileSync(new URL(f, import.meta.url), "utf8"));
  check("the reviser of a lesson is shown the operations and figures it may answer with", /"worked" and "diagram" take these fields[\s\S]{0,80}\$\{LESSON_SCHEMA\}/.test(write), true);
  check("a lesson's construction findings reach its revision and its mend", /startsWith\(WORKED_LOST\)\)\.concat\(structural\(c\.warnings\)\)/.test(run), true);
  check("a hub piece's revision and mend lose three faulty sentences at most, not the whole round of corrections", [(run.match(/= sentenceCut\(/g) ?? []).length, (run.match(/= sentenceCut\([^\n]*max: 3/g) ?? []).length], [4, 2]);
  check("an analysis is chosen with what it adds", /"adds" is empty/.test(select), true);
}

if (failed) {
  console.log(`\n${failed} case(s) failed: an explainer or analysis rule behaves wrongly.`);
  process.exit(1);
}
console.log("\nEvery explainer and analysis rule behaves as specified on its known cases.");
