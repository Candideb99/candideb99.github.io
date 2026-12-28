/**
 * Where a published story's own sources disagree (2026-12-28; the owner: "Fix it"). The check before publication marks a
 * sentence "conflict" when one source bears it out and another gives the same thing another figure, and the story rightly
 * runs one of the two. The note stayed in the story's evidence and went nowhere: the analysis of the remittance ban argued
 * that the loss falls on few families because 15% of Somali households receive transfers, while Al Jazeera, a source of the
 * very story it rests on, gives 40 to 60 percent. Nine of the 25 explainers, analyses and weekly reviews of December rest on
 * a story with such a note.
 *
 * Read from the saved evidence (lib/snapshots.mjs), with no model call: under the story for whoever writes from it, and as a
 * source of its own, the other outlet's sentence with its address, for the checks, the critic, the reviser and the check
 * before publication. So a piece that gives the other figure is grounded, and one that hides it can be caught.
 */
import { labelLine } from "./outlets.mjs";
import { loadSnapshot } from "./snapshots.mjs";
import { extractNumbers, sourceNumbers, ungroundedNumbers } from "./util.mjs";

/** At most this many a story: twice the most a December story held once its repeats are joined. */
const PER_STORY = 4;

const squash = (t) => String(t ?? "").replace(/\s+/g, " ").trim();
/** Letters and digits alone: the evidence keeps a sentence as the check read it, the file as the page prints it. */
const bare = (t) => String(t ?? "").replace(/[^\p{L}\p{N}]+/gu, "");
const factLine = (f) => [f?.label, f?.value].filter(Boolean).join(" ");
const textOf = (a) => [a.title, a.subtitle, a.lede, a.body, ...(a.keyFacts ?? []).map(factLine), a.whyItMatters, ...(a.table?.rows ?? []).flat()].filter(Boolean).join("\n\n");

/**
 * A story's disagreements that still stand in it: [{ ours: [our sentences], source: {the other outlet}, says }]. One
 * sentence of an outlet is told once, whatever number of ours it speaks to; a sentence the story no longer carries (cut or
 * corrected after the check) has nothing left to disagree with. A story with no evidence, or none that reads, has none.
 */
export function disagreements(article, { load = loadSnapshot } = {}) {
  let copy = null;
  try {
    copy = article?.slug ? load(article.slug) : null;
  } catch {
    return [];
  }
  const printed = bare(textOf(article ?? {}));
  const found = new Map();
  for (const claim of copy?.claims ?? []) {
    if (claim?.status !== "conflict") continue;
    const source = copy.sources?.[Number(claim.source) - 1];
    const says = squash(claim.quote);
    const ours = squash(claim.sentence);
    if (!source?.url || !says || !ours || !printed.includes(bare(ours))) continue;
    const key = `${claim.source}|${says}`;
    if (!found.has(key)) found.set(key, { ours: [], source, says });
    if (!found.get(key).ours.includes(ours)) found.get(key).ours.push(ours);
  }
  return [...found.values()].slice(0, PER_STORY);
}

/** Whether they differ in a figure: a man's title or a day of the week told two ways chooses no analysis's question. */
export const inFigures = (d) => ungroundedNumbers(d.ours.join("\n"), [d.says], { everyFigure: true }).length > 0;

const nameOf = (s) => [s.nameEn, s.name && s.name !== s.nameEn ? `(${s.name})` : ""].filter(Boolean).join(" ") || "another source";

/** The note under a story, for its writer; empty for a story whose sources agree. */
export function disagreementNote(article, options) {
  const list = disagreements(article, options);
  if (!list.length) return "";
  return `\nWHERE ANOTHER SOURCE OF THIS STORY SAYS OTHERWISE:\n${list.map((d) => `- The story: ${d.ours.map((o) => `«${o}»`).join(" / ")}\n  ${labelLine(d.source).replace(/\n$/, " ")}${nameOf(d.source)}: ${d.says}`).join("\n")}`;
}

/** What the writer does with it, said once under the material, and only when a story carries such a note. */
export const DISAGREE_RULE = `WHERE A STORY'S SOURCES DISAGREE. Beside a story above stands another outlet's passage that gives the same thing another figure or date. A figure so disputed carries no step of the argument by itself: either the step holds for both figures, and the reader is given both, as the range of the estimates or each with the institution that made it, or the piece rests on something else. Which outlet printed which is never told, and the disagreement is a clause where the figure stands, not a subject. Leave alone what can be true together (a price read at another hour, a rounding, another base or scope) and what the piece does not use.`;

/** The same stories as source entries: each other outlet's sentence, with its own address, marked `disagrees`. */
export function disagreementSources(articles, options) {
  const out = [];
  // An analysis read by the week's review may disagree with a story the review reads whole beside it.
  const whole = new Set(articles.map((a) => `/articles/${a.slug}/`));
  for (const a of articles) {
    for (const { source, says, ours } of disagreements(a, options)) {
      if (whole.has(String(source.url).replace(/\/?$/, "/"))) continue;
      const already = out.find((s) => s.url === source.url);
      if (already) {
        if (!already.text.includes(says)) already.text += `\n${says}`;
        already.points.push({ says, ours });
        continue;
      }
      out.push({
        sourceName: source.name ?? source.nameEn,
        sourceNameEn: source.nameEn ?? source.name,
        title: source.title ?? "",
        url: source.url,
        lang: source.lang ?? "en",
        publishedAt: source.publishedAt ?? null,
        // Its own words only, under one line of ours without a figure: a quote the check copies must be the outlet's.
        text: `(One passage of this page, where it says otherwise than خازندار's story «${squash(a.title).replace(/[\d٠-٩][\d٠-٩.,٫]*/g, "…")}».)\n${says}`,
        summary: "",
        disagrees: a.slug,
        points: [{ says, ours }],
      });
    }
  }
  return out;
}

/**
 * Whether a sentence of the piece carries an outlet's own figure: beside the story's figure for the same thing, or with the
 * outlet's others. A figure is looked for with its company, not alone: the first trial gave «ما بين 40 و60%» of households
 * and filed no source for it, since its story has a 60 of its own, a bank's «ما بين 60 و80%» of the transfers (2026-12-28).
 * And figures that stand together in one paragraph of the stories are the stories': asked without that, five published
 * pieces would have credited an outlet they had never been shown.
 */
function carriesFigureOf(sentences, { says, ours }, paragraphs) {
  const year = (n) => /^(?:19|20)\d\d$/.test(n);
  const story = [...extractNumbers(ours.join("\n"))].filter((n) => !year(n));
  const theirs = [...sourceNumbers(says)].filter((n) => !story.includes(n) && !year(n));
  return sentences.some((s) => {
    const here = extractNumbers(s);
    const taken = theirs.filter((n) => here.has(n));
    const beside = story.filter((n) => here.has(n));
    if (!taken.length || !(beside.length || (taken.length > 1 && taken.length === theirs.length))) return false;
    return !paragraphs.some((p) => [...taken, ...beside].every((n) => p.has(n)));
  });
}

/**
 * What is filed under the piece: its stories, and of the outlets that disagree only one the text took a figure from, so
 * its reader finds where the figure stands and the second look reads the page it came from.
 */
export function filedSources(draft, sources, checkSources) {
  const filed = sources.filter((s) => !s.disagrees);
  const others = (checkSources ?? []).filter((s) => s.disagrees);
  if (!others.length) return filed;
  const text = textOf(draft);
  const grounds = (list) => list.map((s) => `${s.title}\n${s.text ?? ""}`);
  const stories = (checkSources ?? []).filter((s) => !s.disagrees);
  const sentences = text.split(/(?<=[.؟!؛])\s+|\n+/);
  const paragraphs = grounds(stories).flatMap((t) => t.split(/\n+/)).map((p) => sourceNumbers(p));
  let missing = ungroundedNumbers(text, grounds(stories));
  for (const s of others) {
    const left = ungroundedNumbers(text, grounds([...stories, ...filed.filter((f) => f.disagrees), s]));
    if (left.length < missing.length || s.points.some((p) => carriesFigureOf(sentences, p, paragraphs))) filed.push(s);
    missing = left;
  }
  return filed;
}
