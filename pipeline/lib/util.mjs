import { createHash } from "node:crypto";
import { lookup } from "node:dns/promises";
import { mkdir, rename, writeFile } from "node:fs/promises";
import { isIP } from "node:net";
import path from "node:path";

/**
 * A state file written whole or not at all: the text goes to a temporary file that then replaces the old one, so a
 * crash or a cancelled job can never leave half a file for the next run to read (2026-09-26: a stress test showed a
 * truncated lessons.json read as empty and overwritten, losing every lesson).
 */
/**
 * The newsroom's record of decisions (state/seen.json) from its file's text. Text that is not that record throws: the
 * caller stops rather than start an empty record over it (run.mjs loadState()).
 */
export function readState(text) {
  let state;
  try {
    state = JSON.parse(text);
  } catch (error) {
    throw new Error(`pipeline/state/seen.json cannot be read (${error.message}); the run stops so the record of earlier decisions is not replaced. Put the file back from git (git checkout pages/main -- pipeline/state/seen.json).`);
  }
  if (!state || typeof state.items !== "object" || state.items === null || Array.isArray(state.items)) {
    throw new Error("pipeline/state/seen.json holds no record of items; the run stops so the record of earlier decisions is not replaced. Put the file back from git (git checkout pages/main -- pipeline/state/seen.json).");
  }
  return state;
}

export async function writeJsonAtomic(file, data) {
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmp, `${JSON.stringify(data, null, 2)}\n`);
  await rename(tmp, file);
}

/**
 * The newsroom's reader, named plainly: no "bot", no address (the owner, 2026-11-21: "do not declare yourself as bot or
 * give contact address (whether for photo finding or article finding)"). It never poses as a browser, and robots files
 * are obeyed as before (extract.mjs reads a group naming "khazendar", else "*").
 *
 * Measured that day over 43 sites that had refused the newsroom and its 151 live feeds and report pages, from home: the
 * plain name opened India's prime minister's gallery and PIB, the BLS, Mubasher and WAM, which refuse a reader that says
 * it is a bot or gives an address; the old declared name was the only one Hespress, Arabian Business, AGBI, Asharq
 * Business and the IMF's report pages answer. So a site that refuses the plain name (REFUSED) is asked once more under the
 * declared one (DECLARED_AGENT), and asked that way for the rest of the run. Most walls (Al Arabiya, Argaam, OPEC, the
 * OECD, Ukraine's presidency) refuse both: they want a browser, which the reader never pretends to be.
 */
export const USER_AGENT = "KhazendarNewsroom/1.0";
export const DECLARED_AGENT = "Mozilla/5.0 (compatible; KhazendarBot/1.0; +https://candideb99.github.io/about; editorial research)";
const REFUSED = new Set([401, 403, 405, 406]);
/**
 * Wikimedia (Commons, Wikipedia, Wikisource) publishes a rule that every automated reader names itself with a way to reach
 * it, and blocks those that do not (its User-Agent policy); it has never refused the declared name. Its requests keep it.
 */
const WIKIMEDIA = /(?:^|\.)(?:wikimedia|wikipedia|wikisource|wikidata|wiktionary|mediawiki)\.org$/i;
/** Hosts that refused the plain name and opened to the declared one this run. */
const DECLARED_HOSTS = new Set();
const hostOf = (url) => {
  try {
    return new URL(String(url)).hostname.toLowerCase();
  } catch {
    return "";
  }
};
const agentKey = (headers) => (headers && typeof headers === "object" && !(headers instanceof Headers) ? Object.keys(headers).find((k) => k.toLowerCase() === "user-agent") : undefined);
/** The headers a request goes out with: the plain name, the declared one where it must be (Wikimedia, a host that asked). */
export function agentHeaders(url, headers) {
  const key = agentKey(headers);
  if (!key || headers[key] !== USER_AGENT) return headers;
  const host = hostOf(url);
  return WIKIMEDIA.test(host) || DECLARED_HOSTS.has(host) ? { ...headers, [key]: DECLARED_AGENT } : headers;
}
/** For the self-tests: forget which hosts asked for the declared name. */
export function resetDeclaredHosts() {
  DECLARED_HOSTS.clear();
}
/** A host that answered the plain name with something other than what was asked (a web page for a feed, feeds.mjs) is
 *  asked under the declared name from now on in this run. */
export function askDeclared(url) {
  const host = hostOf(url);
  if (host) DECLARED_HOSTS.add(host);
}
/** Whether a host is asked under the declared name already (Wikimedia, or one that asked this run). */
export function declaredFor(url) {
  const host = hostOf(url);
  return WIKIMEDIA.test(host) || DECLARED_HOSTS.has(host);
}

export function sha1(input) {
  return createHash("sha1").update(String(input)).digest("hex");
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchWithTimeout(url, options = {}, timeoutMs = 20000) {
  // The deadline stays armed while the caller reads the body, not only until the headers arrive.
  const go = (headers) => {
    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
    return fetch(url, { ...options, headers, signal });
  };
  const headers = agentHeaders(url, options.headers);
  const response = await go(headers);
  // A site that refuses the plain name is asked once more under the declared one (USER_AGENT); a request with a body is
  // never sent twice.
  const key = agentKey(headers);
  if (!REFUSED.has(response.status) || !key || headers[key] !== USER_AGENT || options.body != null) return response;
  const again = await go({ ...headers, [key]: DECLARED_AGENT });
  if (REFUSED.has(again.status)) {
    await again.body?.cancel().catch(() => {});
    return response;
  }
  await response.body?.cancel().catch(() => {});
  DECLARED_HOSTS.add(hostOf(url));
  return again;
}

/**
 * An address no story's link may lead to: this machine, a private or carrier network, link-local (a cloud's metadata
 * service at 169.254.169.254), multicast, documentation and reserved ranges, in IPv4 and IPv6, IPv4 written inside IPv6.
 */
export function privateAddress(ip) {
  const version = isIP(ip);
  if (version === 4) {
    const [a, b, c] = ip.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
      (a === 192 && b === 0 && (c === 0 || c === 2)) || (a === 198 && (b === 18 || b === 19)) || (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113);
  }
  if (version !== 6) return true;
  const s = ip.toLowerCase();
  const dotted = s.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (dotted) return privateAddress(dotted[1]);
  const hex = s.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (hex) return privateAddress([parseInt(hex[1], 16) >> 8, parseInt(hex[1], 16) & 255, parseInt(hex[2], 16) >> 8, parseInt(hex[2], 16) & 255].join("."));
  return s === "::" || s === "::1" || /^f[cd]/.test(s) || /^fe[89ab]/.test(s) || /^ff/.test(s) || s.startsWith("64:ff9b:") || s.startsWith("2001:db8:");
}

/** Throws unless `url` is a web address whose host resolves to public addresses only. */
async function publicTarget(url) {
  const target = new URL(url);
  // A data: address carries its content in itself and reaches no machine.
  if (target.protocol === "data:") return;
  if (target.protocol !== "http:" && target.protocol !== "https:") throw new Error(`not a web address: ${target.protocol}`);
  const host = target.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(host) ? [host] : (await lookup(host, { all: true })).map((a) => a.address);
  if (!addresses.length || addresses.some(privateAddress)) throw new Error(`private address refused: ${target.hostname}`);
}

/**
 * fetchWithTimeout() for an address that came from content: a feed's link, a page's redirect, a photograph found on a
 * page. The host and every redirect's host must resolve to public addresses; a link or a redirect to this machine or a
 * private network had been read as a source, and its text could reach a story and the evidence the repository keeps
 * (a review of 2026-11-01, reproduced with a feed pointing at a page served on this machine). Redirects are followed
 * here, one checked hop at a time, at most five; with `redirect: "manual"` the caller follows them through this
 * function again. The check reads the name before the fetch resolves it once more (a name that changes its answer in
 * between is not caught), and the model providers' and the libraries' fixed addresses keep fetchWithTimeout().
 */
export async function fetchPublic(url, options = {}, timeoutMs = 20000) {
  const follow = (options.redirect ?? "follow") === "follow";
  let current = String(url);
  for (let hop = 0; ; hop++) {
    await publicTarget(current);
    const response = await fetchWithTimeout(current, { ...options, redirect: "manual" }, timeoutMs);
    const location = [301, 302, 303, 307, 308].includes(response.status) ? response.headers.get("location") : null;
    if (!follow || !location) return response;
    await response.body?.cancel().catch(() => {});
    if (hop >= 5) throw new Error("too many redirects");
    current = new URL(location, current).href;
  }
}

/**
 * A response's body, read only up to `maxBytes`: a server that sends more (a small compressed answer that expands to
 * gigabytes) is cut off while the bytes arrive, never held whole first. The feed reader took the whole decompressed
 * text and then checked its length: a 7.8 KB answer grew to 8 MB before it was refused (a review of 2026-11-01).
 * Returns { bytes, cut }: the first `maxBytes` bytes, and whether there was more.
 */
export async function readCapped(response, maxBytes) {
  const reader = response.body?.getReader();
  if (!reader) return { bytes: Buffer.alloc(0), cut: false };
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return { bytes: Buffer.concat(chunks), cut: false };
    if (size + value.byteLength > maxBytes) {
      chunks.push(value.subarray(0, maxBytes - size));
      await reader.cancel().catch(() => {});
      return { bytes: Buffer.concat(chunks), cut: true };
    }
    chunks.push(value);
    size += value.byteLength;
  }
}

/**
 * A page's or a feed's bytes as text: UTF-8, unless they are not UTF-8 and the answer declares another charset (its
 * Content-Type, an XML declaration or a meta tag), which is then used. Everything was read as UTF-8 until 2026-11-21,
 * when a scan of every source found the WTO's news pages in ISO-8859-1 reading with U+FFFD in place of their curly
 * quotes, accents and euro signs; the declaration alone is not trusted, since Katadata's server declares ISO-8859-1
 * for a feed that is UTF-8 (and says so in its own XML declaration). "iso-8859-1" decodes as windows-1252, as browsers do.
 */
export function decodeText(bytes, contentType = "") {
  const utf8 = new TextDecoder("utf-8").decode(bytes);
  if (!utf8.includes("�")) return utf8;
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 4096));
  const declared = String(contentType).match(/charset=["']?([\w-]+)/i)?.[1]
    ?? head.match(/<\?xml[^>]*encoding=["']([\w-]+)/i)?.[1]
    ?? head.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1];
  if (!declared || /^utf-?8$/i.test(declared)) return utf8;
  try {
    return new TextDecoder(declared.toLowerCase()).decode(bytes);
  } catch {
    return utf8;
  }
}

const TRACKING_PARAMS = /^(utm_|at_|fbclid|gclid|mc_|ref$|source$|traffic_source$|cmpid|ocid|ns_|_ga)/i;

export function canonicalUrl(raw) {
  try {
    const url = new URL(String(raw).trim());
    url.hash = "";
    url.pathname = url.pathname.replace(/\/{2,}/g, "/");
    for (const key of [...url.searchParams.keys()]) {
      if (TRACKING_PARAMS.test(key)) url.searchParams.delete(key);
    }
    if (url.searchParams.toString() === "") url.search = "";
    return url.toString();
  } catch {
    return String(raw).trim();
  }
}

/**
 * What a run report keeps of its log (GitHub keeps the whole of it for ninety days). The last 150 lines until 2026-12-22:
 * a news round's picture searches come last and fill them, so of the rounds of 17-20 December none kept the editor's
 * choices or a story's checks, and why a story was lost could not be read. Now the last 220 lines of the work and the
 * last 80 of the picture desk's, in their order; the feeds' counts and a busy library's retries are left out. A feed that
 * could not be read stays (2026-12-23): six sites had refused every round since 18 December (HTTP 403 and 405 to GitHub's
 * machines, all six from the same hour), and no report said so.
 */
export function keptLog(lines, { work = 220, pictures = 80 } = {}) {
  const shown = lines.map((l, i) => [i, l, /\] (?:image: |commons |openverse |pexels |unsplash )|role=vision|effort=xhigh/i.test(l)]).filter(([, l]) => !/\] feed \S+: (?:\d+ |a web page under)|; asked again$/.test(l));
  const last = (picture, n) => shown.filter(([, , p]) => p === picture).slice(-n);
  return [...last(false, work), ...last(true, pictures)].sort((a, b) => a[0] - b[0]).map(([, l]) => l);
}

export function fingerprint(url) {
  return sha1(canonicalUrl(url).toLowerCase()).slice(0, 16);
}

export function stripHtml(html) {
  return String(html ?? "")
    .replace(/<!\[CDATA\[|\]\]>/g, "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/[ \t ]+/g, " ")
    .replace(/\n\s*\n\s*\n+/g, "\n\n")
    .trim();
}

const ARABIC_INDIC = "٠١٢٣٤٥٦٧٨٩";
const EXTENDED_INDIC = "۰۱۲۳۴۵۶۷۸۹";

export function normalizeDigits(text) {
  return String(text ?? "").replace(/[٠-٩۰-۹]/g, (d) => {
    const index = ARABIC_INDIC.indexOf(d) >= 0 ? ARABIC_INDIC.indexOf(d) : EXTENDED_INDIC.indexOf(d);
    return String(index);
  });
}

export function arabicRatio(text) {
  const clean = String(text ?? "").replace(/[\s\d\p{P}\p{S}]/gu, "");
  if (!clean.length) return 0;
  const arabic = clean.match(/[؀-ۿݐ-ݿ]/g)?.length ?? 0;
  return arabic / clean.length;
}

/** Lowercase Latin words that are probably untranslated prose (not acronyms or names). */
export function suspiciousLatinWords(text) {
  const words = String(text ?? "").match(/\b[a-z]{3,}\b/g) ?? [];
  const allow = new Set(["www", "com", "org", "net"]);
  return [...new Set(words.filter((w) => !allow.has(w)))];
}

/**
 * Extracts numeric tokens (normalized) for grounding checks.
 * "1,700" -> "1700"; "1.7" -> "1.7"; "22.9%" -> "22.9"; "4,000" -> "4000".
 */
export function extractNumbers(text) {
  const normalized = normalizeDigits(text).replace(/٫/g, ".").replace(/٬/g, ",");
  const matches = normalized.match(/\d[\d,]*(?:\.\d+)?/g) ?? [];
  const out = new Set();
  for (const raw of matches) {
    const token = raw.replace(/,/g, "");
    if (!token) continue;
    out.add(token);
    if (token.includes(".")) out.add(token.replace(/\.?0+$/, ""));
  }
  return out;
}

/**
 * Figures a revision took out of a story that a later pass puts back: in `before`, gone from `revised`, back in `after`.
 * Counted are percentages, decimals and whole numbers of 10 or more that are not years; a bare small number recurs for
 * too many reasons. The mend after the second review had put back a gold story's October loss of 3.8%, cut for a later
 * price, and Exxon's and Chevron's share moves of 2% and 1%, corrected to 1.6% and 1.5% (2026-10-30, the audit of 31
 * October).
 */
export function restoredFigures(before, revised, after, asked = "") {
  const text = (d) => [d?.title, d?.subtitle, d?.lede, d?.body, d?.whyItMatters, ...(d?.keyFacts ?? d?.key_facts ?? []).map((f) => `${f?.label ?? ""} ${f?.value ?? ""}`)].join(" ");
  const figures = (d) => {
    const out = new Set();
    for (const m of normalizeDigits(text(d)).replace(/٫/g, ".").replace(/٬/g, ",").matchAll(/(\d[\d,]*(?:\.\d+)?)(\s?[%٪])?/g)) {
      const n = m[1].replace(/,/g, "");
      const v = Number(n);
      if (m[2]) out.add(`${n}%`);
      else if (n.includes(".") || (v >= 10 && !(Number.isInteger(v) && v >= 1900 && v <= 2100))) out.add(n);
    }
    return out;
  };
  const had = figures(before);
  const kept = figures(revised);
  // A figure the later findings themselves name (`asked`: «ينقص التقرير: …») was asked back, not undone.
  const wanted = figures({ body: asked });
  return [...figures(after)].filter((n) => had.has(n) && !kept.has(n) && !wanted.has(n));
}

/**
 * A source's figures, as extractNumbers reads them and as its own language writes them (2026-10-25, when the Turkish
 * and Persian press joined): a decimal comma («4,2 milyar» is 4.2), thousands set off by dots («4.500 kişi» is 4500),
 * Turkish thousands in words («4 bin 500» is 4500) and, in Persian, a decimal slash («۳/۵ درصد» is 3.5). Read only on
 * the source side: the Audi story of that day failed its notes and its writer three times each, because «4,2» counted
 * as 42 and «4 bin 500» as 4 and 500, so the story's 4.2 and 4500 stood in no source.
 */
export function sourceNumbers(text) {
  const out = extractNumbers(text);
  const normalized = normalizeDigits(text).replace(/٫/g, ".").replace(/٬/g, ",");
  const add = (value) => {
    if (!Number.isFinite(value)) return;
    const token = String(Number(value.toFixed(6)));
    out.add(token);
  };
  for (const m of normalized.matchAll(/(?<![\d.,])(\d{1,3}(?:\.\d{3})+),(\d+)(?![\d.,])/g)) add(Number(`${m[1].replace(/\./g, "")}.${m[2]}`));
  for (const m of normalized.matchAll(/(?<![\d.,])(\d+),(\d{1,2})(?![\d.,])/g)) add(Number(`${m[1]}.${m[2]}`));
  for (const m of normalized.matchAll(/(?<![\d.,])(\d{1,3}(?:\.\d{3})+)(?![\d.,])/g)) add(Number(m[1].replace(/\./g, "")));
  for (const m of normalized.matchAll(/(?<![\d.,])(\d{1,3})\s+bin\s+(\d{1,3})(?![\d.,])/gi)) add(Number(m[1]) * 1000 + Number(m[2]));
  const persian = /[پچژگکی]/.test(normalized);
  if (persian) for (const m of normalized.matchAll(/(?<![\d/])(\d+)\/(\d{1,2})(?![\d/])/g)) add(Number(`${m[1]}.${m[2]}`));
  // A count in words of scale («4 bin», «1,2 milyar», «۲ هزار»), so a story's 4000 or 1200 million stands in it.
  // Spanish and Portuguese since 2026-11-19, when Bloomberg Línea and El Financiero joined Brazil's central bank:
  // «3.500 millones», «1,2 bilhão», «450 mil millones»; a Spanish «billón» is a million millions (long scale). The
  // same day Indonesian («Rp2,82 triliun», «3,5 juta», «miliar», «ribu») and French («832,9 milliards»); Russian on
  // 2026-11-20, when Kommersant and Vedomosti joined («2,5 млрд», «1,2 трлн руб.», «300 тыс.», «4 миллиарда»).
  const SCALE = {
    bin: 1e3, milyon: 1e6, milyar: 1e9, trilyon: 1e12, "هزار": 1e3, "میلیون": 1e6, "میلیارد": 1e9,
    "mil millones": 1e9, millones: 1e6, "millón": 1e6, billones: 1e12, "billón": 1e12,
    "milhões": 1e6, "milhão": 1e6, "bilhões": 1e9, "bilhão": 1e9, "trilhões": 1e12, "trilhão": 1e12, mil: 1e3,
    ribu: 1e3, juta: 1e6, miliar: 1e9, triliun: 1e12, milliards: 1e9, milliard: 1e9, millions: 1e6, million: 1e6, mille: 1e3,
    "тыс": 1e3, "тысяч": 1e3, "тысячи": 1e3, "тысяча": 1e3, "млн": 1e6, "миллионов": 1e6, "миллиона": 1e6, "миллион": 1e6,
    "млрд": 1e9, "миллиардов": 1e9, "миллиарда": 1e9, "миллиард": 1e9, "трлн": 1e12, "триллионов": 1e12, "триллиона": 1e12, "триллион": 1e12,
    // 2026-11-21, when the Italian, Ukrainian, Serbian, Croatian, Polish, Romanian and Greek press joined: «2,4 milioni»,
    // «1,3 miliarde de euro», «510 miliarde de lei», «5 mld zł», «2 milijarde eura», «4 мільярди», «1,2 δισ. ευρώ».
    miliardi: 1e9, miliardo: 1e9, milioni: 1e6, milione: 1e6, mila: 1e3, mld: 1e9, mln: 1e6, mlrd: 1e9,
    "miliardów": 1e9, miliardy: 1e9, miliard: 1e9, "milionów": 1e6, miliony: 1e6, milion: 1e6, tys: 1e3, bln: 1e12,
    miliarde: 1e9, milioane: 1e6, mii: 1e3,
    // English and Arabic scale words (2026-11-22), so «455,758 thousand» and «455 ألف» carry their whole value: the
    // check of a story's scale word below reads a count against it.
    thousand: 1e3, billion: 1e9, billions: 1e9, trillion: 1e12, k: 1e3, mn: 1e6, bn: 1e9, tn: 1e12, m: 1e6, "ألف": 1e3, "آلاف": 1e3, "مليون": 1e6, "ملايين": 1e6, "مليار": 1e9, "مليارات": 1e9, "تريليون": 1e12,
    milijardi: 1e9, milijarde: 1e9, milijarda: 1e9, milijuna: 1e6, miliona: 1e6, "tisuća": 1e3, "tisuće": 1e3, hiljada: 1e3, hiljade: 1e3,
    "мільярдів": 1e9, "мільярди": 1e9, "мільярда": 1e9, "мільярд": 1e9, "мільйонів": 1e6, "мільйони": 1e6, "мільйона": 1e6, "мільйон": 1e6,
    "тис": 1e3, "тисяч": 1e3, "тисячі": 1e3,
    "δισ": 1e9, "δισεκατομμύρια": 1e9, "δισεκατομμύριο": 1e9, "εκατ": 1e6, "εκατομμύρια": 1e6, "εκατομμύριο": 1e6, "χιλ": 1e3, "χιλιάδες": 1e3, "τρισ": 1e12,
  };
  const SCALE_WORDS = "bin|milyon|milyar|trilyon|هزار|میلیون|میلیارد|mil millones|millones|millón|billones|billón|milhões|milhão|bilhões|bilhão|trilhões|trilhão|milliards|milliard|millions|million|mille|mil|ribu|juta|miliar|triliun|тысячи|тысяча|тысяч|тыс|миллионов|миллиона|миллион|млн|миллиардов|миллиарда|миллиард|млрд|триллионов|триллиона|триллион|трлн"
    + "|miliardi|miliardo|milioni|milione|mila|mld|mln|mlrd|miliardów|miliardy|miliarde|miliard|milionów|miliony|milioane|miliona|milion|tys|bln|mii"
    + "|milijardi|milijarde|milijarda|milijuna|tisuća|tisuće|hiljada|hiljade"
    + "|мільярдів|мільярди|мільярда|мільярд|мільйонів|мільйони|мільйона|мільйон|тисячі|тисяч|тис"
    + "|δισεκατομμύρια|δισεκατομμύριο|δισ|εκατομμύρια|εκατομμύριο|εκατ|χιλιάδες|χιλ|τρισ"
    + "|thousand|billions|billion|trillion|ألف|آلاف|مليون|ملايين|مليارات|مليار|تريليون|mn|bn|tn|k|m";
  // French groups thousands with a space, often a narrow or non-breaking one («219 620 milliards de FCFA», «1 234,5»).
  for (const m of normalized.matchAll(new RegExp(`(?<![\\d.,])(\\d{1,3}(?:[ \\u00A0\\u202F]\\d{3})+)(?:,(\\d+))?(?![\\d])(?:\\s*(${SCALE_WORDS})(?![\\p{L}]))?`, "giu"))) {
    const value = Number(`${m[1].replace(/[   ]/g, "")}${m[2] ? `.${m[2]}` : ""}`);
    add(value);
    if (m[3]) add(value * SCALE[m[3].toLowerCase()]);
  }
  for (const m of normalized.matchAll(new RegExp(`(?<![\\d.,/])(\\d+(?:[.,/]\\d+)?)\\s*(${SCALE_WORDS})(?![\\p{L}])`, "giu"))) {
    const [whole, fraction] = m[1].split(/[.,/]/);
    const decimal = fraction != null && (fraction.length <= 2 || m[1].includes("/") || (m[1].includes(",") && fraction.length !== 3));
    const value = decimal ? Number(`${whole}.${fraction}`) : Number(m[1].replace(/[.,/]/g, ""));
    add(value * SCALE[m[2].toLowerCase()]);
  }
  return out;
}

/** A figure followed by one of these is a figure, never a day, an ordinal or a year: "12%", "25 نقطة أساس", "2,000 دولار". */
const UNIT_AFTER = /(\d[\d,]*(?:\.\d+)?)\s*(?:%|٪|في المئة|في المائة|بالمئة|بالمائة|نقطة|نقاط|مليار|مليون|ألف|آلاف|دولار|ريال|جنيه|يورو|درهم|دينار)/g;

/** The numeric tokens of `text` that carry a unit, normalized as extractNumbers normalizes them. */
function unitBoundNumbers(text) {
  const normalized = normalizeDigits(text).replace(/٫/g, ".").replace(/٬/g, ",");
  const out = new Set();
  for (const m of normalized.matchAll(UNIT_AFTER)) {
    const token = m[1].replace(/,/g, "");
    out.add(token);
    if (token.includes(".")) out.add(token.replace(/\.?0+$/, ""));
  }
  // The plurals too: with «مليون» alone in the list above, «5 ملايين دولار» had read as a day of the month (2026-12-23).
  for (const f of writtenFigures(text)) if (f.kind || f.scale !== 1) out.add(String(f.value));
  return out;
}

/** The small counts in letters, as patterns, by their number; a third of something is no count of three. */
export const ARABIC_COUNTS = [null, null, null, "ثلاثة?|ثالثة?", "أربعة?|رابعة?", "خمسة?|خامسة?", "ستة?|سادسة?", "سبعة?|سابعة?", "ثمان(?:ية?)?|ثامنة?", "تسعة?|تاسعة?", "عشرة?|عاشرة?", "(?:أحد|إحدى|حادي|حادية)\\s+عشرة?", "(?:اثنا|اثني|اثنتا|اثنتي|ثاني|ثانية)\\s+عشرة?"];
const ORDINAL = "(?<!(?<!\\p{L})(?:an?|one|two|three|four)[\\s-])";
export const ENGLISH_COUNTS = [null, null, null, `three|${ORDINAL}third`, `four|${ORDINAL}fourth`, `five|${ORDINAL}fifth`, "six(?:th)?", "seven(?:th)?", "eighth?", "nine|ninth", "ten(?:th)?", "eleven(?:th)?", "twelve|twelfth"];
/** What a scale is called in a source, English and Arabic, so that a count in letters stands only for the same thing. */
const SCALE_SAID = { 1e3: ["thousand", "آلاف|ألفا?"], 1e6: ["millions?", "ملايين|مليونا?"], 1e9: ["billions?", "مليارات|مليارا?"], 1e12: ["trillions?", "تريليونات|تريليونا?"] };
/** The same in the other languages the feeds come in, each count with its own language's scales, after no longer number («yirmi beş milyon», «cinco mil millones»). */
const ABROAD = [
  { after: "(?:yirmi|otuz|kırk|elli|altmış|yetmiş|seksen|doksan|yüz|on)\\s+", counts: ["bir", "iki", "üç", "dört", "beş", "altı", "yedi", "sekiz", "dokuz", "on", "on bir", "on iki"], scales: { 1e3: "bin", 1e6: "milyon", 1e9: "milyar", 1e12: "trilyon" } },
  { after: "(?:\\p{L}+[aei]nta y|\\p{L}*ciento)\\s+", counts: ["un", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce"], scales: { 1e3: "mil(?!\\s+mill)", 1e6: "millón|millones", 1e9: "mil millones", 1e12: "billón|billones" } },
  { after: "(?:(?:vinte|\\p{L}+[aei]nta) e|cento e)\\s+", counts: ["um", "dois|duas", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze"], scales: { 1e3: "mil(?!\\s+mil)", 1e6: "milhão|milhões", 1e9: "bilhão|bilhões|mil milhões", 1e12: "trilhão|trilhões" } },
  { after: "(?:vingt|trente|quarante|cinquante|soixante|cent)[\\s-]+", counts: ["un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze"], scales: { 1e3: "mille", 1e6: "millions?", 1e9: "milliards?", 1e12: "billions?" } },
  { after: "cento\\s+", counts: ["un", "due", "tre", "quattro", "cinque", "sei", "sette", "otto", "nove", "dieci", "undici", "dodici"], scales: { 1e3: "mila", 1e6: "milione|milioni", 1e9: "miliardo|miliardi", 1e12: "bilione|bilioni" } },
  { after: "hundert\\s+", counts: ["eine?", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "elf", "zwölf"], scales: { 1e3: "tausend", 1e6: "million(?:en)?", 1e9: "milliarden?", 1e12: "billion(?:en)?" } },
  { after: "(?:\\p{L}+(?:дцать|десят)|сорок|девяносто|сто)\\s+", counts: ["один", "два", "три", "четыре", "пять", "шесть", "семь", "восемь", "девять", "десять"], scales: { 1e3: "тысяч\\p{L}*", 1e6: "миллион\\p{L}*", 1e9: "миллиард\\p{L}*", 1e12: "триллион\\p{L}*" } },
];
const RATE_SAID = { "%": ["per\\s?cent", "(?:في|ب)\\s?الم(?:ئة|ائة)"], points: ["percentage[\\s-]points?", "(?:نقاط|نقطة)\\s+(?:ال)?مئوية"], basis: ["basis[\\s-]points?", "(?:نقاط|نقطة)\\s+(?:ال)?أساس"], point: ["points?", "(?:نقاط|نقطة)(?!\\s+(?:ال)?(?:مئوية|أساس))"] };
const MONEY_ABROAD = { "ريال": "riyals?|rials?", "دولار": "dollars?", "جنيه": "pounds?", "درهم": "dirhams?", "دينار": "dinars?", "يورو": "euros?", "سنت": "cents?", "ليرة": "liras?|pounds?", "ين": "yen", "يوان": "yuan|renminbi", "روبية": "rupees?|rupiah", "شيكل": "shekels?", "قرش": "piast(?:er|re)s?", "روبل": "rou?bles?", "فرنك": "francs?" };
/** A move of a quarter, half, three quarters or the whole of a point, as the sources say it in letters. */
const POINT_SAID = "[\\s-](?:of\\s+)?(?:an?\\s+|one\\s+)?(?:(?:percentage[\\s-])?point|per\\s?cent)";
const POINT_WORDS = [[0.25, new RegExp(`ربع نقطة|(?<!three[\\s-])quarter${POINT_SAID}`, "i")], [0.5, new RegExp(`نصف نقطة|(?<!and[\\s-]a[\\s-])half${POINT_SAID}`, "i")], [0.75, new RegExp(`ثلاثة أرباع (?:ال)?نقطة|three[\\s-]quarters?${POINT_SAID}`, "i")], [1, /نقطة مئوية (?:واحدة|كاملة)|(?<![\p{L}\d.])(?:(?:a|one)\s+)?(?:full|one)[\s-](?:percentage[\s-])?point/iu]];
/**
 * Whether a source prints a move of so many percentage points under another of its names: «25 نقطة أساس», «ربع نقطة مئوية»,
 * "0.25 percentage points" and "a quarter-point cut" are one move.
 */
export const movePrinted = (points, sources) => {
  const near = (x) => Math.abs(x - points) < 1e-6;
  return sources.some((source) => {
    const told = rangeUnits(source);
    return POINT_WORDS.some(([v, re]) => near(v) && re.test(told))
      || [...told.matchAll(/(?<![\d.,])(\d+(?:\.\d+)?)(?:\s*(?:نقطة|نقاط)\s+(?:ال)?أساس|[\s-]?(?:basis[\s-]points?|bps?)(?![\p{L}]))/giu)].some((m) => near(Number(m[1]) / 100))
      || [...told.matchAll(/(?<![\d.,])(\d+(?:\.\d+)?)(?:\s*(?:نقطة|نقاط)\s+(?:ال)?مئوية|[\s-]?(?:of\s+a\s+)?percentage[\s-]points?|\s?%|\s+per\s?cent(?![\p{L}])|\s+(?:في|ب)\s?الم(?:ئة|ائة))/giu)].some((m) => near(Number(m[1])));
  });
};
/**
 * Whether a source says a small count in letters, of the same unit: «6 ملايين» stands on "six million" and «ستة ملايين»,
 * «5 مليارات» on «بين خمسة وستة مليارات», «2 مليار» on «ملياري»; never on "six weeks", "twenty-six million", «ستة وعشرين
 * مليوناً» or "six billionaires", and «1%» not on "a percentage" (a review of the first version, the same day). A number of cents
 * stands on its part of the dollar too («25 سنتاً» on "$0.25"), and points on their other names.
 */
function saidOtherwise(f, sources) {
  if (/^(?:سنت|قرش)$/.test(f.kind) && f.scale === 1) {
    const part = String(f.value / 100).replace(/^0/, "0?").replace(".", "\\.");
    const printed = new RegExp(`[$€£]\\s?${part}0?(?!\\d)|(?<![\\d.,])${part}0?\\s+(?:${MONEY_WORD}|(?:US\\s+)?(?:${Object.values(MONEY_ABROAD).join("|")})(?!\\p{L}))`, "iu");
    if (sources.some((s) => printed.test(rangeUnits(s)))) return true;
  }
  if (/^(?:points|basis)$/.test(f.kind) && f.scale === 1 && movePrinted(f.kind === "basis" ? f.value / 100 : f.value, sources)) return true;
  if (!Number.isInteger(f.value) || f.value < 1 || f.value > 12) return false;
  const scaled = f.scale !== 1;
  const [abroad, arabic] = scaled ? SCALE_SAID[f.scale] ?? [] : RATE_SAID[f.kind] ?? [MONEY_ABROAD[f.kind], `(?:${Object.keys(MONEY).filter((k) => MONEY[k] === f.kind).join("|")})(?:ات|اً|ا)?`];
  if (!abroad) return false;
  const [en, ar] = [f.value === 1 ? (scaled ? "(?<!(?:half|of)[\\s-]+)an?|(?<!half[\\s-]+)one" : "one") : f.value === 2 ? "two" : ENGLISH_COUNTS[f.value], ARABIC_COUNTS[f.value]];
  const stem = f.value === 2 && (scaled ? ARABIC_SCALE_STEM[f.scale] : f.kind);
  const forms = [
    `(?<!(?:hundred(?:\\s+and)?|(?:twen|thir|for|fif|six|seven|eigh|nine)ty)[\\s-])(?:${en})(?:\\s+(?:to|or|and)\\s+(?:${ENGLISH_COUNTS.slice(3).join("|")}))?[\\s-]+(?:${abroad})`,
    ar && `(?<!(?:مئة|مائة|مئتان|مئتين|ألف${f.value === 10 ? `|${UNITS_IN_LETTERS}` : ""})\\s+)[وفبلك]{0,2}(?:ال)?(?:${ar})(?:\\s+(?:و|إلى\\s+|أو\\s+)(?:${ARABIC_COUNTS.slice(3, 11).join("|")}))?\\s+(?:${arabic})`,
    ...(scaled ? ABROAD.filter((l) => l.counts[f.value - 1] && l.scales[f.scale]).map((l) => `(?<!(?<!\\p{L})${l.after})(?:${l.counts[f.value - 1]})\\s+(?:${l.scales[f.scale]})`) : []),
    // «ملياري دولار» are two; «45 ملياراً» and «ثلاثين مليونا» are not.
    stem && `(?<![\\d%]\\s*|(?:ون|ين|عشرة?)\\s+)[وفبلك]?(?:ال)?${stem.replace(/ة$/, "ت")}(?:ي|${scaled ? "ا|" : ""}ان|ين)`,
  ].filter(Boolean);
  const said = new RegExp(`(?<!\\p{L})(?:${forms.join("|")})(?!\\p{L})`, "iu");
  return sources.some((s) => said.test(String(s ?? "").replace(/ا\u064B|\u064Bا/g, "").replace(/[\u064B-\u0652\u0640]/g, "")));
}
const UNITS_IN_LETTERS = "(?:ثلاث|أربع|خمس|ست|سبع|ثماني?|تسع)ة?|أحد|إحدى|حادي|حادية|اثنا|اثني|اثنتا|اثنتي|ثاني|ثانية";
const ARABIC_SCALE_STEM = { 1e3: "ألف", 1e6: "مليون", 1e9: "مليار", 1e12: "تريليون" };

/**
 * «من 90.61 إلى 93.63 دولار»، «ما بين 80 و120 نقطة أساس»: the first figure of a range has the unit its second is written with
 * (2026-12-23). Returns the text with that unit said twice, for whoever reads figures with their units. A year before
 * «إلى» is a date and gains nothing: «في الأشهر التسعة الأولى من 2026 إلى 188.66 مليون ريال» read as a rise from 2,026
 * million, and three false growth rates were "worked out" from it (found in review the same day). A price between two
 * others of its size («بين 2000 و2500 دولار») is still one.
 */
/** «في الأشهر التسعة الأولى من 2026 إلى 188.66 مليون ريال»: the words before «من» that make its figure a year. */
const PERIOD_BEFORE = /(?:الأول|الأولى|الثاني|الثانية|الثالث|الرابع|الأخير|الأخيرة|أشهر|الأشهر|الربع|النصف|الفترة|بداية|نهاية|مطلع|أواخر|أوائل|منتصف|يناير|فبراير|مارس|أبريل|مايو|يونيو|يوليو|أغسطس|سبتمبر|أكتوبر|نوفمبر|ديسمبر)\s+$/;
const RANGE = /((?:من|بين)\s+(?:نحو\s+)?)(\d[\d,]*(?:\.\d+)?)\s+(?=(?:إلى\s+(?:نحو\s+)?|و)(\d[\d,]*(?:\.\d+)?)\s*(%|(?:(?:ألف|آلاف|مليون|ملايين|مليار|مليارات)\s+)?(?:نقطة|نقاط|دولار|ريال|جنيه|درهم|دينار|يورو|ليرة|سنت|ين|يوان|روبية)[\u0600-\u06ff]*(?:\s+(?:أساس|مئوية))?)(?![\u0600-\u06ff]))/g;
/**
 * The same range without its «من»: «نحو 500 إلى 630 مليون دولار», «عند 80 إلى 90%», «النطاق: 70 إلى 78 دولاراً»; and one of a
 * scale alone, «ما بين 3.6 و3.7 مليار قدم» (2026-12-28). Its first figure stayed 500 of nothing, so an analysis could work
 * nothing out from it, and the copy desk's guard took «ما بين 500 و630 مليون دولار» for another fact. Its two ends rise and are
 * of one size, and the first is no year («في 2027 إلى 9.4%») and no part of a name («بنزين 80 إلى 95 جنيهاً»); the word before
 * is otherwise free, or a fix that drops «نحو» would change the figure. One that falls («من 1.4 إلى 1.25 تريليون») falls by
 * less than two thirds: «من 300 إلى 50 ألف مشترك» began at three hundred.
 */
const NAMED_BY_FIGURE = "بنزين|سوبر|ديزل|سولار|أوكتان|عيار|رقم|المادة|مجموعة|ناسداك|بي|داكس|كاك|نيكاي|توبكس|إيجيكس|إكس|رؤية|طراز|بوينغ|إيرباص|يناير|فبراير|مارس|أبريل|مايو|يونيو|يوليو|أغسطس|سبتمبر|أكتوبر|نوفمبر|ديسمبر";
const RANGE_SCALE_WORD = "(?:ألف|آلاف|مليون|ملايين|مليار|مليارات|تريليون|تريليونات)";
const RANGE_MONEY = "(?:نقطة|نقاط|دولار|ريال|جنيه|درهم|دينار|يورو|ليرة|سنت|ين|يوان|روبية)[\\u0620-\\u06ff]*(?:\\s+(?:أساس|مئوية))?";
const RANGE_BARE = new RegExp(String.raw`(?<![\d.,\p{Lu}\p{Ll}-])(?<!(?:من|بين)\s{1,3}(?:نحو\s{1,3})?)(?<!(?<![\p{L}])[وبلف]?(?:ال)?(?:${NAMED_BY_FIGURE})\s{1,3})(\d[\d,]*(?:\.\d+)?)\s+(?=إلى\s+(?:نحو\s+)?(\d[\d,]*(?:\.\d+)?)\s*(%|(?:${RANGE_SCALE_WORD}\s+)?${RANGE_MONEY}|${RANGE_SCALE_WORD})(?![\u0620-\u06ff]))`, "gu");
const RANGE_SCALE = new RegExp(String.raw`((?:من|بين)\s+(?:نحو\s+)?)(\d[\d,]*(?:\.\d+)?)\s+(?=(?:إلى\s+(?:نحو\s+)?|و)(\d[\d,]*(?:\.\d+)?)\s*(${RANGE_SCALE_WORD}(?:\s+${RANGE_MONEY})?)(?![\u0620-\u06ff]))`, "gu");
const oneSize = (first, second, rises) => {
  const [from, to] = [first, second].map((n) => Number(n.replace(/,/g, "")));
  return !/^(?:19|20)\d\d$/.test(first) && from > 0 && to <= 10 * from && (rises ? from < to : from <= 3 * to);
};
const rangeOfMoney = (text) => normalizeDigits(String(text ?? "")).replace(/٫/g, ".").replace(/٬/g, ",").replace(RANGE, (whole, lead, first, second, unit, at, text) => {
  const to = Number(second.replace(/,/g, ""));
  const year = /^(?:19|20)\d\d$/.test(first) && (/^(?:%|نقط|نقاط)/.test(unit) || PERIOD_BEFORE.test(text.slice(Math.max(0, at - 30), at)) || (first >= "2010" && first <= "2035" && /^(?:ألف|آلاف|مليون|ملايين|مليار)/.test(unit) && to < 1000));
  return year ? whole : `${lead}${first} ${unit.replace(/[،؛؟]+$/, "")} `;
});
export const rangeUnits = (text) => rangeOfMoney(text)
  .replace(RANGE_SCALE, (whole, lead, first, second, unit) => (oneSize(first, second, false) ? `${lead}${first} ${unit} ` : whole))
  .replace(RANGE_BARE, (whole, first, second, unit) => (oneSize(first, second, true) ? `${first} ${unit} ` : whole));

export const ARABIC_SCALES = { "ألف": 1e3, "ألفا": 1e3, "ألفاً": 1e3, "آلاف": 1e3, "مليون": 1e6, "مليونا": 1e6, "مليوناً": 1e6, "ملايين": 1e6, "مليار": 1e9, "مليارا": 1e9, "ملياراً": 1e9, "مليارات": 1e9, "تريليون": 1e12, "تريليونات": 1e12 };
const SCALED_COUNT = /(?<![\d.,])(\d[\d,]*(?:\.\d+)?)\s+(ألفاً|ألفا|ألف|آلاف|مليوناً|مليونا|مليون|ملايين|مليارات|ملياراً|مليارا|مليار|تريليونات|تريليون)(?![\u0600-\u06ff])(?:\s+(?:من\s+)?([\u0600-\u06ff]+))?/g;

/**
 * The counts an Arabic text writes with a scale word («456 ألف», «1.7 مليار»): each figure as written (thousands
 * separators off), its value, its scale, its decimals and the word after it («دولار», «برميل»), when there is one.
 */
export function scaledCounts(text) {
  const normalized = normalizeDigits(String(text ?? "")).replace(/٫/g, ".").replace(/٬/g, ",");
  return [...normalized.matchAll(SCALED_COUNT)].map((m) => {
    const token = m[1].replace(/,/g, "");
    return { token, value: Number(token), scale: ARABIC_SCALES[m[2]], decimals: (token.split(".")[1] ?? "").length, unit: m[3] ?? "" };
  });
}

/** The currencies the desks write, by their forms after a figure. */
export const MONEY = { "ريال": "ريال", "دولار": "دولار", "جنيه": "جنيه", "درهم": "درهم", "دراهم": "درهم", "دينار": "دينار", "دنانير": "دينار", "يورو": "يورو", "سنت": "سنت", "ليرة": "ليرة", "ليرات": "ليرة", "ين": "ين", "يوان": "يوان", "روبية": "روبية", "روبيات": "روبية", "شيكل": "شيكل", "قرش": "قرش", "قروش": "قرش", "روبل": "روبل", "فرنك": "فرنك" };
export const MONEY_WORD = `(?:ال)?(${Object.keys(MONEY).sort((x, y) => y.length - x.length).join("|")})(?:ات|اً|ًا|ا|ين|ان)?(?![\\p{L}\\p{M}])`;
/** The currency a unit names, or null. */
export const moneyOf = (unit) => MONEY[String(unit ?? "").match(new RegExp(`(?<![\\p{L}\\p{M}])${MONEY_WORD}`, "u"))?.[1]] ?? null;
const WHOSE_MONEY = "امريكي|اميركي|كندي|استرالي|نيوزيلندي|سنغافوري|تايواني|سعودي|قطري|عماني|يمني|ايراني|اماراتي|مغربي|مصري|سوداني|استرليني|كويتي|بحريني|اردني|عراقي|جزائري|تونسي|ليبي|صربي|تركي|سوري|لبناني|هندي|باكستاني|اندونيسي|سويسري|روسي";
/** Whose currency a unit says it is («دولار كندي»), "" where it does not say: «مليار دولار صادرات مصرية» are dollars. */
export const whoseMoney = (unit) => nationOf(String(unit ?? "").match(new RegExp(`(?<![\\p{L}\\p{M}])${MONEY_WORD}\\s+([\\p{L}\\p{M}]+)`, "u"))?.[2]);
const nationOf = (word) => {
  const m = String(word ?? "").replace(/[أإآ]/g, "ا").replace(/[\u064B-\u0652\u0640]/g, "").match(new RegExp(`(?<![\\p{L}])(${WHOSE_MONEY})(?:ة|ا)?(?![\\p{L}])`, "u"))?.[1] ?? "";
  return /^ام[ري]/.test(m) ? "امريكي" : m;
};

const SCALE_AFTER = new RegExp(`^\\s+(${[...new Set(Object.keys(ARABIC_SCALES))].sort((x, y) => y.length - x.length).join("|")})(?![\\p{L}\\p{M}])`, "u");
const MONEY_AFTER = new RegExp(`^\\s*(?:من\\s+)?${MONEY_WORD}`, "u");
const MONEY_SIGN = { "$": "دولار", "€": "يورو", "£": "جنيه" };
/**
 * The figures of an Arabic text as its reader takes them: the digits with their sign, their scale word and what they count
 * (a percentage, percentage points, basis points, points of an index, a currency), in the order they stand. Every guard on
 * a rewrite had compared the digits alone, so «5%» could come back as «−5%», «5 ملايين دولار» or «5 نقاط مئوية» (Codex,
 * 2026-12-23, of the language fix; the copy desk's guard and the repair before publication did the same). The forms of
 * one unit are one: «في المئة» is «%», «ملايين» is «مليون», «46%-» is «−46%», «3-5%» is three per cent to five. `way` is
 * where the words beside the figure send it: −1 a fall (or its own minus sign), 1 a rise, 0 when they do not say; `level`
 * whether it is where the move ends («إلى 5%»); `side` whether it is told as a loss (−1) or a gain (1); `of` what they say moves, since a loss that rises and a profit that falls are no contradiction.
 */
export function writtenFigures(text) {
  const clean = String(text ?? "").replace(/[\u200E\u200F\u2066-\u2069\u064C-\u0652\u0640]/g, "");
  const t = rangeUnits(clean).replace(/(\d\s+)الف(?![\p{L}\p{M}])/gu, "$1ألف");
  // The lower ends of ranges that take their unit from the upper: «خسر 14 إلى 17%» tells both of one loss.
  const [bare, lent] = [rangeOfMoney(clean), t].map((x) => [...x.matchAll(/(?<![\d.,])\d[\d,]*(?:\.\d+)?/g)].map((m) => /^\s+(?:إلى\s+|و)(?:نحو\s+)?\d/.test(x.slice(m.index + m[0].length))));
  const opens = (i) => bare[i] && !lent[i];
  const figures = [...t.matchAll(/(?<![\d.,])\d[\d,]*(?:\.\d+)?/g)].map((m) => {
    const before = t.slice(0, m.index);
    let rest = t.slice(m.index + m[0].length);
    const token = m[0].replace(/,/g, "");
    // A minus touches its figure and follows no other («3 -5%» is a range, «مصر – 4.7%» a dash); at the end of a line it
    // may stand after the percent sign, and «سالب 10.8%»، «التدفقات السلبية 5.4 مليار» say it in a word.
    const minus = (/(?:^|[\s(:،«"|])[-−–‑][$€£]?$/u.test(before) && !/[\d%٪]\s*[-−–‑][$€£]?$/u.test(before)) || /^\s?[%٪][-−](?!\s*\d)/.test(rest) || /(?<![\p{L}])(?:ال)?(?:سالب|سلبي)[اة]?\s+$/u.test(before);
    let scale = 1;
    for (let word = rest.match(SCALE_AFTER); word; word = rest.match(SCALE_AFTER)) {
      scale *= ARABIC_SCALES[word[1]];
      rest = rest.slice(word[0].length);
    }
    const points = rest.match(/^\s+(?:ال)?(?:نقطة|نقاط)(?:\s+(?:ال)?(مئوية|أساس))?(?![\p{L}\p{M}])/u);
    const money = rest.match(MONEY_AFTER);
    const kind = /^\s?[%٪]|^\s+(?:في|ب)\s?الم(?:ئة|ائة)(?![\p{L}\p{M}])/u.test(rest) || /(?:^|[\s(])[%٪]$/.test(before) ? "%"
      : points ? { "مئوية": "points", "أساس": "basis" }[points[1]] ?? "point"
        : money ? MONEY[money[1]] : MONEY_SIGN[(before.match(/[$€£]$/) ?? rest.match(/^\s?[$€£]/))?.[0].trim()] ?? "";
    // The American dollar is the dollar.
    const whose = money ? nationOf(rest.slice(money[0].length).match(/^\s+[\p{L}\p{M}]+/u)?.[0]).replace("امريكي", "") : "";
    return { token, value: Number(token), minus, scale, kind, whose, at: m.index, end: m.index + m[0].length };
  });
  for (const [i, f] of figures.entries()) {
    const next = figures[i + 1];
    if (next && !f.kind && f.scale === 1 && (next.kind || next.scale !== 1) && /^\s?[-–—]\s?$/.test(t.slice(f.end, next.at)) && !/^(?:19|20)\d\d$/.test(f.token)) Object.assign(f, { kind: next.kind, scale: next.scale, whose: next.whose });
  }
  return figures.map((f, i) => {
    const last = figures.slice(0, i).findLast((g, j) => (g.kind || g.scale !== 1) && !(j === i - 1 && opens(j)));
    const beside = wayBeside(t.slice(last?.end ?? 0, f.at), t.slice(f.end));
    const level = /(?<![\p{L}])(?:إلى|عند|فوق|دون|تحت|مستوى)\s+(?:[\p{L}]+\s+)?[$€£]?$/u.test(t.slice(0, f.at));
    return { ...f, ...beside, level, side: sideBeside(t.slice(last?.end ?? 0, f.at), t.slice(f.end)), ...(f.minus ? { way: -1 } : {}) };
  });
}
/** One figure's name: its sign, digits, scale and unit. */
export const figureName = (f) => `${f.minus ? "−" : ""}${f.value}${f.scale === 1 ? "" : ` × ${f.scale}`}${f.kind ? ` ${f.kind}` : ""}${f.whose ? ` ${f.whose}` : ""}`;

/**
 * The figures `after` prints and `before` did not, that stand in no source: a figure is new when its digits are, or when
 * they come back with a unit they did not have. Read in the text itself, so «27%» is a percentage and «27 أكتوبر» a day:
 * the corrections and the repair before publication had joined the bare digits, and every whole number up to 31 passed as
 * a day (Codex, 2026-12-23, of the corrections).
 */
export function ungroundedAdditions(before, after, sources) {
  const was = writtenFigures(before);
  const digits = new Set(was.map((f) => f.value));
  const names = new Set(was.map((f) => figureName({ ...f, whose: "" })));
  const fresh = writtenFigures(after).filter((f) => !digits.has(f.value) || ((f.kind || f.scale !== 1) && !names.has(figureName({ ...f, whose: "" }))));
  if (!fresh.length) return [];
  const missing = new Set(ungroundedNumbers(after, sources).map(Number));
  return [...new Set(fresh.filter((f) => missing.has(f.value)).map((f) => f.token))];
}

const MOVES = /(?<![\p{L}])[وفبلسك]{0,2}(?:ال)?(?:((?:ا|[يتن]|م)نخف|[يتن]?خفض|تخفيض|[يتن]?تراجع|متراجع|[يتن]?هبط|هبوط|هابط|(?:ا|[يتن]|م)نكما?ش|[يتن]?تقلص|متقلص|[يتن]?قلص|تقليص|[يتن]?نزل(?!اء)|نزول|[يتن]?خسر(?=[تهو]?(?![\p{L}])))|(?:ا|[يتن]|م)رتف|[يتن]?رفع|[يتن]?صعد|صعود|صاعد|زاد|زياد|[يتن]زيد|[يتن]زداد|ازداد|ازدياد|متزايد|نما(?![\p{L}])|نمت(?![\p{L}])|نمو(?![ذر])|[يت]نمو(?!ي)|[يتن]?قفز|[يتن]?كسب(?=[تهو]?(?![\p{L}])))[\p{L}]*/gu;
/** «فقد السهم 5%» is a loss; «فقد ارتفع السهم» opens on a particle, so the bare word counts only before what can lose. */
const LOST = /(?<![\p{L}])(?:[وف]?(?:فقدت|فقدوا|[يت]فقد)(?![\p{L}])|[و]?فقد(?=\s+(?:ال(?!ذي|تي)|سهم|مؤشر|خام|برنت|سعر|عقد)\p{L}*)|[وف]?(?:[يت]?هوى|هوت|[يت]هوي|[يت]?تهاو|(?:ا|[يت])نهار|انهيار|(?:ا|[يت])نزلق|انزلاق)[\p{L}]*)/gu;
/** How many words of rising and of falling an Arabic text has; «نمو سالب» is a fall. */
export function movesIn(text) {
  const out = { up: 0, down: 0 };
  const t = String(text ?? "").replace(/[\u064B-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/(?<![\p{L}])([وفبلك]{0,2}(?:ال)?)نموا?\s+(?:ال)?(?:سالبا?|سلبيا?)(?![\p{L}])/gu, "$1انكماش");
  for (const m of t.matchAll(MOVES)) out[m[1] ? "down" : "up"] += 1;
  out.down += (t.match(LOST) ?? []).length;
  return out;
}
/** Words after which a move says nothing of the figure's own: the pace of one, or one denied. */
const NO_WAY = /(?<![\p{L}])(?:[وفبل]{0,2}(?:ال)?(?:[يت]?ت?باط[ؤئأا]|[يت]?تسارع)[\p{L}]*|[وف]?(?:لم|لن|لا|ليس|ليست|بدون)(?![\p{L}])|[وفب]?(?:عدم|بدلا)(?![\p{L}])|من دون(?![\p{L}])|دون (?=أن|ان)|[وفبل]{0,2}(?:ال)?وتيرة(?=\s+(?:ال)?(?:نمو|توسع|صعود|ارتفاع|هبوط|تراجع|انكماش)))/u;
/** A clause that says why or beside what, set between commas: its move is not the figure's after it. */
const ASIDE = /^\s*[وف]?(?:رغم|برغم|بالرغم|مع|بعد|بسبب|نتيجة|جراء|بفعل|بفضل|وسط|بدعم|بضغط|إثر|عقب|على خلفية|مدفوع|مدعوم|في ظل|بالتزامن|في حين|فيما|بينما|قبل|منذ)/u;
/** Nouns that stand before what moves («سعر النفط»، «سهم الشركة»): the word after them names it too. */
const HEADS = /^(?:سعر|اسعار|سهم|اسهم|خام|صافي|اجمالي|قيمة|حجم|عدد|مؤشر|معدل|مستوى|بيان)$/;
const plainWord = (w) => w.replace(/^[وف]?(?:بال|كال|لل|ال)/, "");
/** What a clause says moves: the first noun after its word of moving, and the next where that one only leads to it. */
function movedThing(clause) {
  const t = clause.replace(/[\u064B-\u0652\u0640«»"]/g, "").replace(/[أإآ]/g, "ا");
  const at = [t.search(MOVES), t.search(LOST)].filter((i) => i >= 0).sort((a, b) => a - b)[0];
  if (at === undefined) return [];
  const words = (t.slice(at).match(/[\p{L}]+/gu) ?? []).slice(1).filter((w) => !/^(?:في|من|الى|عن|على|عند|ب?نسبة|بنحو|نحو|بواقع|قدر\p{L}*|بلغ\p{L}*|حاد\p{L}*|طفيف\p{L}*|سنوي\p{L}*|قد|ان|بمقدار|بقيمة)$/u.test(w)).map(plainWord);
  return words.length ? words.slice(0, HEADS.test(words[0]) ? 2 : 1) : [];
}
const LOSS = /(?<![\p{L}])[وفبلك]{0,2}(?:ال)?(?:خسائر|خسار[ةت]|[يتن]?خسر(?:ت|وا)?|عجز)(?:ه|ها|هم|ا)?(?![\p{L}])/u;
const GAIN = /(?<![\p{L}])[وفبلك]{0,2}(?:ال)?(?:[أا]رباح|[يتن]?ربح(?:ت|وا)?|مكاسب|[يتن]?كسب(?:ت|وا)?|فائض)(?:ه|ها|هم|ا)?(?![\p{L}])/u;
/** Whether the words beside a figure tell it as a loss (−1: a loss, a deficit) or a gain (1: a profit, a surplus): the nearest clause before it, in its sentence, that says; 0 when it says both, or the words after it say the other. */
function sideBeside(before, after) {
  const plain = (x) => x.replace(/[\u064B-\u0652\u0640]/g, "");
  const clause = plain(before).split(/[.!؟?](?:\s|$)|\n/).at(-1).split(/[،؛:()]/).findLast((c) => LOSS.test(c) || GAIN.test(c)) ?? "";
  const next = plain(after).match(/^[^،؛.:()\n\d]*/)[0];
  const [loss, gain] = [LOSS.test(clause), GAIN.test(clause)];
  return loss === gain || (loss ? GAIN : LOSS).test(next) ? 0 : loss ? -1 : 1;
}
/** Which way the words beside a figure send it: the nearest clause before it, in its sentence, that has a word of moving, when all of them go one way; or the noun right after it («20% نمواً»). */
function wayBeside(before, after) {
  const clauses = before.split(/[.!؟?](?:\s|$)|\n/).at(-1).split(/[،؛:()]/);
  for (let i = clauses.length - 1; i >= 0; i -= 1) {
    const clause = clauses[i];
    if (i && i < clauses.length - 1 && ASIDE.test(clause)) continue;
    const { up, down } = movesIn(clause);
    if (NO_WAY.test(clause.replace(/[\u064B-\u0652\u0640]/g, ""))) return { way: 0, of: [] };
    if (up || down) return { way: up && down ? 0 : up ? 1 : -1, of: movedThing(clause) };
  }
  const noun = after.match(/^\s*(?:%|(?:في|ب)\s?الم(?:ئة|ائة))?\s*([\p{L}\p{M}]+)([^.،؛\n]*)/u);
  if (noun && /^(?:نمو|ارتفاع|زيادة|صعود|تراجع|انخفاض|هبوط|انكماش|تقلص)/.test(noun[1])) { const { up } = movesIn(noun[1]); return { way: up ? 1 : -1, of: movedThing(noun[1] + noun[2]) }; }
  return { way: 0, of: [] };
}
/**
 * Whether two figures go opposite ways, of the same thing as far as their clauses name one: «ارتفعت الخسائر» and «خسرت
 * الشركة» are one news, and so are a level come down to and a rise of as much («يقلّص مكاسبه إلى 17%»، «بارتفاع 17%»).
 */
export const turned = (a, b) => a.way * b.way < 0 && (sameThing(a, b) || (a.level === b.level && (!a.of.length || !b.of.length)));
export const sameThing = (a, b) => a.of.some((x) => b.of.some((y) => x.startsWith(y) || y.startsWith(x)));
/** Whether two figures are one figure said alike: a minus sign may give way to a word of falling («−0.1%», «تراجع 0.1%»), and a rise is never a fall. */
export const sameFigure = (a, b) => figureName({ ...a, minus: false }) === figureName({ ...b, minus: false }) && (a.minus === b.minus || (a.way < 0 && b.way < 0)) && !turned(a, b);
/** Whether a rewording turned a rise into a fall or the reverse: a word of one way gone and one of the other come in. */
export function movesTurned(before, after) {
  const [a, b] = [movesIn(before), movesIn(after)];
  return (b.up < a.up && b.down > a.down) || (b.up > a.up && b.down < a.down);
}

/** Whether «`count` + its scale word» is `whole` as the desks round it: 455,758 is «456 ألف», never «456 مليون». */
// Or within half a percent of it, the tolerance every other figure has: «نحو 455 ألف» for 455,758 and «2.68 مليون»
// for 2,675,000 are the desks' own cuts, not another number (a review of the first version, the same day).
export const roundsTo = (count, whole) => {
  if (!Number.isFinite(whole) || whole <= 0) return false;
  const scaled = whole / count.scale;
  return Number(scaled.toFixed(count.decimals)) === count.value || Math.abs(scaled - count.value) / scaled < 0.005;
};

/**
 * Numbers in `text` that do not appear in any of the `sources` texts, ignoring trivial values. `everyFigure`: no
 * number is trivial (a chart's values, where 12 and 27 are percentages whose unit stands elsewhere).
 */
export function ungroundedNumbers(text, sources, { ignoreYears = true, everyFigure = false } = {}) {
  const pool = new Set();
  for (const source of sources) for (const n of sourceNumbers(source)) pool.add(n);
  const expanded = new Set(pool);
  // What a source carries as written or plainly rounded; the rest of `expanded` is a count divided by a scale, which
  // the story must write with that scale's word (below).
  const direct = new Set(pool);
  for (const n of pool) {
    const value = Number(n);
    if (!Number.isFinite(value)) continue;
    if (Number.isInteger(value * 10)) direct.add(String(value));
    direct.add(String(Math.round(value)));
    direct.add(String(Number(value.toFixed(1))));
    // Allow common unit conversions: 4,000 -> "4" (آلاف), 1,700,000,000 -> 1.7 (مليار); and, for a count of
    // 10,000 or more, the desks' own rounding in thousands or millions (455,758 -> «نحو 456 ألف», 455.8 ألف).
    for (const divisor of [1e3, 1e6, 1e9, 1e12]) {
      const scaled = value / divisor;
      if (scaled < 1) continue;
      if (Number.isInteger(scaled * 100)) expanded.add(String(Number(scaled.toFixed(2))));
      if (Math.abs(value) >= 10000) for (const digits of [0, 1, 2]) expanded.add(String(Number(scaled.toFixed(digits))));
    }
    if (Number.isInteger(value * 10)) expanded.add(String(value));
    // Rounding to a whole or to one decimal is reporting, not alteration (108.44 -> 108 or 108.4).
    expanded.add(String(Math.round(value)));
    expanded.add(String(Number(value.toFixed(1))));
  }
  const unitBound = unitBoundNumbers(text);
  // A threshold the desks write, «فوق 108 دولارات» for 108.68, «دون 100 دولار» for 97.5: the figure after "above"
  // may sit up to 15% under a source's value, the one after "below" up to 15% over it. Rounding alone accepted
  // «فوق 109» (false, the peak was 108.68) and refused the true «فوق 108» that replaced it («في العمق», 2026-09-24).
  const values = [...pool].map(Number).filter((v) => Number.isFinite(v) && v > 0);
  const thresholds = new Set();
  const normalized = normalizeDigits(String(text ?? "")).replace(/٫/g, ".").replace(/٬/g, ",");
  for (const m of normalized.matchAll(/(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف)?(?:فوق|أكثر من|أعلى من|يتجاوز|تتجاوز|تجاوز|تجاوزت|متجاوز[اًة]*|يتخطى|تتخطى|تخطى|تخطت|يفوق|تفوق|يزيد على|تزيد على)\s+(?:مستوى\s+|حاجز\s+|عتبة\s+)?(\d[\d,]*(?:\.\d+)?)/g)) {
    const t = Number(m[1].replace(/,/g, ""));
    if (values.some((v) => t < v && v <= t * 1.15)) thresholds.add(m[1].replace(/,/g, ""));
  }
  for (const m of normalized.matchAll(/(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف)?(?:دون|أقل من|أدنى من|تحت|ما دون)\s+(?:مستوى\s+|حاجز\s+|عتبة\s+)?(\d[\d,]*(?:\.\d+)?)/g)) {
    const t = Number(m[1].replace(/,/g, ""));
    if (values.some((v) => t > v && t <= v * 1.15)) thresholds.add(m[1].replace(/,/g, ""));
  }
  const missing = [];
  // A count the sources give whole and the story gives divided («455,758» as «456») is the same fact only under the
  // right scale word: «نحو 456 مليون مستثمر» passed for 455,758 investors, the 456 being known and its word unread
  // (2026-11-22). A figure a source carries as written is not held to this: its own page gives its unit.
  // A source's own short forms («$4,500m», «17,000bn») are not read as scales, so a round or a small figure may also be
  // thousands or millions of its unit; a whole count such as 455,758 is only itself.
  // So may any figure of a source that states its figures in thousands or millions (a results table headed «SAR
  // thousands», «بآلاف الريالات»): there 455,758 is 455.8 million. The first version read every whole count as itself
  // and refused such a story's true figures (a review the same day).
  const stated = sources.some((s) => /\b(?:thousands|millions|billions|000s?)\b|\((?:000|mn|m|bn)\)|بال?آلاف|بال?ملايين|بال?مليون|بال?ألف|ألف (?:ريال|جنيه|درهم|دينار|دولار)/i.test(String(s ?? "")));
  const readings = (v) => (stated || v < 10000 || v % 1000 === 0 ? [v, v * 1e3, v * 1e6, v * 1e9] : [v]);
  const wrongScale = new Set(scaledCounts(text).filter((c) => !direct.has(c.token) && !values.some((v) => readings(v).some((r) => roundsTo(c, r)))).map((c) => c.token));
  const inUnits = writtenFigures(text).filter((f) => f.kind || f.scale !== 1);
  const otherwise = (value) => { const same = inUnits.filter((f) => f.value === value); return same.length > 0 && same.every((f) => saidOtherwise(f, sources)); };
  for (const n of extractNumbers(text)) {
    const value = Number(n);
    if (!Number.isFinite(value)) continue;
    const yearLike = ignoreYears && value >= 1900 && value <= 2100 && Number.isInteger(value);
    const small = value >= 0 && value <= 31 && Number.isInteger(value); // days, small counts, ordinals
    // A year or a small count is trivial only when no unit follows it: "12%" and "2,000 دولار" are figures.
    if (!everyFigure && (yearLike || small) && !unitBound.has(n)) continue;
    // A zero is no figure to find: a series' «0» is often a source's «unchanged» or «flat».
    if (everyFigure && value === 0) continue;
    if (wrongScale.has(n) && !thresholds.has(n)) {
      if (!otherwise(value)) missing.push(n);
      continue;
    }
    if (expanded.has(n) || expanded.has(String(value)) || thresholds.has(n)) continue;
    // Half a percent of drift covers a source's own rounding; anything more is a different number.
    const tolerant = [...expanded].some((p) => {
      const pv = Number(p);
      return Number.isFinite(pv) && pv !== 0 && Math.abs(pv - value) / Math.abs(pv) < 0.005;
    });
    if (!tolerant && !otherwise(value)) missing.push(n);
  }
  return [...new Set(missing)];
}

export function wordCount(text) {
  return String(text ?? "").split(/\s+/).filter(Boolean).length;
}

// A demonstrative or «كذلك» among a sentence's first four words, with its attached و/ف/ب/ل/ك: «وهذه الخطوة…»، «ومع
// ذلك…»، «وكانت قيود الاستخدام هذه…». Deeper in («وارتفع المؤشر 2% في هذه الجلسة») it is the sentence's own business.
const BACK_REFERENCE = /^(?:[وفبلك]{0,2})(?:هذا|هذه|ذلك|تلك|هؤلاء|أولئك|هذان|هاتان|هذين|هاتين|ذاك|كذلك)$/;
// A demonstrative before a word of time names the time, not the sentence before: «وتتوقع الشركة هذا العام نمواً…»,
// «في هذه الأثناء» (the review of 2026-10-30: the last cut took a sourced forecast with the unsourced figure before it).
const TIME_WORD = /^(?:ال)?(?:عام|أسبوع|شهر|يوم|ربع|فصل|موسم|أثناء|سنة|صباح|مساء|ليلة|أيام|أسابيع|أشهر|شهور)$/;
// A pronoun opening that takes up the sentence before: «وهو ما يعني…»، «وهي أعلى نسبة…»، «مما يرفع…».
const PRONOUN_OPENING = /^(?:[وف]?(?:هو|هي|هما|هم)\s|مما\s|ما يعني\s)/;
/**
 * Whether a sentence points back at the one before it. A cut that takes out the sentence before one of these leaves the
 * reference hanging: «وكانت قيود الاستخدام هذه قد أوقعت الشركة في خلاف…» stood in the Anthropic story of 27 October with
 * no restrictions named before it, and both of the newsroom's sentence cutters (the last cut and the trim of what no
 * source bears on) read sentence by sentence.
 */
export function refersBack(sentence) {
  const text = String(sentence ?? "").trim();
  if (PRONOUN_OPENING.test(text)) return true;
  const words = text.split(/\s+/).slice(0, 5).map((w) => w.replace(/[^\p{L}]/gu, ""));
  return words.slice(0, 4).some((w, i) => BACK_REFERENCE.test(w) && !TIME_WORD.test(words[i + 1] ?? ""));
}

/**
 * A line's sentences, a quotation that runs over several kept as one unit: «قال الوزير «سنرفع الإنتاج. وسنخفض
 * الأسعار» في مؤتمر صحفي.» is one, so neither cutter can take half a quotation and leave its marks unbalanced (the
 * review of 2026-10-30). A fact-check sentence that is half of one matches no unit, and stays.
 */
export function sentenceUnits(line) {
  const units = [];
  let open = 0;
  for (const part of String(line ?? "").split(/(?<=[.؟!])\s+/)) {
    if (open > 0 && units.length) units[units.length - 1] += ` ${part}`;
    else units.push(part);
    open = Math.max(0, open + (part.match(/«/g) ?? []).length - (part.match(/»/g) ?? []).length);
  }
  return units;
}

/** Share of 6-word shingles of `text` that appear verbatim in `source`. */
export function phraseOverlap(text, source, size = 6) {
  const tokens = (t) => normalizeDigits(t).toLowerCase().replace(/[\p{P}\p{S}]/gu, " ").split(/\s+/).filter(Boolean);
  const a = tokens(text);
  const b = tokens(source);
  if (a.length < size || b.length < size) return 0;
  const shingles = new Set();
  for (let i = 0; i + size <= b.length; i += 1) shingles.add(b.slice(i, i + size).join(" "));
  let hits = 0;
  let total = 0;
  for (let i = 0; i + size <= a.length; i += 1) {
    total += 1;
    if (shingles.has(a.slice(i, i + size).join(" "))) hits += 1;
  }
  return total ? hits / total : 0;
}

/** The longest runs of the text that appear verbatim in the source (six-word shingles merged), in the text's own words, for the reviser to rewrite. */
export function overlappingPhrases(text, source, size = 6, max = 3) {
  const norm = (w) => normalizeDigits(w).toLowerCase().replace(/[\p{P}\p{S}]/gu, "");
  const words = (t) => String(t).split(/\s+/).filter(Boolean).map((raw) => ({ raw, key: norm(raw) })).filter((w) => w.key);
  const a = words(text);
  const b = words(source);
  if (a.length < size || b.length < size) return [];
  const shingles = new Set();
  for (let i = 0; i + size <= b.length; i += 1) shingles.add(b.slice(i, i + size).map((w) => w.key).join(" "));
  const runs = [];
  let start = -1;
  for (let i = 0; i + size <= a.length; i += 1) {
    const hit = shingles.has(a.slice(i, i + size).map((w) => w.key).join(" "));
    if (hit && start < 0) start = i;
    if (!hit && start >= 0) {
      runs.push(a.slice(start, i - 1 + size).map((w) => w.raw).join(" "));
      start = -1;
    }
  }
  if (start >= 0) runs.push(a.slice(start).map((w) => w.raw).join(" "));
  return runs.sort((x, y) => y.length - x.length).slice(0, max).map((r) => (r.length > 120 ? r.slice(0, 117) + "…" : r));
}

export function slugifyLatin(input) {
  return String(input ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, 60)
    .replace(/-+$/, "");
}

export function isoNow() {
  return new Date().toISOString();
}

export function hoursSince(dateLike) {
  if (dateLike == null || dateLike === "") return Infinity;
  const t = new Date(dateLike).getTime();
  if (!Number.isFinite(t)) return Infinity;
  return (Date.now() - t) / 36e5;
}

export function truncate(text, max) {
  const s = String(text ?? "");
  return s.length <= max ? s : `${s.slice(0, max - 1)}…`;
}

export function domainOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function safeIsoDate(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
