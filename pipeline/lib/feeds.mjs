import { XMLParser } from "fast-xml-parser";
import { USER_AGENT, askDeclared, canonicalUrl, decodeText, declaredFor, fetchPublic, hoursSince, readCapped, safeIsoDate, stripHtml, truncate } from "./util.mjs";

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  cdataPropName: "__cdata",
  textNodeName: "#text",
  processEntities: true,
  htmlEntities: true,
});

/** Every text inside an element, its own and its children's, attributes left out. */
function deepText(node) {
  if (node == null) return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(deepText).join(" ");
  // The element's own text first: the parser keeps it apart from its children («Retail trade,» and «September 2026»).
  if (typeof node === "object") return [node["#text"], ...Object.entries(node).filter(([k]) => !k.startsWith("@_") && k !== "#text").map(([, v]) => v)].map(deepText).filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  return "";
}

function textOf(node) {
  if (node == null) return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return textOf(node[0]);
  if (typeof node === "object") {
    // Atom's `type="xhtml"` puts the text in a <div> with its own markup: Statistics Canada's «The Daily» titles each
    // release «Retail trade, <span>September 2026</span>», and every entry read as untitled (2026-11-21).
    if (node["@_type"] === "xhtml") return deepText(node);
    if (node.__cdata != null) return textOf(node.__cdata);
    if (node["#text"] != null) return textOf(node["#text"]);
    if (node["@_href"]) return String(node["@_href"]);
  }
  return "";
}

function atomLink(entry) {
  const links = Array.isArray(entry.link) ? entry.link : entry.link ? [entry.link] : [];
  const alternate = links.find((l) => typeof l === "object" && (!l["@_rel"] || l["@_rel"] === "alternate"));
  return textOf(alternate ?? links[0]);
}

function asArray(value) {
  if (value == null) return [];
  return Array.isArray(value) ? value : [value];
}

/**
 * The Italian months an English reader does not know («ven, 25 dic 2026 06:30:00 GMT»). Sky TG24's feed was added in
 * November, whose name is one in both, and lost every item from 1 December: 100 of 100 undated (2026-12-25).
 */
const IT_MONTHS = { gen: "Jan", mag: "May", giu: "Jun", lug: "Jul", ago: "Aug", set: "Sep", ott: "Oct", dic: "Dec" };
const AR_MONTHS = { يناير: 1, فبراير: 2, مارس: 3, أبريل: 4, ابريل: 4, إبريل: 4, مايو: 5, يونيو: 6, يوليو: 7, أغسطس: 8, اغسطس: 8, سبتمبر: 9, أكتوبر: 10, اكتوبر: 10, نوفمبر: 11, ديسمبر: 12 };

/**
 * A date that names no zone, given the publisher's own (`zone` on its source, «+05:30»), else UTC. JavaScript reads
 * such a date in the reading machine's own time: the Reserve Bank of India prints «Mon, 09 Nov 2026 18:55:00», which
 * GitHub's runners read five and a half hours newer than it was and the owner's laptop otherwise again (2026-11-10;
 * of 87 feeds read that day it was the only one).
 */
const RFC_NO_ZONE = /^(?:[A-Za-z]{3},\s*)?\d{1,2}\s+[A-Za-z]{3}\s+\d{4}\s+\d{1,2}:\d{2}(?::\d{2})?$/;
const ISO_NO_ZONE = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/;
export function zonedDate(value, zone = "+00:00") {
  const s = String(value ?? "").trim();
  if (RFC_NO_ZONE.test(s)) return `${s} ${zone.replace(":", "")}`;
  if (ISO_NO_ZONE.test(s)) return `${s.replace(" ", "T")}${zone}`;
  return s;
}
const isoDate = (value, zone) => safeIsoDate(value ? zonedDate(value, zone) : value);

/**
 * A feed date, in the standard forms, in Italian, or in Arabic as اليوم السابع writes it («الخميس، 24 سبتمبر 2026 12:00 ص»),
 * read at +03:00 (the Gulf, and Cairo in summer); an hour either way does not move an item across the 36-hour
 * freshness line. Undated items are dropped by the reader, so a date it cannot read costs the whole feed.
 */
function feedDate(value, zone) {
  const standard = isoDate(value, zone);
  if (standard || !value) return standard;
  const it = String(value).match(/^(?:\p{L}{3,9},?\s+)?(\d{1,2})\s+([a-z]{3})[a-z]*\.?\s+(\d{4}\b.*)$/iu);
  if (it && IT_MONTHS[it[2].toLowerCase()]) return isoDate(`${it[1]} ${IT_MONTHS[it[2].toLowerCase()]} ${it[3]}`, zone);
  const m = String(value).match(/(\d{1,2})\s+([^\s\d،,]+)\s+(\d{4})(?:\s+(\d{1,2}):(\d{2})\s*([صم])?)?/);
  const month = m && AR_MONTHS[m[2]];
  if (!month) return null;
  let hour = Number(m[4] ?? 0);
  if (m[6] === "م" && hour < 12) hour += 12;
  if (m[6] === "ص" && hour === 12) hour = 0;
  const pad = (n) => String(n).padStart(2, "0");
  return safeIsoDate(`${m[3]}-${pad(month)}-${pad(m[1])}T${pad(hour)}:${m[5] ?? "00"}:00+03:00`);
}

const decoded = (url) => {
  try {
    return decodeURI(url);
  } catch {
    return url;
  }
};

/** A link as some feeds print it: «>http://www.alriyadh.com/2207847» (الرياض, 2026-09-24), with the tag's «>» doubled. */
const cleanLink = (url) => String(url ?? "").trim().replace(/^[>\s]+/, "");

function normalizeItems(doc, zone) {
  if (doc?.rss?.channel) {
    return asArray(doc.rss.channel.item).map((item) => ({
      title: stripHtml(textOf(item.title)),
      url: cleanLink(textOf(item.link) || textOf(item.guid)),
      summary: stripHtml(textOf(item["content:encoded"]) || textOf(item.description)),
      publishedAt: feedDate(textOf(item.pubDate) || textOf(item["dc:date"]), zone),
      categories: asArray(item.category).map(textOf).filter(Boolean),
    }));
  }
  if (doc?.feed) {
    return asArray(doc.feed.entry).map((entry) => ({
      title: stripHtml(textOf(entry.title)),
      url: atomLink(entry),
      summary: stripHtml(textOf(entry.summary) || textOf(entry.content)),
      publishedAt: isoDate(textOf(entry.published) || textOf(entry.updated), zone),
      categories: asArray(entry.category).map((c) => c?.["@_term"] ?? textOf(c)).filter(Boolean),
      // A paper's authors as its repository records them (2026-10-24: the page text kept only the first author's
      // credit block, and a reading of a two-author paper named one).
      authors: asArray(entry.author).map((a) => stripHtml(textOf(a?.name))).filter(Boolean),
    }));
  }
  // A Google News sitemap (2026-10-22, Independent Arabia): the list of a site's last two days of articles that it
  // publishes for crawlers, named in its robots.txt. Titles and dates only; the article page gives the rest.
  // The namespace's prefix is the site's choice: El Mostrador writes «n:news» (2026-11-21), so the element is found by
  // its local name.
  if (doc?.urlset) {
    const local = (obj, name) => obj && typeof obj === "object" ? obj[Object.keys(obj).find((k) => k === name || k.endsWith(`:${name}`))] : undefined;
    return asArray(doc.urlset.url)
      .filter((entry) => local(entry, "news"))
      .map((entry) => ({
        title: stripHtml(textOf(local(local(entry, "news"), "title"))),
        url: textOf(entry.loc),
        summary: "",
        publishedAt: isoDate(textOf(local(local(entry, "news"), "publication_date")), zone),
        categories: [],
      }));
  }
  const rdf = doc?.["rdf:RDF"];
  if (rdf) {
    return asArray(rdf.item).map((item) => ({
      title: stripHtml(textOf(item.title)),
      url: textOf(item.link) || item["@_rdf:about"],
      summary: stripHtml(textOf(item.description)),
      publishedAt: isoDate(textOf(item["dc:date"]), zone),
      categories: [],
    }));
  }
  return [];
}

/** A web page answered where a feed was asked for: HTML by its type or its opening, with no feed or sitemap element. */
export function servedPageForFeed(raw, response) {
  const head = String(raw ?? "").slice(0, 4000);
  const type = String(response?.headers?.get?.("content-type") ?? "");
  if (/<(?:rss|feed|rdf:RDF|urlset|sitemapindex)[\s>]/i.test(head)) return false;
  return /text\/html/i.test(type) || /^\s*(?:<!doctype html|<html[\s>])/i.test(head);
}

/**
 * Fetches and normalizes one feed. Returns [] on any failure (the run must never
 * die because a single publisher is down). `onRead` hears, from a feed that answered and parsed, the date of its
 * newest item of any age (null when none is dated): a feed that answers but has stopped moving gives "0 fresh items"
 * run after run and nothing else, which is how Sky News Arabia's business feed sat frozen for two days after its desk
 * moved to snabusiness.com on 2026-10-29, and cnbc-finance for ten (scripts/editor-precheck.mjs reads the record).
 */
/** A feed's places: its newest items first (the undated last, in the feed's order), never one `skip` names. */
export function feedShare(items, { max = 40, skip = null } = {}) {
  const at = (item) => Date.parse(item.publishedAt ?? "") || 0;
  return items.filter((item) => !skip?.(item)).map((item, i) => ({ item, i })).sort((x, y) => at(y.item) - at(x.item) || x.i - y.i).map(({ item }) => item).slice(0, max);
}

/** `skip(item)`: an item the newsroom has already used or decided on, which takes none of the feed's places. */
export async function fetchFeed(source, { maxAgeHours = 36, log = () => {}, onRead = null, skip = null } = {}) {
  try {
    // `hourKey`: a publisher whose own cache stopped refreshing (Independent Arabia, 2026-10-22: Cloudflare served a
    // feed 65 hours old to every reader, browsers included) is asked once an hour under a new key, which its cache has
    // not seen. Our reader still names itself; a reader asks no more than once an hour.
    const hour = new Date().toISOString().slice(0, 13).replace(/\D/g, "");
    const url = source.hourKey ? `${source.url}${source.url.includes("?") ? "&" : "?"}t=${hour}` : source.url;
    const ask = () =>
      fetchPublic(
        url,
        {
          headers: {
            "user-agent": USER_AGENT,
            accept: "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5",
          },
          redirect: "follow",
        },
        25000,
      );
    let response = await ask();
    if (!response.ok) {
      log(`feed ${source.id}: HTTP ${response.status}`);
      return [];
    }
    // Read only so far: a body past the cap is cut off as it arrives (readCapped()), never held whole first.
    let { bytes, cut } = await readCapped(response, 8_000_000);
    let raw = decodeText(bytes, response.headers.get("content-type"));
    // A web page where a feed was asked for: Moneycontrol gives its news sitemap only to a reader that names itself a bot,
    // and the plain name a story's page, 200 and no error (2026-11-21). The feed is asked for once more under the declared
    // name (util.mjs), which this host then gets for the rest of the run.
    if (servedPageForFeed(raw, response) && !declaredFor(url)) {
      askDeclared(url);
      response = await ask();
      if (!response.ok) {
        log(`feed ${source.id}: HTTP ${response.status} under the declared name`);
        return [];
      }
      ({ bytes, cut } = await readCapped(response, 8_000_000));
      raw = decodeText(bytes, response.headers.get("content-type"));
      log(`feed ${source.id}: a web page under the plain name; read under the declared name`);
    }
    if (cut || raw.length > 4_000_000) {
      log(`feed ${source.id}: oversized response`);
      return [];
    }
    const doc = parser.parse(raw);
    const pathFilter = source.pathFilter ? new RegExp(source.pathFilter, "i") : null;
    const excludePath = source.excludePath ? new RegExp(source.excludePath, "i") : null;
    // `excludeTitle`: a feed whose addresses say nothing of the item (the Reserve Bank of India's press releases are all
    // «BS_PressReleaseDisplay.aspx?prid=…», ten of them a day, nearly all auctions and money-market notices, 2026-11-09)
    // is filtered by its titles.
    const excludeTitle = source.excludeTitle ? new RegExp(source.excludeTitle, "i") : null;
    const limitHours = source.maxAgeHours ?? maxAgeHours;
    const kept = normalizeItems(doc, source.zone)
      .filter((item) => item.title && item.url && /^https?:\/\//i.test(item.url))
      .map((item) => ({
        ...item,
        url: canonicalUrl(item.url),
        // Research feeds carry a whole abstract in the summary; `summaryChars` lets them keep it.
        summary: truncate(item.summary, source.summaryChars ?? 1200),
        sourceId: source.id,
      }))
      // An Arabic address is percent-encoded («/node/660964/%D8%A7…»): the filter reads it decoded too.
      .filter((item) => !pathFilter || pathFilter.test(item.url) || pathFilter.test(decoded(item.url)) || pathFilter.test(item.categories.join(" ")))
      .filter((item) => !excludePath || !(excludePath.test(item.url) || excludePath.test(decoded(item.url))))
      .filter((item) => !excludeTitle || !excludeTitle.test(item.title))
      // A PDF cannot be read as a page; a working-paper series that links only to PDFs sets `allowPdf` and is read from its abstract.
      .filter((item) => source.allowPdf || !item.url.toLowerCase().endsWith(".pdf"));
    // A date days ahead is a typo or a scheduled post, never "new"; a few hours ahead is local time labelled GMT.
    const ahead = (item) => Date.parse(item.publishedAt ?? "") > Date.now() + 6 * 3_600_000;
    const dated = kept.filter((item) => !ahead(item)).map((item) => Date.parse(item.publishedAt ?? "")).filter((t) => Number.isFinite(t));
    onRead?.({ newestAt: dated.length ? new Date(Math.max(...dated)).toISOString() : null, items: kept.length });
    // An undated item has no age and cannot be "fresh": it is dropped (hoursSince(null) is Infinity). A feed that lists
    // only its newest items and dates none keeps them (`undatedFresh`): NBER's working papers, every one of which had been
    // dropped since the feed was added on 2026-09-12 (2026-11-10).
    // …and is not offered to the editor: its age is negative, so it passed as fresh, took a place of the feed's share
    // and sorted ahead of every real item (2026-11-22).
    // The feed's places go to its newest items it has not given before: taken in the feed's own order, a feed listing
    // stories of eight hours, six hours and thirty minutes gave a limit of two the two oldest, and items the newsroom
    // had already used held places they could not fill (2026-11-23). Undated items keep the feed's order, last.
    const items = feedShare(kept.filter((item) => !ahead(item)).filter((item) => (source.undatedFresh && !item.publishedAt) || hoursSince(item.publishedAt) <= limitHours), { max: source.maxItems ?? 40, skip });
    log(`feed ${source.id}: ${items.length} fresh items`);
    return items;
  } catch (error) {
    log(`feed ${source.id}: ${error.message}`);
    return [];
  }
}
