import { existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import YAML from "yaml";
import { boxFacts } from "./keyfacts.mjs";
import { hoursSince, sha1, slugifyLatin, wordCount } from "./util.mjs";

export const ARTICLES_DIR = path.join(process.cwd(), "content", "articles");

/** A fully rechecked style refresh keeps the original address/date; its reason stays in the run audit. */
export function mergeNewsRefresh(original, generated, { note, at = new Date().toISOString() }) {
  const split = (raw) => String(raw).replace(/\r\n/g, "\n").match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  const oldParts = split(original), newParts = split(generated);
  if (!oldParts || !newParts || !String(note ?? "").trim()) throw new Error("refresh requires two valid articles and an editorial note");
  const old = YAML.parse(oldParts[1]), fresh = YAML.parse(newParts[1]);
  if (old.kind !== "news" || fresh.kind !== "news" || old.slug !== fresh.slug || old.section !== fresh.section) throw new Error("refresh must keep the news article's identity and section");
  const data = { ...old, ...fresh, slug: old.slug, publishedAt: old.publishedAt, updatedAt: at,
    image: old.image ?? null, corrections: old.corrections ?? [] };
  delete data.updates;
  if (data.models && old.models) data.models.vision = old.models.vision ?? null;
  // A refresh cannot turn a live story into a draft or change an editor's cover choice.
  for (const key of ["draft", "featured"]) {
    if (Object.hasOwn(old, key)) data[key] = old[key]; else delete data[key];
  }
  return `---\n${YAML.stringify(data, { lineWidth: 0 }).trimEnd()}\n---\n\n${newParts[2].trim()}\n`;
}

/**
 * An explainer or a paper reading written again by today's writers (pipeline/run.mjs --mode=rewrite; the owner, 2026-10-24:
 * "rewrite the 24 old explainers and 4 old readings with the new writers, keeping their addresses"): the new text under the
 * old address and date, the old photograph and correction notes kept (the new pick is used only where there was none), and
 * `updatedAt` stamped, which the site prints nowhere but the page's metadata.
 */
export function mergeRewrite(original, generated, { at = new Date().toISOString() } = {}) {
  const split = (raw) => String(raw).replace(/\r\n/g, "\n").match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  const oldParts = split(original), newParts = split(generated);
  if (!oldParts || !newParts) throw new Error("a rewrite needs two valid articles");
  const old = YAML.parse(oldParts[1]), fresh = YAML.parse(newParts[1]);
  if (old.kind !== fresh.kind || old.section !== fresh.section) throw new Error("a rewrite keeps the piece's kind and section");
  const data = { ...fresh, slug: old.slug, publishedAt: old.publishedAt, updatedAt: at, image: old.image ?? fresh.image ?? null, corrections: old.corrections ?? [] };
  if (old.image && data.models) data.models.vision = old.models?.vision ?? null;
  for (const key of ["draft", "featured"]) {
    if (Object.hasOwn(old, key)) data[key] = old[key]; else delete data[key];
  }
  return `---\n${YAML.stringify(data, { lineWidth: 0 }).trimEnd()}\n---\n\n${newParts[2].trim()}\n`;
}

export function buildSlug(draft, story) {
  const base = slugifyLatin(draft.slug) || slugifyLatin(story?.headlineHint) || "story";
  const suffix = sha1(`${draft.title}|${new Date().toISOString().slice(0, 10)}`).slice(0, 6);
  const slug = `${base}-${suffix}`;
  // Never overwrite a published file: two pieces with one title on one day get numbered.
  let out = slug;
  for (let n = 2; existsSync(path.join(ARTICLES_DIR, `${out}.md`)); n += 1) out = `${slug}-${n}`;
  return out;
}

export function readingMinutes(draft) {
  const words = wordCount(`${draft.lede}\n${draft.body}\n${draft.whyItMatters}`);
  return Math.max(1, Math.round(words / 180));
}

/** The kinds of piece the newsroom files: news stories, explainers, house analyses and readings of research papers. */
// «في العمق» (feature) joined on 2026-09-24; its first test run was lost at this very line, after passing every check.
// «الفكر الاقتصادي» (idea) joined on 2026-11-20: one economist's idea a week (lib/ideas.mjs).
export const KINDS = new Set(["news", "explainer", "idea", "analysis", "paper", "weekly", "feature"]);

/** Serializes an article as Markdown with YAML frontmatter. `kind` is "news" (default), "explainer", "analysis" or "paper". */
/** `pending: true` writes the article as a draft: it stays out of the built site until the editor publishes it. */
export function serializeArticle({ draft, slug, section, sources, image, models, quality, kind = "news", publishedAt, pending = false, deskedAt = null, format = "full", idea = null }) {
  if (!KINDS.has(kind)) throw new Error(`unknown article kind "${kind}" (${[...KINDS].join(", ")})`);
  const frontmatter = {
    title: draft.title,
    subtitle: draft.subtitle,
    slug,
    section,
    kind,
    // "short": a short story (lib/editorial.mjs SHORT_STORY), never the cover's lead; a developed report has no field.
    ...(format === "short" ? { format } : {}),
    publishedAt: publishedAt ?? new Date().toISOString(),
    lede: draft.lede,
    // The last word on the box, whatever path the draft came by (a repair, a revision): figures only under «الأرقام».
    keyFacts: boxFacts(draft.keyFacts, kind),
    whyItMatters: draft.whyItMatters,
    tags: draft.tags,
    regions: draft.regions,
    readingMinutes: readingMinutes(draft),
    chart: draft.chart ?? null,
    table: draft.table ?? null,
    // An explainer's worked example and diagram (lib/lesson.mjs), drawn by the site; nothing for other pieces.
    ...(draft.worked ? { worked: draft.worked } : {}),
    // An idea piece's drawing of its idea's own time, when the newsroom chose one (lib/exhibit-desk.mjs, 2026-11-22).
    ...(kind === "idea" && draft.exhibit ? { exhibit: draft.exhibit } : {}),
    ...(draft.diagram ? { diagram: draft.diagram } : {}),
    // An idea piece's record from the catalogue (lib/ideas.mjs ideaRecord): who, when, which field; the field map counts it.
    ...(kind === "idea" && idea ? { idea } : {}),
    image: image
      ? {
          url: image.url,
          width: image.width,
          height: image.height,
          alt: image.alt,
          credit: image.credit,
          license: image.license,
          licenseUrl: image.licenseUrl || undefined,
          pageUrl: image.pageUrl,
          // A handout (lib/images.mjs): the report it was found in, kept for the record and never printed.
          foundOn: image.foundOn || undefined,
          // A city's business district (lib/images.mjs hubPhoto()): its city, which rations the next one; never printed.
          hub: image.hub || undefined,
        }
      : null,
    sources: sources.map((s) => ({
      name: s.sourceName,
      nameEn: s.sourceNameEn,
      title: s.title,
      url: s.url,
      publishedAt: s.publishedAt ?? undefined,
      lang: s.lang,
    })),
    models,
    quality,
    ai: true,
  };
  // The copy desk edited this story on its way in, so no later sweep sends it to the desk again.
  if (deskedAt) frontmatter.deskedAt = deskedAt;
  if (pending) frontmatter.draft = true;
  const yaml = YAML.stringify(frontmatter, { lineWidth: 0 }).trimEnd();
  return `---\n${yaml}\n---\n\n${draft.body.trim()}\n`;
}

/**
 * Loads the metadata and text of existing articles (for dedup, recency, related pieces, and as the
 * material an analysis draws on). `kind` is news, explainer, analysis or paper; `body` is the Markdown text.
 * `draft`: a story written for review and not yet published. The checks for a repeat count it; a hub piece never draws
 * on it (recentNews(), weekStories()): it is not on the site, and a piece citing it linked a page no reader can open
 * (a review of 2026-11-01).
 */
export async function loadExistingArticles() {
  let files = [];
  try {
    files = (await readdir(ARTICLES_DIR)).filter((f) => f.endsWith(".md"));
  } catch {
    return [];
  }
  const out = [];
  for (const file of files) {
    try {
      const raw = await readFile(path.join(ARTICLES_DIR, file), "utf8");
      const match = raw.replace(/\r\n/g, "\n").match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
      if (!match) continue;
      const data = YAML.parse(match[1]);
      out.push({
        file,
        slug: data.slug,
        title: data.title,
        subtitle: data.subtitle ?? "",
        section: data.section,
        kind: data.kind ?? "news",
        draft: data.draft === true,
        format: data.format === "short" ? "short" : "full",
        publishedAt: data.publishedAt,
        lede: data.lede ?? "",
        body: match[2].trim(),
        keyFacts: Array.isArray(data.keyFacts) ? data.keyFacts : [],
        whyItMatters: data.whyItMatters ?? "",
        tags: data.tags ?? [],
        regions: data.regions ?? [],
        imageUrl: data.image?.url ?? null,
        sourceUrls: (data.sources ?? []).map((s) => s.url).filter(Boolean),
        quality: data.quality && typeof data.quality === "object" ? data.quality : null,
        // An idea piece's catalogue entry and field (lib/ideas.mjs): never run twice, and the field map counts it.
        ideaId: data.idea?.id ?? null,
        ideaField: data.idea?.field ?? null,
      });
    } catch {
      /* ignore malformed file */
    }
  }
  return out.sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)));
}

/** News stories of the last 72 hours, newest first, never a draft: the coverage a hub piece (explainer, analysis) is anchored in. */
/**
 * News older than `recent`, for one figure an explainer's answer needs and this week's stories lack (2026-12-22): three weeks
 * back from `at` (a rewrite's own date), the stories of weight (importance 7 or more) first, then the newest, never a draft.
 */
export function olderNews(existing, recent, { at = Date.now(), days = 21, max = 60 } = {}) {
  const shown = new Set(recent.map((a) => a.slug));
  const age = (a) => (at - Date.parse(a.publishedAt)) / 86400000;
  const weight = (a) => Number(a.quality?.importance ?? 0) >= 7;
  return existing
    .filter((a) => a.kind === "news" && !a.draft && !shown.has(a.slug) && age(a) >= 0 && age(a) <= days)
    .sort((x, y) => weight(y) - weight(x) || String(y.publishedAt).localeCompare(String(x.publishedAt)))
    .slice(0, max);
}

export const recentNews = (existing, max) => existing.filter((a) => a.kind === "news" && !a.draft && hoursSince(a.publishedAt) < 72).slice(0, max);

/**
 * The week's stories, strongest first: news and analyses of the last seven days, the top fourteen, never a draft.
 * An analysis carries no importance of its own (the editor scores news), so it weighs what the strongest story it was
 * written from weighs, and half a point for being the paper's own reading; read as a flat 5.5 it stood below every
 * news story at 6, and the three weeks' reviews of the archive cited 14 news stories each and none of the two, six and
 * seven analyses of their weeks (2026-11-23). Three analyses at most, so the review stays a review of the news.
 */
export const WEEK_ANALYSES = 3;
export function weekStories(existing) {
  const bySlug = new Map(existing.map((a) => [a.slug, a]));
  const cited = (a) => (a.sourceUrls ?? []).map((u) => bySlug.get(String(u).match(/^\/articles\/([^/]+)\/?$/)?.[1])).filter(Boolean);
  const importance = (a) => (a.kind === "analysis" ? Math.max(5, ...cited(a).map((s) => s.quality?.importance ?? 5)) + 0.5 : a.quality?.importance ?? 5);
  let analyses = 0;
  return existing
    .filter((a) => (a.kind === "news" || a.kind === "analysis") && !a.draft && hoursSince(a.publishedAt) < 24 * 7)
    .sort((x, y) => importance(y) - importance(x))
    .filter((a) => a.kind !== "analysis" || ++analyses <= WEEK_ANALYSES)
    .slice(0, 14);
}
