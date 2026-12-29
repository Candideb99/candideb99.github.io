#!/usr/bin/env node
/**
 * خازندار newsroom pipeline.
 *
 *   node pipeline/run.mjs                 # select, write, verify and publish news stories
 *   node pipeline/run.mjs --dry-run       # everything except writing files/state
 *   node pipeline/run.mjs --limit=4       # cap the number of stories
 *   node pipeline/run.mjs --source=ecb    # restrict to one feed, or to several: --source=shana,tehrantimes
 *   node pipeline/run.mjs --mode=explainer  # one evergreen explainer tied to recent coverage
 *   node pipeline/run.mjs --mode=analysis   # one house analysis connecting recent stories
 *   node pipeline/run.mjs --mode=paper      # one plain-Arabic reading of a recent open-access research paper
 *   node pipeline/run.mjs --mode=weekly     # the week's review from the paper's own stories (Fridays)
 *   node pipeline/run.mjs --mode=feature    # «في العمق», the in-depth piece on one running file (Sundays)
 *   node pipeline/run.mjs --mode=idea       # «الفكر الاقتصادي», one economist's idea through a story of the week (Wednesdays)
 *
 * Every model call goes to Claude on the owner's subscription: CLAUDE_CODE_OAUTH_TOKEN from the environment
 * or from .env (see lib/env.mjs and lib/llm.mjs).
 */
import "./lib/env.mjs";
import { mkdir, readFile, writeFile, appendFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import process from "node:process";
import YAML from "yaml";
import { fetchFeed } from "./lib/feeds.mjs";
import { allowedByRobots, extractArticle } from "./lib/extract.mjs";
import { collectNewsEvidence, eventSourcesOf, independentOutletCount } from "./lib/news-evidence.mjs";
import { marketData, repeatsInstrument } from "./lib/context.mjs";
import { MARKET_QUOTE_URL } from "./lib/quotes.mjs";
import { readPace } from "./lib/pace.mjs";
import { SPORT_LIMITS, givesWay, newsSectionsOf, quietPlaces, rotationSwap, sportCap, writeOrder, selectAnalysisTopic, selectExplainerTopic, selectFeatureTopic, selectIdea, selectPaper, selectStories, keepWaiting, releaseWaiting, stillWaiting, waitMark, waitedAs, waitingStories } from "./lib/select.mjs";
import { ANALYSIS_WORDS, FEATURE_WORDS, PAPER_WORDS, WEEKLY_WORDS, deskNotes, essayHeadline, explainingFacts, newsFloor, paperNotes, reviseArticle, substantiveFacts, writeAnalysis, writeArticle, writeExplainer, writeFeature, writeIdea, writePaperReading, writeWeekly } from "./lib/write.mjs";
import { NEWS_FLOOR, NEWS_MIN_EXPLAINING, NEWS_MIN_FACTS, SHORT_DAILY_CAP, SHORT_WORDS } from "./lib/editorial.mjs";
import { checksHolding, correctedInTurns, critique, CUTTABLE, cutFaultySentences, cutToSources, mendAddsTextSum, offPlan, programmaticChecks, straightOut, WORKED_LOST } from "./lib/verify.mjs";
import { coldFindings, coldRead, lostReader, mendWith } from "./lib/coldread.mjs";
import { asksForWorked, assumedResults, lessonResults, unshownResults } from "./lib/lesson.mjs";
import { READOUT, readoutRoute, thinRoute, structural } from "./lib/style.mjs";
import { copyEdit } from "./lib/copydesk.mjs";
import { keptBlock, lessonsBlock, lessonsHash, loadLessons } from "./lib/lessons.mjs";
import { JUDGE_VERSION, draftWith, judge } from "./lib/paired.mjs";
import { checkSourcesOf, precheck, writeJsonAtomic } from "./lib/precheck.mjs";
import { nothingNewSince, relatedRecent, repeatsRecent } from "./lib/events.mjs";
import { serviceItem } from "./lib/intake.mjs";
import { DESK_NAMES } from "./lib/regions.mjs";
import { saveSnapshot } from "./lib/snapshots.mjs";
import { disagreementSources, filedSources } from "./lib/disagree.mjs";
import { WEEK_TABLE, marketWeek } from "./lib/weekly.mjs";
import { pickImage } from "./lib/images.mjs";
import { photoFree, usedPhotos } from "./lib/photo-key.mjs";
import { cleanTags, storyText as tagsText } from "./lib/tags.mjs";
import { ARTICLES_DIR, buildSlug, loadExistingArticles, mergeNewsRefresh, mergeRewrite, olderNews, recentNews, serializeArticle, weekStories } from "./lib/article.mjs";
import { usage as llmUsage } from "./lib/llm.mjs";
import { accountRefused } from "./lib/refusals.mjs";
import { USER_AGENT, domainOf, fetchPublic, fingerprint, hoursSince, isoNow, keptLog, readState, restoredFigures, sleep } from "./lib/util.mjs";
import { pickDataChart } from "./lib/datacharts.mjs";
import { IDEA_MIN_CHARS, fieldCounts, ideaCandidates, ideaRecord, lessonKind, loadIdeas, readIdeaSources } from "./lib/ideas.mjs";
import { coveredBy, latestEdition, loadRegistry, monthKey, pdfPages, readEdition, releaseStory, reportStory } from "./lib/reports.mjs";

const root = process.cwd();
const STATE_PATH = path.join(root, "pipeline", "state", "seen.json");
const FEEDS_PATH = path.join(root, "pipeline", "state", "feeds.json");
const RUNS_DIR = path.join(root, "pipeline", "runs");

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const DRY_RUN = flag("dry-run");
/** `--dry-run --preview=DIR`: what the run would publish is written to DIR instead, to be read first. */
const PREVIEW_DIR = DRY_RUN ? option("preview", null) : null;
/** Where a handout photograph is kept (lib/images.mjs handoutTier()): on the site, or beside a preview, or nowhere in a bare dry run. */
const HANDOUT_DIR = DRY_RUN ? (PREVIEW_DIR ? path.join(PREVIEW_DIR, "photos", "handouts") : null) : path.join(root, "public", "photos", "handouts");
/** Private writing evaluation only: never change scheduled publishing or save source bodies in the repository. */
const TEXT_ONLY = DRY_RUN && flag("text-only");
const WRITING_AUDIT = DRY_RUN && PREVIEW_DIR && flag("writing-audit");
if (WRITING_AUDIT) {
  const relative = path.relative(os.tmpdir(), path.resolve(PREVIEW_DIR));
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) throw new Error("--writing-audit requires a preview subdirectory inside the system temp directory");
}
/** `--draft`: write every article with `draft: true`, so nothing reaches the site until the editor publishes it from the desk. */
const DRAFT = flag("draft");
const MODE = option("mode", "news");
/** Explicit single-story editorial refresh; never enabled by the schedule. */
const REFRESH = option("refresh", null);
const REFRESH_NOTE = option("refresh-note", "");
const LIMIT = Math.max(1, Math.min(Number(option("limit", 4)) || 4, 10));
/**
 * A day's news is edited, not filled: at most this many news stories in any 24 hours. Raised from 10 to 20 on
 * 2026-09-24 with the owner's yes, after الشرق الأوسط's economy desk filed about 30 stories on a day Khazendar
 * filed 7 in all sections; he accepted the larger use of his Claude subscription that it costs.
 */
const DAILY_CAP = Number(process.env.KHAZENDAR_DAILY_CAP) || readPace().dailyCap;
/** `--source=`: the feeds a run reads, one id or several; a story needs two outlets, so a test of new feeds names two or more. */
const ONLY_SOURCES = option("source", null)?.split(",").map((s) => s.trim()).filter(Boolean) ?? null;
/** `--report=<id>`: the reports desk looks at that report alone (lib/reports.mjs, pipeline/reports.json). */
const ONLY_REPORT = option("report", null);
/** `--paper=<arXiv id or address>`: the paper mode reads that one paper, chosen by hand (a reading written again, or a test). */
const ONLY_PAPER = option("paper", null);
/** `--idea=<id>`: one idea of pipeline/ideas.json by hand (a test, or a piece the owner asks for), run or not before. */
const ONLY_IDEA = option("idea", null);
/** `--slugs=a,b`: the explainers and paper readings `--mode=rewrite` writes again under their own addresses. */
const REWRITE_SLUGS = option("slugs", "").split(",").map((s) => s.trim()).filter(Boolean);
const MIN_IMPORTANCE = (() => {
  const n = Number(option("min-importance", 6));
  return Number.isFinite(n) ? n : 6;
})();
/** A news run stops taking new stories after this long, so the job's own timeout never discards finished work. */
const RUN_STARTED = Date.now();
const RUN_BUDGET_MS = 35 * 60 * 1000;
/** A first rejection expires after this long (the item may be tried once more); a second one is final for the state's 21 days. */
const REJECT_RETRY_HOURS = 12;
/**
 * The editor reads at most this many candidates a run (260 until 2026-09-24, when ten Gulf and Egyptian feeds joined;
 * 300 until 2026-10-22, when the region's news desks joined for politics that moves money: the feeds then held about
 * 620 fresh items, and 300 gave each feed only its nine freshest). With the eight sources added the same evening the
 * feeds hold about 810 items over 36 hours; 450 still gives every feed its eleven freshest, about what the busiest
 * publishes between two runs. 600 since 2026-10-25, when sixteen Turkish, Iranian and Indian feeds joined (at most 172
 * items between them, by their maxItems): measured that Sunday (641 fresh items, 141 of them new), they took 132 of 450
 * places and left the current feeds 318 where they had held all 450; at 600 every new item fits beside 459 current ones.
 * 720 since 2026-11-19, when 21 feeds from Southeast Asia, Australia, Central Asia, Latin America, Korea and Japan
 * joined: measured that afternoon (1,007 fresh items before, 1,131 after), they took 118 of 600 places, about three
 * from each of the busiest current feeds, Asharq Business, BBC Arabic and Al Riyadh among them; 720 gives those back.
 * Each candidate line is about 300 characters, so the editor reads about 36,000 more. 785 the same evening, when
 * eleven Indonesian and African feeds joined (in Indonesian and French among them): they took 65 places, given back.
 * 830 the same night, for China's state media and seven more African feeds (47 items at most by their maxItems);
 * 865 for six Indian and European feeds (34 at most). 920 since 2026-11-20, for ten Russian, Pakistani, Bangladeshi,
 * Sri Lankan, Taiwanese and Korean feeds: measured that afternoon (1,225 fresh items before, 1,279 after), they took 54
 * places, two from each of the busiest current feeds; 920 gives them back. 995 since 2026-11-21, for thirteen Canadian,
 * Brazilian, Argentine and Mexican feeds (Canada had none): measured that morning, 1,292 fresh items in the pool, 73 of
 * them theirs. 1020 the same day for four Colombian and Chilean feeds (28 items at most by their maxItems). 1173 the
 * same evening, for 29 feeds from the Maghreb, Italy, Ukraine, Serbia, Croatia, Poland, Romania, Greece, Sudan and
 * Somalia: measured that afternoon (1,228 fresh items before, 1,381 after), they took 153 places; 1173 gives them back.
 * 1250 since 2026-11-23, for eleven Israeli, Kuwaiti, Syrian, Azerbaijani, Portuguese and South African feeds: read
 * that morning, 77 fresh items at most by their maxItems (77 at the time). 1334 the same day, for seventeen Spanish,
 * Swedish, Norwegian, Estonian, Latvian, Irish, Sudanese, South Sudanese, Sahel and Peruvian feeds (84 at the time).
 */
const CANDIDATE_CAP = 1334;
/** The regional desks that are our readers' own economies (src/data/regions.json), and how many of their stories a day the region balance aims for. */
const ARAB_REGIONS = ["الخليج", "مصر", "المغرب العربي", "مصر والمغرب العربي"];
const ARAB_DAILY = 8;
/**
 * Price-service items: the Egyptian and Gulf sites post the day's gold, dollar and share prices many times a
 * day («تحديث لحظى.. ثبات سعر الدولار مقابل الجنيه اليوم»، «أسعار الذهب فى مصر اليوم الأربعاء»). They are
 * tables, not news, and would fill the editor's list; the market pages carry the prices.
 */
// Never a headline that reports a change by its size or a decision: «مصر ترفع سعر البنزين اليوم 15% بعد قرار لجنة
// التسعير» and «سهم … يهوي 20% في التعاملات الصباحية بعد إلغاء الاندماج» were left out as price tables (2026-11-23).
// The filter itself is lib/intake.mjs serviceItem(), so the self-test reads it.
/** Words too common in this paper's headlines to tell two stories apart. */
// The same-event rule and its stopwords live in lib/events.mjs (shared with the learner since 2026-09-26).
/** `--sections=energy,markets`: an analysis drawn only from these sections' stories (the Saturday defence reading used it until the defence section was folded, 2026-10-19). */
const SECTIONS = (option("sections", "") || "").split(",").map((s) => s.trim()).filter(Boolean);

const logLines = [];
function log(message) {
  const line = `[${new Date().toISOString().slice(11, 19)}] ${message}`;
  logLines.push(line);
  console.log(line);
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {
    return fallback;
  }
}

/**
 * The record of what the newsroom decided on each item. A file that is not there is a new record; one that is there and
 * cannot be read stops the run before anything is paid for: read as empty, the next save replaced three weeks of
 * discards and rejection counts with one decision, and every item came back as new (a review of 2026-11-22).
 */
async function loadState() {
  let text = null;
  try {
    text = await readFile(STATE_PATH, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const state = text === null ? { version: 1, items: {} } : readState(text);
  const cutoff = Date.now() - 21 * 24 * 3600 * 1000;
  for (const [key, value] of Object.entries(state.items)) {
    if (new Date(value.at).getTime() < cutoff) delete state.items[key];
  }
  return state;
}

async function saveState(state) {
  if (DRY_RUN) return;
  await writeJsonAtomic(STATE_PATH, state);
}

/** Records a decision on each item; a repeated rejection counts its strikes, and two strikes are final. */
function markItems(state, items, decision, slug) {
  for (const item of items) {
    const fp = fingerprint(item.url);
    const prior = state.items[fp];
    const strikes = decision === "rejected" ? (prior?.strikes ?? (prior?.decision === "rejected" ? 1 : 0)) + 1 : 0;
    state.items[fp] = { at: isoNow(), decision, slug, title: item.title, ...(strikes ? { strikes } : {}) };
  }
}

/** Whether a state entry still keeps its item out of the candidates: everything does, except a story waiting for its turn and a single rejection older than REJECT_RETRY_HOURS. */
function blocks(entry) {
  // A story put off for lack of time is still to be written (lib/select.mjs waitMark()).
  if (!entry || entry.decision === "waiting") return false;
  if (entry.decision !== "rejected" || (entry.strikes ?? 1) >= 2) return true;
  return hoursSince(entry.at) < REJECT_RETRY_HOURS;
}

/** Marks the items of the stories a run chose and could not reach, so that the next one is told (lib/select.mjs). */
async function markWaiting(state, stories, candidates, waiting = []) {
  const before = { ...state.items };
  releaseWaiting(state.items, stories.flatMap((s) => waitedAs(s, waiting)), isoNow());
  for (const story of stories) for (const item of story.ids.map((id) => candidates.find((c) => c.id === id)).filter(Boolean)) {
    const fp = fingerprint(item.url);
    state.items[fp] = waitMark(story, item, before[fp], isoNow());
  }
  await saveState(state);
}

async function gatherCandidates(sources, state, existing) {
  const enabled = sources.filter((s) => !s.disabled && (!ONLY_SOURCES || ONLY_SOURCES.includes(s.id)));
  const usedUrls = new Set(existing.flatMap((a) => a.sourceUrls).map((u) => fingerprint(u)));
  const queue = [...enabled];
  const all = [];
  const heard = {};
  async function worker() {
    while (queue.length) {
      const source = queue.shift();
      // `triedAt` whatever the feed answers; `readAt` and its newest item only when it was read (health.mjs silentFeeds()).
      heard[source.id] = { triedAt: isoNow() };
      const items = await fetchFeed(source, { log, skip: (item) => blocks(state.items[fingerprint(item.url)]) || usedUrls.has(fingerprint(item.url)), onRead: ({ newestAt }) => Object.assign(heard[source.id], { readAt: isoNow(), newestAt }) });
      for (const item of items) {
        all.push({
          ...item,
          sourceName: source.name,
          sourceNameEn: source.nameEn,
          reliability: source.reliability,
          kind: source.kind,
          lang: source.lang,
          paywalled: Boolean(source.paywalled),
          defaultSection: source.defaultSection,
          // How the evidence step reads an item whose page the reader cannot (lib/news-evidence.mjs): from the feed's own
          // text, or from its PDF.
          ...(source.feedText ? { feedText: true } : {}),
          ...(source.readPdf ? { readPdf: true } : {}),
        });
      }
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  if (!DRY_RUN && Object.keys(heard).length) {
    // Each feed's last answer and its newest item of any age, for the morning round's list of feeds that have stopped
    // moving (a feed that still answers gives only "0 fresh items"; the merge driver keeps both writers' entries).
    const record = await readJson(FEEDS_PATH, { version: 1, feeds: {} });
    // A reading keeps what an earlier one knew: an answer with no dated item had erased the feed's newest date, and with
    // it the feed's place on the morning round's list (the Taipei Times and The Korea Times, 2026-11-21).
    for (const [id, now] of Object.entries(heard)) {
      const old = record.feeds[id] ?? {};
      record.feeds[id] = { ...old, ...now, newestAt: now.newestAt ?? old.newestAt ?? null };
    }
    await writeJsonAtomic(FEEDS_PATH, record).catch((error) => log(`feeds record not saved: ${String(error.message).slice(0, 120)}`));
  }

  const seenTitles = new Set();
  const candidates = [];
  let service = 0;
  for (const item of all) {
    const fp = fingerprint(item.url);
    if (blocks(state.items[fp]) || usedUrls.has(fp)) continue;
    if (serviceItem(item.title)) {
      service += 1;
      continue;
    }
    // One headline once an outlet: its own feeds repeat it. Two outlets under one headline (a central bank's release and
    // a paper's report of it) are two items: kept once whoever's they were, the first feed to answer decided whether the
    // event had its official source or its second outlet (2026-11-23).
    const titleKey = `${item.sourceNameEn ?? item.sourceId}|${item.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().slice(0, 90)}`;
    if (seenTitles.has(titleKey)) continue;
    seenTitles.add(titleKey);
    candidates.push(item);
  }
  if (service) log(`candidates: ${service} price-service items left out (gold, dollar and share price tables)`);
  // Every feed takes its turn: the freshest item of each first, then each one's second, and so on up to the cap.
  // By freshness alone the busiest feeds (five CNBC feeds, forty Sky News items) filled the list, and a quiet
  // Gulf or Egyptian source's one story of the day could be cut before the editor saw it.
  const fresher = (a, b) => hoursSince(a.publishedAt) - hoursSince(b.publishedAt);
  const byFeed = new Map();
  for (const c of candidates.sort(fresher)) {
    if (!byFeed.has(c.sourceId)) byFeed.set(c.sourceId, []);
    byFeed.get(c.sourceId).push(c);
  }
  // A story put off by the last round keeps its items in the list, however many fresher ones their feeds carry.
  const capped = candidates.filter((c) => stillWaiting(state.items[fingerprint(c.url)]));
  const held = new Set(capped);
  for (const [id, list] of byFeed) byFeed.set(id, list.filter((c) => !held.has(c)));
  for (let round = 0; capped.length < CANDIDATE_CAP && [...byFeed.values()].some((list) => list.length > round); round++) {
    for (const list of byFeed.values()) if (list[round] && capped.length < CANDIDATE_CAP) capped.push(list[round]);
  }
  capped.sort(fresher);
  capped.forEach((c, i) => {
    c.id = `c${i + 1}`;
  });
  return capped;
}

async function collectEvidence(story, candidates) {
  return collectNewsEvidence(story, candidates, { log });
}

/**
 * Pictures already printed on the site; a new story never repeats one. With the pictures this run has chosen: `existing`
 * is read once at the start, so two stories of one round could take the same photo minutes apart (a Kwinana tanker on
 * 25 September, the Treasury's sign on 17 October).
 */
/**
 * A piece's chart of official data, or null. The chart is an extra: a graphics editor that times out leaves the piece
 * without one, where it had thrown away a draft already written and paid for (2026-11-23). A spent allowance or a
 * refused login still stops the run.
 */
async function chartFor(draft) {
  try {
    return (await pickDataChart({ draft, log })).chart ?? null;
  } catch (error) {
    if (error.meta?.quota || error.meta?.status === 401) throw error;
    log(`data chart: the graphics editor failed (${String(error.message).split("\n")[0].slice(0, 120)}); the piece goes on without one`);
    return null;
  }
}

const RUN_IMAGES = new Set();
// …and the stories it has published, for the one-move-an-instrument rule: read from the stories loaded when the run
// began, two moves of gold could run in one round (2026-11-23).
const RUN_PUBLISHED = [];
// Each published photograph with its story's date: one another story ran a month or three ago may come back (usedPhotos()).
const usedImages = (existing) => usedPhotos(existing.map((a) => ({ url: a.imageUrl, at: Date.parse(a.publishedAt ?? "") })), Date.now(), [...RUN_IMAGES]);

/**
 * The Arabic copy desk runs on every draft before the critic sees it: it rewrites translationese
 * (the owner's rule: no literal translations) and its guard keeps every figure and name intact. A
 * desk failure never blocks a story; the draft simply goes on as written.
 */
async function copyDeskPass(draft, { includeBody = true, kind = "news", roundup = false, sources = [], problems = [], minWords = kind === "news" ? NEWS_FLOOR : 0 } = {}) {
  try {
    // The names the sources go by, so the checker can count a source named in sentence after sentence.
    const names = sources.flatMap((s) => [s.sourceName ?? s.name, s.sourceNameEn ?? s.nameEn]).filter(Boolean);
    const desk = await copyEdit({ draft, includeBody, role: "desk", kind, roundup, sources: names, problems, minWords, log });
    if (desk.changed) log(`desk "${desk.draft.title}": rewrote ${desk.applied.join(", ")}${desk.rejected.length ? `; refused ${desk.rejected.map((r) => `${r.field} (${r.reason})`).join(", ")}` : ""}`);
    return desk;
  } catch (error) {
    log(`desk skipped: ${String(error.message).slice(0, 140)}`);
    return { draft, changed: false, model: null };
  }
}

/**
 * What only a writer can mend: a figure the sources do not carry, a missing structure, too little story, a
 * repeat of a published one. Every other fault still blocking a finished draft is the copy desk's trade (a
 * stock phrase, a lede over 45 words, an English word left behind, a passage too close to its Arabic source),
 * and a desk mends the sentence; it does not throw the story away. In the 24 runs before 2026-09-24, 19
 * drafts were rejected at this point against 30 published, most for one phrase («من قبل»، «يُعتبر») or a
 * lede a few words too long, each after the writer, the desk and the critic had already been paid for.
 */
// A mend that works a sum into the text (mendAddsTextSum(), 2026-11-24) is the writer's: the desk's guard would refuse
// to drop its figures, so a desk pass would be a call spent for nothing.
const WRITERS_FAULT = /أرقام لا تظهر في المصادر|نسبة النص العربي منخفضة|قصير جداً|ناقصة؛ العناوين الفرعية|العنوان مكرر لمقال|تكرر مقالاً منشوراً|يقارن بين ما أوردته المصادر|بلا جدول زمني|وضع في المتن حساباً/;

/**
 * The last cut (lib/verify.mjs cutToSources): a revised draft still carrying a figure no source has, or a second event
 * stitched in, loses those sentences instead of the whole story (2026-10-22: two of the three Houthi stories chosen on
 * 20-22 October were thrown away for one sentence each). Runs before the last desk pass, which waits for the writer's
 * faults to be gone; the checks run again after it, and the critic's second pass reads the cut draft.
 */
function lastCut(draft, checks, { sources, recheck, as }) {
  if (checks.ok || !checks.issues.some((i) => CUTTABLE.test(i))) return { draft, checks };
  const cut = cutToSources(draft, sources, as);
  if (!cut) {
    log("last cut: nothing that can be cut (a figure in the headline, the dek or a subhead, or a stitch in the lede)");
    return { draft, checks };
  }
  const again = recheck(cut.draft);
  log(`last cut: ${cut.cut.length} sentence(s) removed (${cut.cut.map((s) => `«${s.slice(0, 220)}»`).join(" ")}); ${again.ok ? "clean" : `still ${again.issues.length} fault(s)`}`);
  return { draft: cut.draft, checks: again, removed: cut.cut.length };
}

/** One more desk pass on a revised draft whose remaining faults are all the desk's trade; the checks run again after it. */
async function lastDeskPass(draft, checks, { sources, kind = "news", roundup = false, recheck, minWords }) {
  if (checks.ok || checks.issues.some((i) => WRITERS_FAULT.test(i))) return { draft, checks };
  log(`last desk pass for ${checks.issues.length} fault(s): ${checks.issues.map((i) => i.slice(0, 60)).join(" | ")}`);
  const desk = await copyDeskPass(draft, { includeBody: true, kind, roundup, sources, problems: checks.issues, ...(minWords != null ? { minWords } : {}) });
  const again = recheck(desk.draft);
  log(`last desk pass: ${again.ok ? "clean" : `still ${again.issues.length} fault(s)`}`);
  return { draft: desk.draft, checks: again };
}

/**
 * The sentence cut (lib/verify.mjs cutFaultySentences): a draft the last desk pass could not clear of a fault of the
 * desk's trade loses the sentence that carries it, in code, instead of the whole story (2026-11-22: three of the four
 * stories lost in a week were the editor's 8s, each for one sentence). Never for a writer's fault, as the desk pass.
 */
function sentenceCut(draft, checks, { recheck, max = 2 }) {
  if (checks.ok || checks.issues.some((i) => WRITERS_FAULT.test(i))) return { draft, checks };
  const cut = cutFaultySentences(draft, checks, recheck, { max });
  if (!cut) {
    log(`sentence cut: no ${max} sentences or fewer of the body clear the faults`);
    return { draft, checks };
  }
  log(`sentence cut: ${cut.cut.length} sentence(s) removed (${cut.cut.map((s) => `«${s.slice(0, 50)}…»`).join(" ")}); clean`);
  return { draft: cut.draft, checks: cut.checks, removed: cut.cut.length };
}

/**
 * The newsroom's lessons (lib/lessons.mjs), learned from the mistakes the second look proved and the corrections editor
 * corrected: read once a news run, handed to the desk notes, the writer and the reviser, and named in each story's
 * `models.lessons`, so the second look can tell the stories written with them from the rest (2026-09-25).
 */
let LESSONS = "";
let LESSONS_VERSION = null;
/**
 * The control group: one story in five is written without the lessons, chosen by its working headline, and named
 * "control" in `models.lessons`. The first test (2026-09-25, 16 of Claude's stories written twice from the same
 * sources, read by the blind fact-check) found 7 proved errors without the lessons and 3 with them, better on 3
 * stories and worse on none: the right direction, too few errors to be sure. The control group keeps the answer
 * coming from every day's news, and the second look corrects its stories like any other.
 */
/** Short stories published in this run, added to the last 24 hours' count for SHORT_DAILY_CAP. */
let SHORT_PUBLISHED = 0;
const CONTROL_SHARE = 5;
const inControlGroup = (story) => parseInt(fingerprint(String(story.headlineHint ?? "")).slice(0, 8), 16) % CONTROL_SHARE === 0;
/**
 * The evidence on the lessons (2026-09-25: the owner's yes to a weekly test of lesson changes and to private
 * side-by-side drafts after the launch; the design is a statistics review's, simulated at this newsroom's error rates).
 * Stories chosen by a hash of their working headline, two a day at most, are also written privately from the same
 * sources and brief with the reference lessons, and every draft goes to the blind fact-check. The published first
 * draft is the live side, so a pair costs four calls. Before the launch the reference is the kept version (no lessons
 * until the first promotion); from the launch (site.json `private: false`), when the published control group stops,
 * each chosen story is written three ways: live, kept and none. No reference draft is ever published. The record is
 * pipeline/state/pairs.json; pipeline/lessons-test.mjs decides from it every Monday (lib/evidence.mjs).
 */
let LAUNCHED = false;
let KEPT = "";
let KEPT_VERSION = 0;
const PAIRS_PER_DAY = 2;
const PAIRS_PATH = path.join(root, "pipeline", "state", "pairs.json");
const PRECHECK_PATH = path.join(root, "pipeline", "state", "precheck.json");

/** The site's market board, for the check of a story's large totals (lib/sizecheck.mjs); without it the check has no prices but the story's. */
async function marketBoard() {
  try {
    return JSON.parse(await readFile(path.join(root, "src", "data", "markets.json"), "utf8"));
  } catch {
    return null;
  }
}

/**
 * What the check before publication found, story by story, and the stories it held (lib/precheck.mjs). The learner
 * reads the repaired errors as the current writer's own proved mistakes; the second look reads which stories were
 * checked clean; the week's numbers count all of it. A record that exists but cannot be read is left for a person.
 */
async function recordPrecheck({ slug, title, pre, writer, lessons, held }) {
  if (DRY_RUN) return;
  const raw = await readFile(PRECHECK_PATH, "utf8").catch(() => null);
  let record = { version: 1, stories: {}, held: [] };
  if (raw !== null) {
    try {
      record = JSON.parse(raw);
    } catch {
      log("pipeline/state/precheck.json cannot be read; this story's check is not recorded, and the file is left for a person");
      return;
    }
  }
  const entry = { at: isoNow(), title, writer, lessons, ok: pre.ok, repairs: pre.repairs, rounds: pre.rounds };
  if (held) record.held = [...(record.held ?? []), { slug, ...entry, held: pre.held, unresolved: pre.unresolved ?? [] }].slice(-200);
  else {
    record.stories[slug] = entry;
    const slugs = Object.keys(record.stories);
    if (slugs.length > 600) for (const old of slugs.sort((a, b) => String(record.stories[a].at).localeCompare(String(record.stories[b].at))).slice(0, slugs.length - 600)) delete record.stories[old];
  }
  await mkdir(path.dirname(PRECHECK_PATH), { recursive: true });
  await writeJsonAtomic(PRECHECK_PATH, record);
}
/** About one story in three is eligible, chosen by hash (not the day's first two, which would favour one hour's news). */
const inPairSample = (story) => parseInt(fingerprint(`pair:${story.headlineHint ?? ""}`).slice(0, 8), 16) % 3 === 0;

async function produceStory({ story, candidates, existing, recentTitles, models, report, refresh = null, preset = null }) {
  // `preset`: sources already read (the reports desk, lib/reports.mjs: a flagship report's own pages), not feed items.
  const { items, sources, evidenceChars } = preset ? { items: [], sources: preset.sources, evidenceChars: 0 } : await collectEvidence(story, candidates);
  const eventSources = eventSourcesOf(sources);
  const entry = { headline: story.headlineHint, section: story.section, importance: story.importance, sources: sources.map((s) => s.url) };
  const audit = { story, sources };
  const checkpoint = async (stage, details = {}) => {
    if (!WRITING_AUDIT) return;
    Object.assign(audit, details, { stage });
    await mkdir(PREVIEW_DIR, { recursive: true });
    await writeFile(path.join(PREVIEW_DIR, `${fingerprint(story.headlineHint)}.writing-audit.json`), JSON.stringify(audit, null, 2));
  };
  // A story is written from at least one fetched article body, never from feed summaries alone: a writer asked
  // for 300 words out of 100 invents the rest. The items take the short "rejected" mark, so a page that was
  // down is tried once more next run.
  if (!eventSources.some((s) => s.text)) {
    entry.outcome = `skipped: no source body could be fetched (${evidenceChars} chars of feed summaries only)`;
    report.push(entry);
    log(`skip "${story.headlineHint}": no source body could be fetched (${evidenceChars} chars of summaries); items marked for one retry`);
    return { rejected: true, items };
  }
  // Two independent outlets, or one official institution speaking for itself. A story told by a single
  // news outlet cannot be cross-checked and would be that outlet's report in Arabic, which is the one
  // thing this paper must never publish (copyright, and Google's "scaled, unoriginal content"). The items
  // take the short mark, so the story is tried again when a second outlet has picked it up.
  const outlets = independentOutletCount(eventSources);
  // A publisher's own flagship report (the reports desk) speaks for itself, as an official institution does.
  if (outlets < 2 && !eventSources.some((s) => Number(s.reliability) === 3 && (s.kind === "official" || s.kind === "report"))) {
    entry.outcome = "skipped: a single independent non-official reporting origin (needs a second independently reported outlet, or an official primary source)";
    report.push(entry);
    log(`skip "${story.headlineHint}": fewer than two independent non-official reporting origins; items marked for one retry`);
    return { rejected: true, items };
  }
  // The same event twice: the editor is told not to repeat a recent story, yet "oil above 107" and
  // "Brent above 108" ran on the same day and the Fed's hike ran three times. When the working headline
  // shares most of its distinctive words with a story of the last four days, the story is not written.
  const repeated = repeatsRecent(story.headlineHint, recentTitles);
  // …unless the desk notes can judge it (below): they read the sources whole and say what happened since the published
  // story, or that nothing did, and then the story is not written. Headlines alone took «رئيس الوزراء العراقي يقيل 9
  // مسؤولين إثر تحقيق في تهريب النفط بجرف الصخر» for a repeat of the order to investigate, two days before (2026-11-23).
  // A refresh and a flagship report get no such notes, and keep the headline's verdict.
  if (repeated && (refresh || preset)) {
    entry.outcome = `skipped: repeats a recent story («${repeated}»)`;
    report.push(entry);
    log(`skip "${story.headlineHint}": repeats "${repeated}"; items marked as seen`);
    return { rejected: true, items };
  }
  // One story per instrument within eight hours, unless it sets a record or reverses (lib/context.mjs; the owner's go,
  // 2026-10-19: an ordinary day's move is on the market board). The items take the short mark, as a held story's do.
  const sameInstrument = refresh ? null : repeatsInstrument(story, [...existing, ...RUN_PUBLISHED]);
  if (sameInstrument) {
    entry.outcome = `skipped: a second move of the same instrument within eight hours («${sameInstrument}»)`;
    report.push(entry);
    log(`skip "${story.headlineHint}": the same instrument's move already ran within eight hours ("${sameInstrument}"); items marked for one retry`);
    return { rejected: true, items };
  }

  // The latest price of what the story is about (lib/context.mjs; the owner, 2026-10-19), read just before writing: the
  // oil story of that morning printed a price six hours old. Not for a flagship report, which is about its own figures.
  // It comes on top of the evidence's five items (lib/news-evidence.mjs), on purpose: that cap holds the reports and the
  // document a story is told from, and a price line is neither (eventSourcesOf() leaves it out). Held under the cap, the
  // busiest market stories, the ones with five reports, would lose their latest price (a review of 2026-11-01 read the cap
  // as one on every source; no published story has had more than five).
  if (!preset) {
    const market = await marketData({ story, sources: eventSources, log });
    if (market) {
      sources.push(market);
      log(`market data: ${market.title}`);
    }
  }

  // Stage one: the desk notes, the checked facts of the one event; stage two: the story written from them.
  // Keep early failures visible in private writing audits, including a provider stopping before its first draft.
  await checkpoint("evidence");
  const control = !LAUNCHED && Boolean(LESSONS) && inControlGroup(story);
  const lessons = control ? "" : LESSONS;
  if (control) log(`control group: "${story.headlineHint}" is written without the lessons`);
  // The published stories this one may continue go to the desk notes, the first desk to read the sources whole: it says
  // which one the event continues and what happened since (lib/editorial.mjs, the follow-up; the owner, 2026-11-15). Not
  // for a refresh, which tells its own story again, nor for a flagship report, told from its own document.
  const published = refresh || preset ? [] : relatedRecent(story.headlineHint, existing, { follows: repeated ?? story.follows });
  if (repeated && !refresh && !preset) log(`"${story.headlineHint}" reads as "${repeated}" again; the desk notes say whether anything happened since`);
  if (published.length) log(`already published, for the desk notes to judge: ${published.map((a) => `"${a.title}"`).join(" | ")}`);
  const notesResult = await deskNotes({ story, sources, log, lessons, published });
  const notes = notesResult?.notes ?? null;
  // No notes, no story this round (2026-11-22). Without them the writer was handed the raw sources, an Arabic outlet's
  // own sentences among them, and written long past the gates the notes hold (too few facts, nothing explaining the
  // event): the failure of the desk that reads the sources became a licence to skip it. The items take the short mark
  // and the event is tried again in a later round.
  if (!notes) {
    entry.outcome = "skipped: the desk notes could not be taken";
    report.push(entry);
    log(`skip "${story.headlineHint}": the desk notes failed; items marked for one retry`);
    return { rejected: true, items };
  }
  const followUp = notes?.followUp ?? null;
  // Nothing has happened since the story it follows: the event is told, and telling it again is a repeat. The items are
  // marked as a repeat's are.
  const told = nothingNewSince(notes);
  if (told) {
    entry.outcome = `skipped: nothing new since a published story («${told}»)`;
    report.push(entry);
    log(`skip "${story.headlineHint}": the sources report nothing new since "${told}"; items marked as seen`);
    return { rejected: true, items };
  }
  if (followUp) {
    entry.followUp = { title: followUp.title, newSince: followUp.newSince };
    log(`follow-up of "${followUp.title}": ${followUp.newSince || "what is new was not said"}`);
  }
  if (notes) {
    const jobs = Object.entries(notes.facts.reduce((n, f) => ({ ...n, [f.job || "?"]: (n[f.job || "?"] ?? 0) + 1 }), {})).map(([j, c]) => `${j} ${c}`).join(", ");
    log(`desk notes: ${notes.facts.length} facts (${jobs}), ${notes.quotes.length} quotes (${notesResult.model})`);
  }
  await checkpoint("notes", { notes, notesModel: notesResult?.model });
  // Too little checked material for a developed report (the owner, 2026-10-18: "too short"): no developed report is
  // forced out of it. The event runs as a short story instead (lib/editorial.mjs SHORT_STORY; the owner, the same day,
  // on al-aalem.com's 200-word item), through the same desk, critic and check, at most SHORT_DAILY_CAP in 24 hours. Past
  // the cap, or for a refresh, it is not written and its items take the short mark, so the event is tried again when
  // more outlets have reported it.
  let short = false;
  // Short stories in the last 24 hours, this run's included (SHORT_DAILY_CAP).
  const shortToday = () => existing.filter((a) => a.kind === "news" && a.format === "short" && hoursSince(a.publishedAt) < 24).length + SHORT_PUBLISHED;
  // Remarks (calls, emphasis, praise) are kept for the writer but never count toward a developed report, and neither
  // does a pile of figures nothing explains (NEWS_MIN_EXPLAINING: the euro-area GDP story of 2026-10-30).
  const substantive = substantiveFacts(notes);
  const explaining = explainingFacts(notes);
  const thin = substantive < NEWS_MIN_FACTS ? `${substantive} substantive facts (remarks not counted), fewer than ${NEWS_MIN_FACTS}` : `${explaining} facts explaining it (causes and reactions), fewer than ${NEWS_MIN_EXPLAINING}`;
  if (story.format === "short") {
    // An official data release (lib/reports.mjs releaseStory) is told short, however many figures its release carries.
    short = true;
    entry.format = "short";
    log(`short story: "${story.headlineHint}" is a data release`);
  } else if (notes && (substantive < NEWS_MIN_FACTS || explaining < NEWS_MIN_EXPLAINING)) {
    if (refresh || shortToday() >= SHORT_DAILY_CAP) {
      entry.outcome = `skipped: too little material for a developed report (${thin})${refresh ? "" : `; ${SHORT_DAILY_CAP} short stories already in 24 hours`}`;
      report.push(entry);
      log(`skip "${story.headlineHint}": ${thin}; items marked for one retry`);
      return { rejected: true, items };
    }
    short = true;
    entry.format = "short";
    log(`short story: "${story.headlineHint}" has ${thin} (${shortToday() + 1} of ${SHORT_DAILY_CAP} short stories in 24 hours)`);
  }
  let { draft, model: writerModel } = await writeArticle({ story, sources, notes, log, lessons, short });
  // The writer's own draft, before the desk and the critic touch it: what a private pair compares.
  const firstDraft = draft;
  await checkpoint("written", { notes, firstDraft, writerModel });
  const desk = await copyDeskPass(draft, { sources, minWords: short ? SHORT_WORDS.minWords : NEWS_FLOOR });
  draft = desk.draft;
  const deskModel = desk.model;
  // A news story is a developed report or it is not published (NEWS_FLOOR in lib/editorial.mjs, the owner, 2026-10-18).
  // `let`: a long story whose revision gives up a table read out may run short (READOUT, below); the checks' closures follow.
  let minWords = short ? SHORT_WORDS.minWords : newsFloor(notes);
  // A long story whose body reads a table out (lib/style.mjs readoutRoute()): the finding goes to the revision, and the
  // revision is a short story's when the rows, gone, would leave less than the floor; a refresh keeps its form.
  const routeReadout = (d, built) => (short ? readoutRoute(d, [], {}) : readoutRoute(d, built, { floor: NEWS_FLOOR, room: !refresh && shortToday() < SHORT_DAILY_CAP }));
  // From here the story is a short one: no boxes, the short critic, the short floor, SHORT_DAILY_CAP.
  const goShort = (why) => {
    short = true;
    minWords = SHORT_WORDS.minWords;
    entry.format = "short";
    entry.shortAfterReadout = true;
    log(`short story: "${draft.title}": ${why} (${shortToday() + 1} of ${SHORT_DAILY_CAP} short stories in 24 hours)`);
  };
  let checks = programmaticChecks(draft, sources, { recentTitles, minWords });
  let review = await critique({ draft, sources, log, short, followUp });
  await checkpoint("first-review", { deskDraft: draft, firstReview: review, checks });
  entry.editorialReviews = [{ pass: 1, verdict: review.verdict, readerCheck: review.readerCheck }];
  log(`critic "${draft.title}": ${review.verdict} score=${review.score} issues=${review.issues.length}`);
  for (const issue of [...checks.issues, ...review.issues].slice(0, 4)) log(`  · ${String(issue).slice(0, 160)}`);

  let revised = false;
  // The gate: a draft goes out untouched only on a "publish" verdict with a score of 6 or more and clean
  // programmatic checks. Anything else takes the one revision round against the critic's list and faces the
  // critic again; the post-revision threshold (not "reject", 6 or more) is the owner's and does not change.
  const straightOut = review.verdict === "publish" && review.score >= 6 && checks.ok;
  if (!straightOut) {
    // How the story is built (lib/style.mjs structural(): chopped under subheads, a document read out item by item)
    // rides along with the revision the story is getting anyway; it never sends a story to one or rejects it (2026-11-11).
    // A table read out (lib/style.mjs READOUT, 2026-11-11: the body gives a release's rows to fill the floor) goes to the
    // revision, and code decides its form (readoutRoute()): when the rows, given up for two or three sentences, leave less
    // than a developed report, the revision is the short story's, keeping the chart and table where the rows belong.
    const built = structural(checks.warnings);
    const route = routeReadout(draft, built);
    if (route.withheld) log(`table read-out in "${draft.title}" not sent to the revision: about ${route.left} words would remain, and ${refresh ? "a refresh keeps its form" : `${SHORT_DAILY_CAP} short stories already ran in 24 hours`}`);
    const issues = [...checks.issues, ...built.filter((w) => route.send || !w.startsWith(READOUT)), ...review.issues];
    if (!issues.length) issues.push(`المحرر أعطى المسودة ${review.score}/10 (${review.verdict})${review.summary ? `: ${review.summary}` : ""}؛ راجع الدقة والعزو والعربية.`);
    const reviewed = draft;
    const visuals = { chart: draft.chart ?? null, table: draft.table ?? null };
    // Nor is a story padded to the floor sent back to pad it again (lib/style.mjs thinRoute(), 2026-12-29).
    const thin = !route.short && thinRoute({ thin: desk.thin, floor: NEWS_FLOOR, room: !refresh && shortToday() < SHORT_DAILY_CAP, short });
    if (route.short) goShort(`about ${route.left} words would remain once its table read out gives way`);
    if (thin) {
      issues.unshift(`مادة الخبر لا تكفي لتقرير مطوّل: بعد حذف ما يتكرر يبقى منه نحو ${desk.thin} كلمة. اكتبه خبراً قصيراً بالوقائع التي تحملها المصادر، واحذف كل حساب أو مقارنة لا تضيف إلى القارئ معلومة.`);
      goShort(`the desk's text came to ${desk.thin} words, under ${NEWS_FLOOR}`);
    }
    const revision = await reviseArticle({ draft, sources, issues, log, notes, lessons, short });
    if (route.short || thin) revision.draft = { ...revision.draft, ...visuals };
    draft = (await copyDeskPass(revision.draft, { includeBody: true, sources, minWords })).draft;
    writerModel = `${writerModel} → ${revision.model}`;
    revised = true;
    checks = programmaticChecks(draft, sources, { recentTitles, minWords });
    const cut = lastCut(draft, checks, { sources, recheck: (d) => programmaticChecks(d, sources, { recentTitles, minWords }) });
    if (cut.removed) entry.lastCut = cut.removed;
    ({ draft, checks } = cut);
    ({ draft, checks } = await lastDeskPass(draft, checks, { sources, minWords, recheck: (d) => programmaticChecks(d, sources, { recentTitles, minWords }) }));
    const trimmed = sentenceCut(draft, checks, { recheck: (d) => programmaticChecks(d, sources, { recentTitles, minWords }) });
    if (trimmed.removed) entry.sentenceCut = trimmed.removed;
    ({ draft, checks } = trimmed);
    if (!checks.ok) {
      await checkpoint("rejected-checks", { finalDraft: draft, checks });
      entry.outcome = `rejected after revision: ${checks.issues.join(" | ")}`;
      report.push(entry);
      log(`reject "${draft.title}" after revision: ${checks.issues.join(" | ")}`);
      return { rejected: true, items };
    }
    // Every revised draft faces the critic again and is published only with a second-pass score of 6 or more.
    const floor = 6;
    review = await critique({ draft, sources, previousIssues: issues, log, short, followUp });
    await checkpoint("second-review", { finalDraft: draft, finalReview: review, checks });
    entry.editorialReviews.push({ pass: 2, verdict: review.verdict, readerCheck: review.readerCheck });
    log(`critic (second pass) "${draft.title}": ${review.verdict} score=${review.score} issues=${review.issues.length}`);
    if (review.verdict === "reject" || review.score < floor) {
      entry.outcome = `rejected by critic after revision (${review.score}): ${review.summary}`;
      log(`reject "${draft.title}" by the critic after revision (${review.score})`);
      report.push(entry);
      return { rejected: true, items };
    }
    // Passed, yet still "revise": the critic's remaining findings are mended before the check, not printed (2026-10-18:
    // Claude's second pass at 8 still named a forecast stated as certain and a sequence no source gives, and the blind
    // fact-check passed both). The thresholds above are unchanged; a repair the checks refuse leaves the reviewed draft.
    if (review.verdict === "revise" && review.issues.length) {
      try {
        // The revision can bring a table read out back (a dry run of 2026-11-12: the German trade story's first draft held
        // one paragraph of rows, 18% of its body; the revision, merging a thin section, and this mend, asked for "the trend
        // from the table", left two, 26% of 318 words). The mend, which runs anyway, then carries the finding too, routed
        // the same way (readoutRoute()); a short mend becomes the story only if it passes its checks.
        const mendBuilt = structural(checks.warnings);
        const mendRoute = routeReadout(draft, mendBuilt);
        if (mendRoute.withheld) log(`table read-out in "${draft.title}" not sent to the mend: about ${mendRoute.left} words would remain`);
        const mendIssues = [...review.issues, ...(mendRoute.send ? mendBuilt.filter((w) => w.startsWith(READOUT)) : [])];
        const mendShort = mendRoute.short;
        const mendFloor = mendShort ? SHORT_WORDS.minWords : minWords;
        const mend = await reviseArticle({ draft, sources, issues: mendIssues, log, notes, lessons, short: short || mendShort, settled: issues });
        // A figure the revision took out that the mend puts back is an earlier finding undone (restoredFigures()): refused,
        // rescue or not.
        const revisedDraft = draft;
        const recheck = (d) => {
          const c = programmaticChecks(d, sources, { recentTitles, minWords: mendFloor });
          const back = restoredFigures(reviewed, revisedDraft, d, mendIssues.join(" "));
          return back.length ? { ...c, ok: false, issues: [...c.issues, `الإصلاح الأخير أعاد رقماً حذفته المراجعة: ${back.join("، ")}`] } : c;
        };
        // A short mend returns no chart or table; a story that went short after a table read out keeps its own.
        const mendDraft = mendShort || entry.shortAfterReadout ? { ...mend.draft, chart: draft.chart ?? null, table: draft.table ?? null } : mend.draft;
        let mended = (await copyDeskPass(mendDraft, { includeBody: true, sources, minWords: mendFloor })).draft;
        let mendedChecks = recheck(mended);
        // A mend the checks refuse for a fault of the desk's trade gets the revision's own rescue, the last cut and the
        // last desk pass, before it is thrown away (2026-10-28): from 25 to 28 October five mends that had put right all
        // the second pass's findings were discarded for one long sentence or a long lede, and the drafts that went out
        // still carried them (Apollo's stake credited to Mubadala Capital's announcement instead of to insiders, among
        // nine; Almarai's possible revenue stated as certain).
        if (!mendedChecks.ok) {
          ({ draft: mended, checks: mendedChecks } = lastCut(mended, mendedChecks, { sources, recheck }));
          ({ draft: mended, checks: mendedChecks } = await lastDeskPass(mended, mendedChecks, { sources, minWords: mendFloor, recheck }));
          ({ draft: mended, checks: mendedChecks } = sentenceCut(mended, mendedChecks, { recheck }));
        }
        if (mendedChecks.ok) {
          draft = mended;
          checks = mendedChecks;
          writerModel = `${writerModel} → ${mend.model}`;
          entry.mendedAfterReview = review.issues.length;
          entry.mendIssues = mendIssues;
          log(`mended "${draft.title}": the second pass's ${review.issues.length} finding(s) sent back once more${mendRoute.send ? ", with the table read out" : ""}`);
          // Only once the short mend has passed its checks: a refused one leaves the long reviewed draft, long.
          if (mendShort) goShort(`about ${mendRoute.left} words would have remained once its table read out gave way, so the mend wrote it short`);
        } else log(`mend refused by the checks (${mendedChecks.issues.map((i) => i.slice(0, 60)).join(" | ")}); the reviewed draft goes on`);
      } catch (error) {
        if (error.meta?.quota || error.meta?.status === 401) throw error;
        log(`mend failed (${String(error.message).split("\n")[0].slice(0, 120)}); the reviewed draft goes on`);
      }
    }
  }

  // The check before publication (the owner, 2026-09-26: "check, repair, hold"; lib/precheck.mjs). The final text is
  // read against its sources by the blind fact-check; what the sources disprove is repaired and read again, at most
  // three times. A story still wrong, or one the check could not read, is held: not published, tried again later. Once
  // clean, the sentences of its dek, lede and body that no source bears on are cut, but for a definition, a quote code
  // finds or the wires' clause on a withheld term (2026-10-28); such a cut may take the story a tenth under the floor.
  const lessonsTag = control ? "control" : LESSONS_VERSION ? `v${LESSONS_VERSION}` : null;
  const pre = await precheck({ draft, sources, log, validate: (d, { cut = false } = {}) => programmaticChecks(d, sources, { recentTitles, minWords: cut ? Math.floor(minWords * 0.9) : minWords }), unsourced: true, size: { existing, board: await marketBoard() } });
  const found = pre.rounds.reduce((n, r) => n + r.found.length, 0);
  entry.precheck = { ok: pre.ok, repairs: pre.repairs, rounds: pre.rounds.length, found, ...(pre.trimmed ? { unsourcedCut: pre.trimmed } : {}) };
  await checkpoint(pre.ok ? "checked" : "held", { finalDraft: pre.ok ? pre.draft ?? draft : draft, finalReview: review, precheck: entry.precheck });
  if (!pre.ok) {
    entry.outcome = `held by the check before publication: ${pre.held}`;
    report.push(entry);
    log(`held "${draft.title}": ${pre.held}`);
    for (const f of pre.unresolved ?? []) log(`  ✗ [${f.class}] ${f.sentence.slice(0, 140)}`);
    await recordPrecheck({ slug: buildSlug(draft, story), title: draft.title, pre, writer: writerModel, lessons: lessonsTag, held: true });
    return { rejected: true, items };
  }
  if (pre.repairs || pre.trimmed) {
    // A repair rewrites the fields it was shown; a short story still carries no boxes.
    draft = short ? { ...pre.draft, keyFacts: [], whyItMatters: "", whyBasis: [] } : pre.draft;
    checks = programmaticChecks(draft, sources, { recentTitles, minWords });
    const done = [pre.repairs ? `${found} proved error(s) repaired (${pre.repairs} repair(s)); the repaired text checked clean` : "", pre.trimmed ? `${pre.trimmed} sentence(s) no source bears on cut` : ""];
    log(`precheck "${draft.title}": ${done.filter(Boolean).join("; ")}`);
  } else log(`precheck "${draft.title}": clean`);
  // The tags are held to the text that goes out, not the writer's first: a desk pass, a mend or a cut can take away the
  // only word a tag stood on (2PointZero kept «نتائج الشركات» and filed under it, the audit of 2026-10-31).
  draft = { ...draft, tags: cleanTags(draft.tags ?? [], tagsText(draft)).slice(0, 6) };

  // The whole story and its sources' own lead photographs go to the picture desk: the cascade's place and the
  // subject of the sources' photographs come before the writer's searches (lib/images.mjs findImage()).
  const image = refresh ? refresh.data.image : TEXT_ONLY ? null : await pickImage({ draft, story, log, exclude: usedImages(existing), sources, photoDir: HANDOUT_DIR, onSearch: (search) => (entry.photoSearch = search) });
  if (image?.url) RUN_IMAGES.add(image.url);
  const slug = refresh ? refresh.data.slug : buildSlug(draft, story);
  let markdown = serializeArticle({
    pending: DRAFT,
    format: short ? "short" : "full",
    draft,
    slug,
    section: story.section,
    sources,
    image,
    // The copy desk edited the story on its way in; later sweeps skip it (no tokens spent twice).
    deskedAt: deskModel ? isoNow() : null,
    models: { editor: models.editor, writer: writerModel, critic: review.model, vision: image?.model ?? null, desk: deskModel, lessons: lessonsTag },
    quality: {
      score: review.score,
      verdict: review.verdict,
      revised,
      // "clean" or "repaired": the second look audits a sample of the clean ones and every repaired one.
      precheck: pre.repairs ? "repaired" : "clean",
      // Sentences no source bears on, cut once the story read clean (lib/precheck.mjs trimUnsourced).
      ...(pre.trimmed ? { unsourcedCut: pre.trimmed } : {}),
      // The verdict and summary are the second review's, written before the mend (2026-10-23).
      ...(entry.mendedAfterReview ? { mended: entry.mendedAfterReview } : {}),
      importance: story.importance,
      warnings: checks.warnings,
      criticSummary: review.summary,
    },
  });
  if (refresh) markdown = mergeNewsRefresh(refresh.original, markdown, { note: REFRESH_NOTE });
  entry.outcome = refresh ? "refreshed" : "published";
  if (refresh) entry.editorialRefresh = { reason: REFRESH_NOTE, at: isoNow() };
  entry.whyBasis = draft.whyBasis ?? [];
  entry.slug = slug;
  entry.title = draft.title;
  entry.score = review.score;
  entry.image = image ? "photo" : "cover-art";
  await checkpoint("accepted", { finalDraft: draft, finalReview: review, outcome: entry.outcome });
  report.push(entry);
  if (!DRY_RUN || PREVIEW_DIR) {
    const dir = PREVIEW_DIR ?? ARTICLES_DIR;
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, `${slug}.md`), markdown);
  }
  log(`${refresh ? "refreshed" : DRAFT ? "drafted" : "published"} "${draft.title}" -> ${slug}${DRY_RUN ? " (dry-run)" : ""}`);
  await recordPrecheck({ slug, title: draft.title, pre, writer: writerModel, lessons: lessonsTag, held: false });
  // The evidence the story rests on, as its sources read at publication (lib/snapshots.mjs: the passages and the check's
  // verdicts, never the pages), committed with the story. From the same numbered list the check read, so each quote
  // stays with its own source. A failure to save never stops a story.
  const storyText = [draft.title, draft.subtitle, draft.lede, draft.body, draft.whyItMatters, ...(draft.keyFacts ?? []).map((k) => `${k.label} ${k.value}`)].join("\n");
  if (!DRY_RUN) await saveSnapshot({ slug: refresh ? `${slug}-refresh-${Date.now()}` : slug, title: draft.title, publishedAt: refresh?.data.publishedAt ?? isoNow(), kind: refresh ? "editorial-refresh" : "publication", sources: [...checkSourcesOf(sources), ...(pre.earlier ?? [])], checks: pre.checks ?? [], storyText }).catch((error) => log(`evidence for ${slug} not saved: ${String(error.message).slice(0, 120)}`));
  if (short && !refresh) SHORT_PUBLISHED += 1;
  // The evidence pairs measure the lessons on developed reports; a short story is not paired.
  return { slug, items, title: draft.title, pairing: !control && LESSONS && !short ? { story, sources, firstDraft, firstNotes: notes, slug, title: draft.title } : null };
}

/** One published story written again privately with the reference lessons; every draft judged blind; nothing published. */
async function evidencePair(pairing) {
  // A record that exists but cannot be read is left for a person: rewriting it would lose the evidence gathered so far.
  const raw = await readFile(PAIRS_PATH, "utf8").catch(() => null);
  let record = { version: 1, pairs: [] };
  if (raw !== null) {
    try {
      record = JSON.parse(raw);
    } catch {
      log("evidence pair skipped: pipeline/state/pairs.json cannot be read; it is left as it is for a person to look at");
      return;
    }
  }
  const today = new Date().toISOString().slice(0, 10);
  if (record.pairs.filter((p) => String(p.at).startsWith(today)).length >= PAIRS_PER_DAY) return;
  // The references: the kept version (no lessons until the first promotion), and from the launch no lessons as well.
  // When the live lessons are the kept ones, a live-vs-kept pair says nothing about a change and is not paid for.
  const refs = [];
  if (KEPT !== LESSONS) refs.push({ key: "kept", lessons: KEPT });
  if (LAUNCHED && KEPT) refs.push({ key: "none", lessons: "" });
  const writer = pairing.sources.filter((s) => s.text);
  if (!refs.length || !writer.length) return;
  const check = writer.map((s, i) => ({ n: i + 1, name: s.sourceNameEn ?? s.sourceName ?? "", title: s.title ?? "", url: s.url, publishedAt: s.publishedAt ?? null, text: s.text, reason: "" }));
  const stats = (j) => ({ errors: j.errors, drift: j.drift, severity: j.severity, supported: j.supported, notFound: j.notFound, checked: j.checked, words: j.words, keyFacts: j.keyFacts, classes: j.classes, programmatic: j.programmatic });
  try {
    const out = { at: new Date().toISOString(), slug: pairing.slug, checker: JUDGE_VERSION, lessons: `v${LESSONS_VERSION}`, lessonsHash: lessonsHash(LESSONS), keptVersion: KEPT_VERSION };
    out.live = stats(await judge({ draft: pairing.firstDraft, notes: pairing.firstNotes, writerSources: writer, checkSources: check, log }));
    for (const ref of refs) {
      // The private drafts read exactly what the published first draft read, feed summaries included (a stress test,
      // 2026-09-26: they had been given only the fetched texts, so the two sides of a pair differed by more than the
      // lessons). The fact-check reads the fetched texts for both.
      const { draft, notes } = await draftWith({ story: pairing.story, sources: pairing.sources, lessons: ref.lessons, log });
      out[ref.key] = stats(await judge({ draft, notes, writerSources: writer, checkSources: check, log }));
    }
    // With no kept version yet, the kept version is no lessons: the same draft answers both questions.
    if (!KEPT && out.kept) out.none = out.kept;
    record.pairs = [...record.pairs, out].slice(-1000);
    if (!DRY_RUN) {
      await writeJsonAtomic(PAIRS_PATH, record);
    }
    log(`evidence pair "${pairing.title}": ${out.live.errors} proved error(s) live (v${LESSONS_VERSION})${out.kept ? `, ${out.kept.errors} with the kept lessons (v${KEPT_VERSION})` : ""}${out.none && out.none !== out.kept ? `, ${out.none.errors} with none` : ""}; the private drafts are not published`);
  } catch (error) {
    log(`evidence pair failed: ${String(error.message).split("\n")[0].slice(0, 160)}`);
  }
}

async function runNews(report) {
  LAUNCHED = (await readJson(path.join(root, "src", "data", "site.json"), {})).private === false;
  const lessons = await loadLessons();
  if (lessons.damaged) log(`lessons: ${lessons.damaged} cannot be read; this round writes without lessons, and the file is left for a person`);
  LESSONS = lessonsBlock(lessons);
  LESSONS_VERSION = LESSONS ? lessons.version : null;
  KEPT = keptBlock(lessons);
  KEPT_VERSION = lessons.kept?.version ?? 0;
  if (LESSONS) log(`lessons: version ${lessons.version}, ${lessons.lessons.filter((l) => l.status === "active").length} active, read by the desk notes and the writer`);
  if (REFRESH) return runNewsRefresh(report);
  const config = await readJson(path.join(root, "pipeline", "sources.json"), { sources: [] });
  // News is filed only into the news sections; the analysis and explainers hubs hold the paper's own pieces.
  const sections = newsSectionsOf(await readJson(path.join(root, "src", "data", "sections.json"), []));
  const state = await loadState();
  const existing = await loadExistingArticles();
  const recentTitles = existing.filter((a) => hoursSince(a.publishedAt) < 96).map((a) => a.title);
  // Stories per section in the last 24 hours, so the editor can favour a quiet section over a crowded one.
  const coverage24h = {};
  for (const a of existing) if (a.kind === "news" && hoursSince(a.publishedAt) < 24) coverage24h[a.section] = (coverage24h[a.section] ?? 0) + 1;

  const candidates = await gatherCandidates(config.sources, state, existing);
  log(`candidates: ${candidates.length} fresh unseen items`);
  // One item can be a story (an official institution's own release), and two outlets on one event are one: the floor
  // of three had a run of chosen sources (`--source=`) end without asking the editor (2026-11-23).
  if (candidates.length < 1) {
    log("no candidates; nothing to do");
    return { report, published: 0 };
  }

  const publishedToday = Object.values(coverage24h).reduce((n, v) => n + v, 0);
  const room = Math.max(0, DAILY_CAP - publishedToday);
  if (room === 0) {
    log(`daily budget spent: ${publishedToday} news stories in the last 24 hours (cap ${DAILY_CAP}); nothing more today`);
    return { report, published: 0 };
  }
  const runLimit = Math.min(LIMIT, room);
  if (runLimit < LIMIT) log(`the day's pace leaves room for ${runLimit} of ${LIMIT} stories: ${publishedToday} news stories in the last 24 hours (cap ${DAILY_CAP})`);
  const recent = existing.filter((a) => hoursSince(a.publishedAt) < 96).map((a) => ({ title: a.title, publishedAt: a.publishedAt }));
  // The places with no story lately, for the editor's rotation (select.mjs, THE WEIGHTS); none on a run for chosen sections.
  const quiet = SECTIONS.length ? null : quietPlaces(existing.filter((a) => !a.draft));
  if (quiet && (quiet.desks.length || quiet.areas.length)) log(`rotation: quiet ${[...quiet.desks, ...quiet.areas].map((p) => `${p.name} (${Number.isFinite(p.days) ? `${Math.floor(p.days)}d` : "never"})`).join(", ")}`);
  const waiting = SECTIONS.length ? [] : waitingStories(candidates, state.items);
  if (waiting.length) log(`waiting from the last round: ${waiting.map((w) => `"${w.headline}" [${w.importance}]`).join(", ")}`);
  const selection = await selectStories({ candidates, recentTitles, recent, sections, coverage24h, quiet, waiting, limit: runLimit, log, only: SECTIONS });
  const editorModel = selection.model;
  const { stories, owed: waited } = keepWaiting(selection.stories, waiting);
  log(`editor (${editorModel}) selected ${stories.length} stories`);
  if (waiting.length) log(`waiting stories chosen again: ${waited.size} of ${waiting.length}`);
  // Never a rotation story here: those come beyond the limit, and rotationSwap() below runs one of them at most, as a
  // tie-breaker and never in place of an Arab story. Taken by score with the rest, two of them (Kenya, Kazakhstan)
  // took both places of a run from its Iraqi and Jordanian stories before that rule was ever asked (2026-11-23).
  const ordinary = stories.filter((s) => !s.rotation);
  let chosen = ordinary.filter((s) => s.importance >= MIN_IMPORTANCE).slice(0, runLimit);
  // `--sections=energy,markets` on a news run: the desk asked for one part of the paper. Keep only those
  // stories (a point under the threshold is allowed, as for a starved section) and skip the balancing,
  // which exists to spread a general run across sections, not to override a deliberate choice.
  if (SECTIONS.length) {
    chosen = ordinary.filter((s) => SECTIONS.includes(s.section) && s.importance >= MIN_IMPORTANCE - 1).slice(0, runLimit);
    log(`news restricted to ${SECTIONS.join(", ")}: ${chosen.length} of ${stories.length} selected stories qualify`);
  }
  // Section balance: a section with nothing in three days takes its best candidate (one point under
  // the threshold is enough) in place of the weakest chosen story from a section already served, so
  // no section runs empty while another fills up: الدفاع stayed empty for a week this way, its
  // stories scoring 6 and deferred behind the economy's every run.
  const sectionIds = sections.map((x) => (typeof x === "string" ? x : x.id));
  // The stories a balance brought in: the rotation, a tie-breaker, never undoes one.
  const balanced = new Set();
  // …and the ones a balance owes the run a place for (the section's and the Arab world's), with
  // the ones the last round put off: writeOrder() below.
  const owed = new Set(waited);
  const starved = SECTIONS.length ? [] : sectionIds.filter((sec) => !existing.some((a) => a.kind === "news" && a.section === sec && hoursSince(a.publishedAt) < 72) && !chosen.some((x) => x.section === sec));
  for (const sec of starved) {
    const pick = ordinary.find((x) => x.section === sec && !chosen.includes(x) && x.importance >= MIN_IMPORTANCE - 1);
    if (!pick) continue;
    if (chosen.length >= runLimit) {
      // Nor does a story the last round put off give way again: it would wait until it is stale.
      const served = givesWay(chosen, pick, (x) => !waited.has(x) && (chosen.filter((y) => y.section === x.section).length > 1 || (coverage24h[x.section] ?? 0) > 0));
      if (!served) continue;
      chosen.splice(chosen.indexOf(served), 1);
      log(`section balance: "${served.headlineHint}" (${served.section}, ${served.importance}) gives way`);
    }
    chosen.push(pick);
    balanced.add(pick);
    owed.add(pick);
    log(`section balance: ${sec} has had nothing for three days; "${pick.headlineHint}" [${pick.importance}] added`);
  }
  // Region balance: our readers live in the Gulf, Egypt and the Maghreb, and their own economies come first
  // (2026-09-24: beside الشرق الأوسط, whose economy file ran about 40% Saudi, Gulf and Egyptian stories, ours
  // carried 8% from Egypt and the Maghreb). Each run takes at least one worthy story from there, one point under
  // the threshold being enough, until the last 24 hours hold ARAB_DAILY of them; it replaces the weakest chosen
  // story from elsewhere only when that one is not clearly stronger.
  const arabWorld = (regions) => (regions ?? []).some((r) => ARAB_REGIONS.includes(r));
  const arabToday = existing.filter((a) => a.kind === "news" && hoursSince(a.publishedAt) < 24 && arabWorld(a.regions)).length;
  if (!SECTIONS.length && arabToday < ARAB_DAILY && !chosen.some((s) => arabWorld(s.regions))) {
    const pick = ordinary.find((s) => arabWorld(s.regions) && !chosen.includes(s) && s.importance >= MIN_IMPORTANCE - 1);
    if (pick) {
      // Never the story the section balance has just brought in (`balanced`): a technology story added for a section
      // three days empty gave way at once to a Gulf markets story, and the run had two of markets and none of
      // technology, where the other markets story could have gone (2026-11-23).
      const elsewhere = chosen.length < runLimit ? null : givesWay(chosen, pick, (s) => !arabWorld(s.regions) && !balanced.has(s) && !waited.has(s));
      if (chosen.length < runLimit) chosen.push(pick);
      else if (elsewhere) {
        chosen.splice(chosen.indexOf(elsewhere), 1, pick);
        log(`region balance: "${elsewhere.headlineHint}" (${elsewhere.importance}) gives way`);
      }
      if (chosen.includes(pick)) owed.add(pick);
      if (chosen.includes(pick)) log(`region balance: ${arabToday} Gulf, Egyptian or Maghreb stories in 24 hours; "${pick.headlineHint}" [${pick.importance}] added`);
    }
  }
  // Rotation (select.mjs, THE WEIGHTS; the owner, 2026-11-21: "cover everything, but yet the most important stuff"): one
  // story a run from the Arab desk or the part of the world that has waited longest, never in place of an Arab story.
  const rotation = quiet ? rotationSwap({ chosen, stories, quiet, runLimit, minImportance: MIN_IMPORTANCE, keep: new Set([...balanced, ...waited]) }) : null;
  if (rotation) {
    if (rotation.drop) {
      chosen.splice(chosen.indexOf(rotation.drop), 1);
      log(`rotation: "${rotation.drop.headlineHint}" (${rotation.drop.importance}) gives way`);
    }
    chosen.push(rotation.pick);
    log(`rotation: ${rotation.place.name} has had no story for ${Number.isFinite(rotation.place.days) ? `${Math.floor(rotation.place.days)} days` : "as long as the record runs"}; "${rotation.pick.headlineHint}" [${rotation.pick.importance}] added`);
  }
  // The business of sport takes one story a run and SPORT_LIMITS.day in 24 hours (select.mjs, the owner, 2026-11-22):
  // the newsroom writes about three stories a run, and sport is not to take the economy's places. Counted from the
  // items a published sport story was written from (markItems below).
  const sportToday = new Set(Object.values(state.items).filter((i) => i.sport && i.decision === "published" && hoursSince(i.at) < 24).map((i) => i.slug)).size;
  const capped = sportCap({ chosen, stories, runLimit, minImportance: MIN_IMPORTANCE, today: sportToday, sections: SECTIONS });
  for (const s of capped.dropped) log(`sport: "${s.headlineHint}" (${s.importance}) waits: one story on the business of sport a run, ${SPORT_LIMITS.day} in 24 hours (${sportToday} so far)`);
  // The order they are written in: the run's budget drops the last ones (8 of 55 picks in the rounds of 15-21 November,
  // most never chosen again), and a balance's pick, pushed onto the end, would be the first to go.
  chosen = writeOrder(capped.chosen, owed);
  for (const s of stories) log(`  [${s.importance}] ${s.section}${s.tie ? ` (${s.tie})` : ""}${s.sport ? " (sport)" : ""} — ${s.headlineHint} (${s.ids.join(",")})${chosen.includes(s) ? "" : capped.dropped.includes(s) ? " (sport: over its limit)" : s.rotation ? ` (rotation for ${s.rotation}: not run)` : s.importance < MIN_IMPORTANCE ? " (below threshold)" : " (deferred: over limit)"}`);

  let published = 0;
  const publishedTitles = [...recentTitles];
  for (const story of chosen) {
    if (Date.now() - RUN_STARTED > RUN_BUDGET_MS) {
      log(`run budget of ${RUN_BUDGET_MS / 60000} minutes spent; "${story.headlineHint}" waits for the next run`);
      report.push({ headline: story.headlineHint, section: story.section, importance: story.importance, outcome: "deferred: run budget spent" });
      await markWaiting(state, [story], candidates, waiting);
      continue;
    }
    try {
      const result = await produceStory({ story, candidates, existing, recentTitles: publishedTitles, models: { editor: editorModel }, report });
      releaseWaiting(state.items, waitedAs(story, waiting), isoNow());
      if (!result) {
        await saveState(state);
        continue;
      }
      if (result.rejected) {
        markItems(state, result.items, "rejected");
      } else {
        markItems(state, result.items, "published", result.slug);
        if (story.sport) for (const item of result.items) state.items[fingerprint(item.url)].sport = true;
        publishedTitles.push(result.title);
        RUN_PUBLISHED.push({ kind: "news", section: story.section, title: result.title, publishedAt: isoNow() });
        published += 1;
        if (result.pairing && inPairSample(result.pairing.story)) await evidencePair(result.pairing);
      }
      await saveState(state);
    } catch (error) {
      if (error.meta?.quota) {
        // The plan's allowance (ChatGPT's, or Claude's session limit) is spent: this story and the rest wait, unmarked,
        // for a later run, rather than taking the rejection mark for a refusal that was never about them.
        log(`desk paused, the model's allowance is spent: ${String(error.message).split("\n").pop()}`);
        for (const rest of chosen.slice(chosen.indexOf(story))) report.push({ headline: rest.headlineHint, section: rest.section, outcome: "deferred: the model's allowance is spent", retryAt: error.meta.retryAt ?? error.meta.resets ?? null });
        await markWaiting(state, chosen.slice(chosen.indexOf(story)), candidates, waiting);
        break;
      }
      if (error.meta?.status === 401) {
        // So is a refused login (2026-11-22): the fault is the newsroom's key, and a rejection mark would keep the
        // event's items out for twelve hours, a second one for three weeks.
        log(`desk paused, the model refused the newsroom's login: ${String(error.message).split("\n").pop().slice(0, 160)}`);
        for (const rest of chosen.slice(chosen.indexOf(story))) report.push({ headline: rest.headlineHint, section: rest.section, outcome: "deferred: the model refused the newsroom's login" });
        await markWaiting(state, chosen.slice(chosen.indexOf(story)), candidates, waiting);
        break;
      }
      log(`story failed "${story.headlineHint}": ${String(error.message).split("\n")[0]}`);
      report.push({ headline: story.headlineHint, section: story.section, outcome: `error: ${String(error.message).split("\n")[0]}` });
      // A story that failed outright takes the rejection mark like a rejected one (another try after twelve
      // hours, then no more): unmarked, the editor chose the same failing story run after run (2026-09-24).
      releaseWaiting(state.items, waitedAs(story, waiting), isoNow());
      markItems(state, story.ids.map((id) => candidates.find((c) => c.id === id)).filter(Boolean), "rejected");
      await saveState(state);
      await sleep(3000);
    }
  }
  return { report, published };
}

/** Re-report exactly one owner-selected event through the normal gate, preserving its address/date. */
async function runNewsRefresh(report) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(REFRESH) || !REFRESH_NOTE.trim()) throw new Error("--refresh requires a single valid slug and --refresh-note");
  const original = await readFile(path.join(ARTICLES_DIR, `${REFRESH}.md`), "utf8");
  const parts = original.replace(/\r\n/g, "\n").match(/^---\n([\s\S]*?)\n---\n/);
  const data = parts ? YAML.parse(parts[1]) : null;
  if (data?.kind !== "news" || data.slug !== REFRESH || data.draft || !data.sources?.length) throw new Error("refresh requires an existing published news article with sources");
  const registry = await readJson(path.join(root, "pipeline", "sources.json"), { sources: [] });
  // A market quote of the first writing is read afresh by the refresh itself (lib/context.mjs), never fetched as a report.
  const candidates = data.sources.filter((s) => !/fidelity.com\/learning-center/.test(s.url) && !MARKET_QUOTE_URL.test(s.url)).slice(0, 4).map((s, i) => {
    const configured = registry.sources.find((r) => r.nameEn === s.nameEn);
    return { ...s, id: `refresh-${i}`, sourceId: configured?.id ?? s.nameEn, sourceName: s.name, sourceNameEn: s.nameEn,
      reliability: configured?.reliability ?? 2, kind: configured?.kind ?? "news", paywalled: Boolean(configured?.paywalled) };
  });
  const existing = await loadExistingArticles();
  const result = await produceStory({ story: { ids: candidates.map((s) => s.id), headlineHint: data.title, section: data.section,
    importance: data.quality?.importance ?? 6, regions: data.regions ?? [], angle: "إعادة تحرير الخبر نفسه بشرح اقتصادي وافٍ ومسنَد: تعريف المصطلحات الأساسية، موقع الأرقام في سياقها، آلية الأثر وحدوده، والتعريف بأصحاب الآراء. لا تطور جديد ولا حشو." },
    candidates, existing, recentTitles: existing.filter((a) => a.slug !== REFRESH && hoursSince(a.publishedAt) < 96).map((a) => a.title),
    models: { editor: data.models?.editor ?? null }, report, refresh: { original, data } });
  if (!result?.slug) throw new Error("editorial refresh did not pass; the published article was left intact");
  return { report, published: 0, refreshed: 1 };
}

// recentNews() and weekStories(), the hub pieces' material, live beside the loader in lib/article.mjs: never a draft.

/** The full text of a published story, as the material an analysis may cite and is checked against. */
function articleText(a) {
  const facts = (a.keyFacts ?? []).map((f) => `${f.label} ${f.value}`).join("\n");
  return [a.title, a.subtitle, a.lede, a.body, facts, a.whyItMatters].filter(Boolean).join("\n\n");
}

/**
 * The paper's own stories as source entries: the site's Sources component renders internal urls as
 * "مواد ذات صلة". With `withText` they also carry the story text for the checks and the critic.
 */
function internalSources(articles, { withText = false } = {}) {
  const stories = articles.map((a) => ({
    sourceName: "خازندار",
    sourceNameEn: "Khazendar",
    title: a.title,
    url: `/articles/${a.slug}/`,
    lang: "ar",
    publishedAt: a.publishedAt,
    ...(withText ? { text: articleText(a), summary: a.lede } : {}),
  }));
  // With the text go the passages of the stories' own sources that say otherwise (lib/disagree.mjs, 2026-12-28).
  return withText ? [...stories, ...disagreementSources(articles)] : stories;
}

/**
 * Shared tail of the explainer, analysis and paper modes: programmatic checks, the critic, one revision round
 * with a second critic pass, the photo, and the file. `checkSources` is what the draft is checked
 * against (the stories that raised an explainer's question, the related stories for an analysis, the research paper's text for a
 * paper reading); `sources` is what is filed.
 */
async function finishHubPiece({ kind, section, draft: firstDraft, sources, checkSources, recentTitles, wordLimits, story, headlineHint, headline, models, existing, report, notes = null, replace = null, idea = null, brief = null }) {
  // An idea piece («الفكر الاقتصادي», 2026-11-20) is a lesson in form: desked, checked and revised as an explainer is, judged
  // by its own rubric, and checked before publication, since its facts about the economist and the idea must hold.
  const lesson = lessonKind(kind);
  const deskKind = lesson === "explainer" ? "explainer" : kind === "paper" ? "paper" : "analysis";
  // The week's review and «في العمق» go over many stories: neither is the one argument an analysis is desked as (2026-12-25).
  const roundup = kind === "weekly" || kind === "feature";
  const desk = await copyDeskPass(firstDraft, { kind: deskKind, roundup, sources: checkSources ?? [] });
  let draft = desk.draft;
  const deskModel = desk.model;
  // An explainer's headline is the reader's question and the piece's spine: it stays through every revision and desk
  // pass after the first (2026-11-08). A test piece's revision had swapped «إذا كان لدى مصر دولارات أكثر من أي وقت مضى،
  // فلماذا تقتصد الحكومة فيها؟» for an abstract question its body then answered, and the owner found the body
  // "disassociated from the headline".
  const heldTitle = kind === "idea" ? essayHeadline(firstDraft.title, draft.title, idea) : lesson === "explainer" ? draft.title : null;
  const keepTitle = (d) => (heldTitle && d ? { ...d, title: heldTitle } : d);
  draft = keepTitle(draft);
  // A reading's headline is held against the last four days' news too, never only against its own kind's.
  const newsTitles = (existing ?? []).filter((a) => a.kind === "news" && hoursSince(a.publishedAt) < (kind === "weekly" ? 24 * 7 : 96)).map((a) => a.title);
  const flags = { [kind]: true, [lesson]: true, newsTitles };
  const recheck = (d) => checksHolding(heldTitle, d, checkSources, { ...flags, recentTitles });
  // `--preview`: every version of the piece, with the findings each hand was sent, is kept beside what the run would
  // publish (2026-12-23). A test had shown only the last text, and its log the first fifty letters of a sentence cut: that the
  // last cut had taken an explainer's answer to its own headline could be read nowhere.
  const versions = [];
  const keepVersion = async (stage, d, found = []) => {
    if (!PREVIEW_DIR) return;
    const { title, subtitle, lede, whyItMatters, body, worked, diagram, workedRefused } = d;
    versions.push({ stage, found, title, subtitle, lede, whyItMatters, body, worked, diagram, workedRefused });
    await mkdir(PREVIEW_DIR, { recursive: true });
    await writeFile(path.join(PREVIEW_DIR, `${kind}-versions.json`), JSON.stringify(versions, null, 2));
  };
  await keepVersion("writer", firstDraft);
  await keepVersion("desk", draft);
  const cutAs = { news: false, explainer: lesson === "explainer", analysis: lesson === "analysis" };
  let checks = recheck(draft);
  log(`checks ${kind} "${draft.title}": ${checks.metrics.words} words, ${checks.issues.length} issues, ${checks.warnings.length} warnings`);
  // A lesson part dropped for its figures is said by name: two explainers of 9 and 10 November ran without their worked
  // example, and the log's count of warnings could not say whether one had been written (2026-11-10).
  for (const warning of checks.warnings.filter((w) => / dropped: /.test(w))) log(`  · ${String(warning).slice(0, 160)}`);
  // Beside the critic, who holds the sources and knows the field, someone who has neither (lib/coldread.mjs, 2026-12-28).
  const readCold = async () => (lesson === "explainer" || lesson === "analysis" ? coldRead(draft, { log }) : null);
  const [review, cold] = await Promise.all([critique({ draft, sources: checkSources, ...flags, brief, log }), readCold()]);
  log(`critic ${kind}: ${review.verdict} score=${review.score} issues=${review.issues.length}`);
  // What the critic answered as its reader (verify.mjs, 2026-12-24): whether he stays, or where he stops.
  const readerSaid = (r) => r && log(`  reader ${r.holds ? "stays" : `stops at «${String(r.stops_at).slice(0, 80)}»`}: ${String(r.why ?? "").slice(0, 200)}`);
  readerSaid(review.reader);
  for (const issue of [...checks.issues, ...review.issues].slice(0, 4)) log(`  · ${String(issue).slice(0, 160)}`);
  const entry = { headline, section, outcome: "", ...(cold ? { coldReader: [cold] } : {}) };
  // A first pass under 5 is not worth a revision, except for the week's review, whose length and
  // many sources draw a 4 with a "revise" list from the free critic; it gets its round like any piece.
  // The long pieces (the week's review, «في العمق») draw a low first score from a few fixable slips; they get their revision.
  if (review.verdict === "reject" || (review.score < 5 && kind !== "weekly" && kind !== "feature")) {
    entry.outcome = `rejected (${review.score}): ${review.summary}`;
    report.push(entry);
    return { report, published: 0 };
  }
  let revised = false;
  let finalReview = review;
  let writerModel = models.writer;
  // An explainer's figures off its researcher's plan (the checks' «خارج الخطة» warning, 2026-11-08) go to its revision
  // and its mend as problems to cut; never a reason to reject the piece.
  // An analysis that wanders (more than three subheads, a lede past 75 words: lib/style.mjs structural(), 2026-11-11)
  // goes the same way: to its revision and its mend, never a rejection.
  // So does a reading whose lede names its researchers before it has said what they found (2026-12-16).
  // A sum worked in the text with no worked example to show it (`TEXT_SUM`, 2026-11-24) goes the same way.
  // So does a worked example the calculator refused or the checks dropped, with the reason (`WORKED_LOST`, 2026-12-17).
  // Prose chopped into statements (`PROSE`, 2026-12-24) goes too: an essay's, and since the 25th an explainer's or an analysis's.
  const sentBack = (c) => offPlan(c.warnings, kind);
  // The same gate as a news story: out untouched only on "publish" at 6 or more with clean checks.
  if (!straightOut(review, checks, kind) || lostReader(cold)) {
    const issues = [...checks.issues, ...sentBack(checks), ...review.issues, ...coldFindings(cold)];
    if (!issues.length) issues.push(`المحرر أعطى المسودة ${review.score}/10 (${review.verdict})${review.summary ? `: ${review.summary}` : ""}؛ راجع الدقة والعزو والعربية.`);
    const reviewed = draft;
    // The desk reads the revised body, as a news story's (2026-10-24): it had read a hub piece's body only in the first
    // draft, so the text that went out was the reviser's and the mender's, never desked, in 40 of the 45 hub pieces then
    // published (the AI-agents reading: «مقيّمون بشريون»، «سقف أعلى»، «تجد الورقة» written after the desk had passed).
    const settled = await correctedInTurns(draft, issues, async (from, asked, before, round) => {
      const revision = await reviseArticle({ draft: from, sources: checkSources, issues: asked, log, wordLimits, kind: lesson, notes, brief, settled: before });
      writerModel = `${writerModel} → ${revision.model}`;
      const stage = round > 1 ? "second revision" : "revision";
      await keepVersion(stage, revision.draft, asked);
      let d = keepTitle((await copyDeskPass(keepTitle(revision.draft), { kind: deskKind, roundup, sources: checkSources ?? [] })).draft);
      let c = recheck(d);
      await keepVersion(`${stage} desked`, d, c.issues);
      // A long piece loses the sentence, not itself, for a figure no source has, as a news story has since 22 October.
      ({ draft: d, checks: c } = lastCut(d, c, { sources: checkSources ?? [], as: cutAs, recheck }));
      ({ draft: d, checks: c } = await lastDeskPass(d, c, { sources: checkSources ?? [], kind: deskKind, roundup, recheck }));
      // Three sentences at most of a long piece, two of a news story; its word floor is checked again either way.
      ({ draft: d, checks: c } = sentenceCut(d, c, { max: 3, recheck }));
      return { draft: keepTitle(d), checks: c };
    }, log);
    ({ draft, checks } = settled);
    revised = true;
    if (settled.again) entry.correctedAgain = settled.again;
    if (!checks.ok) {
      entry.outcome = `rejected after revision: ${checks.issues.join(" | ")}`;
      report.push(entry);
      log(`reject ${kind} "${draft.title}" after revision: ${checks.issues.join(" | ")}`);
      return { report, published: 0 };
    }
    for (const warning of checks.warnings.filter((w) => w.startsWith(WORKED_LOST))) log(`  · after the revision: ${warning.slice(0, 160)}`);
    let coldAgain = null;
    [finalReview, coldAgain] = await Promise.all([critique({ draft, sources: checkSources, ...flags, brief, previousIssues: issues, log }), readCold()]);
    if (coldAgain) entry.coldReader = [...(entry.coldReader ?? []), coldAgain];
    log(`critic (second pass) ${kind}: ${finalReview.verdict} score=${finalReview.score}`);
    readerSaid(finalReview.reader);
    await keepVersion("after the cuts", draft, checks.issues);
    if (finalReview.verdict === "reject" || finalReview.score < 6) {
      entry.outcome = `rejected by critic after revision (${finalReview.score}): ${finalReview.summary}`;
      report.push(entry);
      return { report, published: 0 };
    }
    // Passed, yet still "revise": the findings are mended before publication, as a news story's are. Until 2026-10-23
    // a hub piece went out as reviewed, and 10 of 12 analyses, 3 of 4 paper readings and the week's review carried the
    // faults their own last review named («يبقى خطأ واحد يحوّل توقع البنك المركزي…»، «فتحتاج إلى مراجعة قبل النشر»).
    const forMend = [...(finalReview.verdict === "revise" ? finalReview.issues : []), ...sentBack(checks)];
    const mendIssues = mendWith(forMend, coldAgain);
    if (mendIssues.length) {
      try {
        const mend = await reviseArticle({ draft, sources: checkSources, issues: mendIssues, log, wordLimits, kind: lesson, notes, brief, settled: issues });
        // As a news story's mend: a figure the revision took out does not come back (restoredFigures()).
        const revisedDraft = draft;
        // A mend is the last hand on the text and no critic reads it after: one that works a sum into the text where the
        // reviewed draft had none is refused, and the reviewed draft goes on (the European gas explainer of 2026-11-23:
        // its mend pasted the critic's suggested «0.1 … 8.6% … 0.86%» as a bare result; `mendAddsTextSum()`).
        const recheckMend = (d) => {
          const c = recheck(d);
          // A figure the worked example now computes is the calculation asked for, not one brought back: the Iran lesson's
          // mend, asked for the sum, was refused for the 72% the revision had cut for want of it (2026-12-18).
          const worked = [...lessonResults(d.worked, d.diagram), ...assumedResults(d.worked)].join(" ");
          const back = restoredFigures(reviewed, revisedDraft, d, `${mendIssues.join(" ")} ${worked}`);
          const sum = mendAddsTextSum(checks, c);
          const added = [...(back.length ? [`الإصلاح الأخير أعاد رقماً حذفته المراجعة: ${back.join("، ")}`] : []), ...(sum ? [sum] : [])];
          return added.length ? { ...c, ok: false, issues: [...c.issues, ...added] } : c;
        };
        let mended = keepTitle((await copyDeskPass(keepTitle(mend.draft), { kind: deskKind, roundup, sources: checkSources ?? [] })).draft);
        let mendedChecks = recheckMend(mended);
        await keepVersion("mend desked", mended, [...mendIssues, ...mendedChecks.issues.map((i) => `refused: ${i}`)]);
        // As a news story's mend (2026-10-28): one more desk pass before a mend is thrown away for the desk's fault.
        if (!mendedChecks.ok) ({ draft: mended, checks: mendedChecks } = lastCut(mended, mendedChecks, { sources: checkSources ?? [], as: cutAs, recheck: recheckMend }));
        if (!mendedChecks.ok) ({ draft: mended, checks: mendedChecks } = await lastDeskPass(mended, mendedChecks, { sources: checkSources ?? [], kind: deskKind, roundup, recheck: recheckMend }));
        // And the sentence cut a news story's mend has had since 22 November: the yen lesson's mend, which had put right its
        // critic's findings, was thrown away for one sentence over the length limit, and the draft carrying them went out.
        if (!mendedChecks.ok) ({ draft: mended, checks: mendedChecks } = sentenceCut(mended, mendedChecks, { recheck: recheckMend, max: 3 }));
        mended = keepTitle(mended);
        if (mendedChecks.ok) {
          draft = mended;
          checks = mendedChecks;
          writerModel = `${writerModel} → ${mend.model}`;
          entry.mendedAfterReview = mendIssues.length;
          entry.mendIssues = mendIssues;
          log(`mended ${kind} "${draft.title}": the second pass's ${mendIssues.length} finding(s) sent back once more`);
        } else log(`mend refused by the checks (${mendedChecks.issues.map((i) => i.slice(0, 60)).join(" | ")}); the reviewed draft goes on`);
      } catch (error) {
        if (error.meta?.quota || error.meta?.status === 401) throw error;
        log(`mend failed (${String(error.message).split("\n")[0].slice(0, 120)}); the reviewed draft goes on`);
      }
    }
    // A lesson whose calculation was asked for, or refused, and is still not there states no result that rests on it
    // (2026-12-17): the dollar lesson's mend, asked for the working, wrote «أقل من ثلث صعود المؤشر» in the text and showed
    // none. No reader comes after the mend, so code takes those sentences out; where the piece cannot lose them they stay,
    // and the log and the file's warnings say so.
    if (lesson === "explainer" && !draft.worked && (draft.workedRefused || asksForWorked([...issues, ...mendIssues]))) {
      const recheckShown = (d) => {
        const c = recheck(d);
        const unshown = unshownResults(d).map((s) => `نتيجة بلا حساب: «${s.slice(0, 160)}»`);
        return unshown.length ? { ...c, ok: false, issues: [...c.issues, ...unshown], unshown } : c;
      };
      const now = recheckShown(draft);
      if (now.unshown) {
        const cut = cutFaultySentences(draft, now, recheckShown, { max: 3 });
        if (cut) {
          draft = keepTitle(cut.draft);
          checks = cut.checks;
          log(`no working for a result: ${cut.cut.length} sentence(s) removed (${cut.cut.map((s) => `«${s.slice(0, 60)}…»`).join(" ")})`);
        } else {
          checks = { ...checks, warnings: [...checks.warnings, ...now.unshown] };
          log(`no working for a result, and the piece cannot lose it: ${now.unshown.map((s) => s.slice(0, 120)).join(" | ")}`);
        }
      } else log(`the calculation asked for is not there${draft.workedRefused ? ` (${draft.workedRefused})` : ""}; no result rests on it`);
    }
  }
  // The check before publication, as for news (lib/precheck.mjs): the final text read against its own material, what
  // the material disproves repaired, a piece still wrong held. Not for an explainer, whose announced hypotheses compute
  // figures no story carries (the check would call them drift and repair them away).
  let precheckTag = null;
  let preChecks = [];
  let preEarlier = [];
  if (kind !== "explainer") {
    const pre = await precheck({ draft, sources: checkSources, log, validate: recheck, size: { existing, board: await marketBoard() } });
    preChecks = pre.checks ?? [];
    preEarlier = pre.earlier ?? [];
    entry.precheck = { ok: pre.ok, repairs: pre.repairs, rounds: pre.rounds.length, found: pre.rounds.reduce((n, r) => n + r.found.length, 0) };
    if (!pre.ok) {
      entry.outcome = `held by the check before publication: ${pre.held}`;
      report.push(entry);
      log(`held ${kind} "${draft.title}": ${pre.held}`);
      for (const f of pre.unresolved ?? []) log(`  ✗ [${f.class}] ${f.sentence.slice(0, 140)}`);
      await recordPrecheck({ slug: replace?.slug ?? buildSlug(draft, { headlineHint }), title: draft.title, pre, writer: writerModel, lessons: null, held: true });
      return { report, published: 0 };
    }
    if (pre.repairs) {
      draft = pre.draft;
      checks = recheck(draft);
      log(`precheck ${kind} "${draft.title}": ${entry.precheck.found} proved error(s) repaired`);
    } else log(`precheck ${kind} "${draft.title}": clean`);
    precheckTag = pre.repairs ? "repaired" : "clean";
    await recordPrecheck({ slug: replace?.slug ?? buildSlug(draft, { headlineHint }), title: draft.title, pre, writer: writerModel, lessons: null, held: false });
  }
  // The piece's kind tells the picture desk it explains or analyses: its subject at work, never a facade. A piece written
  // again under its own address keeps its photograph, and is pictured only when it had none.
  // «مدخل إلى علم الاقتصاد» runs no photograph (the owner, 2026-11-20): its figures carry the page (photoFree(), photo-key.mjs).
  // `photoDir`: a head of state's office's photograph is kept on the site, never linked from the office (images.mjs keepOfficial()).
  const image = TEXT_ONLY || replace?.hasImage || photoFree(section) ? null : await pickImage({ draft: { ...draft, kind }, story, log, exclude: usedImages(existing), photoDir: HANDOUT_DIR, onSearch: (search) => (entry.photoSearch = search) });
  if (image?.url) RUN_IMAGES.add(image.url);
  const slug = replace?.slug ?? buildSlug(draft, { headlineHint });
  // «من زمن الفكرة»: an idea piece whose idea has no drawing in the catalogue may get one the newsroom judges fits, most
  // weeks none (lib/exhibit-desk.mjs; the owner, 2026-11-22: "only if it would fit or make sense"). Never a lost piece.
  if (kind === "idea" && idea && !TEXT_ONLY && !draft.exhibit) {
    const { findExhibit } = await import("./lib/exhibit-desk.mjs");
    const exhibitDir = DRY_RUN ? (PREVIEW_DIR ? path.join(PREVIEW_DIR, "photos", "exhibits") : null) : path.join(root, "public", "photos", "exhibits");
    const exhibit = await findExhibit({ draft, idea, slug, dir: exhibitDir, log });
    if (exhibit) draft.exhibit = exhibit;
  }
  let markdown = serializeArticle({
    pending: DRAFT,
    draft,
    slug,
    section,
    kind,
    sources: filedSources(draft, sources, checkSources),
    image,
    deskedAt: deskModel ? isoNow() : null,
    idea,
    models: { editor: models.editor, writer: writerModel, critic: finalReview.model, vision: image?.model ?? null, desk: deskModel },
    // The verdict and summary are the last review's, written before any mend: `mended` says so (2026-10-23; the record
    // had read as unfixed faults the published text no longer had).
    quality: { score: finalReview.score, verdict: finalReview.verdict, revised, ...(entry.mendedAfterReview ? { mended: entry.mendedAfterReview } : {}), ...(precheckTag ? { precheck: precheckTag } : {}), warnings: checks.warnings, criticSummary: finalReview.summary },
  });
  // A rewrite (--mode=rewrite) goes into the piece's own file: its address, date, photograph and correction notes stay.
  if (replace) markdown = mergeRewrite(replace.original, markdown);
  if (!DRY_RUN || PREVIEW_DIR) {
    const dir = PREVIEW_DIR ?? ARTICLES_DIR;
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, `${slug}.md`), markdown);
  }
  // Its evidence, as a news story's (lib/snapshots.mjs): until 2026-10-31 a hub piece kept none, so the second look read
  // its analyses with nothing to tell a rewritten page from an error (settleChanged, settleDrift). A rewrite keeps the
  // first copy.
  if (!DRY_RUN) {
    const storyText = [draft.title, draft.subtitle, draft.lede, draft.body, draft.whyItMatters, ...(draft.keyFacts ?? []).map((k) => `${k.label} ${k.value}`)].join("\n");
    await saveSnapshot({ slug, title: draft.title, publishedAt: replace ? null : isoNow(), sources: [...checkSources, ...preEarlier], checks: preChecks, storyText }).catch((error) => log(`evidence for ${slug} not saved: ${String(error.message).slice(0, 120)}`));
  }
  entry.outcome = "published";
  entry.slug = slug;
  entry.title = draft.title;
  entry.score = finalReview.score;
  entry.image = image ? "photo" : "none";
  report.push(entry);
  log(`${replace ? "rewrote" : "published"} ${kind} "${draft.title}" -> ${slug}${DRY_RUN ? " (dry-run)" : ""}`);
  return { report, published: 1 };
}

/**
 * Runs a hub mode. A model failure (every free model down or answering badly) is reported like a failed
 * news story instead of crashing the run, so the run report still lands and the next schedule tries again.
 */
async function runHub(kind, section, produce) {
  const report = [];
  try {
    return await produce(report);
  } catch (error) {
    const message = String(error.message).split("\n")[0];
    log(`${kind} failed: ${message}`);
    // A refusal says what it is: the account's, or the allowance's, never the story's (2026-12-17).
    const waits = error.meta?.status === 401 ? "deferred: the model refused the newsroom's account" : error.meta?.quota ? "deferred: the model's allowance is spent" : null;
    report.push({ headline: "", section, outcome: waits ?? `error: ${message}` });
    return { report, published: 0 };
  }
}

function runExplainer() {
  return runHub("explainer", "explainers", async (report) => {
    const existing = await loadExistingArticles();
    const recent = recentNews(existing, 25);
    const explainers = existing.filter((a) => a.kind === "explainer").map((a) => a.title);
    if (recent.length < 3) {
      log("not enough recent coverage to anchor an explainer");
      return { report, published: 0 };
    }
    const { topic, related, background, model: editorModel } = await selectExplainerTopic({ recentArticles: recent, olderArticles: olderNews(existing, recent), existingExplainers: explainers, log });
    log(`explainer question: ${topic.question_ar} (${topic.concept_en}); opens on "${related[0]?.title}"${background.length ? `; a figure from "${background.map((a) => a.title).join('", "')}"` : ""}`);
    const { draft, model: writerModel, question } = await writeExplainer({ topic, relatedArticles: related, background, log });
    // A chart of official data when one shows what the piece explains (the owner, 2026-09-24: "explainers usually add
    // graphs"); Claude chooses from a menu, code fetches the figures from the IMF or the World Bank.
    const dataChart = await chartFor(draft);
    if (dataChart) Object.assign(draft, { chart: dataChart, dataChart: true });
    return finishHubPiece({
      kind: "explainer",
      section: "explainers",
      draft,
      sources: internalSources([...related, ...background]),
      // Since 2026-10-23 an explainer opens on the stories that raised its question, so it is checked against them.
      checkSources: internalSources([...related, ...background], { withText: true }),
      recentTitles: explainers,
      story: { angle: question },
      headlineHint: topic.concept_en,
      headline: question,
      models: { editor: editorModel, writer: writerModel },
      existing,
      report,
    });
  });
}

/**
 * «الفكر الاقتصادي», once a week (lib/ideas.mjs; the owner, 2026-11-20): one economist's idea from the fields the page has
 * covered least, opened and closed on a story of the last seven days, written from reference texts the newsroom reads
 * itself (pipeline/ideas.json) and checked against them and the story. An idea whose references give too little text is
 * passed over, up to three times; the catalogue keeps it for another week.
 */
function runIdea() {
  return runHub("idea", "explainers", async (report) => {
    const existing = await loadExistingArticles();
    const catalogue = await loadIdeas();
    const week = existing.filter((a) => a.kind === "news" && !a.draft && hoursSince(a.publishedAt) < 24 * 7).slice(0, 60);
    const counts = fieldCounts(catalogue, existing);
    let candidates = ONLY_IDEA ? catalogue.ideas.filter((i) => i.id === ONLY_IDEA) : ideaCandidates(catalogue, existing);
    if (ONLY_IDEA && !candidates.length) throw new Error(`--idea=${ONLY_IDEA}: no such idea in pipeline/ideas.json`);
    log(`idea candidates: ${candidates.length} (${[...new Set(candidates.map((i) => i.field))].join(", ")}); pieces per field: ${Object.entries(counts).map(([f, n]) => `${f} ${n}`).join(", ")}`);
    if (week.length < 3 || !candidates.length) {
      log(week.length < 3 ? "not enough news this week to open an idea on" : "every idea of the catalogue has run");
      return { report, published: 0 };
    }
    for (let attempt = 1; attempt <= 3 && candidates.length; attempt += 1) {
      const { topic, idea, related, model: editorModel } = await selectIdea({ candidates, recentArticles: week, fieldNames: catalogue.fields, counts, log });
      log(`idea [${idea.id}] ${idea.economists.map((e) => e.en).join(", ")}: ${topic.question_ar}; opens on "${related[0]?.title}"`);
      log(`  link: ${String(topic.link_ar ?? "").slice(0, 200)}`);
      const references = await readIdeaSources(idea, { log });
      const chars = references.reduce((n, s) => n + s.text.length, 0);
      log(`idea references: ${references.length} of ${idea.sources.length} read, ${chars} chars`);
      if (chars < IDEA_MIN_CHARS) {
        log(`  too little reference text (${chars} < ${IDEA_MIN_CHARS}); passing over [${idea.id}] this week`);
        candidates = candidates.filter((i) => i.id !== idea.id);
        continue;
      }
      const { draft, model: writerModel, question } = await writeIdea({ idea, topic, references, relatedArticles: related, log });
      const dataChart = await chartFor(draft);
      if (dataChart) Object.assign(draft, { chart: dataChart, dataChart: true });
      const stories = internalSources(related, { withText: true });
      return finishHubPiece({
        kind: "idea",
        section: "explainers",
        draft,
        sources: [...references.map(({ text, summary, ...s }) => s), ...internalSources(related)],
        checkSources: [...references, ...stories],
        recentTitles: existing.filter((a) => a.kind === "idea" || a.kind === "explainer").map((a) => a.title),
        // No wordLimits: the reviser knows the essay by its plan (reviseArticle(), ESSAY_SYSTEM) and writes within the
        // validator's default bounds, which hold IDEA_WORDS' range.
        story: { angle: question },
        headlineHint: idea.economists[0].en,
        headline: question,
        models: { editor: editorModel, writer: writerModel },
        existing,
        report,
        idea: ideaRecord(idea, catalogue.fields),
      });
    }
    report.push({ headline: "", section: "explainers", outcome: "skipped: too little reference text for three ideas" });
    return { report, published: 0 };
  });
}

/** One house analysis a day: a theme connecting at least two recent stories, written only from their facts. */
function runAnalysis() {
  return runHub("analysis", "analysis", async (report) => {
    const existing = await loadExistingArticles();
    // With `--sections`, the reading draws on those sections alone and looks back a week, since a
    // section like الدفاع does not fill in three days.
    const recent = SECTIONS.length
      ? existing.filter((a) => a.kind === "news" && !a.draft && SECTIONS.includes(a.section) && hoursSince(a.publishedAt) < 24 * 7).slice(0, 40)
      : recentNews(existing, 40);
    if (SECTIONS.length) log(`analysis restricted to ${SECTIONS.join(", ")}: ${recent.length} stories of the week`);
    const analyses = existing.filter((a) => a.kind === "analysis").map((a) => a.title);
    if (recent.length < 3) {
      log("not enough recent coverage to anchor an analysis");
      return { report, published: 0 };
    }
    const told = existing.filter((a) => a.kind === "analysis").slice(0, 40).map((a, i) => (i < 6 && a.subtitle ? `${a.title} — ${a.subtitle}` : a.title));
    const { topic, related, model: editorModel } = await selectAnalysisTopic({ recentArticles: recent, existingAnalyses: told, log });
    log(`analysis adds: ${topic.adds}`);
    log(`analysis theme: ${topic.theme_ar} (${topic.theme_en}); question: ${topic.question_ar}`);
    log(`analysis measure: ${topic.measure}; figures: ${topic.figures.join("؛ ")}; joined by: ${topic.joins}`);
    for (const a of related) log(`  related: ${a.title}`);
    const sources = internalSources(related, { withText: true });
    const { draft, model: writerModel } = await writeAnalysis({ topic, relatedArticles: related, log });
    return finishHubPiece({
      kind: "analysis",
      section: "analysis",
      draft,
      sources,
      checkSources: sources,
      recentTitles: analyses,
      wordLimits: ANALYSIS_WORDS,
      story: { angle: topic.angle || topic.hook },
      headlineHint: topic.theme_en,
      headline: topic.theme_ar,
      models: { editor: editorModel, writer: writerModel },
      existing,
      report,
      brief: topic,
    });
  });
}

/** The paper mode reads research up to this old (the editor is told to prefer the last 60 days). */
const PAPER_MAX_AGE_HOURS = 24 * 90;
/** A reading needs at least this much of the paper's own text (abstract plus free page text). */
const PAPER_MIN_CHARS = 3000;
/** How much of a free full text is read: enough for the abstract, the introduction and the main results. */
const PAPER_MAX_CHARS = 24000;

/**
 * Recent items of the research feeds (`papers` in sources.json), newest first, minus what the paper already read
 * or the state already judged. The news editor never sees these; the research editor sees only these.
 */
async function gatherPapers(sources, state, existing) {
  const enabled = sources.filter((s) => !s.disabled && (!ONLY_SOURCES || ONLY_SOURCES.includes(s.id)));
  const all = [];
  await Promise.all(
    enabled.map(async (source) => {
      const items = await fetchFeed(source, { maxAgeHours: PAPER_MAX_AGE_HOURS, log });
      for (const item of items) {
        all.push({
          ...item,
          sourceName: source.name,
          sourceNameEn: source.nameEn,
          reliability: source.reliability,
          kind: source.kind,
          lang: source.lang,
          abstractOnly: Boolean(source.abstractOnly),
          note: source.note ?? "",
        });
      }
    }),
  );
  const usedUrls = new Set(existing.flatMap((a) => a.sourceUrls).map((u) => fingerprint(u)));
  const seenTitles = new Set();
  const candidates = [];
  for (const item of all) {
    const fp = fingerprint(item.url);
    if (blocks(state.items[fp]) || usedUrls.has(fp)) continue;
    // The World Bank repository lists items still being catalogued under a placeholder title.
    if (/^notitle$/i.test(item.title.trim()) || !item.summary) continue;
    const titleKey = item.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().slice(0, 90);
    if (seenTitles.has(titleKey)) continue;
    seenTitles.add(titleKey);
    candidates.push(item);
  }
  // An undated paper reaches here only from a feed that lists its newest alone (`undatedFresh`, NBER's): it is among the
  // newest, never last, where the cap of 120 would cut it (134 candidates on 2026-11-10).
  const age = (c) => (c.publishedAt ? hoursSince(c.publishedAt) : 0);
  candidates.sort((a, b) => age(a) - age(b));
  const capped = candidates.slice(0, 120);
  capped.forEach((c, i) => {
    c.id = `p${i + 1}`;
  });
  return capped;
}

/** The arXiv id in an address or a bare id («2610.30752v1»), without its version. */
const arxivId = (text) => String(text ?? "").match(/(\d{4}\.\d{4,5})(?:v\d+)?/)?.[1] ?? null;

/** One paper's record from arXiv's own API (title, abstract, date, authors), filed under the research feed that reads arXiv. */
async function arxivItem(ref, papers) {
  const id = String(ref).match(/(\d{4}\.\d{4,5})(v\d+)?/);
  if (!id) throw new Error(`not an arXiv id or address (${ref})`);
  const source = papers.find((s) => /arxiv\.org/.test(s.url));
  if (!source) throw new Error("no research feed reads arXiv (sources.json papers)");
  const [item] = await fetchFeed({ ...source, url: `https://export.arxiv.org/api/query?id_list=${id[1]}${id[2] ?? ""}`, maxAgeHours: 24 * 365 * 10, summaryChars: 4000 }, { log });
  if (!item) throw new Error(`arXiv returned no paper ${id[0]}`);
  return { ...item, id: "p1", sourceName: source.name, sourceNameEn: source.nameEn, reliability: source.reliability, kind: source.kind, lang: source.lang, abstractOnly: Boolean(source.abstractOnly), note: source.note ?? "" };
}

/**
 * `--paper=`: the one paper the mode reads, chosen by hand. The research editor still writes the brief; nothing in the
 * state stops a paper chosen by hand.
 */
async function paperByHand(papers) {
  const item = await arxivItem(ONLY_PAPER, papers);
  return { arxiv: arxivId(ONLY_PAPER), item };
}

/** Whether a fetched page is about this paper: a repository page that yields only "related items" is not. */
function looksLikeThePaper(text, item) {
  const lower = text.toLowerCase();
  const head = String(item.summary ?? "").replace(/^\s*dc\.[\w.]+:\s*/gm, "").trim().slice(0, 80).toLowerCase();
  if (head.length >= 40 && lower.includes(head)) return true;
  const words = [...new Set(item.title.toLowerCase().match(/[\p{L}\p{N}]{5,}/gu) ?? [])];
  if (!words.length) return false;
  const hits = words.filter((w) => lower.includes(w)).length;
  return hits / words.length >= 0.5;
}

/**
 * Reads one paper: the abstract the feed carried, plus the free text of its page (and, for arXiv, of the HTML
 * version of the paper) when the series offers one. Returns { text, pageUrl, ogImage }.
 */
async function readPaper(item) {
  const abstract = String(item.summary ?? "").replace(/^\s*dc\.[\w.]+:\s*/gm, "").trim();
  const pages = [item.url];
  // arXiv renders an HTML full text for most recent papers, sometimes only under the unversioned id.
  const arxiv = item.url.match(/arxiv\.org\/abs\/([\w./-]+?)(v\d+)?$/i);
  if (arxiv) pages.unshift(`https://arxiv.org/html/${arxiv[1]}${arxiv[2] ?? ""}`, `https://arxiv.org/html/${arxiv[1]}`);
  let pageText = "";
  let pageUrl = "";
  let ogImage = "";
  if (!item.abstractOnly) {
    for (const url of pages) {
      const fetched = await extractArticle(url, { maxChars: PAPER_MAX_CHARS, log });
      if (!fetched.ok) {
        log(`paper page ${url}: ${fetched.reason}`);
        continue;
      }
      if (!looksLikeThePaper(fetched.text, item)) {
        log(`paper page ${url}: text is not this paper's; ignored`);
        continue;
      }
      pageText = fetched.text;
      pageUrl = url;
      ogImage = fetched.ogImage;
      break;
    }
  }
  // A landing page that carries only the abstract, with the paper's own PDF linked from it: the Federal Reserve's FEDS and
  // IFDP pages (2026-10-30: the research editor's first choice, a sovereign-bank paper picked for Egypt, Lebanon, Tunisia
  // and Jordan, read 2,997 characters and was passed over, while /econres/ifdp/files/ifdp1448.pdf held the paper).
  if (!item.abstractOnly && abstract.length + pageText.length < PAPER_MIN_CHARS) {
    const pdf = await paperPdf(item.url);
    if (pdf) {
      const pages = await pdfPages(pdf, log);
      const full = (pages ?? []).join("\n\n").slice(0, PAPER_MAX_CHARS);
      if (full.length >= PAPER_MIN_CHARS && looksLikeThePaper(full, item)) {
        log(`paper pdf ${pdf}: ${full.length} chars`);
        pageText = full;
        pageUrl = pdf;
      } else log(`paper pdf ${pdf}: ${full ? "not this paper's text" : "not read"}`);
    }
  }
  // The page text stands alone when it already carries the abstract; otherwise the abstract leads it.
  const text = pageText && pageText.includes(abstract.slice(0, 100)) ? pageText : [abstract, pageText].filter(Boolean).join("\n\n");
  return { text, pageUrl, ogImage };
}

/** The one PDF a paper's own landing page links to on its own site («files/ifdp1448.pdf»), or null. */
async function paperPdf(url) {
  try {
    if (!(await allowedByRobots(url))) return null;
    const response = await fetchPublic(url, { headers: { "user-agent": USER_AGENT } }, 20000);
    if (!response.ok) return null;
    const html = await response.text();
    const links = [...new Set([...html.matchAll(/href="([^"#?]+\.pdf)"/gi)].map((m) => new URL(m[1], url).href))].filter((href) => new URL(href).host === new URL(url).host);
    return links.length === 1 ? links[0] : null;
  } catch {
    return null;
  }
}

/**
 * The reading of one chosen paper, from its text to the finished piece: the research desk's notes, the writer from them,
 * then finishHubPiece. The paper mode's, and `--mode=rewrite`'s for a reading written again under its own address.
 */
async function writeReading({ item, choice, editorModel, pageText, existing, existingPapers, report, replace = null, today = new Date() }) {
  // The repository's own list of authors heads the text everyone reads, the critic and the check before publication
  // included (2026-10-24: the page text kept only the first author's credit, and in four of five test rewrites the critic
  // called the second author an error and twice had him removed).
  const text = `${item.authors?.length ? `Authors (as the repository records them): ${item.authors.join("; ")}\n\n` : ""}${pageText}`;
  // The paper itself is the single source: filed as read, and checked against as text.
  const source = {
    sourceId: item.sourceId,
    sourceName: item.sourceName,
    sourceNameEn: item.sourceNameEn,
    title: item.title,
    url: item.url,
    lang: "en",
    publishedAt: item.publishedAt ?? undefined,
    summary: item.summary,
    text,
  };
  const brief = {
    ...choice,
    title_en: item.title,
    institutionEn: item.sourceNameEn,
    institutionAr: item.sourceName,
    publishedAt: item.publishedAt,
    note: item.note,
    preprint: /arxiv\.org/i.test(item.url),
    authors: item.authors ?? [],
  };
  // The research desk's notes first; the writer and the reviser then see them in place of the paper's English.
  const notes = (await paperNotes({ paper: brief, text, log }))?.notes ?? null;
  const { draft, model: writerModel } = await writePaperReading({ paper: brief, text, notes, log, today });
  return finishHubPiece({
    kind: "paper",
    section: "explainers",
    draft,
    sources: [source],
    checkSources: [source],
    recentTitles: existingPapers,
    wordLimits: PAPER_WORDS,
    story: { angle: choice.reading_angle_ar },
    headlineHint: item.title,
    headline: item.title,
    models: { editor: editorModel, writer: writerModel },
    existing,
    report,
    notes,
    replace,
  });
}

/**
 * `--mode=rewrite --slugs=a,b` (the owner, 2026-10-24: "rewrite the 24 old explainers and 4 old readings with the new
 * writers, keeping their addresses"): an explainer or a paper reading written again by today's writers, as of its own
 * date, from its own week's stories or its own paper, into its own file (article.mjs mergeRewrite: the address, the
 * date, the photograph and the correction notes stay). Never scheduled; a piece the checks or the critic refuse keeps
 * its old text.
 */
async function runRewrite(report) {
  if (!REWRITE_SLUGS.length) throw new Error("--mode=rewrite needs --slugs=a,b");
  const config = await readJson(path.join(root, "pipeline", "sources.json"), { papers: [] });
  let published = 0;
  for (const slug of REWRITE_SLUGS) {
    const original = await readFile(path.join(ARTICLES_DIR, `${slug}.md`), "utf8").catch(() => null);
    const front = original?.replace(/\r\n/g, "\n").match(/^---\n([\s\S]*?)\n---/)?.[1];
    const old = front ? YAML.parse(front) : null;
    if (!old || !["explainer", "paper"].includes(old.kind)) {
      report.push({ headline: slug, section: old?.section ?? "", outcome: `skipped: ${old ? `a ${old.kind} is not rewritten by this mode` : "no such article"}` });
      continue;
    }
    log(`rewrite ${old.kind} ${slug} of ${String(old.publishedAt).slice(0, 10)}: «${old.title}»`);
    const existing = (await loadExistingArticles()).filter((a) => a.slug !== slug);
    const replace = { original, slug, hasImage: Boolean(old.image?.url) };
    try {
      const result = old.kind === "explainer" ? await rewriteExplainer(old, { existing, report, replace }) : await rewritePaper(old, { existing, report, replace, papers: config.papers ?? [] });
      published += result.published;
    } catch (error) {
      if (error.meta?.quota || error.meta?.status === 401) throw error;
      const message = String(error.message).split("\n")[0];
      log(`rewrite ${slug} failed: ${message}`);
      report.push({ headline: old.title, section: old.section, outcome: `error: ${message}` });
    }
  }
  return { report, published };
}

/** An explainer written again from its own week: the stories it was filed with first, then that week's other news. */
async function rewriteExplainer(old, { existing, report, replace }) {
  const at = Date.parse(old.publishedAt);
  const age = (a) => (at - Date.parse(a.publishedAt)) / 3600000;
  const filed = new Set((old.sources ?? []).map((s) => String(s.url ?? "").replace(/^\/articles\/|\/$/g, "")));
  const own = existing.filter((a) => filed.has(a.slug) && !a.draft);
  const week = existing.filter((a) => a.kind === "news" && !a.draft && !filed.has(a.slug) && age(a) >= 0 && age(a) <= 24 * 7).slice(0, 25);
  const recent = [...own, ...week];
  if (!recent.length) {
    report.push({ headline: old.title, section: old.section, outcome: "skipped: no story of its week to open on" });
    return { report, published: 0 };
  }
  const explainers = existing.filter((a) => a.kind === "explainer").map((a) => a.title);
  const { topic, related, background, model: editorModel } = await selectExplainerTopic({ recentArticles: recent, olderArticles: olderNews(existing.filter((a) => age(a) >= 0), recent, { at }), existingExplainers: explainers, subject: old.title, log });
  log(`explainer question: ${topic.question_ar} (${topic.concept_en}); opens on "${related[0]?.title}"`);
  const { draft, model: writerModel, question } = await writeExplainer({ topic, relatedArticles: related, background, log, today: old.publishedAt });
  const dataChart = await chartFor(draft);
  if (dataChart) Object.assign(draft, { chart: dataChart, dataChart: true });
  return finishHubPiece({
    kind: "explainer",
    section: "explainers",
    draft,
    sources: internalSources([...related, ...background]),
    checkSources: internalSources([...related, ...background], { withText: true }),
    recentTitles: explainers,
    story: { angle: question },
    headlineHint: topic.concept_en,
    headline: question,
    models: { editor: editorModel, writer: writerModel },
    existing,
    report,
    replace,
  });
}

/** A paper reading written again from its own paper, read afresh from its page (and from arXiv's record for an arXiv paper). */
async function rewritePaper(old, { existing, report, replace, papers }) {
  const filed = old.sources?.[0];
  if (!filed?.url) {
    report.push({ headline: old.title, section: old.section, outcome: "skipped: the reading names no paper" });
    return { report, published: 0 };
  }
  const feed = papers.find((s) => s.nameEn === filed.nameEn) ?? papers.find((s) => domainOf(s.url) === domainOf(filed.url));
  const item = arxivId(filed.url)
    ? await arxivItem(filed.url, papers)
    : { id: "p1", title: filed.title, url: filed.url, summary: "", publishedAt: filed.publishedAt, categories: [], authors: [], sourceId: feed?.id ?? "", sourceName: filed.name, sourceNameEn: filed.nameEn, reliability: feed?.reliability, kind: "research", lang: "en", abstractOnly: false, note: feed?.note ?? "" };
  const existingPapers = existing.filter((a) => a.kind === "paper").map((a) => a.title);
  const { choice, model: editorModel } = await selectPaper({ candidates: [item], existingPapers, log });
  const read = await readPaper(item);
  log(`paper ${old.slug}: ${read.text.length} chars of text${read.pageUrl ? ` (${read.pageUrl})` : ""}`);
  if (read.text.length < PAPER_MIN_CHARS) {
    report.push({ headline: old.title, section: old.section, outcome: `skipped: too little of the paper's text (${read.text.length} chars)` });
    return { report, published: 0 };
  }
  return writeReading({ item, choice, editorModel, pageText: read.text, existing, existingPapers, report, replace, today: old.publishedAt });
}

/**
 * Twice a week: one plain-Arabic reading of a recent open-access research paper (kind "paper", filed in the
 * explainers hub). The research editor picks the paper; the paper's own text is the only material and the
 * only source the reading is checked against; a paper whose free text is too thin is passed over, up to three times.
 */
function runPaper() {
  return runHub("paper", "explainers", async (report) => {
    const config = await readJson(path.join(root, "pipeline", "sources.json"), { papers: [] });
    const state = await loadState();
    const byHand = ONLY_PAPER ? await paperByHand(config.papers ?? []) : null;
    // A paper chosen by hand may have been read before: that reading is set aside here, so the new one is not held as a
    // repeat of it. Its file stays on the site until a person removes it.
    const existing = (await loadExistingArticles()).filter((a) => !byHand || !(a.kind === "paper" && (a.sourceUrls ?? []).some((u) => arxivId(u) === byHand.arxiv)));
    const existingPapers = existing.filter((a) => a.kind === "paper").map((a) => a.title);
    let candidates = byHand ? [byHand.item] : await gatherPapers(config.papers ?? [], state, existing);
    log(`paper candidates: ${candidates.length} ${byHand ? "chosen by hand" : "recent research items"}`);
    if (candidates.length < (byHand ? 1 : 3)) {
      log("too few paper candidates; nothing to do");
      return { report, published: 0 };
    }

    let chosen = null;
    for (let attempt = 1; attempt <= 3 && candidates.length; attempt += 1) {
      const { choice, model: editorModel } = await selectPaper({ candidates, existingPapers, log });
      const item = candidates.find((c) => c.id === choice.id);
      log(`research editor (${editorModel}) chose [${choice.id}] ${item.sourceId}: ${choice.title_en}${choice.open_access.ok ? "" : " (editor doubts open access)"}`);
      log(`  why: ${choice.why_it_matters_ar}`);
      const read = await readPaper(item);
      log(`paper [${choice.id}]: ${read.text.length} chars of text${read.pageUrl ? ` (abstract + ${read.pageUrl})` : " (abstract only)"}`);
      if (read.text.length >= PAPER_MIN_CHARS) {
        chosen = { item, choice, editorModel, ...read };
        break;
      }
      log(`  too little text (${read.text.length} < ${PAPER_MIN_CHARS}); passing over this paper${attempt < 3 ? " and asking the editor again" : ""}`);
      markItems(state, [item], "skipped");
      candidates = candidates.filter((c) => c.id !== item.id);
    }
    if (!chosen) {
      report.push({ headline: "", section: "explainers", outcome: "skipped: too little free text in three candidates" });
      await saveState(state);
      return { report, published: 0 };
    }

    const { item, choice, editorModel } = chosen;
    const result = await writeReading({ item, choice, editorModel, pageText: chosen.text, existing, existingPapers, report });
    markItems(state, [item], result.published ? "published" : "rejected", report.at(-1)?.slug);
    await saveState(state);
    return result;
  });
}

async function writeRunReport(summary) {
  if (DRY_RUN) return;
  await mkdir(RUNS_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  await writeFile(path.join(RUNS_DIR, `${stamp}.json`), `${JSON.stringify(summary, null, 2)}\n`);
  await writeFile(path.join(RUNS_DIR, "latest.json"), `${JSON.stringify(summary, null, 2)}\n`);
  // Keep the repository small: only the most recent run reports survive, and the copy desk's reports likewise.
  const { readdir, unlink } = await import("node:fs/promises");
  const all = await readdir(RUNS_DIR);
  for (const prefix of ["", "copydesk-"]) {
    const files = all.filter((f) => new RegExp(`^${prefix}\\d{4}-.*\\.json$`).test(f)).sort();
    for (const stale of files.slice(0, Math.max(0, files.length - 24))) await unlink(path.join(RUNS_DIR, stale));
  }
}

function markdownSummary(summary) {
  const rows = summary.report
    .map((r) => `| ${r.section ?? ""} | ${(r.title ?? r.headline ?? "").replace(/\|/g, "/")} | ${r.score ?? ""} | ${r.image ?? ""} | ${r.outcome} |`)
    .join("\n");
  return `## خازندار newsroom — ${summary.mode} (${summary.published} published)\n\n| section | story | score | image | outcome |\n|---|---|---|---|---|\n${rows || "| | (nothing) | | | |"}\n\nLLM calls: ${summary.llm.calls} ok, ${summary.llm.failures} failed; models: ${Object.entries(summary.llm.byModel).map(([m, n]) => `${m}×${n}`).join(", ") || "none"}\n`;
}

/** The coming ten days of the calendar as plain text, and as a source the checks can ground dates against. */
async function calendarForWeek() {
  try {
    const { events } = JSON.parse(await readFile(path.join(process.cwd(), "src", "data", "calendar.json"), "utf8"));
    const today = new Date().toISOString().slice(0, 10);
    const end = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
    const coming = events.filter((e) => e.date >= today && e.date <= end);
    const text = coming.map((e) => `${e.date}: ${e.title} (${e.org})${e.note ? `؛ ${e.note}` : ""}`).join("\n");
    return { text, source: { sourceName: "الأجندة الاقتصادية", sourceNameEn: "Khazendar calendar", title: "الأجندة الاقتصادية", url: "/calendar/", lang: "ar", publishedAt: new Date().toISOString(), text, summary: text } };
  } catch {
    return { text: "", source: null };
  }
}

function runWeekly() {
  return runHub("weekly", "analysis", async (report) => {
    const existing = await loadExistingArticles();
    // The news by weight, then the analyses: the order the writer reads them in, so a number names one piece for the
    // writer, the critic and the sources printed under the review.
    const stories = weekStories(existing).sort((x, y) => (x.kind === "analysis") - (y.kind === "analysis"));
    const past = existing.filter((a) => a.kind === "weekly").map((a) => a.title);
    if (stories.length < 5) {
      log("not enough coverage this week for a review");
      return { report, published: 0 };
    }
    const date = new Date().toISOString().slice(0, 10);
    const calendar = await calendarForWeek();
    // The markets' week, computed by code: the review's table, and a source its writer may take a move from.
    const market = marketWeek(await marketBoard());
    log(`weekly: ${stories.length} stories of the week (${stories.filter((a) => a.kind === "analysis").length} of them analyses), ${calendar.text ? calendar.text.split("\n").length : 0} calendar events, ${market ? `${market.table.rows.length} prices` : "no market table"}`);
    for (const a of stories) log(`  ${a.kind === "analysis" ? "analysis" : "story"}: ${a.title}`);
    const sources = internalSources(stories, { withText: true });
    const prices = market ? { sourceName: "أسعار الأسواق", sourceNameEn: "Khazendar market board", title: WEEK_TABLE, url: "/markets/data/", lang: "ar", publishedAt: new Date().toISOString(), text: market.text, summary: market.text } : null;
    const checkSources = [...sources, prices, calendar.source].filter(Boolean);
    const { draft, model: writerModel } = await writeWeekly({ articles: stories, calendarText: calendar.text, market, date, log });
    return finishHubPiece({
      kind: "weekly",
      section: "analysis",
      draft,
      sources: internalSources(stories),
      checkSources,
      recentTitles: past,
      wordLimits: WEEKLY_WORDS,
      story: { angle: "حصاد الأسبوع: ما يعنيه أسبوع الأخبار للقارئ العربي" },
      headlineHint: `week-in-review-${date}`,
      headline: draft.title,
      models: { editor: writerModel, writer: writerModel },
      existing,
      report,
    });
  });
}

/** «في العمق» reads a file's stories of this many days; a file it told in the last three weeks waits. */
const FEATURE_DAYS = 45;
const FEATURE_REST_DAYS = 21;
/** The regional desks are shelves, not files: too broad to tell as one story. */
const REGION_TAGS = new Set([...DESK_NAMES, "مصر والمغرب العربي", "الشرق الأوسط"]);

/**
 * «في العمق», the weekly in-depth piece (the owner's Task 5, 2026-09-24, after reading الشرق الأوسط beside
 * Khazendar): the running files are the tags of the last 45 days' news with five stories or more, less the regional
 * desks and any file told in the last three weeks; the features editor picks one and the question it answers,
 * and the piece is written from the file's own stories, oldest first, every figure traceable to them.
 */
function runFeature() {
  return runHub("feature", "analysis", async (report) => {
    const existing = await loadExistingArticles();
    const news = existing.filter((a) => a.kind === "news" && !a.draft && hoursSince(a.publishedAt) < 24 * FEATURE_DAYS);
    const features = existing.filter((a) => a.kind === "feature");
    const told = new Set(features.filter((a) => hoursSince(a.publishedAt) < 24 * FEATURE_REST_DAYS).flatMap((a) => (a.tags ?? []).slice(0, 1)));
    const byTag = new Map();
    for (const a of news) for (const t of a.tags ?? []) {
      if (REGION_TAGS.has(t) || told.has(t)) continue;
      if (!byTag.has(t)) byTag.set(t, []);
      byTag.get(t).push(a);
    }
    const files = [...byTag.entries()]
      .filter(([, list]) => list.length >= 5)
      .map(([tag, list]) => ({ tag, stories: list.slice(0, 14) }))
      .sort((a, b) => b.stories.length - a.stories.length || String(b.stories[0].publishedAt).localeCompare(String(a.stories[0].publishedAt)))
      .slice(0, 8);
    if (!files.length) {
      log("no running file with five stories or more in the last 45 days");
      return { report, published: 0 };
    }
    log(`feature: ${files.length} running files: ${files.map((f) => `${f.tag} (${f.stories.length})`).join(", ")}`);
    const { topic, stories, model: editorModel } = await selectFeatureTopic({ files, existingFeatures: features.map((a) => a.title), log });
    // The file told in order: its stories oldest first.
    const ordered = [...stories].sort((a, b) => String(a.publishedAt).localeCompare(String(b.publishedAt)));
    log(`feature file: ${topic.file}; theme: ${topic.theme_ar}; question: ${topic.question_ar}; ${ordered.length} stories`);
    for (const a of ordered) log(`  story: ${String(a.publishedAt).slice(0, 10)} ${a.title}`);
    const sources = internalSources(ordered, { withText: true });
    const { draft, model: writerModel } = await writeFeature({ topic, stories: ordered, log });
    // The file's own tag leads the piece's tags, so the rest period above can find it.
    draft.tags = [topic.file, ...(draft.tags ?? []).filter((t) => t !== topic.file)].slice(0, 6);
    return finishHubPiece({
      kind: "feature",
      section: "analysis",
      draft,
      sources,
      checkSources: sources,
      recentTitles: features.map((a) => a.title),
      wordLimits: FEATURE_WORDS,
      story: { angle: topic.angle || topic.question_ar },
      headlineHint: topic.theme_ar,
      headline: topic.theme_ar,
      models: { editor: editorModel, writer: writerModel },
      existing,
      report,
    });
  });
}

/**
 * The reports desk (lib/reports.mjs; the owner, 2026-10-18: "yes build it, however although arab world is in focus (not
 * only gulf states), but important developed economies are also important like germany, france etc"). Each report of
 * pipeline/reports.json is looked at; a new edition is read from its publisher's own pages and written through the
 * newsroom's ordinary path (notes, writer, desk, critic, check before publication, picture desk), the report counting
 * as a primary source. The first sight of a report records its edition as the starting point, unless that edition is
 * this month's. An edition that fails is tried on the next day once more, then left. At most two a run.
 * State: pipeline/state/reports.json, { reports: { id: { edition, label, url, at, outcome, tries } } }.
 */
const REPORTS_STATE = path.join(root, "pipeline", "state", "reports.json");
function runReports() {
  return runHub("reports", "economy", async (report) => {
    const raw = await readFile(REPORTS_STATE, "utf8").catch(() => null);
    let state = { reports: {} };
    if (raw !== null) {
      try {
        state = JSON.parse(raw);
      } catch {
        log("reports: pipeline/state/reports.json cannot be read; it is left as it is for a person, and nothing is written");
        return { report, published: 0 };
      }
    }
    state.reports ??= {};
    const save = async () => {
      if (!DRY_RUN) await writeJsonAtomic(REPORTS_STATE, state);
    };
    const existing = await loadExistingArticles();
    // The day's cap holds here too: the desk's stories are news and count in every later run's 24 hours, yet it never
    // asked, and with 20 already out it still wrote two more (a review of 2026-11-01). An edition the cap holds back
    // waits for the next run without spending a try.
    const room = Math.max(0, DAILY_CAP - existing.filter((a) => a.kind === "news" && hoursSince(a.publishedAt) < 24).length);
    if (room === 0) {
      log(`reports: daily budget spent (cap ${DAILY_CAP} news stories in 24 hours); new editions wait for the next run`);
      return { report, published: 0 };
    }
    const registry = (await loadRegistry()).filter((r) => !ONLY_REPORT || r.id === ONLY_REPORT);
    const recentTitles = existing.filter((a) => hoursSince(a.publishedAt) < 96).map((a) => a.title);
    const current = monthKey();
    const fresh = [];
    for (const r of registry) {
      let edition = null;
      try {
        edition = await latestEdition(r, { log });
      } catch (error) {
        log(`report ${r.id}: ${String(error.message).slice(0, 120)}`);
      }
      if (!edition) continue;
      const seen = state.reports[r.id];
      if (!seen) {
        // An official release describes a month or a quarter already past (September's prices come out in mid-October):
        // it is news on first sight while its period ended within the last 45 days.
        const now = edition.key >= (r.kind === "release" ? monthKey(new Date(Date.now() - 45 * 86400000)) : current);
        state.reports[r.id] = { edition: edition.key, label: edition.label, url: edition.url, at: isoNow(), outcome: now ? "new" : "starting point", tries: 0 };
        if (!now) {
          log(`report ${r.id}: «${edition.label}» recorded as the starting point`);
          continue;
        }
      } else if (edition.key < seen.edition || (edition.key === seen.edition && !["new", "retry"].includes(seen.outcome))) continue;
      fresh.push({ r, edition });
    }
    log(`reports: ${fresh.length} new edition(s)${fresh.length ? `: ${fresh.map((f) => `${f.r.id} «${f.edition.label}»`).join(", ")}` : ""}`);
    let published = 0;
    // Two editions a run, counted when one is read and written from: an edition that waits for its document, is
    // already told or was left takes no place, or two waiting releases kept a readable third from ever being read
    // (a review of 2026-11-22).
    let taken = 0;
    for (const { r, edition } of fresh) {
      if (taken >= Math.min(LIMIT, 2)) break;
      const prior = state.reports[r.id];
      const tries = prior?.edition === edition.key ? prior.tries ?? 0 : 0;
      const mark = (outcome, extra = {}) => (state.reports[r.id] = { edition: edition.key, label: edition.label, url: edition.url, at: isoNow(), outcome, tries, ...extra });
      if (tries >= 2) {
        mark("left after two tries");
        log(`report ${r.id}: «${edition.label}» failed twice; left`);
        continue;
      }
      // The same edition told already, by the news file or by an earlier run: once is enough (`coveredBy()`; a monthly
      // release's name recurs every month, so only a story of its last ten days can be this edition's).
      const covered = coveredBy(r, edition, existing, { since: prior?.edition === edition.key ? prior.at : null });
      if (covered) {
        mark(`covered by ${covered.slug}`);
        log(`report ${r.id}: «${edition.label}» already told in ${covered.slug}`);
        continue;
      }
      if (published >= room) {
        log(`report ${r.id}: «${edition.label}» waits for the next run: the daily cap of ${DAILY_CAP} news stories is reached`);
        continue;
      }
      const { sources, pending } = await readEdition(r, edition, { log });
      // A release listed before its document is posted waits without spending a try, while it is still news (its period
      // ended within 45 days): GASTAT listed September's trade on 27 October with no document, the two tries went on two
      // days of waiting, and the edition was left for good (2026-10-29).
      if (!sources.length && pending && edition.key >= monthKey(new Date(Date.now() - 45 * 86400000))) {
        mark("retry", { waiting: true });
        log(`report ${r.id}: «${edition.label}» is listed without its document; it waits`);
        await save();
        continue;
      }
      taken += 1;
      if (!sources.length) {
        mark("retry", { tries: tries + 1 });
        report.push({ headline: `${r.nameEn} ${edition.label}`, section: r.section, outcome: "skipped: nothing readable in the report's pages" });
        await save();
        continue;
      }
      const story = r.kind === "release" ? releaseStory(r, edition) : reportStory(r, edition);
      let result = null;
      try {
        result = await produceStory({ story, candidates: [], existing, recentTitles, models: { editor: "reports-desk" }, report, preset: { sources } });
      } catch (error) {
        if (error.meta?.quota || error.meta?.status === 401) throw error;
        log(`report ${r.id}: ${String(error.message).split("\n")[0]}`);
        report.push({ headline: story.headlineHint, section: r.section, outcome: `error: ${String(error.message).split("\n")[0]}` });
      }
      if (result?.slug) {
        mark(`published ${result.slug}`, { tries: 0 });
        published += 1;
      } else mark("retry", { tries: tries + 1 });
      await save();
    }
    await save();
    return { report, published };
  });
}

/** News runs through runHub like the hub modes: an editor that fails outright still leaves a report and the outputs. */
const RUNNERS = { news: () => runHub("news", "news", runNews), explainer: runExplainer, idea: runIdea, analysis: runAnalysis, paper: runPaper, weekly: runWeekly, feature: runFeature, reports: runReports, rewrite: () => runHub("rewrite", "explainers", runRewrite) };

async function main() {
  const started = Date.now();
  const run = RUNNERS[MODE];
  if (!run) throw new Error(`unknown mode "${MODE}" (${Object.keys(RUNNERS).join(", ")})`);
  log(`newsroom start mode=${MODE} limit=${LIMIT} dry-run=${DRY_RUN}`);
  const outcome = await run();
  const summary = {
    mode: MODE,
    // Its number on GitHub, so the news clock can tell a round the account was refused from one that worked (lib/refusals.mjs).
    run: Number(process.env.GITHUB_RUN_ID) || null,
    startedAt: new Date(started).toISOString(),
    durationSec: Math.round((Date.now() - started) / 1000),
    published: outcome.published,
    refreshed: outcome.refreshed ?? 0,
    report: outcome.report,
    llm: llmUsage,
    log: keptLog(logLines),
  };
  await writeRunReport(summary);
  const md = markdownSummary(summary);
  console.log(`\n${md}`);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, md);
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `published=${outcome.published}\nrefused=${accountRefused(summary) ? 1 : 0}\n`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
