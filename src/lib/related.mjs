/**
 * «اقرأ أيضاً» under a story: what a reader asks next, not what shares a label (2026-12-14). Plain JavaScript, so the
 * self-test reads it as the site's build does (src/lib/articles.ts re-exports it).
 *
 * Until that day the module was the running topic of `onTheSameTopic()`: any narrow tag in common, or two subjects. An
 * audit of the archive (731 pieces, 2,011 links on 585 pages) found 1,090 links resting on one shared tag, many of them
 * a theme or an indicator told of another country: Dubai Islamic Bank's merger talks led to Tesla and SpaceX by
 * «الاندماج والاستحواذ», a Chinese purchasing managers' index to a Japanese one. And the explainer written about a
 * story was often missing beside it: the newsroom's explainers cite the story they explain (their first source of
 * ours), and nothing read that link backwards.
 *
 * A candidate is related by evidence, strongest first:
 *  - a citation: a hub piece that cites the story (principally when it is the piece's first story of ours, or when the
 *    two headlines share two of their rarer words; otherwise in passing);
 *  - the same event (`sameEvent()`, as the front reads it);
 *  - a named thing both headlines name (a company, an institution, a person, a market: a file tag that is no subject
 *    and no place). A name whose stories are told of many countries (more than half not of one; measured over the
 *    archive, not listed by hand: «مؤشر مديري المشتريات»، «الميزان التجاري»، «العقوبات», a merger tag) counts only with
 *    a country in common;
 *  - the headlines' rarer words in common (each word weighed by how few headlines carry it; places weigh nothing here,
 *    since a country alone never makes two stories one);
 *  - two subjects and a country in common, with a word of the headline.
 * A country, a section or a broad subject alone never qualifies, and a name alone never brings a lesson under a
 * news story: one that does not cite it stands there only when it teaches what the story tells (`teaches()`, 2026-12-16).
 *
 * The order is the reader's next question: the explainer of the event, then its later developments, then an analysis
 * of it, then its background, then a story only joined by a name. Never a story the piece cites (its foot lists them),
 * never the same event twice, and nothing rather than a weak link: a page with no evidence prints no «اقرأ أيضاً».
 */
import { canonicalTag, isFileTag, subjectOfTag } from "./tag-map.mjs";
import { PLACE_TAGS, GROUPINGS } from "./regions.ts";
import { countriesNamed } from "../../pipeline/lib/regions.mjs";

// Words a headline shares with any other and that say nothing about the event.
const STOP_WORDS = new Set(["علي", "بعد", "قبل", "حول", "دون", "منذ", "بين", "عبر", "خلال", "وسط", "امام", "عند", "حتي", "التي", "الذي", "هذا", "هذه", "اول", "اكثر", "اقل", "مع"]);

/** The content words of a headline, normalised so spelling variants of one word meet. */
export function headlineWords(title) {
  return new Set(headlineSeq(title));
}

/** The same words in their order, so a name of two words is found only where its words stand together. */
function headlineSeq(title) {
  const text = String(title ?? "")
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ترامب/g, "ترمب")
    .replace(/اميرك/g, "امريك");
  const words = text.split(/[^\p{L}\p{N}]+/u).map((w) => {
    let word = w.replace(/^(وال|بال|فال|كال|لل|ال)/, "");
    // A clinging و or ل and a nisba ending: «وتعيين» meets «تعيين», «الإيرانية» meets «الإيراني».
    if (word.length > 4) word = word.replace(/^[ول]/, "");
    return word.replace(/يه$/, "ي");
  });
  return words.filter((w) => w.length > 2 && !STOP_WORDS.has(w));
}

/** The countries a headline names, with the euro area, which is no country and names an economy as one does. */
function placesNamed(title) {
  // «الأمريكية» and «الأميركية» are one country under two keys.
  const places = new Set([...countriesNamed(title)].map((p) => (p === "اميرك" ? "امريك" : p)));
  if (/منطقة اليورو|الاتحاد الأوروبي/.test(title)) places.add("euro-area");
  return places;
}

/**
 * Two stories on one event: headlines published within two days of each other that share at least
 * four content words, and at least 60% of the shorter one's. The newsroom should never file an event
 * twice; when it does, the front page prints it once.
 */
export function sameEvent(a, b) {
  if (Math.abs(Date.parse(a.data.publishedAt) - Date.parse(b.data.publishedAt)) > 48 * 36e5) return false;
  // Two headlines that each name a country, and none in common, are two events, as the newsroom's own rule has it
  // (pipeline/lib/events.mjs, 2026-10-29): Saudi Arabia's 3.8% contraction and the euro area's 0.4% growth, both «في
  // الربع الثالث», read as one, and the front left the second out (2026-11-23).
  const here = placesNamed(a.data.title);
  const there = placesNamed(b.data.title);
  if (here.size && there.size && ![...here].some((p) => there.has(p))) return false;
  const x = headlineWords(a.data.title);
  const y = headlineWords(b.data.title);
  let shared = 0;
  for (const w of x) if (y.has(w)) shared++;
  return shared >= 4 && shared / Math.min(x.size, y.size) >= 0.6;
}

// Tags that name a region, a section or the whole world: never evidence.
const GENERIC_TAGS = new Set(["عالمي", "العالم", "الشرق الأوسط", "الخليج", "الخليج العربي", "أوروبا", "آسيا", "أفريقيا", "الاقتصاد", "الأسواق", "الطاقة", "الشركات", "التكنولوجيا", "الدفاع", "الاقتصاد العالمي"]);
const EURO = new Set(["منطقة اليورو", "الاتحاد الأوروبي"]);

/** Which question a piece answers next to a story: an explanation, an analysis, or news. */
const roleOf = (a) => (["explainer", "paper", "idea"].includes(a.data.kind) ? "explain" : ["analysis", "weekly", "feature"].includes(a.data.kind) ? "analysis" : "news");

export const RELATED_DAYS = 60;
// A headline overlap this heavy (in the rarer words' weight) tells one story's thread; WEAK is a word or two in common.
export const STRONG = 9;
const WEAK = 3;
// A weak link (a name, a rare file or a subject in common, nothing of one story's thread) is printed only when fewer than
// two strong ones are found, and one at most: of a sample of 200 pages, about a third of the weak links read as noise
// (a theme taken for a name, a country's two unrelated stories), where the strong ones held.
const WEAK_MAX = 1;

/**
 * A word folded to what two headlines would share: a possessive «ها» («سهمها», «حساباتها»), the alif of an accusative
 * («رسوماً»), a plural («المستثمرين» meets «مستثمر»). Only long words.
 */
function stem(word) {
  let w = word;
  if (w.length >= 5) w = w.replace(/ها$/, "");
  if (w.length >= 5) w = w.replace(/(?<=[^اوي])ا$/, "");
  return w.length >= 6 ? w.replace(/(ات|ون|ين)$/, "") : w;
}

const hrefOf = (a) => `/articles/${a.data.slug}/`;
const cache = new WeakMap();

/** What the archive says once for every pair: each piece's words, places, tags, and who cites whom. */
function indexOf(all) {
  let index = cache.get(all);
  if (index) return index;
  const placeWord = new Map();
  const isPlaceWord = (w) => {
    if (!placeWord.has(w)) placeWord.set(w, countriesNamed(w).size > 0 || w === "يورو");
    return placeWord.get(w);
  };
  // Every place tag's own words are places too («الرياض»، «البحر الأحمر»), whatever countriesNamed() makes of them.
  for (const t of PLACE_TAGS) for (const w of headlineWords(t)) placeWord.set(w, true);

  const pieces = new Map();
  const byHref = new Map();
  const df = new Map();
  const tagStories = new Map();
  for (const a of all) {
    byHref.set(hrefOf(a), a);
    const seq = headlineSeq(a.data.title);
    const raw = new Set(seq);
    // A year is no word of an event: «2027» joined a retailer's tax bill to the Saudi budget. A level is («160» yen).
    const words = new Set([...raw].filter((w) => !isPlaceWord(w) && !/^(19|20)\d\d$/.test(w)).map(stem));
    const titlePlaces = placesNamed(a.data.title);
    const places = new Set(titlePlaces);
    const tags = new Set(a.data.tags.map((t) => canonicalTag(t)));
    for (const t of tags) {
      if (EURO.has(t)) places.add("euro-area");
      else if (PLACE_TAGS.has(t) && !GROUPINGS.has(t)) {
        const named = countriesNamed(t);
        if (named.size) for (const p of named) places.add(p);
        else places.add(`tag:${t}`);
      }
    }
    const role = roleOf(a);
    // What a lesson is about, in its headline and its standfirst (teaches()).
    const about = role === "explain" ? new Set([...headlineWords(`${a.data.title} ${a.data.subtitle ?? ""}`)].map(stem)) : undefined;
    pieces.set(a.id, { a, seq, raw, words, about, titlePlaces, places, tags, time: Date.parse(a.data.publishedAt), role });
    for (const w of words) df.set(w, (df.get(w) ?? 0) + 1);
    for (const t of tags) {
      if (!tagStories.has(t)) tagStories.set(t, []);
      tagStories.get(t).push(a.id);
    }
  }
  // A word weighs as much as it is rare, and as much as the stories carrying it are about one thing: «إنفيديا» and «طرح»
  // stand in stories that share a tag, «يهبط» and «سهم» in stories of every market (the share of its stories that carry
  // its commonest tag).
  const tagsOfWord = new Map();
  for (const p of pieces.values()) for (const w of p.words) {
    if (!tagsOfWord.has(w)) tagsOfWord.set(w, new Map());
    const counts = tagsOfWord.get(w);
    // A subject's tags count as one («الغاز الطبيعي», «الغاز المسال»).
    // A place is no subject: «ريال» stands only in Saudi stories, and says nothing of which.
    const keys = new Set([...p.tags].filter((t) => !GENERIC_TAGS.has(t) && !PLACE_TAGS.has(t)).map((t) => {
      const s = subjectOfTag(t);
      return s ? `${s.section}/${s.id}` : t;
    }));
    for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const n = Math.max(2, all.length);
  const weights = new Map();
  for (const [w, count] of df) {
    const cohesion = count < 2 ? 1 : Math.max(0, ...tagsOfWord.get(w).values()) / count;
    weights.set(w, Math.log(n / count) * cohesion);
  }
  const weight = (w) => weights.get(w) ?? 0;

  // A name told of many countries: most of its headlines name a country, and no country holds more than half of them
  // («مؤشر مديري المشتريات», «صندوق النقد الدولي», «موديز»; not «أرامكو», «إنفيديا», «البنك المركزي الأوروبي»).
  const spread = new Map();
  for (const [t, ids] of tagStories) {
    const placed = ids.map((id) => pieces.get(id).titlePlaces).filter((p) => p.size);
    if (placed.length < 3 || placed.length < ids.length / 2) { spread.set(t, false); continue; }
    const counts = new Map();
    for (const p of placed) for (const k of p) counts.set(k, (counts.get(k) ?? 0) + 1);
    spread.set(t, Math.max(...counts.values()) / placed.length <= 0.5);
  }

  // Who cites whom: a hub piece's sources of ours, the first of them its principal story.
  const cites = new Map();
  for (const a of all) {
    const ours = a.data.sources.filter((s) => s.url.startsWith("/")).map((s) => byHref.get(s.url.replace(/\/?$/, "/"))).filter(Boolean);
    ours.forEach((b, i) => {
      const key = `${a.id}>${b.id}`;
      if (!cites.has(key)) cites.set(key, i === 0 ? "first" : "later");
    });
  }

  // A tag is a name when it is a file of its own and no subject, place, region or section.
  // One carried by more than one story in twenty is a beat rather than a name («ترامب», «الاحتياطي الفيدرالي»): its stories
  // are joined by their words or not at all.
  const broad = Math.max(3, Math.floor(all.length / 20));
  const isName = (t) => isFileTag(t) && !subjectOfTag(t) && !PLACE_TAGS.has(t) && !GROUPINGS.has(t) && !GENERIC_TAGS.has(t) && (tagStories.get(t)?.length ?? 0) <= broad;
  // A name is in a headline when two of its words stand there together as they stand in the name (its one word, for a
  // name of one), one of them not a place: «دبي الإسلامي» for «بنك دبي الإسلامي», never «بنك» alone for «بنك إنجلترا»,
  // nor «البنك الدولي» in «البنك التجاري الدولي».
  const nameWords = new Map();
  const nameIn = (t, seq) => {
    if (!nameWords.has(t)) nameWords.set(t, headlineSeq(t));
    const words = nameWords.get(t);
    if (!words.length) return false;
    const need = Math.min(words.length, 2);
    for (let i = 0; i + need <= words.length; i++) {
      for (let j = 0; j + need <= seq.length; j++) {
        let k = 0;
        while (i + k < words.length && j + k < seq.length && words[i + k] === seq[j + k]) k++;
        if (k >= need && words.slice(i, i + k).some((w) => !isPlaceWord(w))) return true;
      }
    }
    return false;
  };

  // The names each headline names, read once: a name's words point to it, and only those found are tried.
  const byWord = new Map();
  for (const t of tagStories.keys()) {
    if (!isName(t)) continue;
    nameIn(t, []);
    for (const w of nameWords.get(t)) {
      if (!byWord.has(w)) byWord.set(w, new Set());
      byWord.get(w).add(t);
    }
  }
  const naming = new Map();
  for (const p of pieces.values()) {
    p.names = new Set();
    for (const w of p.raw) for (const t of byWord.get(w) ?? []) if (!p.names.has(t) && nameIn(t, p.seq)) p.names.add(t);
    for (const t of p.names) naming.set(t, (naming.get(t) ?? 0) + 1);
  }
  // A name is a name when the headlines that say it mostly carry it as a tag: «أنثروبيك», «إنفيديا». A phrase that
  // headlines say of everything is a theme («أرباح الربع الثالث» in every quarterly result and the euro area's growth,
  // «حرب إيران» in an airline's profit and a bank's provisions), and joins nothing by itself.
  for (const p of pieces.values()) {
    for (const t of p.names) {
      const said = naming.get(t);
      const tagged = (tagStories.get(t) ?? []).filter((id) => pieces.get(id).names.has(t)).length;
      if (said >= 3 && tagged / said < 0.6) p.names.delete(t);
    }
  }

  // A rare file both stories carry, in a country both headlines name, joins them though no headline names the file: Morocco's budget guidelines
  // and its wage-tax proposal («الدعم الاجتماعي»), two months of Saudi trade («الميزان التجاري»), the Bank of Japan's
  // yen. Rare: one story in fifty.
  const rare = Math.max(3, Math.floor(all.length / 50));
  const rareTags = new Set([...tagStories].filter(([t, ids]) => ids.length <= rare && isFileTag(t) && !subjectOfTag(t) && !PLACE_TAGS.has(t) && !GROUPINGS.has(t) && !GENERIC_TAGS.has(t)).map(([t]) => t));

  index = { pieces, byHref, weight, spread, cites, rareTags, nameWords: (t) => nameWords.get(t) };
  cache.set(all, index);
  return index;
}

/** sameEvent() over two indexed pieces, their words and places read once. */
function samePieces(x, y) {
  if (Math.abs(x.time - y.time) > 48 * 36e5) return false;
  if (x.titlePlaces.size && y.titlePlaces.size && ![...x.titlePlaces].some((p) => y.titlePlaces.has(p))) return false;
  let shared = 0;
  for (const w of x.raw) if (y.raw.has(w)) shared++;
  return shared >= 4 && shared / Math.min(x.raw.size, y.raw.size) >= 0.6;
}

// A company's or an institution's stories within three weeks of each other, on one subject or with more than the name
// in common, are one running story (Anthropic's offering, told over ten days in five stories; Nvidia's chief leaving and
// coming back; DIP Holding's offering announced and priced 16 days apart).
const RUNNING_DAYS = 21;

/**
 * How much of what a lesson teaches the story `x` tells: the weight of the story's headline words found in the lesson's
 * headline or standfirst, the names in either headline left out. A lesson answers one question about one event, so
 * the name it was asked of says nothing: of the 29 lessons the rule of 2026-12-14 put under stories they do not cite, ten
 * were wrong and nine of those stood first in the text (Italy's fine on Meta under a lesson on its shares without a vote,
 * three of QatarEnergy's deals under one on a customer's claim, Morgan Stanley's advice under JPMorgan's index by
 * «مورغان»), each sharing a name and less than WEAK besides it.
 */
function teaches(index, x, lesson) {
  const ofNames = new Set([...x.names, ...lesson.names].flatMap((t) => index.nameWords(t).map(stem)));
  let told = 0;
  for (const w of x.words) if (lesson.about.has(w) && !ofNames.has(w)) told += index.weight(w);
  return told;
}

/** The evidence that `x` and `y` are one thread, and how strong. */
function evidence(index, x, y) {
  const { weight, spread, cites, rareTags, nameWords } = index;
  const citeXY = cites.get(`${x.a.id}>${y.a.id}`);
  const citeYX = cites.get(`${y.a.id}>${x.a.id}`);
  const cite = citeXY ?? citeYX;
  let overlap = 0;
  let sharedWords = 0;
  for (const w of x.words) if (y.words.has(w)) { overlap += weight(w); if (weight(w) >= 2.5) sharedWords++; }
  // Cited first, or cited with two of the rarer words of both headlines: the piece is about this story.
  const principal = cite === "first" || (cite && sharedWords >= 2);
  const same = samePieces(x, y);
  const place = [...x.places].some((p) => y.places.has(p));
  // Two stories each of its own country: the words they share are an indicator's or a market's, not one story's.
  const apart = x.places.size > 0 && y.places.size > 0 && !place;
  let names = 0;
  let spreadNames = 0;
  const subjects = new Set();
  const ofNames = new Set();
  // A country both headlines name: a rare file counts only there («إيران» among a European gas story's tags tied it to
  // Brent's fall on Iran talks by «أسواق الطاقة»).
  const titled = [...x.titlePlaces].some((p) => y.titlePlaces.has(p));
  let files = 0;
  // Files both carry, of any size: a name and its market («بنك القاهرة», «البورصة المصرية») tell one thread as a
  // subject does.
  let filesShared = 0;
  for (const t of x.tags) {
    if (!y.tags.has(t)) continue;
    const s = subjectOfTag(t);
    if (s) subjects.add(`${s.section}/${s.id}`);
    else {
      if (titled && rareTags.has(t) && !(x.names.has(t) && y.names.has(t))) files++;
      if (isFileTag(t) && !PLACE_TAGS.has(t) && !GROUPINGS.has(t) && !GENERIC_TAGS.has(t)) filesShared++;
    }
  }
  // A name either story carries and both headlines name, whatever spelling the other's tag took («دي آي بي هولدينغ»,
  // «دي أي بي هولدينغ»), or none: «ميغاسبيد»'s blacklisting names Nvidia.
  for (const t of x.names) {
    if (!y.names.has(t) || !(x.tags.has(t) || y.tags.has(t))) continue;
    spread.get(t) ? spreadNames++ : names++;
    for (const w of nameWords(t)) ofNames.add(stem(w));
  }
  const named = names > 0 || files > 0 || (spreadNames > 0 && place);
  // What the headlines share besides the name.
  let besides = 0;
  for (const w of x.words) if (y.words.has(w) && !ofNames.has(w)) besides += weight(w);
  const running = named && Math.abs(x.time - y.time) <= RUNNING_DAYS * 864e5 && (subjects.size > 0 || besides >= 2 || filesShared >= 2);
  const qualifies =
    principal || same || named || (cite && (subjects.size > 0 || overlap >= WEAK)) ||
    (!apart && ((overlap >= STRONG && (place || subjects.size > 0 || (!x.places.size && !y.places.size))) || (subjects.size > 0 && overlap >= 6) || (subjects.size >= 2 && place && overlap >= WEAK)));
  // Strong: one story's thread (its explanation, its sequel, the same company's fortnight), not only a name in common.
  const strong = principal || same || running || (!apart && overlap >= STRONG && (named || place || subjects.size > 0));
  const score = (principal ? 10 : cite ? 3 : 0) + (same ? 6 : 0) + names * 3 + files * 2 + (named ? spreadNames * 2 : 0) + Math.min(overlap, 14) * 0.6 + subjects.size + (place ? 1 : 0);
  return { qualifies, strong, score, principal, cite: Boolean(cite), same, named, overlap, place, subjects: subjects.size };
}

/**
 * The stories to print under `article`, best first, at most `n`; none when nothing qualifies. `exclude` holds ids
 * never to print (the stories the piece cites, which its foot lists). With `explain`, each comes with its evidence.
 */
export function relatedStories(article, all, { n = 4, exclude = new Set(), days = RELATED_DAYS, explain = false } = {}) {
  const index = indexOf(all);
  const self = index.pieces.get(article.id) ?? indexOf([...all, article]).pieces.get(article.id);
  // A hub piece answers for the story it was written about too: its siblings and its sequels are that story's.
  const anchors = [self];
  if (self.role !== "news" && article.data.kind !== "weekly") {
    const first = article.data.sources.find((s) => s.url.startsWith("/"));
    const story = first && index.byHref.get(first.url.replace(/\/?$/, "/"));
    if (story && index.pieces.has(story.id)) anchors.push(index.pieces.get(story.id));
  }
  const span = days * 864e5;
  const found = [];
  for (const piece of index.pieces.values()) {
    if (piece.a.id === article.id || exclude.has(piece.a.id) || anchors.some((x) => x.a.id === piece.a.id)) continue;
    // The same event filed again is the story twice, not a story to read next.
    if (piece.role === "news" && anchors.some((x) => x.role === "news" && samePieces(x, piece))) continue;
    let best;
    for (const anchor of anchors) {
      const ev = evidence(index, anchor, piece);
      if (ev.qualifies && (!best || ev.score > best.score)) best = ev;
    }
    if (!best) continue;
    if (!best.cite && Math.abs(piece.time - self.time) > span) continue;
    // Under a news story only: two lessons on one subject are each other's next page whatever their headlines share.
    if (self.role === "news" && piece.role === "explain" && !best.cite && teaches(index, self, piece) < WEAK) continue;
    const later = piece.time > self.time;
    const tier = !best.strong ? 5 : piece.role === "explain" ? 1 : piece.role === "analysis" ? 3 : later ? 2 : 4;
    found.push({ a: piece.a, tier, ev: best, gap: Math.abs(piece.time - self.time) });
  }
  found.sort((x, y) => x.tier - y.tier || y.ev.score - x.ev.score || x.gap - y.gap);
  const chosen = [];
  let weak = 0;
  for (const f of found) {
    if (chosen.length >= n) break;
    // One event once: a second telling of an event already listed adds nothing.
    if (chosen.some((c) => c.a.data.kind === "news" && f.a.data.kind === "news" && samePieces(index.pieces.get(c.a.id), index.pieces.get(f.a.id)))) continue;
    if (f.tier === 5) {
      if (weak >= WEAK_MAX || chosen.length >= 2) continue;
      weak++;
    }
    chosen.push(f);
  }
  return explain ? chosen : chosen.map((f) => f.a);
}
// For the audit scripts: the index the module reads.
export const relatedIndex = (all) => indexOf(all);
