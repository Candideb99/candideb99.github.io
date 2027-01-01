/**
 * Charts from official open data, for the pieces that explain (the owner, 2026-09-24: "explainers usually add
 * graphs etc should we make claude build these or get them online?"). Neither alone: Claude chooses WHAT to chart
 * from a fixed menu of indicators and countries; code fetches the figures from the IMF (World Economic Outlook,
 * DataMapper API), the World Bank (World Development Indicators) or, since 2026-12-22, the Bank for International
 * Settlements (central banks' policy rates and exchange rates, monthly), with no key; the site's own chart draws them.
 * The BIS lets its statistics be reused by anyone who names it as the source and charges no one for them.
 * No figure ever comes from a model's memory, and a chart that cannot be filled is not drawn.
 */
import { chat } from "./llm.mjs";
import { USER_AGENT, fetchWithTimeout, sleep } from "./util.mjs";

const IMF = "صندوق النقد الدولي، آفاق الاقتصاد العالمي";
const WB = "البنك الدولي، مؤشرات التنمية العالمية";
const BIS = "بنك التسويات الدولية";

/** The menu: what can be charted, where it comes from, how the site names it. */
export const INDICATORS = {
  inflation: { source: "imf", code: "PCPIPCH", title: "معدل التضخم السنوي", unit: "%", credit: IMF, about: "annual consumer-price inflation, the rate readers know" },
  growth: { source: "imf", code: "NGDP_RPCH", title: "نمو الناتج المحلي الإجمالي الحقيقي", unit: "%", credit: IMF, about: "real GDP growth" },
  debt: { source: "imf", code: "GGXWDG_NGDP", title: "الدين الحكومي العام", unit: "% من الناتج المحلي", credit: IMF, about: "general government gross debt, % of GDP" },
  fiscal: { source: "imf", code: "GGXCNL_NGDP", title: "رصيد الموازنة العامة", unit: "% من الناتج المحلي", credit: IMF, about: "general government net lending (+) or borrowing (-), % of GDP" },
  current: { source: "imf", code: "BCA_NGDPD", title: "رصيد الحساب الجاري", unit: "% من الناتج المحلي", credit: IMF, about: "current account balance, % of GDP" },
  unemployment: { source: "imf", code: "LUR", title: "معدل البطالة", unit: "%", credit: IMF, about: "unemployment rate (few Gulf countries report it)" },
  realrate: { source: "wb", code: "FR.INR.RINR", title: "سعر الفائدة الحقيقي", unit: "%", credit: WB, about: "real lending interest rate (lending rate less GDP deflator)" },
  lending: { source: "wb", code: "FR.INR.LEND", title: "سعر فائدة الإقراض", unit: "%", credit: WB, about: "bank lending interest rate" },
  marketcap: { source: "wb", code: "CM.MKT.LCAP.GD.ZS", title: "القيمة السوقية للشركات المدرجة", unit: "% من الناتج المحلي", credit: WB, about: "market capitalisation of listed companies, % of GDP" },
  trade: { source: "wb", code: "NE.TRD.GNFS.ZS", title: "التجارة الخارجية", unit: "% من الناتج المحلي", credit: WB, about: "exports plus imports of goods and services, % of GDP" },
  // Rates were the subject of five of the 18 lessons since 8 November, and the menu had no policy rate: the yen lesson of 19
  // December, on two central banks' rates, ran with a supply-and-demand sketch (2026-12-22).
  policyrate: { source: "bis", code: "WS_CBPOL/1.0", key: (c) => `M.${c}`, title: "سعر الفائدة الرسمي", unit: "%", credit: BIS, monthly: true, areas: ["USA", "EMU", "GBR", "JPN", "CHN", "IND", "TUR", "SAU", "KWT", "MAR"], about: "central bank policy rate, end of period, over about five years: one to three of USA, EMU (euro area), GBR, JPN, CHN, IND, TUR, SAU, KWT, MAR only (no Egypt, no UAE); trend only" },
  exchange: { source: "bis", code: "WS_XRU/1.0", key: (c) => `M.${c}.*.A`, title: "سعر الدولار", unit: "وحدة من العملة المحلية للدولار", credit: BIS, monthly: true, single: true, areas: ["EMU", "GBR", "JPN", "CHN", "IND", "TUR", "EGY", "MAR", "TUN", "DZA"], about: "units of ONE country's currency per US dollar, monthly average, over about five years (a rise is that currency falling): one of EMU, GBR, JPN, CHN, IND, TUR, EGY, MAR, TUN, DZA; trend only" },
  fuel: { source: "wb", code: "TX.VAL.FUEL.ZS.UN", title: "صادرات الوقود", unit: "% من صادرات السلع", credit: WB, about: "fuel exports, % of merchandise exports" },
};

export const COUNTRIES = {
  EGY: "مصر", SAU: "السعودية", ARE: "الإمارات", QAT: "قطر", KWT: "الكويت", BHR: "البحرين", OMN: "عُمان", IRQ: "العراق",
  JOR: "الأردن", LBN: "لبنان", MAR: "المغرب", DZA: "الجزائر", TUN: "تونس", LBY: "ليبيا", TUR: "تركيا", IRN: "إيران",
  USA: "الولايات المتحدة", CHN: "الصين", JPN: "اليابان", IND: "الهند", DEU: "ألمانيا", GBR: "بريطانيا", FRA: "فرنسا", EMU: "منطقة اليورو",
};
/** The BIS's own two-letter names, and the IMF's for the euro area. */
const BIS_AREA = { USA: "US", EMU: "XM", GBR: "GB", JPN: "JP", CHN: "CN", IND: "IN", TUR: "TR", SAU: "SA", KWT: "KW", MAR: "MA", EGY: "EG", TUN: "TN", DZA: "DZ" };
const IMF_AREA = { EMU: "EURO" };

/**
 * The last year a source tells as done. The World Bank leaves a year empty until it is reported, so the year just ended can
 * be asked for. The IMF fills every year with its forecast and marks none: its October outlook only forecasts the year it
 * comes out in, which the April one is the first to close. So until May the year just ended is left out: on 1 January 2027
 * every IMF chart had begun to end on a 2026 nobody has measured, drawn as a figure.
 */
export function lastFull(source, now = new Date()) {
  const year = now.getUTCFullYear() - 1;
  return source === "imf" && now.getUTCMonth() < 4 ? year - 1 : year;
}

/**
 * Two more tries after a slow or failed answer, each after a pause: the World Bank's API timed out once in thirteen
 * (2026-09-24), and the yen lesson's chart was lost on 19 December to a 503 asked again at once.
 */
async function getText(url) {
  let last;
  for (const wait of [0, 3000, 12000]) {
    if (wait) await sleep(wait);
    try {
      const response = await fetchWithTimeout(url, { headers: { "user-agent": USER_AGENT } }, 45000);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.text();
    } catch (error) {
      last = error;
    }
  }
  throw last;
}
const getJson = async (url) => JSON.parse(await getText(url));

const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
/** A CSV line's fields: the BIS quotes the notes that hold a comma. */
const csvFields = (line) => [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map((m) => m[1].replace(/^"|"$/g, ""));
/** The BIS's monthly CSV as { AREA: { "2026-11": value } }. */
export function readBis(csv) {
  const [head, ...lines] = String(csv ?? "").trim().split(/\r?\n/);
  const names = csvFields(head);
  const at = (name) => names.indexOf(name);
  const [area, period, value] = [at("REF_AREA"), at("TIME_PERIOD"), at("OBS_VALUE")];
  const out = {};
  if (area < 0 || period < 0 || value < 0) return out;
  for (const line of lines) {
    const f = csvFields(line);
    if (/^\d{4}-\d{2}$/.test(f[period] ?? "") && f[value] !== "" && Number.isFinite(Number(f[value]))) (out[f[area]] ??= {})[f[period]] = Number(f[value]);
  }
  return out;
}
/**
 * A monthly series as nine points at most a page can label: every sixth month back from the latest month all the areas have,
 * so the last point is the newest figure and none stands between dates it was not read on.
 */
export function halfYears(series, areas, points = 9) {
  const months = Object.keys(series[areas[0]] ?? {}).filter((m) => areas.every((a) => series[a]?.[m] !== undefined)).sort();
  const last = months.at(-1);
  if (!last) return [];
  const [y, m] = last.split("-").map(Number);
  const back = Array.from({ length: points }, (_, i) => y * 12 + (m - 1) - 6 * i).map((n) => `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}`);
  return back.filter((k) => months.includes(k)).reverse();
}
async function monthlyChart(ind, countries) {
  const asked = countries.filter((c) => ind.areas.includes(c)).slice(0, ind.single ? 1 : 3);
  // A comparison asked for with a country the BIS does not carry is no chart, never the one country left of it.
  if (!asked.length || (!ind.single && new Set(countries).size > 1 && asked.length < 2)) return null;
  const from = new Date().getUTCFullYear() - 5;
  const csv = await getText(`https://stats.bis.org/api/v2/data/dataflow/BIS/${ind.code}/${ind.key(asked.map((c) => BIS_AREA[c]).join("+"))}?startPeriod=${from}-01&format=csv`);
  const series = readBis(csv);
  const pool = asked.filter((c) => Object.keys(series[BIS_AREA[c]] ?? {}).length >= 24);
  if (!pool.length || (asked.length > 1 && pool.length < 2)) return null;
  const at = halfYears(series, pool.map((c) => BIS_AREA[c]));
  if (at.length < 5) return null;
  const digits = ind.single ? 2 : 3;
  return {
    type: "line",
    title: ind.single ? `${ind.title} في ${COUNTRIES[pool[0]]}` : `${ind.title} في ${joinAr(pool.map((c) => COUNTRIES[c]))}`,
    unit: ind.unit,
    source: ind.credit,
    categories: at.map((k) => `${MONTHS[Number(k.slice(5)) - 1]} ${k.slice(0, 4)}`),
    // The BIS gives the Federal Reserve's rate as the middle of its range: said, beside a text that gives the range.
    series: pool.map((c) => ({ name: ind.code.startsWith("WS_CBPOL") && c === "USA" ? `${COUNTRIES[c]} (منتصف النطاق)` : COUNTRIES[c], values: at.map((k) => Number(series[BIS_AREA[c]][k].toFixed(digits))) })),
  };
}

/** { ISO3: { year: value } } for the countries asked, years inclusive. */
async function fetchValues(ind, countries, from, to) {
  const out = {};
  if (ind.source === "imf") {
    const data = await getJson(`https://www.imf.org/external/datamapper/api/v1/${ind.code}`);
    const all = data?.values?.[ind.code] ?? {};
    for (const c of countries) {
      out[c] = {};
      for (const [year, value] of Object.entries(all[IMF_AREA[c] ?? c] ?? {})) if (+year >= from && +year <= to && value != null && value !== "" && Number.isFinite(+value)) out[c][year] = +value;
    }
  } else {
    const data = await getJson(`https://api.worldbank.org/v2/country/${countries.join(";")}/indicator/${ind.code}?format=json&date=${from}:${to}&per_page=500`);
    for (const c of countries) out[c] = {};
    for (const row of data?.[1] ?? []) if (row?.value != null && out[row.countryiso3code]) out[row.countryiso3code][row.date] = +row.value;
  }
  return out;
}

const round1 = (v) => Math.round(v * 10) / 10;
/** «اليابان والولايات المتحدة ومنطقة اليورو»: Arabic joins every name with «و», never a comma list and a last "and". */
const joinAr = (names) => names.join(" و");

/**
 * Builds a chart from a spec: { indicator, countries: [ISO3], shape: "trend" | "compare", from?, to? }.
 * trend: one to three countries over the years (a line); compare: three to eight countries in one year (bars).
 * Returns null when the figures are not there (a year missing for a country, fewer than three points).
 */
export async function buildDataChart(spec, { now = new Date() } = {}) {
  const ind = INDICATORS[spec?.indicator];
  if (!ind) return null;
  const countries = [...new Set((spec.countries ?? []).filter((c) => COUNTRIES[c]))];
  if (ind.monthly) return monthlyChart(ind, countries);
  const last = lastFull(ind.source, now);
  const to = Math.min(Number(spec.to) || last, last);
  if (spec.shape === "compare") {
    const asked = countries.slice(0, 8);
    if (asked.length < 3) return null;
    const values = await fetchValues(ind, asked, to - 3, to);
    // The latest year at least three of the countries have; a country without it leaves the chart, so the bars
    // compare like with like (the World Bank has no real rate for the Gulf states).
    let year = to;
    while (year >= to - 3 && asked.filter((c) => values[c]?.[year] != null).length < 3) year -= 1;
    if (year < to - 3) return null;
    const pool = asked.filter((c) => values[c]?.[year] != null);
    return {
      type: "bar",
      title: `${ind.title} في ${year}`,
      unit: ind.unit,
      source: ind.credit,
      categories: pool.map((c) => COUNTRIES[c]),
      series: [{ name: `${ind.title} (${year})`, values: pool.map((c) => round1(values[c][year])) }],
    };
  }
  const asked = countries.slice(0, 3);
  if (!asked.length) return null;
  const from = Math.max(Number(spec.from) || to - 7, to - 11);
  const values = await fetchValues(ind, asked, from, to);
  // A country with fewer than three years of the series leaves the chart rather than taking it down.
  const pool = asked.filter((c) => Object.keys(values[c] ?? {}).length >= 3);
  if (!pool.length) return null;
  const years = [];
  for (let y = from; y <= to; y += 1) if (pool.every((c) => values[c]?.[y] != null)) years.push(String(y));
  if (years.length < 3) return null;
  return {
    type: "line",
    title: `${ind.title} في ${joinAr(pool.map((c) => COUNTRIES[c]))}`,
    unit: ind.unit,
    source: ind.credit,
    categories: years,
    series: pool.map((c) => ({ name: COUNTRIES[c], values: years.map((y) => round1(values[c][y])) })),
  };
}

/**
 * Asks Claude which chart, if any, a piece should carry, from the menu only, and builds it. Returns
 * { chart, spec } or { chart: null } when nothing on the menu serves the piece.
 */
export async function pickDataChart({ draft, log = () => {} }) {
  const menu = Object.entries(INDICATORS).map(([id, ind]) => `- ${id}: ${ind.about} (${ind.source === "imf" ? `IMF World Economic Outlook, up to ${lastFull("imf")}` : ind.source === "bis" ? "Bank for International Settlements" : `World Bank, up to ${lastFull("wb")} at the latest`})`).join("\n");
  const { data } = await chat({
    role: "editor",
    system: "You are the graphics editor of خازندار, an Arabic economics news website. You choose one chart of official data for a piece, or none. Reply with one JSON object only.",
    user: `THE PIECE
Headline: ${draft.title}
Dek: ${draft.subtitle ?? ""}
Lede: ${draft.lede ?? ""}
Body (start): ${String(draft.body ?? "").slice(0, 2500)}

INDICATORS YOU MAY CHART (official data, fetched by code: annual up to the year its line gives, or monthly up to last month where it says so)
${menu}

COUNTRIES (ISO3): ${Object.entries(COUNTRIES).map(([k, v]) => `${k} ${v}`).join(", ")}

Choose the one chart that shows a reader what this piece explains, with real figures from the region the site serves: Arab economies first, and a world economy beside them only when the piece is about it. "trend": one to three countries over about eight years (a line); "compare": three to eight countries in the latest year (bars). A piece on interest rates or a currency takes the policy rates or the exchange rate it turns on, before any annual figure beside them. If no indicator on the list shows the piece's subject (a pipeline, a refining margin), answer {"chart": null}: a chart of something else is worse than none.
Answer: {"chart": null} or {"chart": {"indicator": "<id>", "shape": "trend" | "compare", "countries": ["ISO3", ...], "why": "<one short English sentence>"}}`,
    temperature: 0.1,
    maxTokens: 600,
    timeoutMs: 120000,
    log,
    validate: (d) => {
      if (!d || typeof d !== "object" || !("chart" in d)) throw new Error("no chart field");
      if (d.chart && !INDICATORS[d.chart.indicator]) throw new Error(`unknown indicator ${d.chart.indicator}`);
    },
  });
  if (!data.chart) {
    log("data chart: none fits this piece");
    return { chart: null };
  }
  try {
    const chart = await buildDataChart(data.chart);
    log(chart ? `data chart: ${data.chart.indicator} ${data.chart.shape} ${data.chart.countries.join(",")} (${data.chart.why ?? ""})` : `data chart: the figures for ${data.chart.indicator} are not all there; none drawn`);
    return { chart, spec: data.chart };
  } catch (error) {
    log(`data chart: fetch failed (${error.message}); none drawn`);
    return { chart: null };
  }
}
