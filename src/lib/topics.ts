/**
 * The standing sub-topics of every news section (`src/data/topics.json`): a curated taxonomy, the
 * way a business daily's section menu reads (Banking, Commodities, Currencies…), not the tags the
 * writers happen to have used. A story belongs to a sub-topic when its headline or one of its tags
 * carries one of the sub-topic's terms, compared after Arabic normalisation.
 *
 * Terms match as whole words, through the letters Arabic joins to them («وبالنفط»، «للفائدة»), never inside another
 * word: until 2026-09-27 a bare substring test filed an FAA outage under monetary policy («الفيدرالي» inside «هيئة
 * الطيران الفيدرالية»), a uranium find under oil («خام» in «خام اليورانيوم») and the Saudi pipeline's pumping stations
 * under power («محطات» in «محطاته»). A topic's `titleMatch` terms count only in the headline (a central bank named as
 * a GDP release's source is not a monetary-policy story), and its `exclude` phrases are read out first («كفاءة الوقود»
 * is not a fuel price).
 *
 * The lists were cut on 2026-10-19 (the owner: "i do not think all sections topic are realistic, since there are days
 * when there could be no news about these topics"). The 45 of 13 September were my own guess at a business daily's
 * menu: 6 had never had a story and about 15 more had two or fewer. Read against the live menus of 13 outlets that day
 * (Reuters, the FT, Bloomberg, the WSJ, Asharq Business, Aawsat, Al Arabiya, Sky News Arabia and others): a short list of
 * lasting beats, 4 to 13 an outlet, economy by theme, markets by asset, companies by industry, technology in four
 * (AI, chips, big tech, cyber); no Arab desk has a defence menu, and running stories live outside the menu. So 23
 * remain, defence has none, and a sub-topic is offered in a menu only while we write about it (`menuTopics()`).
 *
 * The same evening the owner went further: "i do not think fuel prices deserve own category, its important, but
 * something like this could maybe fall under oil category. this applies for everything else." Two tests now hold every
 * list: a sub-topic is never a part of another (fuel prices, refining, tankers and OPEC+ are oil; the Gulf exchanges are
 * stocks), and a section is divided along one line only (energy by source, markets by asset, companies by industry,
 * technology by technology: «big tech», a group of companies, was a second line, and so was «Gulf markets», a region).
 * The stories no sub-topic claimed showed three beats the cut had missed: real estate (developers, a dozen stories, an
 * عقارات section on every Arab business site), investment (FDI, economic zones, the Gulf's money abroad; Asharq's
 * تمويل واستثمار) and fintech (wallets, tokenised assets). 22 in all.
 */
// A relative address with its type, so Node reads this module as it stands (the self-test, scripts/pipeline-selftest.mjs).
import topicsData from "../data/topics.json" with { type: "json" };
import { canonicalTag, normalizeArabic } from "./tag-map.mjs";
import type { Article } from "./articles";

// Where a tag leads (one page per subject, 2026-09-27) is decided in tag-map.mjs, shared with the links in story text
// and the redirects of the old tag addresses.
export { canonicalTag, isFileTag, normalizeArabic, subjectOfTag, tagHref } from "./tag-map.mjs";

export interface Topic {
  id: string;
  name: string;
  /** A shorter name for tight places (the front's files row) when the name is long. */
  short?: string;
  /** The writers' tags that are this same subject: their stories from every section are listed on this page, and
   *  their tag pages lead here (one page per subject, below). */
  tags?: string[];
  /** Other names a reader types for this subject, read by the search page alone (2026-12-16): no story is filed by them. */
  search?: string[];
  match: string[];
  titleMatch?: string[];
  exclude?: string[];
  /** Terms that list a story here but lose its trail to any other topic its headline names («تصعيد هرمز يرفع برنت» is oil). */
  weak?: string[];
}

export const TOPICS = topicsData as Record<string, Topic[]>;

export function topicsOf(section: string): Topic[] {
  return TOPICS[section] ?? [];
}

export function getTopic(section: string, id: string): Topic | undefined {
  return topicsOf(section).find((t) => t.id === id);
}

export function topicHref(section: string, id: string): string {
  return `/topics/${section}/${id}/`;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const patterns = new Map<string, RegExp>();
/** A term as whole words, with the letters Arabic joins before it («و»، «ب»، «ل»، «ال»، «لل»). */
function termPattern(term: string): RegExp {
  const n = normalizeArabic(term);
  let re = patterns.get(n);
  if (!re) {
    const forms = n.startsWith("ال") ? `[وفبك]?(?:${escapeRe(n)}|لل${escapeRe(n.slice(2))})` : `[وفبكل]?(?:ال|لل)?${escapeRe(n)}`;
    // Arabic letters only as word edges: «،» «؛» «؟» sit in the same Unicode block and end a word («الفائدة،»).
    re = new RegExp(`(?<![\\u0621-\\u065F\\u066E-\\u06D3\\u06FA-\\u06FFa-z0-9])${forms}(?![\\u0621-\\u065F\\u066E-\\u06D3\\u06FA-\\u06FFa-z0-9])`, "g");
    patterns.set(n, re);
  }
  re.lastIndex = 0;
  return re;
}

/** The text with a topic's excluded phrases read out. */
/** Where a headline's cause or setting begins («… مع رهانات رفع الفائدة», «… مدفوعة بالذكاء الاصطناعي»). */
const CAUSE = /(?:^|\s)(?:مع|بعد|بعدما|بسبب|وسط|إثر|عقب|جراء|جرّاء|على خلفية|في ظل|قبل|قبيل|حين|رغم|بدعم|بفضل|مدفوعة|مدفوعاً)\s/;
function mainClause(title: string): string {
  const at = title.search(CAUSE);
  return at < 0 ? title : title.slice(0, at);
}

function readable(text: string, topic: Topic): string {
  let t = normalizeArabic(text);
  for (const phrase of topic.exclude ?? []) t = t.replace(termPattern(phrase), " ");
  return t;
}

interface Hit {
  score: number;
  at: number;
  length: number;
}

/**
 * How strongly a story belongs to a topic: a term in the headline (3) outranks one in a tag (1, a little more for the
 * writer's first tags); within the headline the earlier term wins, since the desks' headline opens with its event
 * («منطقة اليورو تنمو… بقيادة الصادرات» is growth, not trade). Null when nothing matches.
 */
function hit(article: Article, topic: Topic): Hit | null {
  // Read once per story and topic for the whole build (2026-11-15): the answer rests on the story's headline, tags and
  // the topic's terms alone, and the section bar asks it again on every page (see `topicArticles`).
  let known = hits.get(article);
  if (!known) hits.set(article, (known = new Map()));
  let h = known.get(topic);
  if (h === undefined) known.set(topic, (h = readHit(article, topic)));
  return h;
}
const hits = new WeakMap<Article, Map<Topic, Hit | null>>();

function readHit(article: Article, topic: Topic): Hit | null {
  let best: Hit | null = null;
  const better = (h: Hit) => !best || h.score > best.score || (h.score === best.score && (h.at < best.at || (h.at === best.at && h.length > best.length)));
  const title = readable(article.data.title, topic);
  const weak = new Set(topic.weak ?? []);
  for (const term of [...topic.match, ...(topic.titleMatch ?? []), ...weak]) {
    if (normalizeArabic(term).length < 2) continue;
    const m = termPattern(term).exec(title);
    if (m) {
      const h = { score: weak.has(term) ? 2.5 : 3, at: m.index, length: term.length };
      if (better(h)) best = h;
    }
  }
  article.data.tags.forEach((tag, i) => {
    const text = readable(tag, topic);
    for (const term of [...topic.match, ...weak]) {
      if (normalizeArabic(term).length < 2 || !termPattern(term).test(text)) continue;
      const h = { score: (weak.has(term) ? 0.5 : 1) + (6 - Math.min(i, 5)) / 10, at: Infinity, length: term.length };
      if (better(h)) best = h;
    }
  });
  return best;
}

/** A sub-topic's stories, newest first: the section's stories filed under it, and every story, from any section, that is
 *  about its subject (one page per subject, tag-map.mjs): one of the subject's tags among its first two, or in its
 *  headline. A tag far down the list is a side of the story: the oil page had listed gold's fall below 4,000 dollars, the
 *  Fed's hold and Riyadh airport's reopening, whose tags ended in «النفط» (130 such listings, 2026-10-31). */
export function topicArticles(articles: Article[], section: string, topic: Topic): Article[] {
  // One reading per list of stories, section and topic (2026-11-15). The section bar's panels (`menuTopics`, in
  // Masthead.astro) ask for every sub-topic's stories on every page, and each answer read every headline and tag against
  // every term again: about a second a page over 1,679 pages, a build of 17 to 28 minutes that the deploy's 20-minute limit
  // cut. The list is keyed by the array itself (`getArticles()` hands every page the same one), so another list of
  // stories is read afresh. The answer is shared: never sort or change it in place.
  let lists = topicLists.get(articles);
  if (!lists) topicLists.set(articles, (lists = new Map()));
  let bySection = lists.get(topic);
  if (!bySection) lists.set(topic, (bySection = new Map()));
  let list = bySection.get(section);
  if (!list) bySection.set(section, (list = readTopicArticles(articles, section, topic)));
  return list;
}
const topicLists = new WeakMap<Article[], Map<Topic, Map<string, Article[]>>>();

function readTopicArticles(articles: Article[], section: string, topic: Topic): Article[] {
  const own = new Set((topic.tags ?? []).map(normalizeArabic));
  // The headline is read in whole words and in its main clause only (a review of 2026-10-31): a part of a word put
  // «الصادرات غير النفطية» on the oil page, and a subject in a cause clause put gold's fall «مع رهانات رفع الفائدة» on
  // the monetary page, as pipeline/lib/events.mjs reads a headline's cause for the same reason.
  const about = (a: Article) =>
    a.data.tags.slice(0, 2).some((t) => own.has(normalizeArabic(canonicalTag(t)))) ||
    [...own].some((t) => termPattern(t).test(readable(mainClause(a.data.title), topic)));
  // …and every story whose label above the headline leads here from another section (`borrowedTopic`): a label's page
  // lists the story it stands over.
  return articles.filter((a) => (a.data.section === section && hit(a, topic) !== null) || (own.size > 0 && about(a)) || borrowedTopic(a)?.topic === topic);
}

/**
 * A story no sub-topic of its own section claims takes the subject its headline names from another section's list
 * (2026-11-18, the owner: "does the category types make sense or need better categorization?"). Counted that day: 44 of
 * 88 company stories and 52 of 204 economy stories carried no label, because a section is divided along one line
 * (companies by industry, economy by theme) and the story's subject sat on another section's line: an oil major's
 * results (the subject «النفط» is energy's), an airport's reopening filed under economy («الطيران والنقل» is
 * companies'), a chip maker's buy-back. One page per subject already listed some of them there; now the label says so.
 * Only a term in the headline's main clause counts, the earliest winning: a tag far down or a cause clause names a
 * side of the story, and a label from it would be the «weird category» of 2026-10-20. The article page's trail keeps
 * to the story's own section (`subTopicOf`).
 */
function borrowedTopic(article: Article): { section: string; topic: Topic } | undefined {
  if (borrowed.has(article)) return borrowed.get(article);
  let best: { section: string; topic: Topic } | undefined;
  if (TOPICS[article.data.section] && !subTopicOf(article)) {
    let bestAt = Infinity;
    let bestLength = 0;
    for (const [section, list] of Object.entries(TOPICS)) {
      if (section === article.data.section) continue;
      for (const topic of list) {
        const title = readable(mainClause(article.data.title), topic);
        for (const term of [...topic.match, ...(topic.titleMatch ?? [])]) {
          if (normalizeArabic(term).length < 2) continue;
          const m = termPattern(term).exec(title);
          // …and only among the headline's first four words, where its subject stands: further on, «يوفر ألف وظيفة»
          // had put a logistics park under the labour market and «بعبور الأسمدة» a UN appeal under industry.
          if (m && title.slice(0, m.index).trim().split(/\s+/).filter(Boolean).length < 4 && (m.index < bestAt || (m.index === bestAt && term.length > bestLength))) {
            best = { section, topic };
            bestAt = m.index;
            bestLength = term.length;
          }
        }
      }
    }
  }
  borrowed.set(article, best);
  return best;
}
const borrowed = new WeakMap<Article, { section: string; topic: Topic } | undefined>();

/**
 * The one sub-topic a story sits under in its section's taxonomy, for the trail on its page (الطاقة ›
 * النفط والغاز): the strongest hit (above); ties go to the longer term, then to the taxonomy's order.
 */
export function subTopicOf(article: Article): Topic | undefined {
  let best: Topic | undefined;
  let bestHit: Hit | null = null;
  for (const topic of topicsOf(article.data.section)) {
    const h = hit(article, topic);
    if (!h) continue;
    if (!bestHit || h.score > bestHit.score || (h.score === bestHit.score && (h.at < bestHit.at || (h.at === bestHit.at && h.length > bestHit.length)))) {
      best = topic;
      bestHit = h;
    }
  }
  return best;
}

/**
 * The label above a story's headline (the kicker, on its page and on its cards): its sub-topic in its short name, linking
 * to the sub-topic's page, or none. Since 2026-10-20 (the owner, on «الكهرباء» over a story about gas-fed power plants:
 * "looks for other weird categories you used and try to fix this issue of using unusual categories"), never one of the
 * writers' tags: the tag the headline named first had put 144 different labels over about 260 news stories, «القمة»،
 * «الأمن»، «الحرب»، «توقعات 2026»، «أوباماكير» among them and one subject under four («النفط»، «أسعار النفط»، «برنت»،
 * «خام برنت»). The desks print a category of their own list above a headline, as Reuters and Asharq do; a running story
 * keeps its file among the tag chips.
 */
export function kickerOf(article: Article): { label: string; href: string } | undefined {
  const own = subTopicOf(article);
  const found = own ? { section: article.data.section, topic: own } : borrowedTopic(article);
  return found ? { label: found.topic.short ?? found.topic.name, href: topicHref(found.section, found.topic.id) } : undefined;
}

/** The sub-topics of a section with their story counts, in the taxonomy's order. */
export function topicCounts(articles: Article[], section: string): { topic: Topic; count: number }[] {
  return topicsOf(section).map((topic) => ({ topic, count: topicArticles(articles, section, topic).length }));
}

/** A sub-topic is offered in the menus while it has had MENU_MIN stories in the last MENU_DAYS days. */
export const MENU_MIN = 3;
export const MENU_DAYS = 60;

/**
 * The sub-topics a section's menus offer (the bar's panel, the section page, a topic page's neighbours): those the
 * newsroom is writing about, so a reader is never sent to an empty or stale page, and a beat that grows appears by
 * itself. The pages of the others stay, since a story's trail and tags still lead there. Counts are all-time.
 */
export function menuTopics(articles: Article[], section: string, now = Date.now()): { topic: Topic; count: number }[] {
  const since = now - MENU_DAYS * 864e5;
  return topicsOf(section)
    .map((topic) => ({ topic, items: topicArticles(articles, section, topic) }))
    .filter(({ items }) => items.filter((a) => Date.parse(a.data.publishedAt) >= since).length >= MENU_MIN)
    .map(({ topic, items }) => ({ topic, count: items.length }));
}
