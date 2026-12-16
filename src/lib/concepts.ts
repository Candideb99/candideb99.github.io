/**
 * «دليل المفاهيم» (/explainers/terms/, 2026-12-16): a second way into «مدخل إلى علم الاقتصاد», for a reader who met a term
 * in a story and wants its meaning, where the section's page answers "what is new". Nothing is written for it: each
 * entry is a definition one of our lessons already prints under «مفاهيم أساسية» (its `keyFacts`), with the lesson that
 * explains it, so a lesson that goes takes its entry with it and an empty archive has an empty guide.
 *
 * src/data/concepts.json names the terms (`id`, the stable address on the page; `term`, the name printed), the glossary
 * labels that are the same thing (`labels`), and the other words a search may use for it (`search`). `about` guards a
 * name that means one thing here and another elsewhere: the archive's three «العقود الآجلة» are all oil's, so the entry
 * says so in its name and takes only a definition that speaks of oil, and «علاوة المخاطر» is two entries, oil's and
 * shares'. The file's order is how often the news used each term when it was measured; the section's page shows the first.
 */
import conceptsData from "../data/concepts.json" with { type: "json" };
import { normalizeArabic } from "./tag-map.mjs";
import type { Article } from "./articles";

export interface ConceptEntry {
  id: string;
  term: string;
  labels: string[];
  search?: string[];
  about?: string[];
}
export interface Concept extends ConceptEntry {
  definition: string;
  lesson: Article;
  /** The letter it is filed under, «ال» left out. */
  letter: string;
}

export const CONCEPTS = conceptsData as ConceptEntry[];
export const GUIDE_HREF = "/explainers/terms/";
export const conceptHref = (c: { id: string }) => `${GUIDE_HREF}#${c.id}`;

const KINDS = new Set(["explainer", "idea"]);
const bare = (s: string) => normalizeArabic(s).replace(/^ال/, "");
const times = (text: string, names: string[]) => names.reduce((n, name) => n + text.split(name).length - 1, 0);

/**
 * The guide's entries, in the order of their names. Of several lessons that define a term, the one that names it in its
 * headline or standfirst, then the one that speaks of it most, then the newest. A definition with a figure in it belongs
 * to its week («وبلغ 2.4% في أغسطس») and is never the guide's.
 */
export function conceptIndex(articles: Article[], entries: ConceptEntry[] = CONCEPTS): Concept[] {
  const lessons = articles.filter((a) => KINDS.has(a.data.kind));
  const found: Concept[] = [];
  for (const e of entries) {
    const labels = new Set(e.labels.map(normalizeArabic));
    const names = [...new Set([...e.labels, ...(e.search ?? [])].map(normalizeArabic))];
    const guard = (e.about ?? []).map(normalizeArabic);
    let best: { definition: string; lesson: Article; head: number; body: number } | undefined;
    for (const lesson of lessons) {
      const fact = (lesson.data.keyFacts ?? []).find((f) => labels.has(normalizeArabic(f.label)) && !/\d/.test(f.value) && (!guard.length || guard.some((w) => normalizeArabic(f.value).includes(w))));
      if (!fact) continue;
      const head = times(normalizeArabic(`${lesson.data.title} ${lesson.data.subtitle ?? ""}`), names) > 0 ? 1 : 0;
      const body = times(normalizeArabic(lesson.body ?? ""), names);
      const newer = !best || lesson.data.publishedAt > best.lesson.data.publishedAt;
      if (!best || head > best.head || (head === best.head && (body > best.body || (body === best.body && newer)))) best = { definition: fact.value, lesson, head, body };
    }
    if (best) found.push({ ...e, definition: best.definition, lesson: best.lesson, letter: bare(e.term).charAt(0) });
  }
  return found.sort((a, b) => bare(a.term).localeCompare(bare(b.term), "ar"));
}

/**
 * The names a search can ask for, each with what it leads to. A name two entries share leads to both: it prints the two
 * terms and opens the guide at the first, where they stand together.
 */
export function conceptNames(index: Concept[]): [string, string, string][] {
  const by = new Map<string, Concept[]>();
  for (const c of index) for (const key of new Set([c.term, ...c.labels, ...(c.search ?? [])].map(normalizeArabic))) by.set(key, [...(by.get(key) ?? []), c]);
  return [...by.entries()].map(([key, list]) => [key, list.map((c) => c.term).join("، و"), conceptHref(list[0])]);
}
