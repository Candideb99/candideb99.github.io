import { defineCollection } from "astro:content";
import { z } from "astro/zod";
import { glob } from "astro/loaders";

/** YAML parses bare ISO timestamps as Date objects; normalise both forms to ISO strings. */
const isoString = z.union([z.string(), z.date()]).transform((v) => (v instanceof Date ? v.toISOString() : v));

/**
 * A key fact's value is printed text, but the writer may hand back a bare date or a number and YAML
 * then types it (2026-09-17 → Date, 42 → number). Every deploy from 2026-09-20 16:07 to 2026-09-21
 * 21:09 failed on one such value and the site froze on Sunday's paper; the schema, not the article,
 * is the right place to absorb it.
 */
const factText = z
  .union([z.string(), z.number(), z.date()])
  .transform((v) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v)));
const keyFact = z.object({ label: factText.default(""), value: factText });

const source = z.object({
  name: z.string(),
  nameEn: z.string().optional(),
  title: z.string(),
  url: z.string(),
  publishedAt: isoString.nullable().optional(),
  lang: z.string().optional(),
});

const image = z
  .object({
    url: z.string(),
    width: z.number().optional(),
    height: z.number().optional(),
    alt: z.string(),
    credit: z.string().optional(),
    license: z.string().optional(),
    licenseUrl: z.string().optional(),
    pageUrl: z.string().optional(),
    /** A handout photograph (pipeline/lib/images.mjs handoutTier()): the report it was taken from; never printed. */
    foundOn: z.string().optional(),
    /** A city's business district run by the city pass (pipeline/lib/images.mjs hubPhoto()): the city, which rations the
     *  next one (never two in two days); never printed. */
    hub: z.string().optional(),
  })
  .nullable()
  .optional();

const chart = z
  .object({
    type: z.enum(["bar", "line"]),
    title: z.string().nullable().optional(),
    unit: z.string().default(""),
    source: z.string().default(""),
    // Two categories when there are two series or more (actual against expected, 2026-10-20), three otherwise: the
    // newsroom's own rule (normalizeChart in pipeline/lib/write.mjs).
    categories: z.array(z.string()).min(2).max(12),
    series: z.array(z.object({ name: z.string(), values: z.array(z.number()) })).min(1).max(3),
  })
  .refine((c) => c.categories.length >= (c.series.length >= 2 ? 2 : 3), { message: "a chart needs three categories, or two with two series" })
  .nullable()
  .optional();

const table = z
  .object({
    title: z.string().nullable().optional(),
    source: z.string().default(""),
    columns: z.array(z.string()).min(2).max(5),
    rows: z.array(z.array(z.string())).min(2).max(12),
  })
  .nullable()
  .optional();

/**
 * An explainer as a simplified textbook lesson (pipeline/lib/lesson.mjs, the owner, 2026-11-08: "like economics
 * textbooks with graphs, mathematics and everything (but simplified for everyone to understand)"): the calculation the
 * answer rests on, its result computed by code (WorkedExample.astro), and one textbook figure drawn from a template
 * (Diagram.astro).
 */
const worked = z
  .object({
    title: z.string(),
    formula: z.string(),
    op: z.enum(["difference", "sum", "ratio", "share", "change", "recovery", "product", "percent_of", "real_value", "per_quarter", "annualized", "weighted_part", "scaled"]),
    // One term for a recovery (the fall it undoes, lib/lesson.mjs WORKED_OPS), two or more for the rest. A term the
    // stories do not give is `assumed`, round, and marked on the page (2026-11-24).
    terms: z.array(z.object({ label: z.string(), value: z.number(), unit: z.string().default(""), assumed: z.boolean().optional() })).min(1).max(6),
    // A share or a ratio of one thing on two scales, its figures on one scale for the working line (2026-11-24).
    operands: z.array(z.number()).optional(),
    result: z.object({ label: z.string(), value: z.number(), unit: z.string().default("") }),
    // The same sum under one or two other values of its assumed term, computed by code (2026-12-22).
    vary: z.array(z.object({ value: z.number(), result: z.number() })).max(2).optional(),
    hypothetical: z.boolean().default(false),
    // The step a part prints in, after that step's first paragraph (2026-11-08); without one, the page's default place.
    section: z.number().int().min(1).max(4).nullable().optional(),
  })
  .optional();

const flow = z.object({ label: z.string(), value: z.number() });
const diagram = z
  .discriminatedUnion("type", [
    z.object({
      type: z.literal("supply_demand"),
      title: z.string(),
      caption: z.string().default(""),
      section: z.number().int().min(1).max(4).nullable().optional(),
      price: z.string(),
      quantity: z.string(),
      supply: z.string(),
      demand: z.string(),
      // One mechanism (2026-11-20): a shift (and `shift2` when both curves move), a price floor or ceiling, or a tax or
      // subsidy wedge (pipeline/lib/lesson.mjs normalizeDiagram, src/lib/figures.mjs).
      shift: z.enum(["demand_up", "demand_down", "supply_up", "supply_down"]).nullable().optional(),
      shift2: z.enum(["demand_up", "demand_down", "supply_up", "supply_down"]).nullable().optional(),
      control: z.object({ kind: z.enum(["floor", "ceiling"]), label: z.string(), gap: z.string() }).nullable().optional(),
      wedge: z.object({ kind: z.enum(["tax", "subsidy"]), label: z.string(), lost: z.string() }).nullable().optional(),
    }),
    z.object({
      type: z.literal("schedule"),
      title: z.string(),
      caption: z.string().default(""),
      section: z.number().int().min(1).max(4).nullable().optional(),
      price: z.string(),
      quantity: z.string(),
      priceUnit: z.string().default(""),
      quantityUnit: z.string().default(""),
      rows: z.array(z.object({ price: z.number(), demand: z.number(), supply: z.number() })).min(3).max(8),
      equilibrium: z.object({ price: z.number(), quantity: z.number() }),
      hypothetical: z.boolean().default(false),
    }),
    z.object({
      type: z.literal("curve"),
      title: z.string(),
      caption: z.string().default(""),
      section: z.number().int().min(1).max(4).nullable().optional(),
      shape: z.enum(["laffer", "kuznets", "phillips", "ppf", "lorenz", "diminishing", "yield_curve", "j_curve", "value_function"]),
      x: z.string(),
      y: z.string(),
      label: z.string(),
      variant: z.enum(["normal", "flat", "inverted"]).optional(),
      second: z.object({ label: z.string(), variant: z.enum(["normal", "flat", "inverted"]).optional() }).optional(),
      longRun: z.object({ label: z.string() }).optional(),
      marks: z.array(z.object({ at: z.string(), label: z.string() })).max(3).optional(),
    }),
    z.object({
      type: z.literal("flows"),
      title: z.string(),
      caption: z.string().default(""),
      section: z.number().int().min(1).max(4).nullable().optional(),
      center: z.string(),
      unit: z.string().default(""),
      inflows: z.array(flow).min(1).max(3),
      outflows: z.array(flow).min(1).max(3),
      net: z.number(),
    }),
    // Two levels and the distance between them, a total and its parts, a price round a piece of news (2026-12-22).
    z.object({
      type: z.literal("gap"),
      title: z.string(),
      caption: z.string().default(""),
      section: z.number().int().min(1).max(4).nullable().optional(),
      unit: z.string().default(""),
      low: z.string(),
      high: z.string(),
      points: z.array(z.object({ label: z.string(), low: z.number(), high: z.number(), gap: z.number() })).min(1).max(3),
      // The amounts are those of the example the text supposes, not the stories' (2026-12-23): the page says so.
      supposed: z.boolean().optional(),
    }),
    z.object({
      type: z.literal("parts"),
      title: z.string(),
      caption: z.string().default(""),
      section: z.number().int().min(1).max(4).nullable().optional(),
      unit: z.string().default(""),
      whole: flow,
      parts: z.array(z.object({ label: z.string(), value: z.number(), rest: z.boolean().optional() })).min(2).max(4),
      assumed: z.boolean().optional(),
      supposed: z.boolean().optional(),
    }),
    z.object({
      type: z.literal("path"),
      title: z.string(),
      caption: z.string().default(""),
      section: z.number().int().min(1).max(4).nullable().optional(),
      shape: z.enum(["priced_in", "gradual", "overshoot", "fade"]),
      direction: z.enum(["up", "down"]).default("up"),
      y: z.string(),
      news: z.string(),
      event: z.string(),
      level: z.string().optional(),
    }),
    z.object({
      type: z.literal("chain"),
      title: z.string(),
      caption: z.string().default(""),
      section: z.number().int().min(1).max(4).nullable().optional(),
      steps: z.array(z.string()).min(2).max(5),
    }),
  ])
  .optional();

const articles = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./content/articles" }),
  schema: z.object({
    title: z.string(),
    subtitle: z.string().default(""),
    slug: z.string(),
    section: z.enum(["economy", "markets", "energy", "companies", "technology", "analysis", "explainers"]),
    kind: z.enum(["news", "explainer", "idea", "analysis", "paper", "weekly", "feature"]).default("news"),
    /** «الفكر الاقتصادي» (kind idea, 2026-11-20): the idea's record from pipeline/ideas.json, never a model's words. */
    idea: z
      .object({
        id: z.string(),
        field: z.string(),
        fieldName: z.string().default(""),
        economists: z.array(z.object({ ar: z.string(), en: z.string(), f: z.boolean().optional() })).default([]),
        year: z.number().optional(),
        work: z.string().optional(),
      })
      .optional(),
    /** An idea piece's drawing of its idea's own time chosen by the newsroom (pipeline/lib/exhibit-desk.mjs, 2026-11-22);
        the catalogue's own drawing for the idea, when it has one, is printed first (pipeline/lib/exhibits.mjs). */
    exhibit: z
      .object({
        file: z.string(),
        width: z.number(),
        height: z.number(),
        kind: z.string().optional(),
        title: z.string().optional(),
        artist: z.string().optional(),
        artistDied: z.number().optional(),
        published: z.number(),
        source: z.string(),
        alt: z.string(),
        caption: z.string(),
        credit: z.string(),
        chosenBy: z.string().optional(),
      })
      .optional(),
    /** "short": a short news story (150-250 words, no boxes; pipeline/lib/editorial.mjs SHORT_STORY), never the cover's lead. */
    format: z.enum(["full", "short"]).default("full"),
    publishedAt: isoString,
    updatedAt: isoString.optional(),
    lede: z.string().default(""),
    keyFacts: z.array(keyFact).default([]),
    whyItMatters: z.string().default(""),
    tags: z.array(z.string()).default([]),
    regions: z.array(z.string()).default([]),
    readingMinutes: z.number().default(3),
    chart,
    table,
    worked,
    diagram,
    image,
    sources: z.array(source).default([]),
    /** When the copy desk edited the story. A story that carries it is never sent to the desk again (the owner,
        2026-09-23: no Claude tokens spent editing an already edited article); `copydesk.mjs --redo` overrides. */
    deskedAt: isoString.optional(),
    /** Corrections printed at the foot of the story, as /methodology/ promises (pipeline/correct.mjs writes them). */
    corrections: z.array(z.object({ date: isoString, note: z.string() })).default([]),
    models: z.record(z.string(), z.string().nullable()).optional(),
    quality: z
      .object({
        score: z.number().optional(),
        verdict: z.string().optional(),
        revised: z.boolean().optional(),
        importance: z.number().optional(),
        warnings: z.array(z.string()).optional(),
        criticSummary: z.string().optional(),
        /** The check before publication (pipeline/lib/precheck.mjs): the story passed as written, or after a repair. */
        precheck: z.enum(["clean", "repaired"]).optional(),
      })
      .optional(),
    ai: z.boolean().default(true),
    draft: z.boolean().default(false),
    /** Set from the control room: this story leads the front page for 48 hours from `featuredAt` (else its publication). */
    featured: z.boolean().default(false),
    featuredAt: isoString.optional(),
  }),
});

export const collections = { articles };
