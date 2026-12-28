/**
 * The explainer as a simplified textbook lesson (the owner, 2026-11-08, on «احتياطي مصر عند مستوى قياسي، فلماذا تقيّد
 * الحكومة إنفاق الدولار؟»: "this article has turned into news reporting instead of being simplified economics class, i had
 * expected this section to be like economics textbooks with graphs, mathematics and everything (but simplified for
 * everyone to understand)"). Beside the text, two parts a textbook has and the section never had, both checked in code:
 *
 *  - `worked`: the calculation the answer rests on, the formula said in words and worked through with the stories' real
 *    figures (or, where they give none for the mechanism, round numbers said to be an illustration). The result is
 *    computed here, never taken from a model, so the arithmetic printed is always right.
 *  - `diagram`: one textbook figure the site draws from a fixed template: supply and demand with one curve shifting, money
 *    flowing into and out of something, or a chain of cause and effect. No picture is generated; the figure's numbers,
 *    where it has any, are held to the sources as a chart's are (verify.mjs).
 *
 * The figures come from the week's stories, as the owner asked on 2026-10-23 when he found explainers priced in invented
 * «وحدات نقدية» to be machine writing.
 */
import { PER_UNIT, isPercentUnit, pointsIn } from "../../src/lib/worked.mjs";
import { moneyOf, movePrinted, normalizeDigits, ungroundedNumbers, whoseMoney } from "./util.mjs";

/**
 * A label at most `max` characters, cut at a word and never inside brackets: the first test lesson printed «…لو توقفت
 * التدفقات الرأسمالية وا» and «تدفقات الاستثمار والقروض (الحساب الرأسمالي والمالي», cut mid-word and mid-bracket, and
 * its critic called the example's name truncated (2026-11-08). The writer is asked for short labels; this is the net.
 */
const text = (v, max) => {
  const s = String(v ?? "").replace(/\s+/g, " ").trim();
  if (s.length <= max) return s;
  let cut = s.slice(0, max).replace(/\s+\S*$/, "");
  const open = cut.lastIndexOf("(");
  if (open > cut.lastIndexOf(")")) cut = cut.slice(0, open);
  return cut.replace(/[\s،,؛:(«-]+$/u, "").trim();
};
const num = (v) => {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const n = Number(normalizeDigits(String(v ?? "")).replace(/[,\s]/g, "").replace(/−/g, "-"));
  return String(v ?? "").trim() && Number.isFinite(n) ? n : null;
};
const decimalsOf = (n) => {
  const s = String(n);
  const i = s.indexOf(".");
  return i < 0 ? 0 : s.length - i - 1;
};
const round = (n, d) => Number(n.toFixed(d));
/** The step a part prints in (the page sets it after that step's first paragraph), or null: the page's default place. */
const sectionOf = (v) => {
  const n = num(v);
  return Number.isInteger(n) && n >= 1 && n <= 4 ? n : null;
};

/** The operations a worked example may carry: how many terms, the sign printed between them, and the result. */
export const WORKED_OPS = {
  // Three at most: a price, less the other price, less what carrying it costs (2026-12-23). The lesson on Brent and American
  // crude wrote that sum in its first draft and was told the operation takes two.
  difference: { terms: [2, 3], sign: "−", sameUnit: true, compute: ([a, ...rest]) => rest.reduce((s, x) => s - x, a) },
  sum: { terms: [2, 6], sign: "+", sameUnit: true, compute: (t) => t.reduce((s, x) => s + x, 0) },
  ratio: { terms: [2, 2], sign: "÷", compute: ([a, b]) => (b ? a / b : null) },
  share: { terms: [2, 2], sign: "÷", percent: true, compute: ([a, b]) => (b ? (a / b) * 100 : null) },
  change: { terms: [2, 2], sameUnit: true, percent: true, compute: ([a, b]) => (a ? ((b - a) / a) * 100 : null) },
  // The rise that brings a level back after a fall of the one term's percent: fall ÷ (100 − fall) × 100. A base effect's
  // lesson rests on it, and its base, 100 less the fall, is a figure no story prints, so the sum could not be shown: the
  // explainer of 10 November cut its own answer («a 23.5% fall needs a 30.7% rise») to «more than 23.5%» (2026-11-10).
  recovery: { terms: [1, 1], percent: true, compute: ([fall]) => (fall > 0 && fall < 100 ? (fall / (100 - fall)) * 100 : null) },
  // A sensitivity applied to a change, a yearly rate over some years (2026-11-24): the European gas explainer of 23
  // November had no form that multiplies, so «0.1 × 8.6% = 0.86%» went into its text as a bare result, and the owner read
  // "a calculation without explaining how it was done and why". Two factors or three, and a percentage in it is a
  // hundredth part whatever it multiplies (multiply(), 2026-12-17).
  product: { terms: [2, 3], sign: "×" },
  // A rate applied to an amount, the rate first: amount × rate ÷ 100, in the amount's unit. Codex, 2026-11-24: a product
  // of «5%» and «200 ريال» gave «1,000 %», since the printed 5 was multiplied as it stood.
  percent_of: { terms: [2, 2], compute: ([rate, amount]) => (amount * rate) / 100 },
  // One growth rate said on the other's basis, compounding and all (2026-12-17): the lesson of 30 October set America's
  // 3.4%, an annualised rate, beside the euro area's 0.4%, one quarter's, and turned both over in its prose («0.84%»,
  // «1.6%», «24%») with no working, since no form here compounds. The four quarters are the operation's, so no figure the
  // stories lack is asked for. Two decimals at least: at one, 12.7% a year gave 3.0%, which compounds to 12.6%.
  per_quarter: { terms: [1, 1], percent: true, rate: true, decimals: 2, words: "نمو الربع = المعدل الذي إذا تكرر أربعة أرباع متتالية بلغ المعدل السنوي", compute: ([r]) => (Math.pow(1 + r / 100, 1 / 4) - 1) * 100 },
  annualized: { terms: [1, 1], percent: true, rate: true, words: "المعدل السنوي = ما يبلغه النمو إذا تكرر نمو الربع أربعة أرباع متتالية", compute: ([r]) => (Math.pow(1 + r / 100, 4) - 1) * 100 },
  // What a sum of money buys after prices have risen, in the money of before (2026-12-23). The lesson on Turkey's minimum wage
  // asked how much a wage of 36,521 liras is worth after a year of 21% inflation; the answer divides by 1.21, a figure no
  // story prints, so the example was refused, and its revision multiplied instead: 7,669 more for the same basket, a sound
  // sum that is not what the wage lost.
  real_value: { terms: [2, 2], words: "القيمة الحقيقية = المبلغ × 100 ÷ (100 + نسبة ارتفاع الأسعار)", compute: ([amount, rise]) => (rise > -100 ? (amount * 100) / (100 + rise) : null) },
  // One part of a whole, from the whole's change and the rest's (2026-12-22): «اقتصاد إيران انكمش 10.8% ومن دون النفط 4%
  // فقط، فكم هوى نفطها؟» (18 December) had no form to put its answer in. The writer worked it in the text, rightly (38% if
  // oil was a fifth, 72% if a tenth), the checks took every figure out, and the piece ran without answering its headline.
  // An effect told for one step of a cause, for the step taken (2026-12-23): Turkey's minimum wage rose 30%, and a study of its
  // central bank gives 0.8 to 1.2 points of inflation for each 10%. The writer multiplied by 3, a figure no story prints; the
  // sum and «2.4 إلى 3.6» were refused and the lesson answered «less than an eighth of the rise».
  scaled: { terms: [3, 3], decimals: 2, words: "الأثر = الأثر المقدَّر × التغيّر الفعلي ÷ التغيّر الذي قُدِّر له الأثر", compute: ([effect, step, taken]) => (step ? (effect * taken) / step : null) },
  weighted_part: { terms: [3, 3], percent: true, words: "تغيّر الجزء = تغيّر الباقي + (تغيّر الكل − تغيّر الباقي) ÷ حصة الجزء من الكل", compute: ([whole, rest, share]) => (share > 0 && share < 100 ? rest + (whole - rest) / (share / 100) : null) },
};

/**
 * Other names for the operations. The reviser, who had never been shown the list, wrote «subtract» for the yen lesson of
 * 19 December, and a right sum (4 − 1.5) was refused for its name; it is shown the list now (write.mjs), and a plain
 * synonym is read as what it means.
 */
const OP_ALIASES = {
  subtract: "difference", subtraction: "difference", minus: "difference", gap: "difference", spread: "difference",
  add: "sum", addition: "sum", plus: "sum", divide: "ratio", division: "ratio", quotient: "ratio",
  multiply: "product", multiplication: "product", times: "product", percentage_change: "change", percent_change: "change", growth: "change",
  weighted_residual: "weighted_part", per_step: "scaled", proportional: "scaled", scale: "scaled", rule_of_three: "scaled",
  deflate: "real_value", deflated: "real_value", purchasing_power: "real_value", real: "real_value",
};
const opOf = (name) => {
  const op = String(name ?? "").trim();
  return Object.hasOwn(WORKED_OPS, op) ? op : Object.hasOwn(OP_ALIASES, op) ? OP_ALIASES[op] : null;
};

/** An amount of something: money, a commodity's measure, shares, area. A percentage of one is `percent_of`'s. */
const AMOUNT_UNIT = /(?:^|\s)(?:ال)?(?:دولار(?:ات)?|ريال(?:ات)?|درهم|دراهم|جنيه(?:ات)?|يورو|دينار|دنانير|ين|يوان|روبية|روبيات|ليرة|ليرات|فرنك|برميل|براميل|طن|أطنان|أوقية|أونصة|سهم|أسهم|متر|أمتار)(?=\s|$)/;

/**
 * The decimals a result keeps: the operation's own, and at least two significant figures. Codex, 2026-11-24: a ratio
 * rounded to one decimal printed «2 ÷ 200 = 0». Four at most.
 */
function resultDecimals(raw, base) {
  if (!raw) return base;
  return Math.min(4, Math.max(base, 1 - Math.floor(Math.log10(Math.abs(raw)))));
}

/**
 * A value made up to illustrate is round: a whole number up to ten or a multiple of five, or a fraction below one with
 * one significant figure (an elasticity of 0.1, a share of 0.3). Until 2026-11-24 only whole numbers passed, so no
 * illustration could carry an elasticity.
 */
const roundIllustration = (v) =>
  Number.isInteger(v) ? Math.abs(v) <= 10 || v % 5 === 0 : Math.abs(v) < 1 && Number(v.toPrecision(1)) === v;
/**
 * In an example invented whole, which the page labels so, the two values a difference or a change compares may also be
 * plain whole numbers of two figures (92 and 94 cents): a price before and after the news is two near numbers, and held
 * to multiples of five it could not be told (2026-12-22, from Codex's branch). Any other invented value stays round.
 */
const plainInvention = (v, op) => roundIllustration(v) || (/^(?:difference|change)$/.test(op) && Number.isInteger(v) && Number(v.toPrecision(2)) === v);

/** The step in an effect's unit, from «لكل» to the end; captured alone, a measure prices are told by. */
const PER_STEP = /\s+(?:لكل|عن كل|مقابل كل)\s+(?:(برميل|طن|أونصة|أوقية|ميغاواط|كيلوواط|سهم|متر|قدم|لتر|غالون|فرد|شخص|عامل|سنة|عام|شهر|يوم)(?=\s|$)(?:\s+(?!لكل|عن كل|مقابل كل)\S+)*?(?=\s+(?:لكل|عن كل|مقابل كل)|$)|.*$)/g;

const UNIT_SCALES = [[/(?<!\S)(?:آلاف|ألف)(?:اً|ًا|ا)?(?!\S)/, 1e3], [/(?<!\S)(?:ملايين|مليون)(?:اً|ًا|ا)?(?!\S)/, 1e6], [/(?<!\S)(?:مليارات|مليار)(?:اً|ًا|ا)?(?!\S)/, 1e9], [/(?<!\S)(?:تريليونات|تريليون)(?:اً|ًا|ا)?(?!\S)/, 1e12]];
const PER_WORD = /(?:^|\s)(?:لكل|عن كل|مقابل كل)\s|\s?\/\s?|\s(?=لل?(?:ألف|مليون|مليار)(?:\s|$))/;
/** The same in a result's unit, where any «للـ» counts too: «دولار للبرميل»، «مليار جنيه للنقطة المئوية». */
const FOR_EACH = /(?:^|\s)(?:لكل|عن كل|مقابل كل)\s+|\s?\/\s?|\sل(?=ل?(?:ألف|مليون|مليار)(?:\s|$))|\sلل(?=[\u0600-\u06ff])/;
/**
 * A unit's scale and what is left of it: «مليار دولار» is 1e9 of «دولار». A scale after «لكل» counts what the amount is for:
 * a price in «دولار لكل مليون وحدة حرارية» is a millionth of a dollar for each unit, never a million dollars (2026-12-23).
 */
function scaleOf(unit) {
  const [head, ...rest] = String(unit ?? "").trim().split(PER_WORD);
  const read = (words) => UNIT_SCALES.reduce((s, [word, factor]) => (word.test(s.base) ? { factor: s.factor * factor, base: s.base.replace(word, " ").replace(/\s+/g, " ").trim() } : s), { factor: 1, base: words.trim() });
  const { factor, base } = read(head);
  return { factor: factor / (rest.length ? read(rest.join(" ").replace(/(?<!\S)لل?(?=ألف|مليون|مليار)/, "")).factor : 1), base };
}

/** What a unit counts: a rate and its size in percent, or an amount with its scale, its thing and its currency. */
function measureOf(unit) {
  const rate = isPercentUnit(unit) ? 1 : pointsIn(unit);
  return rate ? { rate: true, factor: rate, base: "", money: null } : { rate: false, ...scaleOf(unit), money: moneyOf(String(unit ?? "").split(PER_WORD)[0]) };
}

/**
 * The two terms of a ratio or a share on the scales their units give, and the scale of the result's own unit: 500 million
 * dollars over 2 billion is a quarter whatever each calls its currency, 25 basis points are a twentieth of 5%, and 500
 * million over 5 factories is 100 when the result is said in millions. Until 2026-12-23 only two units alike to the letter
 * were put on one scale: «مليون دولار» of «مليار دولار أمريكي» came to 25,000%, and points were never set against a
 * percentage at all (Codex). Returns `{ raw, operands, unit }`, the operands as the working prints them (on the smaller of
 * the two scales), or the reason there is no such sum: two currencies, a part that is a rate of a whole that is an amount.
 */
function onOneScale(op, [a, b], givenUnit) {
  const [x, y] = [a.unit, b.unit].map(measureOf);
  if (op === "share") {
    if (x.rate !== y.rate && (x.rate ? y : x).base && ((x.rate ? y : x).money || AMOUNT_UNIT.test((x.rate ? b : a).unit))) return { reason: `«${a.unit}» من «${b.unit}» ليست حصة: حدّا share من جنس واحد؛ ونسبة من مبلغ لها percent_of` };
    if (x.money && y.money && (x.money !== y.money || (whoseMoney(a.unit) && whoseMoney(b.unit) && whoseMoney(a.unit) !== whoseMoney(b.unit)))) return { reason: `«${a.unit}» و«${b.unit}» عملتان: حوّل إحداهما أولاً` };
  }
  // «مليون دولار لكل نقطة أساس»: what the result is said in, and the one thing it is said for.
  const [head, ...one] = givenUnit.split(FOR_EACH);
  const each = one.join(" ").match(/^\s*(\d+(?:\.\d+)?(?![\d.]))?\s*(.*)$/);
  const [r, said] = [measureOf(head), one.length ? measureOf(each[2]) : null];
  // «دولار للسهم» over a yield in percent: the share is the dividend's own, not what the result is worked out for.
  const per = said && !(y.rate && !said.rate) ? { ...said, factor: said.factor * Number(each[1] ?? 1) } : null;
  let [unit, up, down] = [givenUnit, 1, 1];
  let hundredth = 1;
  if (op === "share") [up, down] = [x.factor, y.factor];
  else {
    // 40 billion dollars over 100 are 400 million dollars, and barrels over tonnes are no percentage: what is one is a share.
    if (isPercentUnit(head) && ((a.unit && !x.rate) || (y.money && !one.length))) return { reason: `«${a.unit}» على «${b.unit}» ليست نسبة مئوية: للحصة share وحدّاها من جنس واحد بوحدتيهما` };
    if (!givenUnit && !x.rate && y.rate && (x.money || AMOUNT_UNIT.test(a.unit))) return { reason: "مبلغ مقسوم على نسبة: اكتب وحدة النتيجة" };
    if (x.money && x.money === y.money && r.money && !per && !PER_WORD.test(a.unit) && !PER_WORD.test(b.unit) && x.base.split(/\s/).length === y.base.split(/\s/).length) return { reason: `مبلغ مقسوم على مبلغ بالعملة نفسها نتيجته عدد («مثل»، «مرة»)، لا «${givenUnit}»` };
    const alike = x.rate !== y.rate ? false : x.rate || (x.money && x.money === y.money) || !x.base !== !y.base ? Boolean(a.unit && b.unit) : x.base.split(/\s/)[0] === y.base.split(/\s/)[0];
    if (!givenUnit && x.rate === y.rate && x.factor !== y.factor && !alike && y.factor !== 1) return { reason: "حدّان بمقياسين مختلفين: اكتب وحدة كل حد ووحدة النتيجة" };
    if (!givenUnit && !alike) unit = a.unit;
    // A figure with no unit of its own is on the result's scale, and nothing says how a count in millions stands to it.
    if (!a.unit && givenUnit && !y.rate && y.factor !== 1) return { reason: "اكتب وحدة الحد الأول" };
    up = !a.unit || (!givenUnit && !alike) ? 1 : x.factor / (r.rate === x.rate || !r.rate ? r.factor : 1);
    // An amount over its rate is the whole it was a part of: 30 billion over 20% are 150 billion, never 1.5. Over points it
    // is what each point costs, and years over a rate (72 ÷ 6) are years.
    if (!per && !x.rate && y.rate && isPercentUnit(b.unit) && (x.money || AMOUNT_UNIT.test(a.unit))) hundredth = 100;
    else if (per) down = per.rate === y.rate ? y.factor / per.factor : 1;
    else if (!y.rate) down = y.factor;
    else down = x.rate && !r.rate ? y.factor : 1;
  }
  const small = hundredth > 1 ? 1 : Math.min(up, down);
  const tidy = (v) => Number(v.toPrecision(12));
  const operands = [tidy((a.value * up) / small), tidy((b.value * (down / hundredth)) / small)];
  const changed = operands[0] !== a.value || operands[1] !== b.value;
  return { raw: WORKED_OPS[op].compute(operands), operands: changed ? operands : null, unit };
}

/** A unit that only counts how often a rate applies: years, quarters, times. Any other unit is an amount of something. */
const TIMES_UNIT = /^(?:ال)?(?:سنة|سنوات|سنتان|سنتين|عام|أعوام|عامان|عامين|ربع|أرباع|فصل|فصول|شهر|شهور|أشهر|شهران|شهرين|أسبوع|أسابيع|أسبوعان|أسبوعين|يوم|أيام|يومان|يومين|ساعة|ساعات|مرة|مرات|مرتان|مرتين|ضعف|أضعاف|مثل|أمثال)(?:اً|ًا|ا)?(?=\s|$)/;
/** A figure its label says is a pure number: an elasticity, a count, or a share written as a fraction. */
const pureNumber = (t) => /مرون|معامل|حساسي|مضاعف|عدد/.test(t.label) || (Math.abs(t.value) <= 1 && /نسبة|حصة|احتمال/.test(t.label));

/**
 * A product as arithmetic has it: every percentage among its factors is a hundredth part. The lesson of 17 December on the
 * dollar multiplied an 80.4% chance by a rise of half a point and got «40.2%» where the answer is 0.4: only «%» was
 * read as a percentage, a percentage of one was refused, and three factors (the chance, the size of the rise, the
 * years it lasts) had no form at all. Returns the result in its unit, with `operands` where the working needs the
 * factors on another scale (basis points), or the `reason` it has none.
 */
function multiply(terms, givenUnit) {
  const per = terms.find((t) => /(?:لكل|عن كل|مقابل كل)\s+(?!1(?![\d.,]))\d/.test(t.unit));
  if (per) return { reason: `«${per.unit}»: اكتب المعامل لكل 1` };
  const points = terms.map((t) => pointsIn(t.unit));
  const rates = terms.map((t, i) => isPercentUnit(t.unit) || points[i] > 0);
  const amounts = terms.filter((t, i) => !rates[i] && t.unit && !PER_UNIT.test(t.unit) && !TIMES_UNIT.test(t.unit));
  const n = rates.filter(Boolean).length;
  const product = (values) => values.reduce((r, v) => r * v, 1);
  const unitIsRate = isPercentUnit(givenUnit) || pointsIn(givenUnit) > 0;
  // Amounts of something multiply their scales too: two million barrels at 80 dollars are 160 million dollars.
  const scale = product(terms.map((t) => scaleOf(t.unit).factor));
  const badScale = () => amounts.length > 0 && Math.abs(scaleOf(givenUnit).factor / scale - 1) > 1e-6 && { reason: `وحدة النتيجة «${givenUnit}» لا تحمل مقياس الحدود (ألف أو مليون أو مليار)` };
  if (!n) return badScale() || { raw: product(terms.map((t) => t.value)), unit: givenUnit };
  if (points.filter(Boolean).length > 1) return { reason: "حدّان بالنقاط لا يُضرب أحدهما في الآخر" };
  const inPercent = terms.map((t, i) => (points[i] ? Number((t.value * points[i]).toFixed(8)) : t.value));
  const operands = (values) => (values.some((v, i) => v !== terms[i].value) ? values : null);
  if (amounts.length) {
    if (unitIsRate) return { reason: `نسبة من مبلغ («${amounts[0].unit}») نتيجتها بوحدة المبلغ، لا نسبة` };
    if (amounts.length > 1 && (!givenUnit || badScale())) return badScale() || { reason: "اكتب وحدة النتيجة" };
    return { raw: product(inPercent) / 100 ** n, unit: amounts.length > 1 ? givenUnit : amounts[0].unit, operands: operands(inPercent) };
  }
  if (givenUnit && !unitIsRate) return { reason: `النتيجة نسبة، لا «${givenUnit}»` };
  const at = points.findIndex(Boolean);
  // With no factor in points, a result asked for in basis points is said in percentage points.
  const unit = at < 0 && pointsIn(givenUnit) === 0.01 ? "نقطة مئوية" : givenUnit || (at >= 0 ? terms[at].unit : "%");
  const size = pointsIn(unit) || 1;
  return { raw: product(inPercent) / 100 ** (n - 1) / size, unit, operands: operands(inPercent.map((v, i) => (i === at ? Number((v / size).toFixed(8)) : v))) };
}

/**
 * A worked example as the writer gave it, made sound, or null: a known operation, the right number of labelled terms
 * with their values, one unit where the sum needs one, and the result computed here and rounded to the inputs' precision
 * (a percentage and a ratio to one decimal). A hypothetical example must use plain numbers (plainInvention()), which
 * the page labels as an illustration.
 */
export const normalizeWorked = (w) => settleWorked(w).worked ?? null;
/**
 * Why the calculator refused an example, said to whoever wrote it, or null (none given, or sound). Until 2026-12-17 a
 * refusal was silent: the example vanished, the log had nothing, and the next editor was asked for "the calculation"
 * again with no word of what had been wrong with the last one.
 */
export const workedRefusal = (w) => settleWorked(w).reason ?? null;

function settleWorked(w) {
  if (!w || typeof w !== "object") return {};
  const no = (reason) => ({ reason });
  const named = opOf(w.op);
  if (!named) return no(`«${text(w.op, 30)}» ليست من العمليات المذكورة في op؛ اختر واحدة منها: ${Object.keys(WORKED_OPS).join("، ")}`);
  // A ratio of two amounts of one thing, asked for in percent, is their share: 40 of 100 billion had printed «0.4%».
  const [first, second] = (Array.isArray(w.terms) ? w.terms : []).map((t) => measureOf(t?.unit));
  const asShare = named === "ratio" && isPercentUnit(text(w.result?.unit, 30)) && second && w.terms.every((t) => text(t?.unit, 40)) && first.rate === second.rate && first.money === second.money && (first.rate || first.money || first.base === second.base);
  if (asShare || named !== w.op) w = { ...w, op: asShare ? "share" : named };
  const op = WORKED_OPS[w.op];
  // An invented money unit («وحدة نقدية») is no unit (the owner, 2026-10-23, called pieces priced in it machine writing; the
  // first Ibn Khaldun dry run of 2026-11-20 used it): the figure stands without one.
  const unitOf = (u) => (/^وحد(?:ة|ات) نقدية$/.test(text(u, 30)) ? "" : text(u, 30));
  // A term the stories do not give (an elasticity, a share) may be `assumed` beside their real figures: it is round, the
  // page marks it, and it is the one figure not held to the stories (2026-11-24). An example of assumed terms only is
  // a hypothetical one.
  const terms = (Array.isArray(w.terms) ? w.terms : [])
    .map((t) => ({ label: text(t?.label, 80), value: num(t?.value), unit: unitOf(t?.unit), ...(t?.assumed === true ? { assumed: true } : {}) }));
  // A term without a figure is refused, never left out: a sum of the rest is another sum.
  if (terms.some((t) => !t.label || t.value === null)) return no("حدّ بلا اسم أو بلا قيمة عددية (الرقم وحده في value والوحدة في unit)");
  if (terms.length < op.terms[0] || terms.length > op.terms[1]) return no(`عدد الحدود ${terms.length}، والعملية ${w.op} تأخذ ${op.terms[0] === op.terms[1] ? op.terms[0] : `من ${op.terms[0]} إلى ${op.terms[1]}`}`);
  if (op.sameUnit && new Set(terms.map((t) => t.unit)).size > 1) return no("حدود هذه العملية تُكتب بوحدة واحدة");
  // A move whose label says its points and whose unit was left empty is in points.
  if (w.op === "product") for (const t of terms) if (!t.unit && /نقط(?:ة|تان|تين) مئوي|نقاط (?:ال)?مئوي|النقاط المئوية/.test(t.label) && !PER_UNIT.test(t.label)) t.unit = "نقطة مئوية";
  const hypothetical = w.hypothetical === true || terms.every((t) => t.assumed);
  if (hypothetical) for (const t of terms) delete t.assumed;
  const unround = terms.find((t) => (hypothetical ? !plainInvention(t.value, named) : t.assumed && !roundIllustration(t.value)));
  if (unround) return no(`القيمة المفترضة ${unround.value} غير مدوّرة (المقبول: 0.1، 0.5، 2، 10)`);
  const product = w.op === "product" ? multiply(terms, unitOf(w.result?.unit ?? "")) : null;
  if (product?.reason) return no(product.reason);
  if (w.op === "real_value" && isPercentUnit(terms[0].unit)) terms.reverse();
  const rateFirst = isPercentUnit(terms[0].unit);
  if (w.op === "real_value" && (rateFirst || !terms[0].unit || !isPercentUnit(terms[1].unit))) return no("حدّا real_value: المبلغ بوحدته، ثم نسبة ارتفاع الأسعار بوحدة %");
  if (w.op === "percent_of" && (!rateFirst || AMOUNT_UNIT.test(terms[0].unit))) return no("أول حدّي percent_of النسبة، بوحدة %");
  if (w.op === "weighted_part" && !terms.every((t) => isPercentUnit(t.unit))) return no("حدود weighted_part الثلاثة نسب بوحدة %: تغيّر الكل، ثم تغيّر الباقي، ثم حصة الجزء");
  // «نقطة مئوية لكل 10%» names the step a second time, and the result is not for each 10%; nor for «لكل زيادة قدرها 10%» or
  // «عن كل عشر نقاط». A measure a price is told by («يورو لكل ميغاواط ساعة») stays, unless it is the step itself.
  if (w.op === "scaled" && terms[1]) terms[0].unit = terms[0].unit.replace(PER_STEP, (cut, measure) => (measure && !terms[1].unit.includes(measure) ? cut : ""));
  if (w.op === "scaled" && (!terms[0].unit || terms[1].unit !== terms[2].unit)) return no("حدود scaled ثلاثة: الأثر المقدَّر بوحدته، ثم التغيّر الذي قُدِّر له الأثر، ثم التغيّر الفعلي، والأخيران بوحدة واحدة");
  // A rate put on another basis is a percentage, and one an economy can have: a level or an index has no such form.
  if (op.rate && (!rateFirst || Math.abs(terms[0].value) >= 100)) return no("حدّ هذه العملية معدل نمو بوحدة %");
  // A share or a ratio of two amounts written on two scales («500 مليون دولار» of «2 مليار دولار») is computed on one:
  // divided as written, 500 ÷ 2 × 100 gave 25,000% where the answer is 25% (2026-11-23). The working prints the figures on
  // that one scale too (`operands`): «500 ÷ 2 × 100 = 25%» was a false line under a true result (Codex, 2026-11-24).
  const quotient = w.op === "ratio" || w.op === "share" ? onOneScale(w.op, terms, unitOf(w.result?.unit ?? "")) : null;
  if (quotient?.reason) return no(quotient.reason);
  const operands = (quotient ?? product)?.operands ?? null;
  const raw = quotient ? quotient.raw : product ? product.raw : op.compute(terms.map((t) => t.value));
  if (raw === null || !Number.isFinite(raw)) return no("لا نتيجة لهذه الحدود");
  // Nothing falls by more than the whole of itself: a share too small for the figures is a wrong assumption.
  if (w.op === "weighted_part" && (raw < -100 || (raw > 100 && terms.some((t) => /انكماش|هبوط|تراجع|انخفاض|نقص/.test(t.label))))) return no(`الحصة ${terms[2].value}% أصغر من أن تحتمل هذه الأرقام: الجزء لا يهبط بأكثر من 100%`);
  // A product keeps the decimals its factors carry between them (0.1 × 8.6 = 0.86), two where a percentage divides it
  // by a hundred (5% of 1,250 is 62.5, never 63); every result at least two significant figures (resultDecimals()). In the
  // thousands a rate of an amount is told as the amount is: 21% of 36,521 liras is 7,669, not 7,669.41 (2026-12-23).
  const hundredths = w.op === "percent_of" || (product && terms.some((t) => isPercentUnit(t.unit) || pointsIn(t.unit)));
  const asTold = Math.min(2, Math.max(...terms.filter((t) => !isPercentUnit(t.unit)).map((t) => decimalsOf(t.value)), 0));
  const base = op.decimals ?? (op.percent || w.op === "ratio" ? 1 : hundredths || w.op === "real_value" ? (Math.abs(raw) >= 1000 ? asTold : 2) : w.op === "product" ? Math.min(2, terms.reduce((s, t) => s + decimalsOf(t.value), 0)) : Math.min(2, Math.max(...terms.map((t) => decimalsOf(t.value)))));
  const decimals = resultDecimals(raw, base);
  const title = text(w.title, 120);
  // The two rate conversions are one fixed operation, said in words here: the writer's first (2026-12-17) came as a
  // programmer types it, «(1 + المعدل السنوي)^(1/4) − 1», which the page cannot set and most readers cannot read.
  const formula = op.words ?? text(w.formula, 200);
  const unit = op.percent
    ? "%"
    : product || quotient
      ? (product ?? quotient).unit
      : w.op === "percent_of" || w.op === "scaled" || w.op === "real_value"
        ? terms[w.op === "percent_of" ? 1 : 0].unit
        : unitOf(w.result?.unit ?? (op.sameUnit ? terms[0].unit : ""));
  const result = { label: text(w.result?.label, 80), unit, value: round(raw, decimals) };
  if (!title || !formula || !result.label) return no("ينقص المثال عنوان أو صيغة أو اسم للنتيجة");
  const vary = varied(w, terms);
  return { worked: { title, formula, op: w.op, terms, ...(operands ? { operands } : {}), result, ...(vary.length ? { vary } : {}), hypothetical, section: sectionOf(w.section) } };
}

/**
 * The same sum under one or two other values of its one assumed term, each result computed here (2026-12-22): how far an
 * answer rests on what was assumed is half of what such a sum teaches. A value that is not round, repeats the first or gives
 * no result is left out. A `scaled` sum with nothing assumed may give the other end of the effect's own range («بين 0.8 و1.2
 * نقطة»), a figure the stories print (groundWorked() holds it to them).
 */
function varied(w, terms) {
  const at = w.op === "scaled" && !terms.some((t) => t.assumed) ? 0 : terms.findIndex((t) => t.assumed);
  if (at < 0 || terms.filter((t) => t.assumed).length > 1 || !Array.isArray(w.vary)) return [];
  // A reviser sends back what it was shown, the value with its result: the value is read, the result computed again.
  const values = [...new Set(w.vary.map((v) => num(v?.value ?? v)))].filter((v) => v !== null && v !== terms[at].value).slice(0, 2);
  return values
    .map((value) => ({ value, result: settleWorked({ ...w, vary: null, terms: terms.map((t, i) => (i === at ? { ...t, value } : t)) }).worked?.result.value }))
    .filter((v) => Number.isFinite(v.result));
}

/**
 * Whether the stories print a move in points under its other names: «25 نقطة أساس» and «ربع نقطة مئوية» are 0.25. The yen
 * lesson's first example (19 December) was dropped for a 0.25 its two stories gave both ways.
 */
export function pointsTold(value, unit, sourceTexts) {
  const size = pointsIn(unit) || (isPercentUnit(unit) ? 1 : 0);
  if (!size || !Number.isFinite(value)) return false;
  return movePrinted(Math.abs(value) * size, sourceTexts);
}

/** The word that says whose a currency is. */
const MONEY_OF_A_COUNTRY = /^(?:سعودي|قطري|عماني|عُماني|يمني|إيراني|أمريكي|أميركي|كندي|أسترالي|نيوزيلندي|تايواني|سنغافوري|مصري|سوداني|سوري|لبناني|تركي|كويتي|بحريني|أردني|عراقي|ليبي|تونسي|جزائري|مغربي|إماراتي|إسترليني|سويسري)$/;
/**
 * Whether a part given in billions is what the stories count in millions: 0.78 of a billion dirhams on «782.7 مليون درهم»
 * (the Watec lesson of 26 December lost its figure for it). A source's figure is looked for whole or divided down to one or
 * more, never to a fraction. The same thing counted, and no other country's money of the same name («ريال سعودي» and «ريال
 * قطري»), half a percent off at most.
 */
export function scaledDown(value, unit, sourceTexts) {
  const { factor, base } = scaleOf(unit);
  const name = { 1e6: "(?:ألف|آلاف)", 1e9: "(?:مليون|ملايين)", 1e12: "(?:مليار|مليارات)" }[factor];
  const [size, [thing, whose = ""]] = [Math.abs(value) * 1000, base.split(/\s/)];
  if (!name || !thing || !(size > 0 && size < 1000)) return false;
  const off = Math.min(0.5 * 10 ** (3 - decimalsOf(value)), 5e-3 * size) + 1e-9;
  const told = new RegExp(`(?<![\\d.,])(\\d+(?:\\.\\d+)?)\\s+${name}\\s+(\\p{L}+)(?:\\s+(\\p{L}+))?`, "gu");
  const another = (said = "") => said !== whose && MONEY_OF_A_COUNTRY.test(said) && (whose ? MONEY_OF_A_COUNTRY.test(whose) : thing === "دولار" && !/^أم(?:ي|)ر(?:ي|)كي$/.test(said));
  return sourceTexts.some((s) => [...normalizeDigits(String(s ?? "")).replace(/٫/g, ".").matchAll(told)].some((m) => m[2] === thing && !another(m[3]) && Math.abs(Number(m[1]) - size) <= off));
}

/**
 * The rates the stories tell in two parts, a reference and the premium put on it, as text a figure can be held to: «سعر مرجعي
 * قدره 2.42% وعلاوة مخاطر من 70 نقطة أساس» is a coupon of 3.12%. The lesson of 27 December on OCP's perpetual bonds worked its
 * reader's yearly income from it (3.12% of 100,000 dirhams, 3,120); no story prints the 3.12, so the example, the figure and
 * both amounts were refused, and it ran on an invented 4%. The first rate has to be named as a reference: a yield told with its
 * spread already holds it («بعائد 4.9% وعلاوة 90 نقطة أساس فوق سندات الخزانة» is 4.9%, and the first version made it 5.8), and
 * no premium that moved adds to anything, nor a country's «علاوة المخاطر» to its central bank's rate (reviews the same day). The words between are a list, never a gap.
 */
const REFERENCE = String.raw`(?:ال)?(?:سعر|معدل)\s+(?:(?:ال)?مرجعي|(?:ال)?أساس|«?(?:سوفر|سايبور|إيبور|يوريبور|ليبور|سونيا|مونيا)»?)`;
const STANDS_AT = String.raw`\s+(?:(?:و(?:هو|هي)|(?:ال)?بالغ(?:ة)?|عند|قدر(?:ه|ها)|مقدار(?:ه|ها)|[يت]بلغ|نحو)\s+){0,2}\(?`;
const PREMIUM = String.raw`(?:ال)?(?:علاوة|هامش)(?:\s+(?:ال)?(?:مخاطر|ائتمان(?:ي|ية)?|إقراض|إضافي(?:ة)?|ثابت(?:ة)?)){0,2}(?:\s+(?:قدر(?:ه|ها)|مقدار(?:ه|ها)|من|[يت]بلغ|بواقع|نحو|عند)){0,2}`;
const IN_POINTS = String.raw`(\d+(?:\.\d+)?)\s+(?:نقطة|نقاط)\s+(أساس|مئوية)`;
const JOINED = String.raw`\s*%\)?\s*،?\s*(?:و|زائد\s+|مع\s+|(?:و?[يت]?ضاف|مضاف(?:اً|ًا|ة|ةً)?)\s+إلي(?:ه|ها)\s+)`;
const MOVED = /(?<!\p{L})[وفبل]{0,2}(?:ال)?[يت]?(?:ارتف|رتفع|تراجع|انخف|نخفض|زاد|زياد|زيد|هبط|هبوط|صعد|صعود|اتس|تسع|تقلص|قلص|خفض|رفع|ضاق|أقل|أعلى|أدنى)/u;
const BUILT = [
  [new RegExp(`(?<!\\p{L})[وبف]?${REFERENCE}${STANDS_AT}(\\d+(?:\\.\\d+)?)${JOINED}(?!ال|(?:علاوة|هامش)\\s+ال)${PREMIUM}\\s+${IN_POINTS}`, "gu"), 1, 2, 3],
  [new RegExp(`(?<!\\p{L})[وب]?${PREMIUM}\\s+${IN_POINTS}\\s+(?:فوق|على)\\s+${REFERENCE}${STANDS_AT}(\\d+(?:\\.\\d+)?)\\s*%`, "gu"), 3, 1, 2],
];
export function builtRates(sourceTexts) {
  const rates = sourceTexts.flatMap((source) => {
    const told = normalizeDigits(String(source ?? "")).replace(/٫/g, ".");
    const standing = (m) => !MOVED.test(told.slice(0, m.index).split(/[،؛:.؟!\n]/).at(-1));
    return BUILT.flatMap(([shape, rate, points, name]) => [...told.matchAll(shape)].filter(standing).map((m) => Number(m[rate]) + Number(m[points]) / (m[name] === "أساس" ? 100 : 1)));
  });
  return [...new Set(rates.map((v) => Number(v.toFixed(4))))].map((v) => `${v}%`).join(" ");
}

/** What each side gives to the whole's change in a weighted_part sum: the rest's points, and the part's. */
export function contributions(worked) {
  if (worked?.op !== "weighted_part") return [];
  const [whole, rest, share] = worked.terms.map((t) => t.value);
  const ofRest = rest * (1 - share / 100);
  return [round(ofRest, 1), round(whole - ofRest, 1)];
}

/** The figures code computed from an assumed term: sayable in the text, and in a figure, only under the assumption. */
export function assumedResults(worked) {
  if (!worked || worked.hypothetical || !worked.terms.some((t) => t.assumed)) return [];
  return [worked.result.value, ...(worked.vary ?? []).flatMap((v) => [v.value, v.result]), ...worked.terms.filter((t) => t.assumed).map((t) => t.value), ...contributions(worked)].filter(Number.isFinite);
}

/**
 * A `scaled` sum's other end of the range, kept only when the stories print it («بين 0.8 و1.2 نقطة», or 80 and 120 basis
 * points): before anything else is held to the sum, since a title may say both ends («من 1.5 إلى 3.6 نقطة»).
 */
export function groundVary(worked, sourceTexts) {
  if (worked?.op !== "scaled" || !worked.vary || worked.hypothetical || worked.terms.some((t) => t.assumed)) return worked;
  const { vary, ...rest } = worked;
  const told = vary.filter((v) => !ungroundedNumbers(String(v.value), sourceTexts, { ignoreYears: false, everyFigure: true }).length || pointsTold(v.value, worked.terms[0].unit, sourceTexts));
  return told.length ? { ...rest, vary: told } : rest;
}

/**
 * A worked example held to the stories (verify.mjs, and the reviser's own answer in write.mjs): every figure it gives as
 * theirs, read as a chart's values are, and the words it prints. `{ worked }` when it stands, `{ worked: null, reason }`
 * when it does not. A probability or a share written as a fraction (0.804) where the stories print the percentage (80.4%) is
 * that percentage, when the result comes out the same: the dollar lesson's critic asked for it "as a fraction", and the
 * checks then dropped the corrected example for a figure in no story. A figure the stories give that multiplies a
 * percentage with no unit of its own cannot be computed safely (half a point, or half of it?), so its unit is asked for.
 */
export function groundWorked(given, stories, results = null) {
  const sourceTexts = [...stories, builtRates(stories)];
  let worked = groundVary(given, sourceTexts);
  if (!worked || worked.hypothetical) return { worked: worked ?? null };
  const computed = results ?? lessonResults(worked).join(" ");
  const unknown = (value) => ungroundedNumbers(String(value), sourceTexts, { ignoreYears: false, everyFigure: true }).length > 0;
  const hundred = (v) => Number((v * 100).toFixed(6));
  const asPercent = (t) => !t.assumed && !t.unit && Math.abs(t.value) > 0 && Math.abs(t.value) < 1 && unknown(t.value) && !unknown(hundred(t.value));
  if (worked.terms.some(asPercent)) {
    const again = normalizeWorked({ ...worked, terms: worked.terms.map((t) => (asPercent(t) ? { ...t, value: hundred(t.value), unit: "%" } : t)) });
    if (again?.result.value === worked.result.value && again.result.unit === worked.result.unit) worked = again;
  }
  const told = worked.terms.filter((t) => !t.assumed && unknown(t.value) && !pointsTold(t.value, t.unit, sourceTexts) && !scaledDown(t.value, t.unit, sourceTexts)).map((t) => t.value);
  const bad = [...new Set([...told, ...ungroundedNumbers(lessonText(worked), [...sourceTexts, computed, assumedResults(worked).join(" ")])])];
  // «1.2 × 3» for a rise of 30% where the study speaks of each 10%: the 3 is the two stories' figures divided, and has its own form.
  const times = worked.op === "product" && worked.terms.find((t) => !t.unit && t.value > 1 && told.includes(t.value));
  if (bad.length) return { worked: null, reason: `ungrounded values ${bad.join(", ")}${times ? `؛ إن كان ${times.value} ناتج قسمة رقمين من القصص (أثر مذكور لكل 10% وتغيّر بلغ 30%) فاستعمل scaled بحدوده الثلاثة` : ""}` };
  const bare = worked.op === "product" && worked.terms.some((t) => isPercentUnit(t.unit) || pointsIn(t.unit)) && worked.terms.find((t) => !t.unit && !t.assumed && !pureNumber(t));
  if (bare) return { worked: null, reason: `«${bare.label}» (${bare.value}) بلا وحدة: اكتب وحدته (نقطة مئوية، سنوات)` };
  return { worked };
}

/** The critic of an essay asking for a sum to go (verify.mjs, 2026-12-24): one made up beside a story that shows the thing itself. */
const USELESS_SUM = /حساب لا يفيد/;
export const uselessSum = (issues) => (issues ?? []).some((i) => USELESS_SUM.test(String(i)));

/** The editor's problems that ask for the calculation: its name in the draft, or the labels of the checks and the critic. */
export const asksForWorked = (issues) => (issues ?? []).some((i) => !USELESS_SUM.test(String(i)) && /\bworked\b|المثال المحسوب|مثالاً? محسوباً?|حساب بلا شرح|حساب في المتن/.test(String(i)));

/**
 * What is wrong with a reviser's worked example, or null: refused by the calculator, its figures not the stories', or
 * asked for and not given while the draft has none. The reviser is told once, inside its own call (write.mjs), so a
 * slip of form (a fraction, a missing unit) is corrected there and not lost (2026-12-17).
 */
export function workedFault(answer, { draft, issues, sourceTexts }) {
  const reason = workedRefusal(answer?.worked) ?? groundWorked(normalizeWorked(answer?.worked), sourceTexts).reason;
  if (reason) return `"worked" was refused by the calculator (${reason})`;
  if (!normalizeWorked(answer?.worked) && !draft?.worked && asksForWorked(issues)) return 'a problem asks for the calculation and "worked" is empty: give it there, or take out of the text every result, share or size that rests on it';
  return null;
}

/** What a price does round a piece of news about something still to come (src/lib/figures.mjs path()). */
export const PATH_SHAPES = ["priced_in", "gradual", "overshoot", "fade"];

const SHIFTS = new Set(["demand_up", "demand_down", "supply_up", "supply_down"]);
const CONTROLS = new Set(["floor", "ceiling"]);
const WEDGES = new Set(["tax", "subsidy"]);

/**
 * The textbook curves the site draws as shapes (src/lib/figures.mjs): what each may mark, and its second curve. The
 * owner, 2026-11-20, asking why a tax wedge, the Card–Krueger minimum wage and the textbook curves could not be drawn:
 * they had never been built, and with three templates the writer drew a chain of boxes in 9 of the 10 lessons since
 * 8 November, the oil-surplus explainer, a supply-and-demand story, included.
 */
export const CURVE_SHAPES = {
  laffer: { marks: ["peak", "left", "right"] },
  kuznets: { marks: ["peak", "left", "right"] },
  phillips: { second: true, longRun: true },
  ppf: { marks: ["inside", "on", "outside"], second: true },
  lorenz: { second: true },
  diminishing: {},
  yield_curve: { variants: ["normal", "flat", "inverted"], second: true },
  j_curve: { marks: ["bottom", "end"] },
  value_function: { marks: ["gain", "loss"] },
};

/** Whether every value is an integer: a made-up schedule uses whole numbers, said to be an illustration. */
const whole = (values) => values.every((v) => Number.isInteger(v));

/**
 * A schedule's rows sorted by price, its demand falling and its supply rising as the price rises, and where the two
 * meet, found by code between the two rows where the excess demand changes sign; null when the rows do not cross.
 */
export function scheduleEquilibrium(rows) {
  for (let i = 0; i < rows.length - 1; i += 1) {
    const [a, b] = [rows[i], rows[i + 1]];
    const ea = a.demand - a.supply;
    const eb = b.demand - b.supply;
    if (ea === 0) return { price: a.price, quantity: a.demand };
    if (ea > 0 && eb <= 0) {
      const f = ea / (ea - eb);
      return { price: a.price + f * (b.price - a.price), quantity: a.demand + f * (b.demand - a.demand) };
    }
  }
  const last = rows.at(-1);
  return last && last.demand === last.supply ? { price: last.price, quantity: last.demand } : null;
}

/**
 * A diagram as the writer gave it, made sound, or null. The templates the site draws (src/components/Diagram.astro, its
 * geometry in src/lib/figures.mjs):
 *  - supply_demand: the price on the vertical axis, the quantity on the horizontal, a supply and a demand curve named,
 *    and ONE mechanism (a figure with nothing happening explains nothing): a curve shifting (`shift`, and `shift2` for
 *    the other curve when both move), a price held above or below the market's (`control`: a floor such as a minimum
 *    wage, or a ceiling such as a capped fuel price, with the gap it opens), or a tax or a subsidy between what buyers
 *    pay and sellers keep (`wedge`, with the trades it costs);
 *  - schedule: three to eight rows of prices with the quantities demanded and supplied, plotted, and the equilibrium
 *    computed here (the stories' figures, or whole numbers said to be an illustration);
 *  - curve: one of the field's named curves drawn as its shape (CURVE_SHAPES), its axes and points named by the writer;
 *  - flows: what flows into something and out of it (one to three each, with the stories' values and one unit), and the
 *    net, computed here;
 *  - gap: two levels of one measure (two countries' rates, two prices), once or before and after, the distance computed here;
 *  - parts: a whole and the parts that make it (a contraction and what each sector gave to it);
 *  - path: a price over time round a piece of news and the event it announces, moved before the event happens;
 *  - chain: two to five short steps, cause to effect: the last resort, for a sequence of events no graph shows.
 * The three before the chain came on 2026-12-22 (the owner: "it could only draw demand-offer type of graphs?"): of the 17
 * lessons since 8 November 10 had drawn the chain, 5 supply and demand and 2 nothing, while their questions were as often
 * why a gap between two rates did not close, what a total was made of, or why a price moved before its cause.
 */
export function normalizeDiagram(d) {
  if (!d || typeof d !== "object") return null;
  const title = text(d.title, 120);
  const caption = text(d.caption, 220);
  const section = sectionOf(d.section);
  if (!title) return null;
  if (d.type === "supply_demand") {
    const base = { type: "supply_demand", title, caption, section, price: text(d.price, 50), quantity: text(d.quantity, 50), supply: text(d.supply, 40), demand: text(d.demand, 40) };
    if (!base.price || !base.quantity || !base.supply || !base.demand) return null;
    const c = d.control && typeof d.control === "object" && CONTROLS.has(d.control.kind) ? d.control : null;
    const control = c && text(c.label, 40) ? { kind: c.kind, label: text(c.label, 40), gap: text(c.gap, 30) || (c.kind === "floor" ? "فائض" : "عجز") } : null;
    const w = d.wedge && typeof d.wedge === "object" && WEDGES.has(d.wedge.kind) ? d.wedge : null;
    const wedge = w && text(w.label, 40) ? { kind: w.kind, label: text(w.label, 40), lost: text(w.lost, 30) || "صفقات ضائعة" } : null;
    // One mechanism a figure: a floor and a tax at once is two lessons; a shift given beside either is dropped.
    if (control && wedge) return null;
    if (control || wedge) return { ...base, shift: null, shift2: null, control, wedge };
    const shift = SHIFTS.has(d.shift) ? d.shift : null;
    if (!shift) return null;
    const curveOf = (s) => s.split("_")[0];
    const shift2 = SHIFTS.has(d.shift2) && curveOf(d.shift2) !== curveOf(shift) ? d.shift2 : null;
    return { ...base, shift, shift2, control: null, wedge: null };
  }
  if (d.type === "schedule") {
    const rows = (Array.isArray(d.rows) ? d.rows : [])
      .map((r) => ({ price: num(r?.price), demand: num(r?.demand), supply: num(r?.supply) }))
      .filter((r) => r.price !== null && r.demand !== null && r.supply !== null && r.price >= 0 && r.demand >= 0 && r.supply >= 0)
      .sort((a, b) => a.price - b.price)
      .filter((r, i, all) => i === 0 || r.price !== all[i - 1].price);
    if (rows.length < 3 || rows.length > 8) return null;
    // A schedule that teaches the law of demand and supply: demand never rises with the price, supply never falls.
    for (let i = 1; i < rows.length; i += 1) if (rows[i].demand > rows[i - 1].demand || rows[i].supply < rows[i - 1].supply) return null;
    const hypothetical = d.hypothetical === true;
    const values = rows.flatMap((r) => [r.price, r.demand, r.supply]);
    if (hypothetical && !whole(values)) return null;
    const eq = scheduleEquilibrium(rows);
    if (!eq) return null;
    const decimals = Math.min(2, Math.max(...values.map(decimalsOf)));
    // The point where the lines cross keeps its own decimals, to two: rounded to the rows' whole numbers, a crossing at
    // a price of 1.5 was drawn and captioned at 2, where the table itself shows demand of 2 and supply of 6 (2026-11-23).
    const eqDecimals = Math.max(decimals, decimalsOf(round(eq.price, 2)), decimalsOf(round(eq.quantity, 2)));
    const fig = { type: "schedule", title, caption, section, price: text(d.price, 40), quantity: text(d.quantity, 40), priceUnit: text(d.price_unit ?? d.priceUnit, 24), quantityUnit: text(d.quantity_unit ?? d.quantityUnit, 24), rows, equilibrium: { price: round(eq.price, eqDecimals), quantity: round(eq.quantity, eqDecimals) }, hypothetical };
    return fig.price && fig.quantity ? fig : null;
  }
  if (d.type === "curve") {
    const shape = CURVE_SHAPES[d.shape] ? d.shape : null;
    if (!shape) return null;
    const spec = CURVE_SHAPES[shape];
    const fig = { type: "curve", shape, title, caption, section, x: text(d.x, 36), y: text(d.y, 36), label: text(d.label, 40) };
    if (!fig.x || !fig.y || !fig.label) return null;
    if (spec.variants) fig.variant = spec.variants.includes(d.variant) ? d.variant : spec.variants[0];
    const marks = (Array.isArray(d.marks) ? d.marks : []).map((m) => ({ at: m?.at, label: text(m?.label, 40) })).filter((m, i, all) => spec.marks?.includes(m.at) && m.label && all.findIndex((n) => n.at === m.at) === i);
    if (marks.length) fig.marks = marks.slice(0, 3);
    if (spec.second && d.second && typeof d.second === "object" && text(d.second.label, 40)) {
      const variant = spec.variants ? (spec.variants.includes(d.second.variant) && d.second.variant !== fig.variant ? d.second.variant : null) : undefined;
      if (variant !== null) fig.second = { label: text(d.second.label, 40), ...(variant ? { variant } : {}) };
    }
    if (spec.longRun && d.long_run && typeof d.long_run === "object" && text(d.long_run.label, 40)) fig.longRun = { label: text(d.long_run.label, 40) };
    return fig;
  }
  if (d.type === "flows") {
    const side = (list) => (Array.isArray(list) ? list : []).map((f) => ({ label: text(f?.label, 70), value: num(f?.value) })).filter((f) => f.label && f.value !== null && f.value >= 0).slice(0, 3);
    const inflows = side(d.inflows);
    const outflows = side(d.outflows);
    const center = text(d.center, 50);
    if (!inflows.length || !outflows.length || !center) return null;
    const decimals = Math.min(4, Math.max(...[...inflows, ...outflows].map((f) => decimalsOf(f.value))));
    const net = round(inflows.reduce((s, f) => s + f.value, 0) - outflows.reduce((s, f) => s + f.value, 0), decimals);
    return { type: "flows", title, caption, section, center, unit: text(d.unit, 30), inflows, outflows, net };
  }
  if (d.type === "gap") {
    // Two levels of one measure side by side, once or before and after, the distance between them computed here.
    const names = { low: text(d.low, 40), high: text(d.high, 40) };
    const points = (Array.isArray(d.points) ? d.points : []).map((p) => ({ label: text(p?.label, 50), low: num(p?.low), high: num(p?.high) })).slice(0, 3);
    if (!names.low || !names.high || !points.length || points.some((p) => !p.label || p.low === null || p.high === null || p.low < 0 || p.high <= p.low)) return null;
    // Four decimals, as a price in dinars needs three: at two, 0.306 beside 0.309 had a gap of nothing.
    const decimals = Math.min(4, Math.max(...points.flatMap((p) => [decimalsOf(p.low), decimalsOf(p.high)])));
    return { type: "gap", title, caption, section, unit: text(d.unit, 30), ...names, points: points.map((p) => ({ ...p, gap: round(p.high - p.low, decimals) })) };
  }
  if (d.type === "parts") {
    // A whole and the two to four parts that make it, all moving one way; one part may be left for code to find.
    const whole = { label: text(d.whole?.label, 60), value: num(d.whole?.value) };
    const parts = (Array.isArray(d.parts) ? d.parts : []).map((p) => ({ label: text(p?.label, 60), value: num(p?.value) }));
    if (!whole.label || !whole.value || parts.length < 2 || parts.length > 4 || parts.some((p) => !p.label)) return null;
    const open = parts.filter((p) => p.value === null);
    if (open.length > 1) return null;
    const known = parts.reduce((s, p) => s + (p.value ?? 0), 0);
    const decimals = Math.min(4, Math.max(decimalsOf(whole.value), ...parts.map((p) => decimalsOf(p.value ?? 0))));
    if (open.length) Object.assign(open[0], { value: round(whole.value - known, decimals), rest: true });
    // The parts make the whole (to the rounding of the figures given), and pull the same way.
    else if (Math.abs(known - whole.value) > 0.06 * parts.length * 10 ** -(decimals - 1)) return null;
    if (parts.some((p) => !p.value || Math.sign(p.value) !== Math.sign(whole.value))) return null;
    return { type: "parts", title, caption, section, unit: text(d.unit, 30), whole, parts };
  }
  if (d.type === "path") {
    // A price over time round a piece of news and the event it announces: what expectation does to it.
    const shape = PATH_SHAPES.includes(d.shape) ? d.shape : null;
    const fig = { type: "path", shape, direction: d.direction === "down" ? "down" : "up", title, caption, section, y: text(d.y, 40), news: text(d.news, 60), event: text(d.event, 60) };
    if (!shape || !fig.y || !fig.news || !fig.event) return null;
    if (shape === "overshoot") fig.level = text(d.level, 40) || "المستوى البعيد";
    return fig;
  }
  if (d.type === "chain") {
    const steps = (Array.isArray(d.steps) ? d.steps : []).map((s) => text(s, 60)).filter(Boolean);
    return steps.length >= 2 && steps.length <= 5 ? { type: "chain", title, caption, section, steps } : null;
  }
  return null;
}

/** The figures of a lesson's parts that must come from the stories: a real worked example's, and a flow's. */
export function lessonNumbers(part) {
  if (!part) return [];
  if (part.terms) return part.hypothetical ? [] : part.terms.filter((t) => !t.assumed).map((t) => t.value);
  if (part.type === "flows") return [...part.inflows, ...part.outflows].map((f) => f.value);
  // A schedule of the stories' prices and quantities is held to them as a flow is; a made-up one is labelled so.
  if (part.type === "schedule") return part.hypothetical ? [] : part.rows.flatMap((r) => [r.price, r.demand, r.supply]);
  if (part.type === "gap") return part.points.flatMap((p) => [p.low, p.high]);
  if (part.type === "parts") return [part.whole.value, ...part.parts.filter((p) => !p.rest).map((p) => p.value)];
  return [];
}

/**
 * The figure's values the stories do not give (verify.mjs), each a reason to drop it. Two are theirs though not printed: a
 * level one printed move away from its neighbour («رفع الفائدة 25 نقطة أساس إلى 1.5%» gives 1.25%, the level before), and a
 * part of a whole the worked example computed from its assumed share, which marks the figure `assumed`. A third is the example the
 * text supposes (`supposed`: `gives(value, unit)` and `told(value, unit)`, verify.mjs), in the example's own currency: a price and
 * what is paid for it, a cost of 109 lira made of 39 and 70. The page says whose amounts they are (the figure is marked
 * `supposed`), unless the stories tell every one of them as money: Brent's two prices stay the market's when a lesson's
 * trader buys at one of them; a 39 beside a story's rate of 39% stays the example's.
 */
export function diagramFaults(diagram, worked, sourceTexts, supposed = null) {
  const unknown = (v) => ungroundedNumbers(String(v), sourceTexts, { ignoreYears: false, everyFigure: true }).length > 0 && !scaledDown(v, diagram?.unit, sourceTexts);
  if (diagram) delete diagram.supposed;
  if (supposed && (diagram?.type === "gap" || diagram?.type === "parts")) {
    const { factor } = scaleOf(diagram.unit);
    const sums = lessonNumbers(diagram).map((v) => Math.abs(v) * factor);
    if (sums.length && sums.every((v) => supposed.gives(v, diagram.unit)) && !sums.every((v) => supposed.told(v, diagram.unit))) {
      diagram.supposed = true;
      return [];
    }
  }
  if (diagram?.type === "gap") {
    const levels = (side) => diagram.points.map((p) => p[side]);
    const moved = (v, side) => levels(side).some((other) => other !== v && !unknown(other) && pointsTold(round(other - v, 4), "نقطة مئوية", sourceTexts));
    const bad = [...new Set(["low", "high"].flatMap((side) => levels(side).filter((v) => unknown(v) && !(/^(?:%|نقطة|نقاط)/.test(diagram.unit) && moved(v, side)))))];
    return bad;
  }
  if (diagram?.type === "parts") {
    // By size, whatever the sign: a fall is told as «انكمش 10.8» in one part of a page and as −10.8 in another.
    const fromSum = assumedResults(worked).concat(contributions(worked)).map(Math.abs);
    const { whole, parts } = diagram;
    // The remainder is this code's own even when it comes back filled in: the reviser is shown the figure with it.
    const strange = parts.filter((p) => !p.rest && unknown(p.value) && !fromSum.includes(Math.abs(p.value)));
    if (strange.length === 1 && !parts.some((p) => p.rest)) {
      const others = parts.reduce((s, p) => (p === strange[0] ? s : s + p.value), 0);
      if (Math.abs(whole.value - others - strange[0].value) < 1e-6) strange[0].rest = true;
    }
    // A hundred percent is the whole of anything, printed or not.
    const bad = lessonNumbers(diagram).filter((v, i) => unknown(v) && !(i === 0 && v === 100 && isPercentUnit(diagram.unit)));
    const left = bad.filter((v) => !fromSum.includes(Math.abs(v)));
    if (bad.length && !left.length && worked?.terms.some((t) => t.assumed)) diagram.assumed = true;
    return [...new Set(left)];
  }
  return [...new Set(lessonNumbers(diagram).filter(unknown))];
}

/**
 * The words a lesson's part prints beside its figures (its title, caption, labels and steps), held to the stories as a
 * chart's title and labels are (verify.mjs): a caption is printed on the page, and only the values had been checked.
 * Never the formula, whose constants («× 100») are no facts, and nothing of a hypothetical example, which is made up and
 * labelled so.
 */
export function lessonText(part) {
  if (!part || part.hypothetical) return "";
  return partLabels(part).join(" ");
}

/** Every word a lesson part prints: its title, caption and labels, of whichever template (lessonText, the page's layout). */
export function partLabels(part) {
  if (!part) return [];
  return [
    part.title, part.caption, part.center, part.price, part.quantity, part.supply, part.demand, part.result?.label,
    part.control?.label, part.control?.gap, part.wedge?.label, part.wedge?.lost, part.priceUnit, part.quantityUnit,
    part.x, part.y, part.label, part.second?.label, part.longRun?.label, ...(part.marks ?? []).map((m) => m.label),
    ...(part.terms ?? []).map((t) => t.label), ...(part.inflows ?? []).map((f) => f.label), ...(part.outflows ?? []).map((f) => f.label),
    ...(part.steps ?? []), part.low, part.high, part.whole?.label, part.news, part.event, part.level,
    ...(part.points ?? []).map((p) => p.label), ...(part.parts ?? []).map((p) => p.label),
  ].filter(Boolean);
}

/**
 * What code computed from figures already held to the stories (the example's result, the flows' difference, a
 * schedule's equilibrium): grounded by construction.
 */
export function lessonResults(...parts) {
  // A result that rests on an assumed term is an illustration's, said in the text as one («لو…»), as a hypothetical's is.
  return parts.flatMap((p) => (p && !p.hypothetical && !p.supposed && !(p.terms ?? []).some((t) => t.assumed) ? [p.result?.value, ...(p.op === "scaled" ? (p.vary ?? []).map((v) => v.result) : []), p.net, p.equilibrium?.price, p.equilibrium?.quantity, ...(p.points ?? []).map((q) => q.gap), ...(p.assumed ? [] : (p.parts ?? []).filter((q) => q.rest).map((q) => q.value))] : [])).filter((v) => Number.isFinite(v));
}

/**
 * The other rates a piece prints, put on the basis its worked example teaches: grounded, since code computes each from a
 * figure the piece prints and the stories hold. The growth lesson written again on 2026-12-17 said the second quarter's
 * 0.6% overtook America's rate «by the same sum», its critic asked for the figure, the reviser gave it (2.4%), and the
 * piece was thrown away for a figure in no source.
 */
export function sameBasis(worked, prose) {
  if (!WORKED_OPS[worked?.op]?.rate) return [];
  const rates = [...normalizeDigits(String(prose ?? "")).matchAll(/([-−]?)(?<![\d.,])(\d+(?:\.\d+)?)\s*%/g)].map((m) => Number(m[2]) * (m[1] ? -1 : 1));
  return [...new Set(rates)].map((value) => normalizeWorked({ title: "-", formula: "-", op: worked.op, terms: [{ label: "-", value, unit: "%" }], result: { label: "-" } })?.result.value).filter((v) => Number.isFinite(v));
}

/**
 * An example the text says it invents, by name: «ولنفترض أن…»، «في مثالنا»، «في هذا المثال», or a sentence that opens on
 * «على افتراض أن…» with a figure of its own («وعلى افتراض أن الأسرة تنفق 1000 جنيه…»). A bare «لو» is any condition, «على سبيل
 * المثال» and «المثال الأبرز تركيا» name cases of the news, and «على افتراض…» further on is what a forecast rests on (all 8
 * of the archive's; with it here an analysis's conditions were left out of choppedProse()'s count until 2026-12-25).
 */
export const NAMED_EXAMPLE = /(?<![\p{L}\p{M}])(?:[وفب]?(?:لنفترض|نفترض|افترضنا?|مثالنا)|[وف]?في\s+(?:هذا\s+)?المثال|المثال\s+(?:نفسه|السابق))(?![\p{L}\p{M}])|(?:^|[.؟!]\s+)[وف]?(?:بافتراض|على\s+افتراض)\s+أن(?![\p{M}])[^.؟!]{0,80}\d/u;
/** An explainer's sentence that works through a hypothesis («لو…»، «بافتراض…»): the text's own illustrations. */
export const HYPOTHESIS = /(?<![\p{L}\p{M}])(?:و|ف)?(?:لو|لنفترض|نفترض|افترض|افترضنا|بافتراض|على افتراض|فلنفترض)(?![\p{L}\p{M}])/u;

/**
 * A calculation worked in an explainer's text that no worked example shows: a sentence that works through a hypothesis
 * and prints a figure that is the product or the quotient (or that × 100) of two others it prints, other than the
 * worked example's own result. The European gas explainer of 2026-11-23 printed «ولو افترضنا للتوضيح أن هذه المرونة 0.1، فإن
 * صعود السعر 8.6% لا يجلب سوى نحو 0.86%…», the critic's own suggested sum pasted by the last mend, and the owner read
 * "a calculation without explaining how it was done and why". The worked example prints the formula in words, each
 * figure, the working and the result. Only a hypothesis's sentence is read: over the archive's 620 news stories a bare
 * relation among a sentence's figures matched 117 (clock times, coincidences), and among the 52 explainers a hypothesis
 * sentence with one matched 2, this one and Berkshire's buyback illustration, both without a worked example.
 * Returns the sentences found, each with the relation.
 */
export function textArithmetic(draft) {
  if (!draft) return [];
  // A piece with a worked example may say its result in words, never work a second sum: Codex (2026-11-24) found any
  // worked example, however unrelated, silenced the check, so a last mend could still add the gas piece's bare sum.
  const said = draft.worked ? [draft.worked.result?.value].filter(Number.isFinite) : [];
  // The box's own figures retold, in any order («0.86 ÷ 8.6 = 0.1»), are its sum said in words, not a second one.
  const own = draft.worked ? [...said, ...(draft.worked.terms ?? []).map((t) => t.value), ...(draft.worked.operands ?? [])].filter(Number.isFinite) : [];
  const sentences = `${draft.lede ?? ""}\n${draft.body ?? ""}`.split(/(?<=[.؟!])\s+|\n+/).filter((s) => s.trim() && !/^\s*#/.test(s) && HYPOTHESIS.test(s));
  const found = [];
  for (const sentence of sentences) {
    const figures = [...normalizeDigits(sentence).matchAll(/(?<![\d.,])\d+(?:,\d{3})*(?:\.\d+)?(?!\d)/g)]
      .map((m) => ({ raw: m[0], v: Number(m[0].replace(/,/g, "")), d: decimalsOf(m[0].replace(/,/g, "")) }))
      // A year is no figure of the sum; 0, 1 and 100 make trivial ones.
      .filter((f) => Number.isFinite(f.v) && !(Number.isInteger(f.v) && f.v >= 1900 && f.v <= 2100));
    const near = (x, c) => Math.abs(x - c.v) <= Math.max(0.5 * 10 ** -c.d, 0.005 * Math.abs(c.v));
    let relation = null;
    for (const a of figures) for (const b of figures) for (const c of figures) {
      if (relation || a === b || b === c || a === c || c.v === a.v || c.v === b.v || a.v === b.v || c.v === 100 || [a.v, b.v].some((v) => v === 0 || v === 1 || v === 100) || said.some((r) => near(r, c)) || [a, b, c].every((x) => own.some((v) => near(v, x)))) continue;
      if (near(a.v * b.v, c)) relation = `${a.raw} × ${b.raw} = ${c.raw}`;
      else if (near(a.v / b.v, c)) relation = `${a.raw} ÷ ${b.raw} = ${c.raw}`;
      else if (near((a.v / b.v) * 100, c)) relation = `${a.raw} ÷ ${b.raw} × 100 = ${c.raw}`;
    }
    if (relation) found.push({ sentence: sentence.trim(), relation });
  }
  return found;
}

/** A size said in words, «أقل من ثلث»، «نحو ضعفي»: what a calculation gives and no figure in the sentence shows. */
const SIZE_IN_WORDS = /(?<![\p{L}\p{M}])(?:من|نحو|قرابة|حوالي|إلا|سوى|إلى|يعادل|تعادل|يساوي|تساوي|يبلغ|تبلغ|يتجاوز|تتجاوز)\s+(?:نصف|ثلث|ثلثي|ثلثَي|ربع|خُمس|خُمسي|خُمسَي|سدس|سُدس|عُشر|ضعفي|ضعفَي|ضعفين|أضعاف|مثلي|مثلَي|أمثال)(?![\p{L}\p{M}])/u;
const IF_SENTENCE = /(?<![\p{L}\p{M}])(?:و|ف)?إذا(?![\p{L}\p{M}])/u;

/**
 * The results a lesson with no worked example states under a condition, in figures (textArithmetic()) or in words:
 * «فإذا بقي الرفع عامين…، فأقصى ما يبرره التكافؤ أقل من ثلث صعود المؤشر», which a mend wrote on 17 December in place of the
 * calculation it had been asked for. Read only where a calculation is known to be missing (run.mjs): over the 55 published
 * lessons such a sentence is as often a fact of the stories (2 of 3), so alone it accuses nothing.
 */
export function unshownResults(draft) {
  if (!draft || draft.worked) return [];
  const inFigures = textArithmetic(draft).map((s) => s.sentence);
  const inWords = `${draft.lede ?? ""}\n${draft.body ?? ""}`.split(/(?<=[.؟!])\s+|\n+/).map((s) => s.trim()).filter((s) => s && !/^#/.test(s) && (IF_SENTENCE.test(s) || HYPOTHESIS.test(s)) && SIZE_IN_WORDS.test(s));
  return [...new Set([...inFigures, ...inWords])];
}

/** A revision that dropped a lesson's part (the reviser answers with the keys it was asked for) keeps the one it had. */
export function keepLessonParts(before, after) {
  const out = { ...after };
  if (before?.worked && !after?.worked) out.worked = before.worked;
  if (before?.diagram && !after?.diagram) out.diagram = before.diagram;
  // The researcher's plan (write.mjs planExplainer) travels with the draft; a reviser never answers with it.
  if (before?.lessonPlan && !after?.lessonPlan) out.lessonPlan = before.lessonPlan;
  return out;
}

/** The schema lines the explainer writer fills (write.mjs EXPLAINER_SCHEMA). */
// Every label is short (at most six words): the page prints them beside their figures, and a long one is cut (text()).
export const LESSON_SCHEMA = `"worked": null or {"title": "Arabic: what the sum answers, as a short phrase", "formula": "Arabic: the formula in words, with = and the operation, as a textbook writes it («الربح = الإيرادات − التكاليف»)", "op": "difference" (the first term less one other, or less two) | "sum" | "ratio" | "share" | "change" | "recovery" (recovery: the rise, in percent, that brings a level back after a fall; its one term is the fall in percent as the material prints it, and the site computes fall ÷ (100 − fall) × 100: a base effect's lesson rests on it) | "product" (two or three terms multiplied: a sensitivity applied to a change, a yearly rate on an amount over a number of years; every % is computed as a hundredth part, so a probability or a share stays the % the material prints, never a fraction, and every term but a sensitivity carries its unit: نقطة مئوية, سنوات, a currency) | "per_quarter" (one term: an annualised growth rate in %, as America publishes its quarter; the site computes the growth inside the quarter, compounding undone) | "annualized" (one term: one quarter's growth in %; the site computes the yearly rate it makes if kept up for four quarters) | "real_value" (what an amount of money still buys after prices have risen, in the money of before: the amount, then the rise of prices in %; the site computes amount × 100 ÷ (100 + rise)) | "percent_of" (a percentage of an amount: the rate first, in %, then the amount; the site computes amount × rate ÷ 100 in the amount's unit) | "weighted_part" (how far one part of a whole moved, from three terms in %, in this order: the whole's change, the change of the rest, the part's share of the whole, usually "assumed"; the site computes rest + (whole − rest) ÷ share) | "scaled" (an effect the material gives for one step of a cause, for the step actually taken, from three terms in this order: the effect in its unit, the step it was estimated for, the step taken, the last two in one unit; the site computes effect × taken ÷ step; when the effect is a range, the other end goes in "vary"), "terms": [{"label": "Arabic, at most six words: what the figure is", "value": a number exactly as in the material, "unit": "Arabic unit", "assumed": true ONLY on a value the material does not give and the sum needs (a sensitivity, a share), made up as a round number (0.1, 0.5, 2, 10) beside the material's real figures; the page marks it as an assumption}], "result": {"label": "Arabic, at most six words: what the result is", "unit": "Arabic unit (for share, change, recovery, per_quarter, annualized and weighted_part it is %; percent_of and real_value take the amount's)"}, "vary": null or, under "scaled", the other end of the effect's range, or, when exactly one term is "assumed", one or two other round values for it: the site works the same sum under each, so the reader sees how far the answer rests on the assumption, "hypothetical": false, which is true ONLY when every number is made up to illustrate, each small and round (the two values a difference or a change compares may be near whole numbers of two figures, a price before and after); a what-if worked on the stories' real figures stays false, "section": the number of the subheaded step whose question it answers (1, 2 or 3)}. Its result is what the headline's question asks for, or the size that answers it (how large a move a cause of this size makes), never a by-product of the mechanism worked out the other way round. Any figure you compute goes here, so the page shows its formula and working; never a computed result in the text alone,
  "diagram": null or ONE figure, chosen by what the reader has to SEE (every label in Arabic and in the reader's words, at most six words; no number in a label unless the stories print it). Two levels that stay apart or close up (two countries' rates, a price here and there, before and after): "gap". What a total is made of, or which part made most of a move: "parts". A price that moves on news before the thing itself happens: "path". A price set by buyers and sellers, when who buys or who sells is what changed: "supply_demand" or "schedule". A trade-off or a relation the field has named: "curve". Money going in and out: "flows". A sequence of events: "chain", last. Supply and demand fits any price, so it is right only when the piece's own answer is that buyers or sellers changed; when the answer is a difference, a share or a date, the figure shows that.
   {"type": "gap", "title": "...", "unit": "Arabic unit", "low": "Arabic: whose level is the lower one", "high": "Arabic: whose is the higher", "points": [1-3 of {"label": "Arabic: the moment or the case («قبل القرارين»)", "low": number, "high": number}], "caption": "one Arabic sentence: what the distance does and why it matters"}: two levels of ONE measure that stand apart from each other (never a total beside the same total without one of its parts, which is "parts"), each a figure the stories print, the level just before a move they print, or an amount of the example the text supposes (the page says so); the site draws them side by side and computes the distance
   or {"type": "parts", "title": "...", "unit": "Arabic unit", "whole": {"label": "Arabic", "value": number}, "parts": [2-4 of {"label": "Arabic", "value": number, or null for the ONE part the site finds as what is left}], "caption": "..."}: a total and what made it, all moving one way; the amounts may be those of the example the text supposes (what a thing costs and what the cost is made of); under a "weighted_part" sum the parts are what each side gave to the total (the rest's change × its share, and what is left)
   or {"type": "path", "shape": "priced_in" (moves at the news and stays when the event comes) | "gradual" (moves a little with each sign, there by the time the event comes) | "overshoot" (jumps past where it will settle, then drifts back) | "fade" (moves at the news and gives it back when the event comes or fails), "direction": "up" | "down", "title": "...", "y": "Arabic: what is priced", "news": "Arabic: the news that moved it", "event": "Arabic: the thing expected", "level": "Arabic name of the level it settles at" (overshoot only), "caption": "..."}: a price over time, no numbers
   or {"type": "supply_demand", "title": "...", "price": "Arabic: the vertical axis, the price of the thing traded", "quantity": "Arabic: the horizontal axis", "supply": "Arabic name of the supply curve", "demand": "Arabic name of the demand curve", and EXACTLY ONE mechanism: "shift": "demand_up" | "demand_down" | "supply_up" | "supply_down" (with "shift2" for the other curve when both move), OR "control": {"kind": "floor" | "ceiling", "label": "Arabic: the price a rule holds above the market's (floor) or below it (ceiling), as the stories name it", "gap": "Arabic: what the gap between the quantities is (a surplus, a shortage, or what the stories call it)"}, OR "wedge": {"kind": "tax" | "subsidy", "label": "Arabic: the tax or subsidy as the stories name it", "lost": "Arabic: the trades it costs, if the default «صفقات ضائعة» does not fit"}, "caption": "one Arabic sentence: what happens and what follows"}
   or {"type": "schedule", "title": "...", "price": "Arabic axis name", "quantity": "Arabic axis name", "price_unit": "...", "quantity_unit": "...", "rows": [3-8 rows of {"price": number, "demand": number, "supply": number}, demand falling and supply rising as the price rises], "hypothetical": true only for whole numbers made up to illustrate (otherwise every number is one the stories print), "caption": "..."}: the site plots it and computes where the curves meet
   or {"type": "curve", "shape": "laffer" | "phillips" | "ppf" | "lorenz" | "kuznets" | "diminishing" | "yield_curve" | "j_curve" | "value_function", "title": "...", "x": "Arabic: the horizontal axis", "y": "Arabic: the vertical axis", "label": "Arabic name of the curve", "marks": [{"at": a point the shape has (laffer and kuznets: "peak", "left", "right"; ppf: "inside", "on", "outside"; j_curve: "bottom", "end"; value_function: "gain", "loss"), "label": "Arabic: what that point is in this piece"}], "second": {"label": "Arabic name of a second curve", "variant": for yield_curve only} for phillips (higher expectations), ppf (a grown frontier), lorenz (another distribution) or yield_curve, "variant": "normal" | "flat" | "inverted" for yield_curve, "long_run": {"label": "..."} for phillips' vertical long run, "caption": "..."}: the field's named curves drawn as their shapes (the Laffer curve, the Phillips curve, the production possibility frontier, the Lorenz curve, the Kuznets curve, diminishing returns, the yield curve, the J-curve after a devaluation, prospect theory's value curve)
   or {"type": "flows", "title": "...", "center": "Arabic: what the money flows into and out of", "inflows": [{"label": "Arabic", "value": number}], "outflows": [{"label": "Arabic", "value": number}], "unit": "Arabic unit", "caption": "..."}
   or, LAST, {"type": "chain", "title": "...", "steps": ["2-5 short Arabic steps, cause to effect, each a subject and its verb"], "caption": "..."}: only for a sequence of events that no graph of the field shows; a chain where the field draws a graph (a price moved by supply and demand, a price held above or below the market's, a tax, a trade-off, a curve) teaches less than the graph.
   Each figure also carries "section": the number of the subheaded step it shows (1, 2 or 3)`;
