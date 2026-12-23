/**
 * The week in the markets, computed from the board's own closes (src/data/markets.json) for the week's review.
 *
 * Until 2026-12-23 the review printed a table of the figures its own paragraphs had just said («أرقام الأسبوع»: an oil
 * price beside a vote count, one price in two rows of the test of that day). This one says what the text does not: where
 * the prices an Arab reader follows stand, and how far they moved in seven days. Code computes it, so no writer, reviser
 * or critic touches a cell.
 */
const DAY = 86400000;

/** The table's title, by which a published review's table is known to be code's (lib/factcheck.mjs). */
export const WEEK_TABLE = "الأسواق في سبعة أيام";

/** What the table follows, in the order it prints: oil and gold, the region's largest markets, New York, the pound, the rate behind all of them. */
const FOLLOWED = [
  { id: "brent", name: "خام برنت، دولار للبرميل" },
  { id: "gold", name: "الذهب، دولار للأونصة" },
  { id: "tasi", name: "مؤشر السوق السعودية «تاسي»" },
  { id: "dfm", name: "مؤشر سوق دبي" },
  { id: "egx30", name: "مؤشر البورصة المصرية «إيجي إكس 30»" },
  { id: "spx", name: "«ستاندرد آند بورز 500» الأمريكي" },
  { id: "usdegp", name: "الدولار بالجنيه المصري" },
  { id: "us10y", name: "عائد سندات الخزانة الأمريكية لعشر سنوات، %" },
];
const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const dayName = (d) => `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;
/** A comma from five digits on, as the text and the board print: «50,744.30» but «3626.50». */
const figure = (v, digits) => v.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: "min2" });
const signed = (v, digits) => {
  const size = Math.abs(v).toFixed(digits);
  // A move too small to print has no direction: «−0.0%» stood beside «0.0%».
  return `${!Number(size) ? "" : v > 0 ? "+" : "−"}${size}`;
};

/**
 * { table, text } or null when fewer than five of the prices have a close to be measured from. A price older than four
 * days, or with no close between seven and ten days before its last, is left out: a move over a hole in the record is
 * not a week's move.
 */
export function marketWeek(board, now = Date.now()) {
  const rows = [];
  const lines = [];
  for (const { id, name } of FOLLOWED) {
    const quote = (board?.quotes ?? []).find((q) => q.id === id);
    const closes = (quote?.history ?? []).filter((p) => p && Number.isFinite(p.c) && p.c > 0);
    const last = closes.at(-1);
    if (!last || quote.stale || now - Date.parse(last.d) > 5 * DAY) continue;
    const from = Date.parse(last.d) - 7 * DAY;
    const base = closes.filter((p) => Date.parse(p.d) <= from).at(-1);
    if (!base || from - Date.parse(base.d) > 3 * DAY) continue;
    const digits = quote.decimals ?? 2;
    // A future that passed to its next contract inside the week (`b`, lib/quotes.mjs) is followed through the change: the
    // old contract's move up to it, then the new one's. The two closes side by side gave Brent +5.4% on 23 December where
    // the February contract had gained 8.1% and the March one 7.3%; followed through, 8.2%.
    let start = base.c;
    let passed = null;
    closes.forEach((p, i) => {
      if (p.d <= base.d || !Number.isFinite(p.b)) return;
      start *= p.b / closes[i - 1].c;
      passed = p.d;
    });
    const move = quote.changeMode === "abs" ? `${signed(Math.round((last.c - base.c) * 100), 0)} نقطة أساس` : `${signed((last.c / start - 1) * 100, 1)}%`;
    const price = figure(last.c, digits);
    rows.push([name, price, move]);
    lines.push(passed
      ? `${name}: ${price} في ${dayName(last.d)}، والتغير في سبعة أيام ${move}، وقد انتقل السعر في ${dayName(passed)} إلى عقد التسليم التالي، فلا يُقارن بأي سعر قبل ذلك اليوم`
      : `${name}: ${price} في ${dayName(last.d)}، وكان ${figure(base.c, digits)} في ${dayName(base.d)}، والتغير ${move}`);
  }
  if (rows.length < 5) return null;
  return {
    table: { title: WEEK_TABLE, source: "Yahoo Finance", columns: ["السوق", "آخر سعر", "التغير"], rows },
    text: lines.join("\n"),
  };
}
