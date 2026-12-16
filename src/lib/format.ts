import site from "../data/site.json" with { type: "json" };

const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

function partsIn(date: Date, timeZone = site.timeZone) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    weekday: "short",
    hour12: false,
  });
  const map: Record<string, string> = {};
  for (const p of fmt.formatToParts(date)) map[p.type] = p.value;
  const weekdayIndex = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(map.weekday);
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour) % 24,
    minute: Number(map.minute),
    weekday: weekdayIndex,
  };
}

/**
 * "12 ربيع الآخر 1448 هـ": the Hijri date by the Umm al-Qura calendar, in the paper's zone and Western digits,
 * as the masthead prints it and as الشرق الأوسط prints it on every story beside the Gregorian date.
 */
export function formatHijri(iso: string | Date): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura-nu-latn", { day: "numeric", month: "long", year: "numeric", timeZone: site.timeZone }).format(d);
}

/** "الأحد 7 سبتمبر 2026" */
export function formatDate(iso: string | Date, { weekday = true } = {}): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = partsIn(d);
  const base = `${p.day} ${MONTHS[p.month - 1]} ${p.year}`;
  return weekday ? `${DAYS[p.weekday]} ${base}` : base;
}

/** "سبتمبر 2026": the month heads of a subject's archive. */
export function formatMonth(iso: string | Date): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = partsIn(d);
  return `${MONTHS[p.month - 1]} ${p.year}`;
}

/** "7 سبتمبر" */
export function formatShortDate(iso: string | Date): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = partsIn(d);
  return `${p.day} ${MONTHS[p.month - 1]}`;
}

/** "14:05" in the site time zone. */
export function formatTime(iso: string | Date): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = partsIn(d);
  return `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
}

/**
 * What a time that reads «منذ ساعتين» says in the built page: its date, which stays true however old the page grows.
 * The page turns it into the relative time with the reader's clock (ago() in Base.astro), so the two words meet only
 * where a clock runs. Written relative at build time until 2026-12-16: with scripts off, the site of 24 November
 * still said «آخر تحديث الآن» over its prices three weeks later. `hour` adds the hour, where a page states when its
 * prices or its dates were read.
 */
export function stamp(iso: string | Date, { hour = false } = {}): string {
  const date = formatDate(iso, { weekday: false });
  return hour && date ? `${date}، ${formatTime(iso)}` : date;
}

/** A number of pieces the way Arabic counts them: «مادة واحدة», «مادتان», «5 مواد», «12 مادة». */
export function countLabel(n: number): string {
  if (n === 1) return "مادة واحدة";
  if (n === 2) return "مادتان";
  return n <= 10 ? `${n} مواد` : `${n} مادة`;
}

export function readingLabel(minutes: number): string {
  const m = Math.max(1, Math.round(minutes));
  if (m === 1) return "دقيقة قراءة";
  if (m === 2) return "دقيقتا قراءة";
  if (m <= 10) return `${m} دقائق قراءة`;
  return `${m} دقيقة قراءة`;
}

export function isoDate(iso: string | Date): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
}

export function stripMarkdown(text: string): string {
  return String(text ?? "")
    .replace(/^#+\s+/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * A story's summary as a card, the cover and the digest print it: its dek whole, else the lede's first sentence whole.
 * Never a sentence cut off with «…» (the owner, 2026-11-20, on the readings beside the cover: "is this also a bug when
 * leaving the sentence incomplete by having 3 dots? was it better to summarize these sentences instead of leaving
 * incomplete sentences with dots?"). Every dek is already that summary, one sentence (all 693 published; the median
 * 100 characters for news, 117-126 for the hub pieces, the longest 205), and the cards had cut it to a room of 70 to
 * 200 characters, so most readings and a quarter of the news cards ended mid-sentence. `excerpt()` stays for what no
 * reader sees as a sentence (a page's description for search engines).
 */
export function dek(subtitle?: string, lede?: string): string {
  const own = stripMarkdown(subtitle ?? "");
  if (own) return own;
  const text = stripMarkdown(lede ?? "");
  // The first sentence: a full stop, a question or an exclamation mark before a space or the end, so a decimal point
  // («5.4%») never ends it.
  return (text.match(/^.*?[.؟!](?=\s|$)/u)?.[0] ?? text).trim();
}

export function excerpt(text: string, max = 180): string {
  const clean = stripMarkdown(text);
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  // A whole clause when one ends in the second half of the room: «… طريقاً نحو البحر الأحمر…», not «… فيما يربط
  // الكعبي توسعة…»; otherwise a whole word, never a dangling «في» or «و» before the ellipsis (2026-09-24).
  const clause = Math.max(cut.lastIndexOf("،"), cut.lastIndexOf("؛"), cut.lastIndexOf(". "), cut.lastIndexOf(": "));
  const at = cut.lastIndexOf(" ");
  let kept = clause >= max * 0.55 ? cut.slice(0, clause) : cut.slice(0, at > 60 ? at : max);
  // Never stop inside «…» with its closing mark cut off: step back to before the open one.
  if ((kept.match(/«/g) ?? []).length > (kept.match(/»/g) ?? []).length && kept.lastIndexOf("«") > 40) kept = kept.slice(0, kept.lastIndexOf("«"));
  // Never stop on a figure whose unit was cut off: «… على ضخ 29.7…» left the reader a number with no «مليار جنيه»
  // (2026-10-19). A percentage or a year is whole on its own and stays.
  kept = kept.replace(/[\s،؛,.:«(-]+$/u, "");
  const lastWord = kept.slice(kept.lastIndexOf(" ") + 1);
  if (/\d/.test(lastWord) && !/%$/.test(lastWord) && !/^(19|20)\d{2}$/.test(lastWord) && kept.lastIndexOf(" ") > 40) kept = kept.slice(0, kept.lastIndexOf(" "));
  const tidy = kept
    .replace(/[\s،؛,.:«(-]+$/u, "")
    .replace(/\s+(?:و|ف|في|من|على|إلى|عن|أن|إن|مع|بعد|قبل|التي|الذي|بين|حتى|أو|ثم|لكن|بل|كلما|عندما|حين|حيث|لأن|إذ|إذا|بينما|فيما|مما|كما|بعدما)$/u, "");
  return `${tidy}…`;
}
