/**
 * The latest price of what a story is about (the owner, 2026-10-19: "build 1 and 2", after three of the day's stories were
 * read beside الشرق بلومبرغ, Reuters and the Financial Times on the same events). The oil story of that morning printed WTI
 * at 02:27 GMT, published at 05:14, while Reuters had updated to 06:19. `marketData()` reads the delayed quotes
 * (lib/quotes.mjs, the market board's own feed) of the instruments the story is about, just before it is written, as one
 * source carrying each price's time. It is context, never an outlet for the two-origin rule (news-evidence.mjs), and the
 * second look reads it only as it stood at publication (lib/factcheck.mjs).
 *
 * Withdrawn the same day, before it shipped: handing the writer our own earlier stories on the same subject (item 1).
 * The owner asked whether old stories would make the writer hallucinate or give it too much to process. Measured on the
 * 40 newest stories, matching by shared headline words linked China's growth to Egypt's and Venezuela's oil to
 * Anthropic's losses; by tag words, 37 of 40 matched, mostly through «دولار» and «شركات»; by whole subject tags, about a
 * third of the matches were right (the Egyptian bourse to itself, Al Dar to Al Dar) and the rest were other subjects
 * (China's growth to Egypt's food exports). And the case that prompted it would not have been mended: our archive never
 * carried Anthropic's profitable quarter (it was reported during the outage of 1-17 October), while it did carry the
 * 2025 loss that pointed the writer the wrong way. A wrong match is an earlier event stitched into today's story.
 */
import { INSTRUMENTS, datedContracts, withChange, yahooQuote } from "./quotes.mjs";

/** The words that name each instrument in a headline or a report's title. */
const NAMES = {
  brent: /برنت|\bBrent\b/i,
  wti: /غرب تكساس|الخام الأمريكي|\bWTI\b|West Texas/i,
  natgas: /الغاز الطبيعي|هنري هب|natural gas|Henry Hub/i,
  gold: /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف|ب|ل)?الذهب(?![\u0620-\u065F\u0670-\u06D3])|\bgold\b/i,
  silver: /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف|ب|ل)?الفضة(?![\u0620-\u065F\u0670-\u06D3])|\bsilver\b/i,
  copper: /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف|ب|ل)?النحاس(?![\u0620-\u065F\u0670-\u06D3])|\bcopper\b/i,
  wheat: /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف|ب|ل)?القمح(?![\u0620-\u065F\u0670-\u06D3])|\bwheat\b/i,
  tasi: /تاسي|السوق السعودية|الأسهم السعودية|البورصة السعودية|\bTASI\b|Saudi (?:stocks|shares|bourse|index)/i,
  egx30: /البورصة المصرية|إيجي إكس|الأسهم المصرية|\bEGX ?30\b|Egyptian (?:stocks|shares|bourse|exchange)/i,
  // The index, never the rating agency: «ستاندرد آند بورز تثبّت تصنيف السعودية» is a rating, not a price.
  spx: /(?:ستاندرد آند بورز|إس آند بي) 500|S&P ?500/i,
  ndq: /ناسداك|\bNasdaq\b/i,
  dji: /داو جونز|\bDow\b/i,
  sx5e: /ستوكس|\bSTOXX\b/i,
  ftse: /فوتسي|\bFTSE\b/i,
  // A source may write «نيكي» (2026-11-20; the house writes «نيكاي»): only where it is the index, never «نيكي هيلي».
  n225: /نيكاي|مؤشر\s+«?نيكي|«نيكي»|نيكي»?\s+(?:225|الياباني)|\bNikkei\b/i,
  sse: /شنغهاي المركب|Shanghai Composite/i,
  usdegp: /الجنيه المصري|Egyptian pound/i,
  usdtry: /الليرة التركية|Turkish lira/i,
  usdcny: /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف|ب|ل)?اليوان(?![\u0620-\u065F\u0670-\u06D3])|\byuan\b|renminbi/i,
  usdjpy: /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف|ب|ل)?الين(?![\u0620-\u065F\u0670-\u06D3])|\byen\b/i,
  dxy: /مؤشر الدولار|dollar index/i,
  // The yield, not the bonds: «الإمارات ترفع حيازتها من سندات الخزانة» is a holding, not a price.
  us10y: /عائد(?:ات)? (?:سندات الخزانة|السندات الأمريكية)|Treasury yields?/i,
  btc: /بي?تكوين|\bbitcoin\b/i,
};
/** A headline about a price, not one that merely names a commodity or a currency («استثمارات بـ40 مليار يورو»). */
const PRICE_WORDS = /سعر|أسعار|يرتفع|ترتفع|يتراجع|تتراجع|يقفز|تقفز|يهبط|تهبط|ينخفض|تنخفض|يصعد|تصعد|يربح|تربح|يخسر|تخسر|مكاسب|خسائر|خسارة|مستوى|عائد|صرف|يسجل|تسجل|يغلق|تغلق|ينهي|تنهي|\b(?:rise|rises|falls?|slips?|jumps?|drops?|gains?|surges?|tumbles?|climbs?|hits?|price|prices|yields?)\b/i;
const MARKET_SECTIONS = new Set(["markets", "energy"]);

/**
 * The market an economic release or a central-bank decision is read in (the owner's go, 2026-10-19, item 3 of the next
 * steps): Bloomberg and Reuters gave China's third-quarter growth with the yuan and the bond yield; ours had no market at
 * all. A forecast is not a release and fetches nothing.
 */
const MACRO = /الناتج المحلي|الناتج الإجمالي|نمو الاقتصاد|النمو الاقتصادي|الاقتصاد [؀-ۿ]+ (?:ينمو|ينكمش|يتسارع|يتباطأ)|(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ل|ب)?التضخم(?![\u0620-\u065F\u0670-\u06D3])|أسعار المستهلكين|البطالة|الوظائف|مبيعات التجزئة|الإنتاج الصناعي|مديري المشتريات|الميزان التجاري|الفائض التجاري|العجز التجاري/;
// Rates fetch the market only as a central bank's own decision: «الفائدة» anywhere gave two Fed presidents' remarks the S&P
// 500, the ten-year yield and the dollar index, whose day the story then printed as the remarks' reaction (2026-10-30),
// and would have given a bank's card rates the same.
const RATE_MOVE = /(?:^|[^\p{L}])[وف]?[يت](?:ثبّ?ت|ُ?بقي|رفع|خفّ?ض|قرّ?ر)(?![\p{L}])\s+(?:(?!توقعات|رهانات)\S+\s+){0,3}?(?:الفائدة|أسعار الفائدة|سعر الفائدة|سعر الأساس)(?![\p{L}])/u;
const RATE_SETTER = /المركزي|الفيدرالي|الاحتياطي|بنك (?:اليابان|إنجلترا|كندا|الشعب)/;
const FORECAST = /(?<![\u0620-\u065F\u0670-\u06D3])(?:يتوقع|تتوقع|يتوقعان|تتوقعان|يتوقعون|توقعات|يرجح|ترجح|يرجّح|ترجّح|يُرجّح|تُرجّح|يرجحان|يرجّحان|ترجحان|ترجّحان|يرجحون|يرجّحون)(?![\u0620-\u065F\u0670-\u06D3])/;
// A place as a whole word, through its clitics and nisba: «مصر» inside «مصرف» gave «مصرف الإمارات المركزي» and «مصرف قطر
// المركزي» Egypt's index and pound (the review of 2026-10-30), «ترك» inside «مشتركة» Turkey's lira.
const placeWord = (...stems) => new RegExp(`(?<![\u0620-\u065F\u0670-\u06D3])[وفبلك]?(?:ال|لل)?(?:${stems.join("|")})(?:ية|ي|ة|يا|ا)?(?![\u0620-\u065F\u0670-\u06D3])`);
const MARKET_OF = [
  { place: placeWord("صين", "بكين", "بنك الشعب"), ids: ["sse", "usdcny"] },
  { place: placeWord("مصر"), ids: ["egx30", "usdegp"] },
  { place: placeWord("سعودي", "ساما"), ids: ["tasi"] },
  { place: placeWord("أمريكي", "أميركي", "ولايات المتحدة", "فيدرالي"), ids: ["spx", "us10y", "dxy"] },
  { place: placeWord("يابان", "ياباني"), ids: ["n225", "usdjpy"] },
  { place: placeWord("ترك", "تركي"), ids: ["usdtry"] },
  { place: /منطقة اليورو|المركزي الأوروبي|ألمانيا|الألماني|الألمانية/, ids: ["sx5e", "eurusd"] },
  { place: /بريطانيا|البريطاني|البريطانية|بنك إنجلترا/, ids: ["ftse", "gbpusd"] },
];
/**
 * Places whose markets the quote feed does not carry. A decision of theirs that names the Fed is still theirs: «المركزي
 * الإماراتي يبقي سعر الأساس عند 3.90% بعد تثبيت الفيدرالي» (2026-10-28) was given the S&P 500, the ten-year yield and the
 * dollar index through «الفيدرالي», and a third of the story went on them and on the Fed's own decision.
 */
const NO_MARKET = placeWord("إمارات", "قطر", "كويت", "بحرين", "سلطنة عمان", "عماني", "مغرب", "أردن", "عراق", "لبنان", "لبناني", "تونس", "جزائر", "باكستان", "هند");
/** The market of the place the headline names first; none when that place's markets are not quoted. */
export function macroMarketOf(headline) {
  // Read without its vowel marks: «يُثبّت الفائدة» and «يُخفّض» are decisions too (a review of 2026-10-31).
  const decision = RATE_MOVE.test(String(headline ?? "").replace(/[ً-ٰٟ]/g, "")) && RATE_SETTER.test(headline);
  if (!(MACRO.test(headline) || decision) || FORECAST.test(headline)) return [];
  let first = null;
  for (const m of [...MARKET_OF, { place: NO_MARKET, ids: [] }]) {
    const at = headline.search(m.place);
    if (at >= 0 && (!first || at < first.at)) first = { at, ids: m.ids };
  }
  return first?.ids ?? [];
}

/** The instruments a story is about: named in its headline, or for a market or energy story in its reports' titles. */
export function instrumentsOf(story, sources = []) {
  const headline = String(story.headlineHint ?? "");
  const titles = sources.map((s) => s.title ?? "").join(" \n ");
  const macro = macroMarketOf(headline);
  const priced = MARKET_SECTIONS.has(story.section) || PRICE_WORDS.test(headline);
  if (!priced && !macro.length) return [];
  let ids = priced ? Object.keys(NAMES).filter((id) => NAMES[id].test(headline)) : [];
  if (!ids.length && macro.length) ids = macro;
  if (!ids.length && MARKET_SECTIONS.has(story.section) && PRICE_WORDS.test(titles)) ids = Object.keys(NAMES).filter((id) => NAMES[id].test(titles)).slice(0, 2);
  // A story about the long bond is about the thirty-year yield.
  if (ids.includes("us10y") && /30 عاماً|30 سنة|ثلاثين (?:عاماً|سنة)|30-year/i.test(headline)) ids = ids.map((id) => (id === "us10y" ? "us30y" : id));
  // Oil is reported with both benchmarks, Brent first: the Gulf's crude is priced off it.
  if (ids.includes("brent") || ids.includes("wti")) ids = ["brent", "wti", ...ids.filter((id) => id !== "brent" && id !== "wti")];
  return ids.slice(0, 3).map((id) => INSTRUMENTS.find((i) => i.id === id)).filter(Boolean);
}

/**
 * A routine move told twice: «برنت يقفز فوق 109 دولارات مع تعطل صادرات ينبع» ran four hours after «أرامكو تعلّق
 * تحميلات ينبع… برنت يرتفع 3%» (15 September). The newest of our price stories of the last `hours` (eight: the duplicate came four hours after, a real development twelve) on the same
 * instrument, or null; a new record or a reversal named in the headline is news again. Both headlines must report a
 * price move: in the markets and energy sections an instrument's name alone counted, so Qatar starting a gas field was
 * held as a repeat of the day's US gas price (a review of 2026-11-01).
 */
const NEWS_AGAIN = /أعلى مستوى|أدنى مستوى|قياسي|قياسية|منذ (?:يناير|فبراير|مارس|أبريل|مايو|يونيو|يوليو|أغسطس|سبتمبر|أكتوبر|نوفمبر|ديسمبر|\d)|يعكس اتجاه|يمحو|يبدد/;
// The way a price headline says it moved; a headline with both («يتراجع بعد ارتفاعه») says neither.
const UP = /يرتفع|ترتفع|ارتفاع|يصعد|تصعد|صعود|يقفز|تقفز|قفزة|يربح|تربح|مكاسب|يتجاوز|تتجاوز|فوق/;
const DOWN = /يتراجع|تتراجع|تراجع|يهبط|تهبط|هبوط|ينخفض|تنخفض|انخفاض|يخسر|تخسر|خسائر|خسارة|يهوي|تهوي|دون/;
// Read in the headline's own clause: «الذهب يرتفع 4% مع تراجع الدولار» is a rise, the dollar's fall is its cause.
const CAUSE = /\s(?:مع|بعد|وسط|إثر|عقب|بسبب|بدعم|رغم|بفعل)\s/;
const directionOf = (headline) => {
  const own = String(headline ?? "").split(CAUSE)[0];
  return UP.test(own) === DOWN.test(own) ? 0 : UP.test(own) ? 1 : -1;
};

export function repeatsInstrument(story, existing = [], { now = Date.now(), hours = 8 } = {}) {
  const headline = String(story.headlineHint ?? "");
  if (!MARKET_SECTIONS.has(story.section) || !PRICE_WORDS.test(headline) || NEWS_AGAIN.test(headline)) return null;
  const lead = instrumentsOf({ headlineHint: story.headlineHint, section: story.section })[0];
  if (!lead) return null;
  const earlier = existing
    .filter((a) => a.kind === "news" && MARKET_SECTIONS.has(a.section) && a.publishedAt && now - new Date(a.publishedAt) < hours * 3600000 && PRICE_WORDS.test(String(a.title ?? "")))
    .filter((a) => instrumentsOf({ headlineHint: a.title, section: a.section })[0]?.id === lead.id)
    .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt))[0];
  // A reversal is news again whatever its headline calls it: gold up 4%, then «الذهب يهبط 6%» an hour later, was held as
  // the same routine move, the rule knowing a reversal only by the word (2026-11-23).
  if (earlier && directionOf(headline) && directionOf(String(earlier.title)) === -directionOf(headline)) return null;
  return earlier ? earlier.title : null;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
function gmt(iso) {
  const d = new Date(iso);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${hh}:${mm} GMT on ${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
const UNIT_EN = { "دولار/برميل": "US dollars per barrel", "دولار/أونصة": "US dollars per troy ounce", "دولار/مليون وحدة حرارية": "US dollars per million British thermal units", "دولار/رطل": "US dollars per pound", "سنت/بوشل": "US cents per bushel", "%": "percent", "دولار": "US dollars" };
const FUTURES = new Set(["brent", "wti", "natgas", "gold", "silver", "copper", "wheat"]);

/**
 * One instrument's line: price, unit, time, and the move from the previous close when the feed gives one it can stand
 * behind. Yahoo keeps no daily history for the Saudi and Egyptian indices (one bar in three months, 2026-10-28), so their
 * previous close cannot be checked, and on Sunday 25 October it was a session stale: the EGX30 story printed a 6.85% fall
 * from Wednesday's close where the index had lost 3.56% from Thursday's. With fewer than five daily closes the line gives
 * the price alone, and the move comes from the reports.
 */
export function quoteLine(inst, q, now = Date.now()) {
  const price = Number(q.price).toFixed(inst.decimals);
  const unit = UNIT_EN[inst.unit] ?? (inst.group === "fx" ? "" : "points");
  const month = q.delivery ? `, the contract for ${q.delivery} delivery` : "";
  const series = q.contract
    ? ` (futures for ${q.delivery} delivery, ${q.contract}; the contract nearest delivery, which wire reports quote until it expires)`
    : FUTURES.has(inst.id) ? ` (futures, Yahoo Finance's continuous front-month series ${inst.symbol}${month})` : ` (${inst.symbol})`;
  const label = inst.group === "fx" ? `${inst.name} exchange rate` : inst.name;
  let line = `${label}${series}: ${price}${unit ? ` ${unit}` : ""} at ${gmt(q.time)} (delayed quote)`;
  // When the three months could not be read, only the Arab indices, whose feed is known to keep none, lose their move.
  const unchecked = Array.isArray(q.history) && (q.historyRead === false ? inst.group === "arab" : q.history.length < 5);
  if (unchecked) line += "; the feed keeps no daily closes for this index, so its previous close cannot be checked and no move is given";
  else if (Number.isFinite(q.change) && Number.isFinite(q.pct) && Number.isFinite(q.prev)) {
    const dir = q.change >= 0 ? "up" : "down";
    line += inst.changeMode === "abs"
      ? `, ${dir} ${Math.abs(q.change).toFixed(3)} percentage points from the previous close of ${Number(q.prev).toFixed(inst.decimals)}`
      : `, ${dir} ${Math.abs(q.change).toFixed(inst.decimals)} or ${Math.abs(q.pct).toFixed(2)}% from the previous close of ${Number(q.prev).toFixed(inst.decimals)}`;
  }
  if (now - new Date(q.time) > 18 * 3600000) line += ". The market has not traded since this quote";
  return `${line}.`;
}

/**
 * Monthly energy contracts on Yahoo (NYMEX symbols: root, month code, two-digit year). Yahoo's continuous series rolls
 * to the next delivery month days before the wires stop quoting the expiring one: on 26 October 2026 a story led on BZ=F's
 * 110.36, already January's contract, beside its sources' December figures (about 114.5, a peak of 117, a 6% weekly gain),
 * two contracts in one story. Gold, silver, copper and wheat roll between active months the wires name less strictly.
 */
const MONTHLY_FUTURES = new Set(["brent", "wti", "natgas"]);

/**
 * Which delivery month the continuous series holds (the contract whose price it repeats), and the nearer contract when
 * one still trades: { tracked: "January 2027", nearer: quote of that contract, with its `contract` and `delivery` } or
 * null when no contract repeats the series' price.
 */
async function deliveryMonths(inst, q, { now, fetchQuote }) {
  const candidates = datedContracts(inst.symbol, now).map(({ symbol, year, month }) => ({ symbol, delivery: `${MONTHS[month]} ${year}` }));
  const quotes = [];
  for (const c of candidates) {
    try {
      quotes.push({ ...c, q: withChange(inst, await fetchQuote(c.symbol)) });
    } catch {
      /* a month Yahoo does not list */
    }
  }
  // The contract whose price is nearest the series', not the first within the tolerance: on a flat curve (December 65.10,
  // January 65.12, the series on January) the first was December, the series was labelled December and the nearer
  // contract was never offered (the review of 2026-10-30).
  let tracked = -1;
  let best = Infinity;
  quotes.forEach((c, i) => {
    const gap = Math.abs(c.q.price - q.price);
    if (gap <= q.price * 0.0005 && Math.abs(new Date(c.q.time) - new Date(q.time)) < 3600000 && gap < best) {
      best = gap;
      tracked = i;
    }
  });
  if (tracked < 0) return null;
  // The nearer month still trades when its last quote is as fresh as the series' own, within half an hour: one that
  // expired at 19:30 on Friday, beside the series' close at 21:00, was offered as "the contract the wires quote" until
  // Monday (six hours had been the bar; the review of 2026-10-30, with Brent's December expiring that Friday).
  const nearer = quotes.slice(0, tracked).find((c) => Math.abs(new Date(c.q.time) - new Date(q.time)) < 30 * 60000);
  return { tracked: quotes[tracked].delivery, nearer: nearer ? { ...nearer.q, contract: nearer.symbol, delivery: nearer.delivery } : null };
}

/**
 * The latest delayed quotes for the instruments the story is about, as one source, or null when the story is about no
 * priced instrument or the feed does not answer. `fetchQuote` stands in for the network in the self-test.
 */
export async function marketData({ story, sources = [], now = Date.now(), fetchQuote = yahooQuote, log = () => {} }) {
  const instruments = instrumentsOf(story, sources);
  if (!instruments.length) return null;
  const lines = [];
  for (const inst of instruments) {
    try {
      const q = withChange(inst, await fetchQuote(inst.symbol));
      const near = MONTHLY_FUTURES.has(inst.id) ? await deliveryMonths(inst, q, { now, fetchQuote }) : null;
      lines.push(quoteLine(inst, near ? { ...q, delivery: near.tracked } : q, now));
      if (near?.nearer) lines.push(quoteLine(inst, near.nearer, now));
    } catch (error) {
      log(`market data: ${inst.symbol} did not answer (${String(error.message ?? error).slice(0, 80)})`);
    }
  }
  if (!lines.length) return null;
  const read = new Date(now).toISOString();
  return {
    sourceName: "ياهو فايننس",
    sourceNameEn: "Yahoo Finance",
    title: `بيانات السوق: ${instruments.map((i) => i.name).join("، ")}`,
    url: `https://finance.yahoo.com/quote/${encodeURIComponent(instruments[0].symbol)}/`,
    lang: "en",
    kind: "market",
    publishedAt: read,
    fetchedAt: read,
    text: `Delayed market quotes read by Khazendar at ${gmt(read)}, just before this story was written.\n${lines.join("\n")}`,
    summary: "",
  };
}
