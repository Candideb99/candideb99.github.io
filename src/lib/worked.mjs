/**
 * The working line of an explainer's worked example (WorkedExample.astro): the sum its result was computed from
 * (pipeline/lib/lesson.mjs), written as a textbook writes it. Plain JavaScript, so the pipeline's self-test reads it.
 */

/**
 * A figure as a lesson prints it: Western digits, a true minus, no more decimals than it has (up to four, as a small
 * result keeps two significant figures: lib/lesson.mjs resultDecimals(); at two, 0.004 printed as 0), and a comma from
 * five digits on, as the text beside it writes («2130 جنيهاً» over a bar marked «2,130», 2026-12-23; 194 of the 223
 * four-digit counts in the archive carry none).
 */
export function figure(v) {
  return v.toLocaleString("en-US", { maximumFractionDigits: 4, useGrouping: "min2" }).replace(/^-/, "−");
}

/** A unit's first word after 3 to 10 of it, and after 11 to 99: «10 دولارات»، «93 دولاراً». */
const AFTER_COUNT = new Map([
  ["مليون", "ملايين"], ["مليار", "مليارات"], ["تريليون", "تريليونات"], ["ألف", "آلاف"],
  ["دولار", "دولارات", "دولاراً"], ["جنيه", "جنيهات", "جنيهاً"], ["ريال", "ريالات", "ريالاً"], ["درهم", "دراهم", "درهماً"], ["دينار", "دنانير", "ديناراً"], ["سنت", "سنتات", "سنتاً"], ["ليرة", "ليرات"], ["روبية", "روبيات"], ["ين", "ينات", "يناً"],
  ["نقطة", "نقاط"], ["برميل", "براميل", "برميلاً"], ["طن", "أطنان", "طناً"], ["متر", "أمتار", "متراً"], ["كيلومتر", "كيلومترات", "كيلومتراً"], ["لتر", "لترات", "لتراً"], ["غالون", "غالونات", "غالوناً"], ["قدم", "أقدام", "قدماً"], ["وحدة", "وحدات"], ["أونصة", "أونصات"],
  ["عامل", "عمال", "عاملاً"], ["موظف", "موظفين", "موظفاً"], ["شخص", "أشخاص", "شخصاً"], ["أسرة", "أسر"], ["وظيفة", "وظائف"], ["سهم", "أسهم", "سهماً"], ["شركة", "شركات"], ["طائرة", "طائرات"], ["سفينة", "سفن"], ["ناقلة", "ناقلات"], ["سيارة", "سيارات"], ["مرة", "مرات"],
  ["سنة", "سنوات"], ["عام", "أعوام", "عاماً"], ["شهر", "أشهر", "شهراً"], ["أسبوع", "أسابيع", "أسبوعاً"], ["يوم", "أيام", "يوماً"], ["ساعة", "ساعات"], ["دقيقة", "دقائق"],
].map(([one, few, many]) => [one, { few, many: many ?? one }]));

/**
 * A value with its unit, as Arabic counts: «10 ملايين برميل يومياً»، «5 نقاط مئوية»، «93 دولاراً للبرميل»، «2130 جنيهاً للفرد»; a
 * decimal and a round hundred keep the unit as it is («93.63 دولار»، «200 دولار»). A lesson's sum had printed «10 مليون برميل
 * يومياً» under a text that said «10 ملايين» (2026-12-23). A percentage takes its sign beside the digits.
 * What follows the noun decides its form too: a measure's adjective agrees with it («25 متراً مكعباً»، «3 أمتار مكعبة»), a
 * noun it is joined to takes its «اً» away («15 يوم عمل»، «25 برميل نفط»، but «5 أيام عمل»), and people's plurals are not made
 * by an ending («عمال أجانب»), so such a unit is printed as it was given.
 */
const AGREES = /^(?:مكعب|مربع|متري)$/;
const PEOPLE = new Set(["عامل", "موظف", "شخص"]);
export function counted(v, unit = "") {
  const u = String(unit ?? "").trim();
  if (!u) return figure(v);
  if (u.startsWith("%")) return `${figure(v)}${u}`;
  const [first, ...rest] = u.split(/\s+/);
  const forms = AFTER_COUNT.get(first);
  const size = Math.abs(v);
  const last = Number.isInteger(size) ? size % 100 : 0;
  const count = !forms ? "" : last >= 3 && last <= 10 ? "few" : last >= 11 ? "many" : "";
  if (!count) return `${figure(v)} ${u}`;
  const next = rest[0] ?? "";
  const adjective = AGREES.test(next) || /[\p{L}]{3,}ي$/u.test(next);
  if (adjective && count === "few" && PEOPLE.has(first)) return `${figure(v)} ${u}`;
  // «يومياً»، «للبرميل»، «لكل فرد»، «في اليوم» stand apart from the noun; a feminine noun's adjective is feminine already.
  const apart = !next || adjective || /(?:اً|ًا|ة|ية)$/u.test(next) || /^(?:لل|لكل$|في$|من$|على$|عن$|عند$|إلى$|كل$|قبل$|بعد$|مقابل$|خلال$|ب(?:ال|أسعار|سعر|قيمة|حساب|عملة|قوة)|\/|\()/u.test(next);
  if (!apart && count === "many" && forms.many !== first) return `${figure(v)} ${u}`;
  const agreed = !adjective ? next : count === "few" ? `${next}ة` : forms.many !== first ? `${next}اً` : next;
  return [figure(v), forms[count], ...(rest.length ? [agreed, ...rest.slice(1)] : [])].join(" ");
}

/**
 * A figure the sum works on: a negative one in brackets, «(−1)», as a textbook writes it. Bare, two minus signs stood
 * side by side, and on a right-to-left line the first figure's sign touched the operator too: the Card–Krueger piece
 * printed «−1 − −1 = 0», which read from the right as «1− − 1− = 0» (the owner, 2026-11-21: "-1--1= 0 or something
 * like that, it was writing in confusing way for me as an arabic reader"). The result after «=» stands alone and keeps
 * its sign bare.
 */
export function operand(v) {
  return v < 0 ? `(${figure(v)})` : figure(v);
}

/** «% لكل دولار»: so much for each of something is a coefficient, a plain number in a product whatever it opens with. */
export const PER_UNIT = /(?:^|\s)(?:لكل|عن كل|مقابل كل)(?=\s|$)/;
/** A unit that is a percentage, with or without what it is of («%»، «% من قيمة الأرض سنوياً»). */
export const isPercentUnit = (u) => /^%/.test(String(u ?? "").trim()) && !PER_UNIT.test(String(u));
/** What one of the unit is in percent: a percentage point 1, a basis point 0.01, any other unit 0. */
export function pointsIn(u) {
  const m = String(u ?? "").trim().match(/^(?:ال)?(?:نقطة|نقاط|نقطتان|نقطتين)\s+(?:ال)?(مئوية|مئويتان|مئويتين|أساس)(?=\s|$)/);
  return !m || PER_UNIT.test(String(u)) ? 0 : m[1] === "أساس" ? 0.01 : 1;
}

/**
 * The working, read as its formula in words above it reads, from the right (the line goes through isolateNumbers(),
 * each figure isolated, the operators and brackets in the line's own direction; 2026-11-20, the owner on the Anthropic
 * IPO explainer's mirrored sum). The digits stay Western: every Arabic outlet the newsroom reads prints them.
 */
export function workingOf(worked) {
  // A share or a ratio of one thing on two scales works on one scale (`operands`, lib/lesson.mjs): the line had printed
  // «500 ÷ 2 × 100 = 25%» for 500 million of 2 billion (Codex, 2026-11-24).
  const values = worked.operands?.length === worked.terms.length ? worked.operands : worked.terms.map((t) => t.value);
  const [a, b] = values.map(operand);
  const r = figure(worked.result.value);
  const resultPct = isPercentUnit(worked.result.unit) ? "%" : "";
  switch (worked.op) {
    case "difference": return `${values.map(operand).join(" − ")} = ${r}`;
    case "sum": return `${worked.terms.map((t) => operand(t.value)).join(" + ")} = ${r}`;
    case "ratio": return `${a} ÷ ${b} = ${r}`;
    // A product prints a percentage with its sign, so «10% × 5 = 50%» and «8.6% × 0.2 = 1.72%» read true as they stand;
    // so does a move in points, half a point being 0.5%, except where the result is said in the same points: there the
    // two stand bare, «80% × 0.5 = 0.4» (2026-12-17).
    case "product": {
      const inPoints = pointsIn(worked.result.unit) > 0;
      const bare = inPoints ? worked.terms.findIndex((t) => pointsIn(t.unit)) : -1;
      const factors = worked.terms.map((t, i) => `${operand(values[i])}${i !== bare && (isPercentUnit(t.unit) || pointsIn(t.unit)) ? "%" : ""}`);
      const signed = factors.some((f) => f.endsWith("%")) && (resultPct || (inPoints && bare < 0));
      return `${factors.join(" × ")} = ${r}${signed ? "%" : ""}`;
    }
    case "percent_of": return `${b} × ${a} ÷ 100 = ${r}${resultPct}`;
    case "real_value": return `${a} × 100 ÷ (100 + ${b}) = ${r}`;
    case "share": return `${a} ÷ ${b} × 100 = ${r}%`;
    // A hundred grown by the quarter's rate four times over: the compounding itself, which a reader can check by hand.
    case "per_quarter":
    case "annualized": {
      const quarter = worked.op === "per_quarter" ? worked.result.value : worked.terms[0].value;
      const times = Number((1 + quarter / 100).toFixed(6));
      const year = Number((100 * times ** 4).toFixed(1));
      return `100${` × ${figure(times)}`.repeat(4)} ≈ ${figure(year)}`;
    }
    // The rest's change, and what the whole moved beyond it carried by the part's share alone.
    case "weighted_part": return `${b} + (${a} − ${b}) ÷ ${operand(values[2])}% = ${r}%`;
    case "scaled": return `${a} × ${operand(values[2])} ÷ ${b} = ${r}${resultPct}`;
    case "recovery": return `${a} ÷ (100 − ${a}) × 100 = ${r}%`;
    default: return `(${b} − ${a}) ÷ ${a} × 100 = ${r}%`;
  }
}
