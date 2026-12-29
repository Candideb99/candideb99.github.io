import { USER_AGENT, fetchWithTimeout, sleep, stripHtml } from "./util.mjs";

const API = "https://commons.wikimedia.org/w/api.php";
/** Anchored at both ends: "CC BY-NC-SA 4.0" once passed on its "CC BY" prefix. */
const ALLOWED_LICENSE = /^(cc0(?:\s[\d.]+)?|public domain|pd(?:[\s-][\w. -]*)?|cc by(?:-sa)?(?:\s[\d.]+)?(?:\s\w+)?|no restrictions)$/i;
/** Non-commercial and no-derivatives terms never run on a paper that carries advertising, whatever the rest of the name says. */
const FORBIDDEN_LICENSE = /[\s-](nc|nd)\b|non-?commercial|no ?derivative/i;
/**
 * A title that names something other than a photograph. Whole words only: matched inside words, it dropped «Vegetable
 * market» (table), «Photograph of …» (graph), «Covered market» (cover) and «Textile factory» (text) before any check saw
 * them. «Banknote» and «table» are no longer in it: a note's printed face is refused by its own check (SCAN and DEPICTION
 * in images.mjs), which lets money photographed as money through as the owner's rule of 2026-09-28 asks, and the filter
 * had dropped every «… banknotes» photograph before that check could run (2026-10-27, the pound's record low ran without
 * a photograph); a table is mostly furniture («gold bars on a table»), and a data table on Commons is a PNG, refused anyway.
 */
export const BAD_TITLE = /(?<!\p{L})(?:logos?|maps?|diagrams?|screenshots?|charts?|graphs?|flags?|coats? of arms|seals?|icons?|covers?|posters?|banners?|infographics?|memes?|cartoons?|drawings?|sketch(?:es)?|paintings?|stamps?|coin|passports?|documents?|scan(?:s|ned)?|texts?|books?|pages?|plots?)(?!\p{L})|\.(?:svg|tiff?|gif|pdf)\b/iu;
const LOGO_WORD = /(?<!\p{L})logos?(?!\p{L})/giu;
const LOGO_SCENE = /(?<!\p{L})(?:signs?|signage|stations?|forecourts?|stores?|shops?|outlets?|branch(?:es)?|buildings?|offices?|headquarters|towers?|trucks?|lorr(?:y|ies)|vans?|bus(?:es)?|cars?|aircraft|planes?|airliners?|ships?|vessels?|tankers?|pumps?|canop(?:y|ies)|facades?|walls?|streets?|roads?|malls?|airports?|plants?|factor(?:y|ies)|refiner(?:y|ies)|stands?|booths?|exhibitions?)(?!\p{L})/iu;
/**
 * A description short enough for a judge's list, cut between words and marked «…». Cut at the 200th character whatever
 * stood there, «The towers of Sheikh Zayed Road» ended at «Sheikh Za», and the photographs were dropped as showing a person
 * called Za (2026-12-29): whoever reads names out of it must see that it stops (images.mjs namedPeople()).
 */
export function clipDescription(text, max = 200) {
  const s = String(text ?? "").replace(/\s+/g, " ").trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  return `${(/\s/.test(s[max]) ? cut : cut.replace(/\s+\S*$/, "")).trimEnd()}…`;
}

/**
 * A title BAD_TITLE refuses, unless all it refuses is «logo» in a photograph of one where a reader meets it: «BP logo at
 * petrol station» is the brand pass's own picture (images.mjs brandPhoto(), 2026-10-30), and the word alone dropped it at
 * the search, before any pass saw it (a review of 2026-11-01). A logo by itself is still a graphic.
 */
export function badTitle(title) {
  const text = String(title ?? "");
  if (!BAD_TITLE.test(text)) return false;
  return !(LOGO_SCENE.test(text) && !BAD_TITLE.test(text.replace(LOGO_WORD, " ")));
}

/**
 * When the photograph was taken, as far as its record says: "2026-05-14", or the year alone when the field
 * is prose ("Taken on 28 June 2019" → "2019"); "" when it says nothing. It was cut to ten characters,
 * which turned prose into "Taken on 2".
 */
function takenOn(value) {
  const text = stripHtml(String(value ?? ""));
  // From 1500: a record dated 1895 was read as undated, so the desk took the year it was uploaded, and a photograph of
  // the nineteenth century passed the age filter and ranked as this year's (2026-11-23).
  const iso = text.match(/(?<!\d)((?:1[5-9]|20)\d\d-[01]\d-[0-3]\d)(?!\d)/);
  if (iso) return iso[1];
  const year = text.match(/(?<!\d)((?:1[5-9]|20)\d\d)(?!\d)/);
  return year ? year[1] : "";
}

/**
 * One question to Commons, its answer read as JSON. An overloaded search answers HTTP 200 with an error for a body
 * («cirrussearch-too-busy-error»), which the desk read as "0 usable of 0", no such photograph; a refusal (429, 503)
 * returned nothing and was not even logged. Found on 2026-12-17: in the newsroom's run of 2 November three searches that
 * give 12 to 24 files every other time came back empty, and «Nvidia» alone gave none while the fault was being traced.
 *
 * A busy answer is asked again, six times at most, then thrown, so the caller says the search was not answered. Measured
 * the same day over 238 questions in four cloud runs: Commons answered 45% of them whatever came before, 48% of those sent
 * the moment after a refusal, 44% after two seconds and 50% after six, so it is the tries that find an answer, not the
 * pauses between them. Two tries more at 2 and 6 seconds had spent a run's minute and a half of waiting on its first
 * stories, and every search after that was asked once: 39 of the 53 left without an answer. So short pauses, more tries,
 * and no question asked twice in a run (one in eight was). An outage never holds a story: after three searches in a row
 * without an answer, or three minutes of waiting in one run, each is asked once.
 */
const BUSY = /too-busy|ratelimit|maxlag|readonly|timed? ?out|internal_api_error|HTTP (?:429|5\d\d)/i;
const BUSY_WAITS = [500, 500, 1000, 1000, 2000, 2000];
/** A refusal for asking too fast is the one that a pause does mend. */
const TOO_FAST = /ratelimit|HTTP 429/i;
const TOO_FAST_WAIT_MS = 3000;
const WAIT_BUDGET_MS = 180000;
const OUTAGE_AFTER = 3;
/** This run's answers, by the question. */
const ANSWERS = new Map();
let unanswered = 0;
let waited = 0;
/** For the self-tests: a run that has asked nothing yet. */
export function resetCommons() {
  ANSWERS.clear();
  unanswered = 0;
  waited = 0;
}
export async function askCommons(params, { log = () => {}, waits = BUSY_WAITS } = {}) {
  const question = String(params);
  if (ANSWERS.has(question)) return ANSWERS.get(question);
  for (let attempt = 0; ; attempt += 1) {
    let fault = "";
    let asked = 0;
    try {
      const response = await fetchWithTimeout(`${API}?${params}`, { headers: { "user-agent": USER_AGENT } }, 20000);
      const payload = response.ok ? await response.json() : null;
      if (payload && !payload.error) {
        unanswered = 0;
        ANSWERS.set(question, payload);
        return payload;
      }
      fault = payload?.error?.code ?? `HTTP ${response.status}`;
      asked = Number(response.headers?.get?.("retry-after")) || 0;
    } catch (error) {
      unanswered += 1;
      throw error;
    }
    if (!BUSY.test(fault) || attempt >= waits.length || unanswered >= OUTAGE_AFTER || waited >= WAIT_BUDGET_MS || asked > 10) {
      unanswered += 1;
      throw new Error(fault);
    }
    log(`commons is busy (${fault}); asked again`);
    const wait = Math.max(asked * 1000, waits[attempt], TOO_FAST.test(fault) && waits[attempt] ? TOO_FAST_WAIT_MS : 0);
    waited += wait;
    await sleep(wait);
  }
}

/** A search that got no answer, as the story's search record counts it (`tally`, images.mjs): its time ran out, or it was refused. */
const noAnswer = (error) => (/timeout|aborted/i.test(`${error?.name} ${error?.message}`) ? "time" : "unread");

/**
 * Searches Wikimedia Commons for editorial photographs matching `query`.
 * Only permissively licensed bitmap photos with attribution metadata are returned. `tally(code, n)` hears what the
 * search gave: "got" files, those refused for their licence ("rights") or as no photograph this paper can print ("file"),
 * and a search without an answer ("unread", "time").
 */
export async function searchCommons(query, { limit = 10, log = () => {}, tally = () => {}, waits } = {}) {
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    generator: "search",
    gsrsearch: `filetype:bitmap ${query}`,
    gsrnamespace: "6",
    gsrlimit: String(Math.min(limit * 2, 30)),
    prop: "imageinfo",
    iiprop: "url|size|mime|extmetadata|timestamp",
    iiurlwidth: "1280",
    iiextmetadatafilter: "LicenseShortName|LicenseUrl|Artist|Attribution|Credit|ImageDescription|DateTimeOriginal|Categories",
  });
  try {
    const payload = await askCommons(params, { log, waits });
    // The search's own order, which the API returns as `index`: the pages come back keyed by page id, and
    // taking them in that order kept the oldest uploads (the lowest ids) and dropped the newest (2026-09-23:
    // for "Donald Trump Xi Jinping" the 2017 and 2018 files came first and May 2026's were cut).
    const pages = Object.values(payload?.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
    const out = photographs(pages, tally);
    log(`commons "${query}": ${out.length} usable of ${pages.length}`);
    return out.slice(0, limit);
  } catch (error) {
    log(`commons "${query}": not answered (${error.message})`);
    tally(noAnswer(error), 1);
    return [];
  }
}

const fold = (s) => String(s ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const GENERIC_PLACE_WORDS = new Set(["the", "and", "of", "in", "at", "de", "al", "el"]);
/**
 * The photographs filed under a named place's own Commons category, as a person browses Commons rather than searching
 * words: «Baghdad market shoppers» returned 2007-09 US Army patrols of Baghdad's markets, and the CC0 photograph of a
 * crowded Shorja market in 2024 was found only under its name (2026-10-25). The category is taken from a search of category
 * names, and only one whose name carries every distinctive word of the place («Port of Umm Qasr» for «Umm Qasr port»);
 * newest additions first; the same filters as a search.
 */
export async function searchCommonsCategory(name, { limit = 20, log = () => {}, tally = () => {}, waits } = {}) {
  const words = fold(name).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 2 && !GENERIC_PLACE_WORDS.has(w));
  if (!words.length) return [];
  try {
    const find = new URLSearchParams({ action: "query", format: "json", list: "search", srsearch: name, srnamespace: "14", srlimit: "8" });
    const found = await askCommons(find, { log, waits });
    const titles = (found.query?.search ?? []).map((hit) => String(hit.title ?? ""));
    const category = titles.find((title) => {
      const said = fold(title).split(/[^\p{L}\p{N}]+/u);
      return words.every((w) => said.includes(w));
    });
    if (!category) {
      log(`commons category "${name}": none carries its name`);
      return [];
    }
    const params = new URLSearchParams({
      action: "query",
      format: "json",
      generator: "categorymembers",
      gcmtitle: category,
      gcmtype: "file",
      gcmsort: "timestamp",
      gcmdir: "desc",
      gcmlimit: String(Math.min(limit * 2, 50)),
      prop: "imageinfo",
      iiprop: "url|size|mime|extmetadata|timestamp",
      iiurlwidth: "1280",
      iiextmetadatafilter: "LicenseShortName|LicenseUrl|Artist|Attribution|Credit|ImageDescription|DateTimeOriginal|Categories",
    });
    const answer = await askCommons(params, { log, waits });
    // Keyed by page id; the newest uploads first, as the category lists its newest additions.
    const pages = Object.values(answer.query?.pages ?? {}).sort((a, b) => String(b.imageinfo?.[0]?.timestamp ?? "").localeCompare(String(a.imageinfo?.[0]?.timestamp ?? "")));
    const out = photographs(pages, tally);
    log(`commons ${category}: ${out.length} usable of ${pages.length}`);
    return out.slice(0, limit);
  } catch (error) {
    log(`commons category "${name}": not answered (${error.message})`);
    tally(noAnswer(error), 1);
    return [];
  }
}

/** A query's pages that are photographs this paper may run (JPEG, a free licence, 1000 pixels wide, a photograph's shape), shaped as the desk reads them. */
function photographs(pages, tally = () => {}) {
    const out = [];
    let rights = 0;
    let file = 0;
    for (const page of pages) {
      const info = page.imageinfo?.[0];
      if (!info) continue;
      const meta = info.extmetadata ?? {};
      const license = meta.LicenseShortName?.value ?? "";
      const title = String(page.title ?? "");
      // Photographs are JPEGs; PNG and WebP files on Commons are mostly maps, diagrams and screenshots.
      const ratio = info.width / info.height;
      if (!/^image\/jpeg$/i.test(info.mime ?? "")) {
        file += 1;
        continue;
      }
      if (!ALLOWED_LICENSE.test(license) || FORBIDDEN_LICENSE.test(license)) {
        rights += 1;
        continue;
      }
      if (badTitle(title) || (info.width ?? 0) < 1000 || (info.height ?? 0) < 600 || ratio < 0.95 || ratio > 2.6) {
        file += 1;
        continue;
      }
      const artist = creditName(meta);
      const cleanUrl = (u) => String(u ?? "").replace(/^https:\/\/thumb\.wikimedia\.org\//, "https://upload.wikimedia.org/").replace(/\?.*$/, "");
      out.push({
        title: title.replace(/^File:/, ""),
        pageUrl: `https://commons.wikimedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`,
        url: cleanUrl(info.thumburl ?? info.url),
        fullUrl: cleanUrl(info.url),
        width: info.thumbwidth ?? info.width,
        height: info.thumbheight ?? info.height,
        license,
        licenseUrl: meta.LicenseUrl?.value ?? "",
        artist,
        description: clipDescription(stripHtml(meta.ImageDescription?.value ?? "")),
        date: takenOn(meta.DateTimeOriginal?.value),
        uploaded: String(info.timestamp ?? "").slice(0, 10),
        categories: stripHtml(meta.Categories?.value ?? "").slice(0, 500),
      });
    }
    tally("got", pages.length);
    if (rights) tally("rights", rights);
    if (file) tally("file", file);
    return out;
}

/**
 * The author as a credit line names them, from Commons' free-text Artist field. It printed «No machine-readable author
 * provided. MatthiasKabel assumed (based on copyright c» under a story (the owner, 2026-09-27): the field carries
 * Commons' own placeholders and whole sentences, and was cut at 80 characters mid-word. Now the name Commons assumes,
 * the creator a sentence names, an uploader without the city Flickr adds («Andrew A. Shenouda from Cairo, Egypt»),
 * and a long credit ended at a clause, never inside a word; nothing when Commons knows no author.
 *
 * And never words that are not a name (2026-10-28). A file's Artist field read «You may select the license of your
 * choice.», and published credits carried «[null Courtesy]», «mo -- ( Talk», «Photographer: Mosbatho», «Original: NASA
 * Johnson Space Center Derivative work: Nythar», «Mo7amedsalim at Arabic Wikipedia», a Flickr city with its state
 * («from Greenbelt, MD, USA»), emoji, «Jr. Jr.» and doubled spaces. A licence statement or a placeholder now gives
 * nothing, so the credit takes the next name the record holds (creditName()); a label, a talk link, a wiki, a
 * derivative's second author and a licence after the name are cut.
 */
const PLACEHOLDER = /^(?:\[[^\]]*\]|unknown(?: (?:author|photographer|artist))?|author unknown|anonymous(?: photographer)?|not provided|unattributed|none|n\/a)$/i;
const LICENCE_TEXT = /^(?:you (?:may|can|are free)\b|licen[cs]ed?\b|released (?:under|into)\b|(?:this|the) (?:file|work|image|photo(?:graph)?|picture)\b.*\b(?:licen[cs]ed|released|public domain|copyright)\b|public domain\b|cc[ -]?(?:by|0)\b|creative commons\b|gfdl\b|no (?:known )?copyright\b|copyrighted free use\b|attribution\b|own work\b|free (?:to use|for any use)\b.*\b(?:credit|attribution|licen[cs]e|purpose|commercial)\b)/i;
const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{FE0F}\u{200D}\u{20E3}]/gu;

export function cleanArtist(raw) {
  let a = String(raw ?? "").replace(/\s+/g, " ").trim();
  a = a.replace(/^(?:©|\(c\)|copyright\b)\s*(?:(?:19|20)\d\d\b[\s,]*)?/i, "").replace(EMOJI, " ").replace(/\s+/g, " ").trim();
  const assumed = a.match(/^No machine-readable author provided\.\s*(.+?)\s+assumed\b/i);
  if (assumed) a = assumed[1];
  const created = a.match(/^This (?:photograph|photo|picture|image|file) (?:is|was) (?:created|taken|made) by\s+(.+?)\s*\.(?:\s|$)/i);
  if (created) a = created[1];
  const derived = a.match(/^Original:\s*(.+?)\s+Derivative work:/i);
  if (derived) a = derived[1];
  const creditTo = a.match(/\bcredit(?:ed)? to (?:the )?(?:photographer|author|creator)?\s*:?\s*(.+)$/i);
  if (creditTo) a = creditTo[1];
  a = a.replace(/^(?:(?:photographer|photograph|photo|picture|image|credit|author|attribution|foto|fotograf|autor|auteur)\s*:|(?:photo(?:graph)?|picture|image)s?\s+by\b)\s*/i, "").replace(/^[Bb]y\s+(?=\p{Lu})/u, "");
  a = a.replace(/^User:\s*/i, "").replace(/\s*-*\s*\(\s*(?:talk|contribs)\b[^)]*\)?/gi, " ").trim();
  a = a.replace(/\s+at\s+(?:(?:\p{L}+ )?Wikipedia|[a-z]{2,3}\.wikipedia(?:\.org)?)$/iu, "");
  a = a.replace(/^(.{2,48}?) from [A-Z][^,]{1,30}(?:, [A-Z][^,]{1,30}){0,2}$/u, "$1");
  a = a.replace(/(?:\s*[,/|;(–-]\s*|\s+)(?:licen[cs]e[ds]?\b|cc[ -]?(?:by|0)\b|creative commons\b|gfdl\b|(?:via )?wikimedia commons\b)[\s\S]*$/i, "");
  a = a.replace(/\s+([,;:])/g, "$1").replace(/\(\s+/g, "(").replace(/\s+\)/g, ")").replace(/\(\s*\)/g, "").replace(/\s*\($/, "");
  a = a.replace(/\b(Jr|Sr)\.?\s+\1\b\.?/g, "$1.").replace(/\s+/g, " ").replace(/^[\s,;:\-–_]+/, "").trim();
  if (PLACEHOLDER.test(a) || LICENCE_TEXT.test(a)) return "";
  if (a.length > 72) {
    const cut = a.slice(0, 72);
    // A list of names breaks at its commas first; a dash or a full stop only when there is no comma.
    const comma = Math.max(cut.lastIndexOf(", "), cut.lastIndexOf("; "));
    const at = comma >= 20 ? comma : Math.max(cut.lastIndexOf(" - "), cut.lastIndexOf(". "));
    a = at >= 20 ? cut.slice(0, at) : cut.replace(/\s+\S*$/, "");
  }
  // A full stop that ends an abbreviation or a dotted handle stays («Samuel King Jr.», «Se.By.»); any other trailing mark goes.
  a = a.replace(/[\s,;:\-–_]+$/, "");
  return /(?:^|[\s.])\p{L}{1,3}\.$/u.test(a) ? a : a.replace(/[\s.,;:\-–_]+$/, "").trim();
}

/** The body a release names in Commons' Credit field («This image was released by the United States Department of Defense with the ID …»). */
function releasedBy(credit) {
  return String(credit ?? "").match(/\breleased by (?:the )?([A-Z][\w.,' -]{3,60}?) with the ID\b/)?.[1] ?? "";
}

/**
 * The name a credit line prints for a Commons file, from its record: the Artist field; when that names no one, the
 * attribution its author asked for («Tasnim News Agency» where the Artist field held «You may select the license of
 * your choice.»), then the body a release names («[null Courtesy]» on a Department of Defense photograph); "" when
 * the record names no one. The attribution comes second because it is often longer than a name («CEphoto, Uwe Aranas
 * or alternatively © CEphoto, Uwe Aranas», «© European Union, 2026» for a named photographer); tried first, it changed
 * eight good credits of 276.
 */
export function creditName(meta = {}) {
  const field = (name) => stripHtml(meta?.[name]?.value ?? "");
  return cleanArtist(field("Artist")) || cleanArtist(field("Attribution")) || releasedBy(field("Credit"));
}

/** Where a photo came from, as the credit line names it (pipeline/lib/photolibs.mjs gives each candidate its `library`). */
const LIBRARIES = { flickr: "فليكر", pexels: "بيكسلز", unsplash: "أنسبلاش" };

export function attributionLine(image) {
  const library = String(image.library ?? "");
  // A head of state's office names itself (official-photos.mjs: «… · CC BY 4.0 · الكرملين»).
  const where = image.libraryName ?? LIBRARIES[library] ?? (library.startsWith("openverse:") ? "أوبن فيرس" : "ويكيميديا كومنز");
  const author = image.artist || (where === "ويكيميديا كومنز" ? "Wikimedia Commons" : where);
  // Pexels and Unsplash name no licence of the CC kind; their own licence is linked from the credit. With no
  // photographer named, the library alone («بيكسلز», not «بيكسلز · بيكسلز»).
  if (library === "pexels" || library === "unsplash") return image.artist ? `${author} · ${where}` : where;
  return `${author} · ${image.license} · ${where}`;
}
