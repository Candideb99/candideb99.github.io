/**
 * Mixed-direction text inside Arabic prose keeps one visual convention:
 * every figure (digits with sign, range and unit as written) and every Latin run
 * (a name, a ticker, a bracketed expansion) is isolated as a left-to-right run, so
 * signs stay attached to digits, ranges read the way they were typed, and Latin
 * names never split across lines with their brackets on the wrong side; hyphenated
 * words inside a Latin run are held together with a nowrap span.
 *
 * A figure is one run however many groups it has: a fiscal year «2026/27», a date «2026-09-19», a
 * time «14:30», a range «2020–2025». Split into separate runs, the right-to-left line laid the groups
 * out in reverse («27/2026», «19-2026-09»), which the reader took for the figure itself (2026-09-22).
 * rehype-isolate-numbers.mjs carries the same pattern for the article body.
 */
// A figure ends on a digit: «\d[\d.,]*» took a sentence's full stop into the run, and the line drew «إلى .17 وتقول» on
// 196 pages (2026-10-31). A percent may stand before a range's dash, and the dash may be spaced: «3.75%-4%» had split in
// two and read «4%-3.75%», «4.82 - 5.30» likewise.
const NUMBER_SRC = String.raw`(?:(?<=^|[\s(\[«"'،])[+\-−])?\d(?:[\d.,]*\d)?(?:\s?[%٪])?(?:(?:[\/:]|\s?[\-–]\s?)\d(?:[\d.,]*\d)?(?:\s?[%٪])?)*`;
// Any Latin-script letter, accents included (2026-10-24: «(Santiago Jiménez Londoño)» was cut at «é» and «ñ», and the
// pieces were laid out right to left as «(o، énez Londoñ(Santiago Jim»).
// «&» joins a run («S&P 500», «AT&T»): split at it, «S» stood alone and «P» was left to the Arabic line, which printed
// «500 P&S» on six pages (2026-10-31).
// Digits before a word join it, hyphened or not («3D», «10-year»): «(10-year Treasury yield)» had split at the hyphen.
// A spaced «&» or dash joins a run only between two Latin words («Johnson & Johnson», «Brent - WTI»); before an Arabic
// word it belongs to the Arabic line, or «Apple & غوغل» drew its «&» on the wrong side (a review of 2026-10-31).
// A colon, comma or semicolon between two Latin words keeps the run whole: split there, the original title an idea
// piece prints, «(The Market for Lemons: Quality Uncertainty and the Market Mechanism)», drew its halves swapped
// (2026-11-20); before an Arabic word the mark stays on the Arabic line.
const LATIN_SRC = String.raw`(?<![&\p{Script=Latin}\p{M}0-9])\(?(?:\d+-?(?=\p{Script=Latin}))?\p{Script=Latin}[\p{Script=Latin}\p{M}0-9'’.\-&]*(?:[:,;]?\s+(?:[&\-–]\s+)?[\p{Script=Latin}\p{M}0-9][\p{Script=Latin}\p{M}0-9'’.\-&]*)*\)?`;
const RUN = new RegExp(`(${LATIN_SRC})|(${NUMBER_SRC})`, "gu");

/**
 * A Latin run gives back what belongs to the Arabic line around it: the sentence's full stop («… Kpler.»), and a bracket
 * it did not open or close («(تقدير Kpler)» isolated «Kpler)», drawn with its bracket on the wrong side; 2026-10-31).
 * rehype-isolate-numbers.mjs carries the same function.
 */
export function latinParts(run: string): [string, string, string] {
  let head = "";
  let core = run;
  let tail = "";
  const count = (s: string, c: string) => s.split(c).length - 1;
  for (;;) {
    if (core.length > 1 && core.endsWith(".")) [core, tail] = [core.slice(0, -1), `.${tail}`];
    else if (core.endsWith(")") && count(core, ")") > count(core, "(")) [core, tail] = [core.slice(0, -1), `)${tail}`];
    else if (core.startsWith("(") && count(core, "(") > count(core, ")")) [head, core] = [`${head}(`, core.slice(1)];
    else return [head, core, tail];
  }
}

export const NUMBER_PATTERN = new RegExp(NUMBER_SRC, "gu");
export const RUN_PATTERN = RUN;

export function escapeHtml(text: string): string {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** A figure of two groups or more: «2023-2024»، «3.75% – 4%»، «2026/27». */
const RANGED = /\d[%٪\s]*[\/:\-–]\s?\d/;

/** Marks up one isolated run: a figure, or a Latin run (short ones never wrap). */
export function wrapRun(latin: string | undefined, number: string | undefined): string {
  if (latin) {
    const words = latin.trim().split(/\s+/).length;
    const cls = words <= 3 ? ' class="latin latin--short"' : ' class="latin"';
    const held = latin.replace(/[^\s]*[\p{L}\p{N}]-[\p{L}\p{N}][^\s]*/gu, (word) => `<span class="nb">${word}</span>`);
    return `<bdi dir="ltr"${cls}>${held}</bdi>`;
  }
  // A range is one figure and stays on one line: the front page broke «في 2023-2024» after its dash, and the first line ended
  // on «-2023» (2026-12-23). A plain figure has no place to break.
  return `<bdi dir="ltr"${RANGED.test(number ?? "") ? ' class="nb"' : ""}>${(number ?? "").replace(/^-/, "−")}</bdi>`;
}

/**
 * A headline breaks between phrases (the owner, 2026-10-23, on «الأسهم السعودية تهبط / 2.3% إلى أدنى / إغلاق منذ 2021»:
 * "the headline was split across lines, so it was not so easy to read"). `text-wrap: balance` evens the lines and knows
 * nothing of Arabic phrases, so a few joins are held with a no-break space:
 * - a figure with what it counts («56 طائرة»، «112 دولاراً») and a scale with its unit («22.5 مليار دولار»), before all else:
 *   the list of units held only money and measures, and «تعتزم شراء 56 / طائرة» parted a number from its noun (2026-12-23; 50
 *   of the archive's headlines count something the list did not have);
 * - a figure with the word before it («تهبط 2.3%»);
 * - a superlative with its noun («أدنى إغلاق»);
 * - a preposition or particle with the word it governs («منذ 2021»، «إلى أدنى»).
 * Nothing is held across a comma or a colon, and a held phrase never grows past HOLD_MAX characters (COUNT_MAX for a figure
 * and what it counts), so a narrow column always keeps a place to break.
 */
const NBSP = "\u00a0";
const HOLD_MAX = 16;
const COUNT_MAX = 20;
const PARTICLES = new Set(["إلى", "في", "من", "على", "عن", "مع", "منذ", "بعد", "قبل", "حتى", "دون", "نحو", "عند", "بين", "رغم", "خلال", "وسط", "أمام", "ضد", "عبر", "لدى", "تحت", "فوق", "أو", "ثم", "لا", "لم", "لن", "قد", "بعدما", "بسبب", "إثر", "عقب"]);
const HEADS = new Set(["أدنى", "أعلى", "أكبر", "أكثر", "أقل", "أول", "آخر", "أسرع", "أبطأ", "أقوى", "أضعف", "أفضل", "أسوأ", "أبرز", "أحدث"]);
const SCALES = new Set(["مليار", "مليارات", "مليون", "ملايين", "ألف", "آلاف", "تريليون", "تريليونات"]);
const FIGURE = /^[+\-−]?\d[\d.,]*(?:[%٪]?[\/:\-–]\d[\d.,]*)*[%٪]?$/;
const bare = (word: string) => word.replace(/^[«"'(]+|[»"')،؛:.!؟]+$/g, "");
/** A word of the set, alone or with the و/ف an Arabic joint attaches («وفي»، «وأعلى»). */
const isIn = (set: Set<string>, word: string) => set.has(word) || (/^[وف]/.test(word) && set.has(word.slice(1)));
/** A figure that counts: «56»، «بـ22.5»، «و138»; never a percentage, a range or a year. */
const COUNTS = /^(?:[وف]?[بلك]?ـ?)?[+\-−]?\d[\d.,]*$/;
const YEAR = /^(?:[وف]?[بل]?ـ?)?(?:19|20)\d\d$/;

export function holdPhrases(text: string): string {
  const words = String(text ?? "").split(/ +/);
  if (words.length < 4) return String(text ?? "");
  const counts = (word: string) => COUNTS.test(word) && !YEAR.test(word);
  // 2: a figure and what it counts, a scale and its unit; 1: the other joins; 0: a line may break here.
  const joins = words.slice(0, -1).map((word, i) => {
    if (/[،؛:.!؟»)]$/.test(word)) return 0;
    const a = bare(word);
    const b = bare(words[i + 1]);
    const noun = /^\p{L}/u.test(b) && !isIn(PARTICLES, b) && !/^[وف]\S*\d/.test(b);
    if (noun && (counts(a) || (SCALES.has(a) && i > 0 && counts(bare(words[i - 1]))))) return 2;
    if (isIn(PARTICLES, a) || isIn(HEADS, a)) return 1;
    return FIGURE.test(b) && !FIGURE.test(a) ? 1 : 0;
  });
  const held: boolean[] = joins.map(() => false);
  const grown = (i: number) => {
    let from = i;
    let to = i + 1;
    while (from > 0 && held[from - 1]) from--;
    while (to < words.length - 1 && held[to]) to++;
    return words.slice(from, to + 1).join(" ").length;
  };
  for (const [strength, room] of [[2, COUNT_MAX], [1, HOLD_MAX]]) joins.forEach((join, i) => {
    if (join === strength && grown(i) <= room) held[i] = true;
  });
  return words.map((word, i) => word + (i < held.length ? (held[i] ? NBSP : " ") : "")).join("");
}

/** A headline: its phrases held together at line breaks, then every figure and Latin run isolated. */
export function headline(text: string): string {
  return isolateNumbers(holdPhrases(text));
}

/** Escapes `text` and isolates every figure and Latin run in `<bdi dir="ltr">`. */
export function isolateNumbers(text: string): string {
  return String(text ?? "")
    .split(RUN)
    .map((piece, i) => {
      if (piece === undefined || piece === "") return "";
      // split() yields plain text at every third position, then the Latin and number captures
      if (i % 3 === 0) return escapeHtml(piece);
      if (i % 3 === 2) return wrapRun(undefined, escapeHtml(piece));
      const [head, core, tail] = latinParts(piece);
      return escapeHtml(head) + wrapRun(escapeHtml(core), undefined) + escapeHtml(tail);
    })
    .join("");
}
