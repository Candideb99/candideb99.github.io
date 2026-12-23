/**
 * Delayed quotes from Yahoo Finance's public chart endpoint (no key), shared by the market board
 * (pipeline/markets.mjs) and the newsroom, which reads the latest price of the instruments a story is about
 * before it is written (lib/context.mjs; the owner, 2026-10-19).
 */
/** The quote page a market-data source is filed under: read once, never fetched again (lib/factcheck.mjs). */
export const MARKET_QUOTE_URL = /^https:\/\/finance\.yahoo\.com\/quote\//;

const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36";

/**
 * The instruments, in the order the full board prints them. `decimals` is the printed precision,
 * `changeMode` "abs" prints the change in points (yields) instead of a percentage, `limit` is the
 * largest daily move the feed may report before the change is treated as a data error and dropped.
 */
export const INSTRUMENTS = [
  // الأسواق العربية ثم العالمية
  { id: "tasi", group: "arab", symbol: "^TASI.SR", name: "تاسي", short: "تاسي", note: "السعودية", decimals: 2, limit: 15 },
  // Seeded since 2026-12-23: the last hourly price of a session was its close in 37 of the 38 the board had recorded (the
  // other 0.15% off), and the record misses 23 November to 16 December, when nothing refreshed the board. Tasi's was its
  // close in 2 of 37, up to 0.46% off (a closing auction), so the same hole in Tasi's record stays one.
  { id: "egx30", group: "arab", symbol: "^CASE30", name: "إيجي إكس 30", short: "مصر 30", note: "مصر", seed: true, decimals: 2, limit: 15 },
  // The Gulf's other markets (the owner, 2026-11-23: "can we add more arab markets?"). Yahoo keeps one daily bar for each,
  // as for Tasi and the EGX30; for Dubai, Qatar and Kuwait its hourly prices give a record to start from (`seed`), whose
  // session closes matched the feed's previous close to 0.04% on 22 November; Abu Dhabi's hourly series holds seven
  // points in three months and its record starts with the board's own. The UAE's markets trade Monday to Friday since
  // 2022 (`zone`), Qatar's and Kuwait's Sunday to Thursday. Morocco's MASI, Oman, Bahrain and Jordan are not on Yahoo,
  // and the Casablanca exchange's own site did not answer from here or a runner (timeouts, 2026-11-23).
  { id: "dfm", group: "arab", symbol: "DFMGI.AE", name: "مؤشر سوق دبي", short: "دبي", note: "الإمارات", zone: "Asia/Dubai", seed: true, decimals: 2, limit: 15 },
  { id: "adx", group: "arab", symbol: "FADGI.FGI", name: "مؤشر سوق أبوظبي", short: "أبوظبي", note: "الإمارات", zone: "Asia/Dubai", decimals: 2, limit: 15 },
  { id: "qe", group: "arab", symbol: "^GNRI.QA", name: "مؤشر بورصة قطر", short: "قطر", note: "قطر", zone: "Asia/Qatar", seed: true, decimals: 2, limit: 15 },
  { id: "bkp", group: "arab", symbol: "^BKP.KW", name: "مؤشر السوق الأول", short: "الكويت", note: "الكويت", zone: "Asia/Kuwait", seed: true, decimals: 2, limit: 15 },
  { id: "spx", group: "world", symbol: "^GSPC", name: "ستاندرد آند بورز 500", short: "S&P 500", note: "الولايات المتحدة", decimals: 2, limit: 15 },
  { id: "ndq", group: "world", symbol: "^IXIC", name: "ناسداك المركب", short: "ناسداك", note: "الولايات المتحدة", decimals: 2, limit: 15 },
  { id: "dji", group: "world", symbol: "^DJI", name: "داو جونز", short: "داو جونز", note: "الولايات المتحدة", decimals: 2, limit: 15 },
  { id: "sx5e", group: "world", symbol: "^STOXX50E", name: "يورو ستوكس 50", short: "ستوكس 50", note: "منطقة اليورو", decimals: 2, limit: 15 },
  { id: "ftse", group: "world", symbol: "^FTSE", name: "فوتسي 100", short: "فوتسي 100", note: "بريطانيا", decimals: 2, limit: 15 },
  { id: "n225", group: "world", symbol: "^N225", name: "نيكاي 225", short: "نيكاي", note: "اليابان", decimals: 2, limit: 15 },
  { id: "sse", group: "world", symbol: "000001.SS", name: "شنغهاي المركب", short: "شنغهاي", note: "الصين", decimals: 2, limit: 15 },
  // العملات. A pound or a lira is named with its country, the short label too: «دولار/جنيه» alone could be the Sudanese
  // or the British pound, «ليرة» the Lebanese or the Syrian (the owner, 2026-11-09). Only currencies that float and that
  // Yahoo quotes cleanly: measured that day over three months of daily closes, its Moroccan dirham, Tunisian dinar,
  // Qatari riyal and Pakistani rupee swing 2-4% every other day between two price sources (a move above 2% on 22 to 37
  // of 65 days, most of them reversed the next day), its Saudi riyal sat at 3.64 for weeks against a peg of 3.75 and printed
  // +3.21% on 9 November, and a pegged currency would print 0.00% forever. The franc and the rupee read clean: no move
  // above 1.8% for the franc, one reversed pair of about 2% in August for the rupee, which its limit of 2 drops.
  { id: "eurusd", group: "fx", symbol: "EURUSD=X", name: "يورو / دولار", short: "يورو/دولار", decimals: 4, limit: 8, fallback: ["EUR", "USD"] },
  { id: "gbpusd", group: "fx", symbol: "GBPUSD=X", name: "جنيه إسترليني / دولار", short: "إسترليني/دولار", decimals: 4, limit: 8, fallback: ["GBP", "USD"] },
  { id: "usdjpy", group: "fx", symbol: "JPY=X", name: "دولار / ين ياباني", short: "دولار/ين", decimals: 2, limit: 8, fallback: ["USD", "JPY"] },
  { id: "usdchf", group: "fx", symbol: "CHF=X", name: "دولار / فرنك سويسري", short: "دولار/فرنك سويسري", decimals: 4, limit: 8, fallback: ["USD", "CHF"] },
  { id: "usdegp", group: "fx", symbol: "EGP=X", name: "دولار / جنيه مصري", short: "دولار/جنيه مصري", decimals: 2, limit: 8, fallback: ["USD", "EGP"] },
  { id: "usdtry", group: "fx", symbol: "TRY=X", name: "دولار / ليرة تركية", short: "دولار/ليرة تركية", decimals: 2, limit: 8, fallback: ["USD", "TRY"] },
  { id: "usdcny", group: "fx", symbol: "CNY=X", name: "دولار / يوان صيني", short: "دولار/يوان", decimals: 4, limit: 8, fallback: ["USD", "CNY"] },
  { id: "usdinr", group: "fx", symbol: "INR=X", name: "دولار / روبية هندية", short: "دولار/روبية هندية", decimals: 2, limit: 2, fallback: ["USD", "INR"] },
  { id: "dxy", group: "fx", symbol: "DX-Y.NYB", name: "مؤشر الدولار", short: "مؤشر الدولار", decimals: 2, limit: 8 },
  // السلع
  { id: "brent", group: "commodities", symbol: "BZ=F", name: "خام برنت", short: "برنت", unit: "دولار/برميل", decimals: 2, limit: 25 },
  { id: "wti", group: "commodities", symbol: "CL=F", name: "خام غرب تكساس", short: "غرب تكساس", unit: "دولار/برميل", decimals: 2, limit: 25 },
  { id: "natgas", group: "commodities", symbol: "NG=F", name: "الغاز الطبيعي (هنري هب)", short: "الغاز", unit: "دولار/مليون وحدة حرارية", decimals: 3, limit: 30 },
  { id: "gold", group: "commodities", symbol: "GC=F", name: "الذهب", short: "الذهب", unit: "دولار/أونصة", decimals: 2, limit: 15 },
  { id: "silver", group: "commodities", symbol: "SI=F", name: "الفضة", short: "الفضة", unit: "دولار/أونصة", decimals: 2, limit: 20 },
  { id: "copper", group: "commodities", symbol: "HG=F", name: "النحاس", short: "النحاس", unit: "دولار/رطل", decimals: 3, limit: 20 },
  { id: "wheat", group: "commodities", symbol: "ZW=F", name: "القمح (شيكاغو)", short: "القمح", unit: "سنت/بوشل", decimals: 2, limit: 20 },
  // 2026-11-23 (the owner: "also add more commodities?"): Europe's gas price, which Qatari, Algerian and Egyptian cargoes
  // are sold against (its largest daily move of a year 39%), aluminium, a Gulf export (EGA, Alba, Ma'aden; COMEX's
  // contract, thinly traded, settling every day), and corn, which Egypt and the Gulf import for feed.
  { id: "ttf", group: "commodities", symbol: "TTF=F", name: "الغاز الأوروبي (تي تي إف)", short: "الغاز الأوروبي", unit: "يورو/ميغاواط ساعة", decimals: 2, limit: 45 },
  { id: "aluminium", group: "commodities", symbol: "ALI=F", name: "الألمنيوم", short: "الألمنيوم", unit: "دولار/طن", decimals: 2, limit: 15 },
  { id: "corn", group: "commodities", symbol: "ZC=F", name: "الذرة (شيكاغو)", short: "الذرة", unit: "سنت/بوشل", decimals: 2, limit: 15 },
  // السندات
  { id: "us10y", group: "rates", symbol: "^TNX", name: "عائد سندات الخزانة الأمريكية لعشر سنوات", short: "الخزانة 10 سنوات", unit: "%", decimals: 2, changeMode: "abs", limit: 1.5 },
  { id: "us30y", group: "rates", symbol: "^TYX", name: "عائد سندات الخزانة الأمريكية لثلاثين سنة", short: "الخزانة 30 سنة", unit: "%", decimals: 2, changeMode: "abs", limit: 1.5 },
  // Europe's and Japan's benchmarks (2026-11-23), which Yahoo does not carry: each from its own state's daily file, a
  // closing yield published the next working day (`source`, lib/yields.mjs). The Bundesbank's is the ten-year yield of
  // its fitted curve of federal securities, the Ministry of Finance's its ten-year JGB yield.
  { id: "de10y", group: "rates", source: "bundesbank", symbol: "BBSIS.D.I.ZAR.ZI.EUR.S1311.B.A604.R10XX.R.A.A._Z._Z.A", name: "عائد السندات الحكومية الألمانية لعشر سنوات", short: "ألمانيا 10 سنوات", unit: "%", decimals: 2, changeMode: "abs", limit: 1 },
  { id: "jp10y", group: "rates", source: "mof", symbol: "JGB 10Y", name: "عائد السندات الحكومية اليابانية لعشر سنوات", short: "اليابان 10 سنوات", unit: "%", decimals: 2, changeMode: "abs", limit: 1 },
  // العملات المشفرة: bitcoin was filed with the Treasury yields until 2026-11-15 (src/lib/markets.ts, GROUP_NAMES).
  // Ether beside it (2026-11-23); the other coins move more than 4% on one day in four (Solana, XRP), and a stablecoin
  // prints 1.00 for ever.
  { id: "btc", group: "crypto", symbol: "BTC-USD", name: "بيتكوين", short: "بيتكوين", unit: "دولار", decimals: 0, limit: 40 },
  { id: "eth", group: "crypto", symbol: "ETH-USD", name: "إيثريوم", short: "إيثريوم", unit: "دولار", decimals: 0, limit: 40 },
];

export async function fetchJson(url, headers = {}) {
  const res = await fetch(url, { headers: { "user-agent": BROWSER_UA, accept: "application/json,text/plain,*/*", ...headers }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function yahooChart(symbol, range, interval = "1d") {
  let lastError;
  for (const host of ["query2", "query1"]) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const json = await fetchJson(`https://${host}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}&includePrePost=false`);
        const result = json?.chart?.result?.[0];
        if (!result?.meta) throw new Error(json?.chart?.error?.description || "no result");
        return result;
      } catch (error) {
        lastError = error;
        if (!/HTTP (429|5\d\d)/.test(String(error.message))) break;
        await new Promise((r) => setTimeout(r, 1500));
      }
    }
  }
  throw lastError || new Error("unreachable");
}

function barsOf(result) {
  const stamps = result?.timestamp || [];
  const closes = result?.indicators?.quote?.[0]?.close || [];
  return stamps.map((t, i) => ({ t: t * 1000, c: closes[i] })).filter((b) => Number.isFinite(b.t) && Number.isFinite(b.c));
}

/** A moment's date (YYYY-MM-DD) in a time zone; an unknown zone reads as UTC. */
function dateIn(ms, timeZone) {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: timeZone || "UTC", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString().slice(0, 10);
  }
}
const weekdayOf = (day) => new Date(`${day}T12:00:00Z`).getUTCDay();
const dayAfter = (day, step = 1) => new Date(Date.parse(`${day}T12:00:00Z`) + step * 86400000).toISOString().slice(0, 10);

/**
 * The weekdays (0 is Sunday) a market holds sessions on, from an instrument of the board or from Yahoo's answer: the Saudi,
 * Egyptian, Qatari and Kuwaiti exchanges Sunday to Thursday, crypto every day, every other market Monday to Friday, the
 * UAE's among them (an instrument's `zone`, else Yahoo's exchange zone; FTSE files Abu Dhabi's index under London).
 */
export function tradingWeekdays({ id, group, zone, instrumentType, exchangeTimezoneName } = {}) {
  if (id === "btc" || group === "crypto" || instrumentType === "CRYPTOCURRENCY") return [0, 1, 2, 3, 4, 5, 6];
  const tz = zone ?? exchangeTimezoneName ?? "";
  if (/^(?:Asia\/Riyadh|Africa\/Cairo|Asia\/Qatar|Asia\/Kuwait)$/.test(tz) || (group === "arab" && !zone)) return [0, 1, 2, 3, 4];
  return [1, 2, 3, 4, 5];
}

/** Whether a stored date is a day the market holds a session on. */
export function isSessionDay(day, market) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(day ?? "")) && tradingWeekdays(market).includes(weekdayOf(day));
}

/**
 * The session a moment belongs to, as the date Yahoo files its daily bar under (2026-11-09). A future's trading day opens
 * at 18:00 New York time, so Sunday evening's prices are Monday's session (Yahoo stamps that bar on Monday); every other
 * market's day is its exchange's own calendar day. A moment on a day the market holds no session belongs to the
 * session it is nearest in trading: the next one once the week has opened again (the dollar index's Sunday evening),
 * the one before while the week is still shut. Dating a Sunday evening's price by its own date
 * had left a point in the history no bar ever replaced: Brent "closed" on three Sundays of October, the dollar against
 * the yen on a Saturday. Sending every such moment forward (2026-11-09) dated Friday's last currency prices, a
 * Saturday in Shanghai, Kolkata or late London, as Monday's: on Sunday 22 November the pages of the pound, the yuan
 * and the rupee listed a close of 23 November (a review of 2026-11-22).
 */
export function sessionDay(meta, ms) {
  let day = meta?.instrumentType === "FUTURE" ? dateIn(ms + 6 * 3600000, "America/New_York") : dateIn(ms, meta?.exchangeTimezoneName);
  if (isSessionDay(day, meta)) return day;
  // Shut from Friday 17:00 in New York to Sunday noon there, when the Pacific's Monday morning has begun to quote (the
  // euro's first price of a week reached the board on a Sunday at 19:15 GMT). New York's clock moved on seven hours
  // makes its Friday 17:00 a Saturday's first minute; moved on twelve, its Sunday noon a Monday's.
  const nyDay = (hours) => weekdayOf(dateIn(ms + hours * 3600000, "America/New_York"));
  const shut = nyDay(7) === 6 || nyDay(12) === 0;
  for (let i = 0; i < 6 && !isSessionDay(day, meta); i++) day = dayAfter(day, shut ? -1 : 1);
  return day;
}

/**
 * The dated contracts behind Yahoo's continuous futures series: the exchange in their symbols, the delivery months the
 * series passes through, how many months ahead the first of them lies (an energy contract expires before its own month)
 * and how many to look at.
 */
export const MONTH_CODES = "FGHJKMNQUVXZ";
const DATED = {
  "BZ=F": { root: "BZ", exchange: "NYM", months: MONTH_CODES, from: 1, count: 3 },
  "CL=F": { root: "CL", exchange: "NYM", months: MONTH_CODES, from: 1, count: 3 },
  "NG=F": { root: "NG", exchange: "NYM", months: MONTH_CODES, from: 1, count: 3 },
  "TTF=F": { root: "TTF", exchange: "NYM", months: MONTH_CODES, from: 1, count: 3 },
  "GC=F": { root: "GC", exchange: "CMX", months: "GJMQVZ", from: 0, count: 3 },
  "SI=F": { root: "SI", exchange: "CMX", months: "HKNUZ", from: 0, count: 3 },
  "HG=F": { root: "HG", exchange: "CMX", months: "HKNUZ", from: 0, count: 3 },
  "ALI=F": { root: "ALI", exchange: "CMX", months: MONTH_CODES, from: 0, count: 4 },
  "ZW=F": { root: "ZW", exchange: "CBT", months: "HKNUZ", from: 0, count: 3 },
  "ZC=F": { root: "ZC", exchange: "CBT", months: "HKNUZ", from: 0, count: 3 },
};

/** The next contracts of a continuous series, nearest first: [{ symbol, year, month }], `month` counted from 0. */
export function datedContracts(symbol, at) {
  const family = DATED[symbol];
  if (!family) return [];
  const start = new Date(at);
  const out = [];
  for (let k = family.from; out.length < family.count && k < 24; k++) {
    const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + k, 1));
    const code = MONTH_CODES[d.getUTCMonth()];
    if (family.months.includes(code)) out.push({ symbol: `${family.root}${code}${String(d.getUTCFullYear()).slice(2)}.${family.exchange}`, year: d.getUTCFullYear(), month: d.getUTCMonth() });
  }
  return out;
}

/**
 * The close a future's move is measured from when the feed's previous close and the series' own last bar disagree
 * (2026-12-23). Yahoo's continuous series passes to the next contract some days before the old one expires, and its bars
 * then stand side by side: that day the board had Brent at −4.7% (March's 89.5 against February's 93.90) where March had
 * lost 2.3%, American gas about to read −11.5% for −0.4%, aluminium −4.0% for −1.3%, and on 15 December it had printed
 * maize up 4.4% on a day the contract fell. The feed's figure alone is no better: between TTF's settlement and its next
 * day it is the settlement of the quote's own session. So the contract whose price the series repeats is read, and its
 * own close of the session before is the base. { close, changed, marks }, or null when no contract answers for the price.
 *
 * The live price passes about two weeks before the bars do: until the old contract expires, every past bar is its own
 * (on 23 December Brent's of the 1st to the 22nd were February's to the cent, under March's price). So a session's mark
 * holds only until its bar is read again, and marks kept from one day to the next would have counted the gap between the
 * two contracts once a day: +15.7% in Brent's week for some 5.5% (found in review the same day). `marks` reads the past
 * month again from the contracts: for each bar, null where its contract is also the bar before's, else that contract's
 * own close of the session before; a bar no contract read here carries is not named.
 */
async function contractBase(symbol, { price, day, before, at }) {
  const read = [];
  await Promise.all(datedContracts(symbol, at).map(async (contract) => {
    try {
      const result = await yahooChart(contract.symbol, "1mo");
      const closes = new Map(barsOf(result).map((b) => [sessionDay(result.meta, b.t), b.c]).filter(([d]) => d < day));
      // The two answers are read seconds apart, so the prices may differ a little; a contract half a percent away is
      // another, and so is one whose last trade was in an earlier session.
      const today = sessionDay(result.meta, result.meta.regularMarketTime * 1000) === day;
      read.push({ closes, gap: today ? Math.abs(result.meta.regularMarketPrice - price) / price : Infinity });
    } catch {}
  }));
  const last = before.at(-1);
  const found = read.filter((c) => c.gap <= 0.005 && [...c.closes.keys()].at(-1) === last[0]).sort((a, b) => a.gap - b.gap);
  if (!found.length) return null;
  // Where two contracts stand almost level, the one the bars already followed is still the series'.
  const still = found.find((c) => sameClose(c.closes.get(last[0]), last[1]) && c.gap <= found[0].gap + 0.001);
  const marks = new Map();
  for (let i = 1; i < before.length; i++) {
    const [d, c] = before[i];
    const [y, was] = before[i - 1];
    const carries = read.filter((r) => r.closes.has(y) && r.closes.has(d) && sameClose(r.closes.get(d), c));
    if (carries.length) marks.set(d, carries.some((r) => sameClose(r.closes.get(y), was)) ? null : carries[0].closes.get(y));
  }
  // The price has passed and the last bar has not: that bar is the old contract's, whatever was marked while it was live.
  if (!still && !marks.has(last[0])) marks.set(last[0], null);
  return { close: (still ?? found[0]).closes.get(last[0]), changed: !still, marks };
}

/**
 * Two chart calls: a one-day range for the latest price, and three months of daily closes. The move is measured from
 * the close of the session before the quote's own, read from the daily closes (2026-11-09). The one-day range's
 * `chartPreviousClose` had been the move's base, and it is the close before the range's day, which is not always the
 * quote's: between a market's new day and its first trade, the range holds an empty day, its previous close is the
 * quote's own close, and the board printed every commodity "unchanged, 0.00%" on Sunday evening (Brent's +0.03%,
 * gold's −0.94% of Friday), wheat the same all night, and the Nikkei at 0.00% for the twenty minutes after Tokyo opened
 * on Monday, beside its 5.97% fall of Friday. An index Yahoo keeps one bar for (the Saudi and Egyptian ones) has no
 * daily closes to read: its move is the feed's previous close, which the board checks against its own record
 * (`recordedPrev()`). A quote older than a session the daily closes already hold is stale and refused: on 8 November
 * the one-day answer for natural gas gave a time of 15 October and a previous close of 3.533 beside Friday's price of
 * 2.998, and the board printed −15.14% dated 15 October.
 * A future's move is measured inside one contract (contractBase()), which costs up to four more calls on a day the feed
 * and the bars disagree and none on the others. `known`: the board's record, whose `b` marks a session a contract
 * changed in. `old`: the quote the board last printed; with the market shut the feed gives no previous close, and the same
 * price at the same moment keeps the move it was printed with instead of asking the contracts all weekend.
 */
export async function yahooQuote(symbol, { seed = false, known = null, old = null } = {}) {
  const today = await yahooChart(symbol, "1d");
  if (seed) return seededQuote(symbol, today);
  // A currency's daily closes are read from its hourly prices, each session's last (found later on 2026-11-09, after the
  // change above went live): Yahoo's daily currency bar carries roughly the price at the start of its day, not its end.
  // Over three weeks, 7 to 15 of each currency's 21 daily closes sat nearer the evening before than their own day's end,
  // and the board printed the euro −0.16%, the pound −0.24% and the yen +0.32% on a Monday when they had moved +0.60%,
  // +0.51% and −0.27% from Friday's close. The hourly closes agreed with Yahoo's own previous close for all eight
  // currencies. The indices, yields, futures and bitcoin keep their daily bars, which close their own day (a future's at
  // its settlement price, checked against the hourly prices of Brent and copper).
  const hourly = today.meta?.instrumentType === "CURRENCY";
  // Whether the three months were read: a one-day bar is not evidence that a feed keeps no daily closes (context.mjs
  // quoteLine(); the review of 2026-10-30: a failed call took gold's and Brent's moves away).
  let months = null;
  try {
    months = await yahooChart(symbol, "3mo", hourly ? "60m" : "1d");
  } catch {}
  // A field Yahoo leaves empty is no price: Number(null) is 0, and a price of 0 reached the board and the stories'
  // market data (a review of 2026-11-01). Of the two answers, the newer price.
  const priced = (m) => typeof m?.regularMarketPrice === "number" && Number.isFinite(m.regularMarketPrice) && typeof m.regularMarketTime === "number" && Number.isFinite(m.regularMarketTime);
  const meta = [today.meta, months?.meta].filter(priced).sort((a, b) => b.regularMarketTime - a.regularMarketTime)[0];
  if (!meta) throw new Error("no price");
  const price = meta.regularMarketPrice;
  const ms = meta.regularMarketTime * 1000;
  const day = sessionDay(meta, ms);
  // One close per session, the latest bar of a session winning (the dollar index's Sunday evening and its Monday).
  const closes = new Map();
  for (const bar of barsOf(months)) closes.set(sessionDay(meta, bar.t), bar.c);
  const later = [...closes.keys()].filter((d) => d > day).sort();
  if (later.length) throw new Error(`stale quote: dated ${day}, the daily closes reach ${later.at(-1)}`);
  const before = [...closes.entries()].filter(([d]) => d < day).sort(([a], [b]) => (a < b ? -1 : 1));
  // The feed's own previous close, usable only when its one-day range holds the quote's session (before a session's
  // first trade the range is the new, empty day, and its previous close is the quote's own close).
  const own = barsOf(today).some((bar) => sessionDay(meta, bar.t) === day);
  const feed = Number(today.meta?.chartPreviousClose);
  const feedUsable = own && Number.isFinite(feed) && feed > 0;
  let lastSession = dayAfter(day, -1);
  for (let i = 0; i < 6 && !isSessionDay(lastSession, meta); i++) lastSession = dayAfter(lastSession, -1);
  // `prevFrom`: "bars" from the daily closes; "feed" from the feed when the daily closes miss the session before the
  // quote's (Yahoo left bitcoin's Sunday bar empty on 8 November, and Saturday's close would have made Monday's move two
  // days long); "unchecked" from the feed with no daily closes to hold it against, which the board checks against its
  // own record (`recordedPrev()`) and the newsroom does not print (context.mjs, quoteLine()).
  let prev = null;
  let prevFrom = null;
  const dated = meta.instrumentType === "FUTURE" && Boolean(DATED[symbol]);
  // No bar for the session before the quote's is a late bar or a holiday, and a future's contracts are asked after a
  // holiday as after any session (28 December would have gone unmarked, and TTF read its own settlement as yesterday's).
  // The board's record tells them apart: it holds a point for a session that was held.
  const holds = (d) => Boolean(known?.some((p) => p.d === d));
  const holiday = dated && before.length > 0 && !holds(lastSession) && holds(before.at(-1)[0]);
  if (before.length >= 4 && (before.at(-1)[0] === lastSession || holiday || !feedUsable)) {
    prev = before.at(-1)[1];
    prevFrom = "bars";
  } else if (feedUsable) {
    prev = feed;
    prevFrom = before.length >= 4 ? "feed" : "unchecked";
  }
  // `b` on a session's point: a number, the close its move is measured from in its own contract; null, no contract changed
  // in it; not there, this reading cannot say and the record's own mark stands (mergeHistory()).
  let marks = new Map();
  if (dated) {
    const last = before.at(-1);
    const marked = known?.find((p) => p.d === day && Number.isFinite(p.b))?.b ?? null;
    const asked = prevFrom === "bars" && (feedUsable ? !sameClose(feed, last[1]) : marked === null && !(old && old.price === price && Date.parse(old.time) === ms && Number.isFinite(old.prev)));
    const base = asked ? await contractBase(symbol, { price, day, before, at: ms }) : null;
    if (base) {
      marks = base.marks.set(day, base.changed ? base.close : null);
      if (base.changed) [prev, prevFrom] = [base.close, "contract"];
    } else if (prevFrom === "bars" && feedUsable && !asked) {
      marks.set(day, null);
    } else if (marked !== null) {
      // The contracts answered for this session once; a feed that gives its own settlement as yesterday's close, a call
      // that failed or a market now shut takes nothing back.
      [prev, prevFrom] = [marked, "contract"];
    } else if (asked) {
      // One of the figures is another contract's or another session's, and nothing says which: no move.
      [prev, prevFrom] = [null, null];
    } else if (prevFrom === "bars") {
      prev = old.prev;
    }
  }
  const point = ([d, c]) => ({ d, c, ...(marks.has(d) ? { b: marks.get(d) } : {}) });
  const history = [...before, [day, price]].map(point);
  return { price, prev, prevFrom, time: new Date(ms).toISOString(), session: day, currency: meta.currency || null, history, historyRead: Boolean(months) };
}

/**
 * An index Yahoo keeps one daily bar for, with its hourly prices as a record to start from (2026-11-23, the Gulf's indices).
 * Each session's last hourly price is not always its close: a closing auction moves it (Tasi's last hourly price of 19
 * November was 10,118.63, its close 10,158.90), so the hourly closes are `seed`, never the move's base. The move is the
 * feed's previous close, checked by the board against its record (`recordedPrev()`), and a seed point never replaces a
 * close the board recorded itself (pipeline/markets.mjs).
 */
async function seededQuote(symbol, today) {
  let hours = null;
  try {
    hours = await yahooChart(symbol, "3mo", "60m");
  } catch {}
  const priced = (m) => typeof m?.regularMarketPrice === "number" && Number.isFinite(m.regularMarketPrice) && typeof m.regularMarketTime === "number" && Number.isFinite(m.regularMarketTime);
  const meta = priced(today.meta) ? today.meta : null;
  if (!meta) throw new Error("no price");
  const price = meta.regularMarketPrice;
  const ms = meta.regularMarketTime * 1000;
  const day = sessionDay(meta, ms);
  const closes = new Map();
  for (const bar of barsOf(hours)) closes.set(sessionDay(meta, bar.t), bar.c);
  const later = [...closes.keys()].filter((d) => d > day).sort();
  if (later.length) throw new Error(`stale quote: dated ${day}, the hourly prices reach ${later.at(-1)}`);
  const feed = Number(meta.chartPreviousClose);
  // As in yahooQuote(): the feed's previous close only when its one-day range holds the quote's session.
  const own = barsOf(today).some((bar) => sessionDay(meta, bar.t) === day);
  const usable = own && Number.isFinite(feed) && feed > 0;
  const seedCloses = [...closes.entries()].filter(([d]) => d < day).sort(([a], [b]) => (a < b ? -1 : 1)).map(([d, c]) => ({ d, c }));
  return { price, prev: usable ? feed : null, prevFrom: usable ? "unchecked" : null, time: new Date(ms).toISOString(), session: day, currency: meta.currency || null, history: [{ d: day, c: price }], seed: seedCloses, historyRead: Boolean(hours) };
}

const sameClose = (a, b) => Math.abs(a - b) <= Math.abs(b) * 0.0005;

/**
 * The previous close of an index Yahoo keeps one daily bar for (the Saudi and Egyptian ones), checked against the board's
 * own record of its closes (2026-11-09): the feed's figure when it is the record's last close before the quote's session,
 * the record's last close when the feed's is an earlier one, and none when the two cannot be matched. The feed is
 * sometimes a session stale: on Sunday 8 November it gave the EGX30's close of Wednesday the 4th, and the board printed the
 * index up 0.32% where it had lost 0.67% from Thursday's close (on 25 October the same fault had put a 6.85% fall in a
 * story for 3.56%).
 */
export function recordedPrev(inst, quote, record = []) {
  if (!Number.isFinite(quote?.prev) || !quote.session) return null;
  const closes = record.filter((p) => p && Number.isFinite(p.c) && isSessionDay(p.d, inst) && p.d < quote.session).sort((a, b) => (a.d < b.d ? -1 : 1));
  const last = closes.at(-1);
  if (!last) return null;
  if (sameClose(quote.prev, last.c)) return quote.prev;
  if (closes.slice(0, -1).some((p) => sameClose(quote.prev, p.c))) return last.c;
  return null;
}

/**
 * The board's previous close for a Yahoo quote, and the closes it adds to the record (pipeline/markets.mjs).
 * - An index Yahoo keeps one bar for: the feed's previous close only when the board's record bears it out.
 * - A seeded index's hourly closes (seededQuote()) fill only the sessions the record lacks, and count as the record for
 *   that check; a close the board recorded itself is never replaced by one (2026-11-23).
 * - Between a one-bar index's last trade and its next session the feed gives no previous close (its one-day range is
 *   the new, empty day), and the board printed no move all weekend: the same price at the same moment keeps the move the
 *   board printed for it (2026-11-23).
 */
export function boardPrev(inst, raw, old = null) {
  const record = old?.history ?? [];
  const recorded = new Set(record.map((p) => p.d));
  const seed = (raw.seed ?? []).filter((p) => !recorded.has(p.d));
  const known = seed.length ? mergeHistory(inst, seed, record) : record;
  let prev = raw.prevFrom === "unchecked" ? recordedPrev(inst, raw, known) : raw.prev;
  if (prev == null && raw.prevFrom == null && old && !old.stale && Number.isFinite(old.prev) && old.price === raw.price && old.time === raw.time) prev = old.prev;
  return { prev, history: [...seed, ...(raw.history ?? [])] };
}

/**
 * An instrument's daily closes for its line: the stored record, the fresh closes over it, and the quote's own session,
 * the last `HISTORY_SESSIONS`. A stored point on a day the market holds no session is dropped: a price dated by its own day
 * rather than its session's had left Sunday "closes" in Brent's line that no bar of Yahoo's ever replaced.
 */
/** A year of sessions (thirty until 2026-11-16): an instrument's own page draws its closes over a month, three and six
 *  months and a year, each offered once the record fills it; the first refresh brings the three months Yahoo answers with. */
export const HISTORY_SESSIONS = 260;
/** …and a market with a close every day of the week keeps 365: at 260, bitcoin's «سنة» (365 closes, price-chart.mjs) could never be offered (2026-11-23). */
export const DAILY_HISTORY = 365;

export function mergeHistory(inst, old = [], fresh = [], quote = null, now = Date.now()) {
  const byDate = new Map();
  // `b` on a session: the close its move is measured from, where a future passed to its next contract in it and the close
  // before it in the record is the old contract's. A reading of the contracts says of each session whether it holds
  // (yahooQuote()): null takes a mark away, no `b` leaves the record's.
  const bases = new Map();
  const usable = (p) => p && Number.isFinite(p.c) && isSessionDay(p.d, inst);
  for (const p of old ?? []) if (usable(p)) {
    byDate.set(p.d, p.c);
    if (Number.isFinite(p.b)) bases.set(p.d, p.b);
  }
  for (const p of fresh ?? []) if (usable(p)) {
    byDate.set(p.d, p.c);
    if (Number.isFinite(p.b)) bases.set(p.d, p.b);
    else if (p.b === null) bases.delete(p.d);
  }
  // A feed that answers with the price alone still adds its session's point.
  if (quote && Number.isFinite(quote.price) && isSessionDay(quote.session, inst)) byDate.set(quote.session, quote.price);
  // No close is later than the latest price's own session: a point dated ahead of it (the Monday of 2026-11-22 above)
  // goes with the refresh that knows better.
  // Only a date still ahead of today's: an index Yahoo keeps one bar for can answer with a price some sessions old, which
  // nothing refuses, and its session must not take the real closes recorded since.
  const today = new Date(now).toISOString().slice(0, 10);
  if (quote && isSessionDay(quote.session, inst)) for (const d of [...byDate.keys()]) if (d > quote.session && d > today) byDate.delete(d);
  const round = (v) => Number(v.toFixed(inst.decimals + 2));
  return [...byDate.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(-(tradingWeekdays(inst).length === 7 ? DAILY_HISTORY : HISTORY_SESSIONS)).map(([d, c]) => ({ d, c: round(c), ...(bases.has(d) ? { b: round(bases.get(d)) } : {}) }));
}

export function withChange(inst, quote) {
  const { price, prev } = quote;
  if (!Number.isFinite(prev) || prev === null) return { ...quote, change: null, pct: null };
  const change = price - prev;
  const pct = (change / prev) * 100;
  const move = inst.changeMode === "abs" ? Math.abs(change) : Math.abs(pct);
  // A move beyond what the instrument ever does in a day is a feed error, not news: print the price alone.
  if (move > inst.limit) return { ...quote, prev: null, change: null, pct: null, suspect: true };
  return { ...quote, change: Number(change.toFixed(6)), pct: Number(pct.toFixed(4)) };
}

