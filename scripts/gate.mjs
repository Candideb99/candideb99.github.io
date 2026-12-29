#!/usr/bin/env node
/**
 * The site's gate: what must pass before a change to the paper's code is reported as done.
 *
 *   node scripts/gate.mjs
 *
 * 1. every pipeline and tool script parses (`node --check`), so a syntax slip cannot reach the cloud newsroom, uses no
 *    name it never defines (TypeScript over the JavaScript, scripts/tsconfig.names.json), and the lessons' decision
 *    rule decides its known cases correctly (scripts/evidence-selftest.mjs);
 * 2. `astro check` reports no errors;
 * 3. `npm run build` (the production build and its search index) succeeds;
 * 4. the built pages hold together for a reader (scripts/site-check.mjs: links, RTL, alt text, dates, sources).
 *
 * On success it records the fingerprint of every covered file (scripts/gate-files.mjs) in .gate/pass.json.
 * The Stop hook (scripts/gate-hook.mjs, registered in .claude/settings.json) holds a turn once when any of
 * them has changed since. Why it exists, 2026-09-23: a change that looked finished (a `related` prop added
 * to the cover) failed `astro check` with an implicit-any error, and was caught only because the check was
 * run by hand. On failure nothing is recorded, and the output says which step failed and how.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gateFiles, fingerprints } from "./gate-files.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const started = Date.now();
const tail = (text, n = 30) => String(text ?? "").trim().split(/\r?\n/).slice(-n).join("\n");
const seconds = (t) => `${((Date.now() - t) / 1000).toFixed(1)}s`;

function fail(step, output) {
  console.log(`\nGATE FAILED at ${step}. Nothing is recorded; fix it and run the gate again.\n`);
  console.log(tail(output));
  process.exit(1);
}

// 1. Every script parses.
let t = Date.now();
// The control room's own page too (scripts/newsroom/*.js): read as a module, two of its names alike are an error, where
// the browser lets the later win: «busy», every button's function, was null for a day (2026-12-22).
const scripts = gateFiles(ROOT).filter((f) => f.endsWith(".mjs") || /^scripts\/newsroom\/.*\.js$/.test(f));
for (const f of scripts) {
  const r = spawnSync(process.execPath, ["--check", f], { cwd: ROOT, encoding: "utf8" });
  if (r.status !== 0) fail(`node --check ${f}`, r.stderr || r.stdout);
}
console.log(`[ok] ${scripts.length} scripts parse (${seconds(t)})`);

// 1a. Every name a script uses is defined somewhere. Parsing cannot see it: the multi-provider rewrite of 2026-10-17
// dropped `const refusedLogin` from scripts/editor-precheck.mjs, which still parsed, and the daily editor's round died
// on a ReferenceError every morning until 2026-10-23. TypeScript reads the JavaScript (scripts/tsconfig.names.json);
// only "cannot find name" fails the gate, every other type message is ignored, and a config fault fails it too.
t = Date.now();
const names = spawnSync(process.execPath, [path.join(ROOT, "node_modules", "typescript", "bin", "tsc"), "-p", path.join("scripts", "tsconfig.names.json")], { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const undefinedNames = `${names.stdout ?? ""}${names.stderr ?? ""}`.split(/\r?\n/).filter((l) => /error TS(2304|2552|5\d{3}|18003):/.test(l));
if (names.error || undefinedNames.length) fail("names (scripts/tsconfig.names.json)", names.error ? String(names.error.message) : undefinedNames.join("\n"));
console.log(`[ok] every name the scripts use is defined (${seconds(t)})`);

t = Date.now();
const llm = spawnSync(process.execPath, [path.join("scripts", "llm-selftest.mjs")], { cwd: ROOT, encoding: "utf8" });
if (llm.status !== 0) fail("OpenAI requests (scripts/llm-selftest.mjs)", llm.stdout + llm.stderr);
console.log(`[ok] OpenAI requests and connection test pass offline (${seconds(t)})`);

t = Date.now();
const codex = spawnSync(process.execPath, [path.join("scripts", "codex-selftest.mjs")], { cwd: ROOT, encoding: "utf8" });
if (codex.status !== 0) fail("ChatGPT subscription (scripts/codex-selftest.mjs)", codex.stdout + codex.stderr);
console.log(`[ok] ChatGPT subscription authentication and requests pass offline (${seconds(t)})`);

t = Date.now();
const accounts = spawnSync(process.execPath, [path.join("scripts", "accounts-selftest.mjs")], { cwd: ROOT, encoding: "utf8" });
if (accounts.status !== 0) fail("ChatGPT account switching (scripts/accounts-selftest.mjs)", accounts.stdout + accounts.stderr);
console.log(`[ok] Account switching, expiry reminders and encrypted cloud sign-in pass offline (${seconds(t)})`);

t = Date.now();
const pool = spawnSync(process.execPath, [path.join("scripts", "codex-pool-selftest.mjs")], { cwd: ROOT, encoding: "utf8" });
if (pool.status !== 0) fail("ChatGPT quota fallback (scripts/codex-pool-selftest.mjs)", pool.stdout + pool.stderr);
console.log(`[ok] ChatGPT primary/backup quotas and reset decisions pass offline (${seconds(t)})`);

// 1b. The lessons' decision rule decides its known cases correctly (scripts/evidence-selftest.mjs, 2026-09-25).
t = Date.now();
const selftest = spawnSync(process.execPath, [path.join("scripts", "evidence-selftest.mjs")], { cwd: ROOT, encoding: "utf8" });
if (selftest.status !== 0) fail("the lessons' decision rule (scripts/evidence-selftest.mjs)", selftest.stdout + selftest.stderr);
console.log(`[ok] the lessons' decision rule passes its known cases (${seconds(t)})`);

// 1c. The newsroom's safeguards decide their known cases correctly (scripts/pipeline-selftest.mjs, 2026-09-26): the
// check before publication, the duplicate rule, the lessons' lint, the state files.
t = Date.now();
const safeguards = spawnSync(process.execPath, [path.join("scripts", "pipeline-selftest.mjs")], { cwd: ROOT, encoding: "utf8" });
if (safeguards.status !== 0) fail("the newsroom's safeguards (scripts/pipeline-selftest.mjs)", safeguards.stdout + safeguards.stderr);
console.log(`[ok] the newsroom's safeguards pass their known cases (${seconds(t)})`);

t = Date.now();
const desk = spawnSync(process.execPath, ["scripts/newsroom-selftest.mjs"], { cwd: ROOT, encoding: "utf8" });
if (desk.status !== 0) fail("newsroom app", desk.stdout + desk.stderr);
console.log(`[ok] newsroom interface, activity and local session (${seconds(t)})`);

// 1c-1. «من زمن الفكرة»: every drawing of an idea's time is free, kept at its size, captioned and printed by its idea
// (scripts/exhibits-selftest.mjs, 2026-11-22).
t = Date.now();
const exhibits = spawnSync(process.execPath, [path.join("scripts", "exhibits-selftest.mjs")], { cwd: ROOT, encoding: "utf8" });
if (exhibits.status !== 0) fail("the ideas' period drawings (scripts/exhibits-selftest.mjs)", exhibits.stdout + exhibits.stderr);
console.log(`[ok] the ideas' period drawings are free, kept and printed by their idea (${seconds(t)})`);

// 1b''. The explainers' and analyses' rules: what a lesson can compute and draw, its length, its answer
// (scripts/explainers-selftest.mjs, 2026-12-22).
t = Date.now();
const lessonRules = spawnSync(process.execPath, [path.join("scripts", "explainers-selftest.mjs")], { cwd: ROOT, encoding: "utf8" });
if (lessonRules.status !== 0) fail("the explainers' rules (scripts/explainers-selftest.mjs)", lessonRules.stdout + lessonRules.stderr);
console.log(`[ok] the explainers' and analyses' rules pass their known cases (${seconds(t)})`);

// 1c-0. «الفكر الاقتصادي» is written, desked and judged as an essay (scripts/essay-selftest.mjs, 2026-12-24).
t = Date.now();
const essayRules = spawnSync(process.execPath, [path.join("scripts", "essay-selftest.mjs")], { cwd: ROOT, encoding: "utf8" });
if (essayRules.status !== 0) fail("the essay's rules (scripts/essay-selftest.mjs)", essayRules.stdout + essayRules.stderr);
console.log(`[ok] the essay is written, desked and judged as one (${seconds(t)})`);

// 1c-1. A total too large to be true is caught, and a sound one is not (scripts/sizecheck-selftest.mjs, 2026-12-22).
t = Date.now();
const sizes = spawnSync(process.execPath, [path.join("scripts", "sizecheck-selftest.mjs")], { cwd: ROOT, encoding: "utf8" });
if (sizes.status !== 0) fail("the check of large totals (scripts/sizecheck-selftest.mjs)", sizes.stdout + sizes.stderr);
console.log(`[ok] a total too large to be true is caught, a sound one is not (${seconds(t)})`);

t = Date.now();
const newsEvidence = spawnSync(process.execPath, [path.join("scripts", "news-evidence-selftest.mjs")], { cwd: ROOT, encoding: "utf8" });
if (newsEvidence.status !== 0) fail("news evidence collection (scripts/news-evidence-selftest.mjs)", newsEvidence.stdout + newsEvidence.stderr);
// Codex's second review of 2026-11-22: the evidence archive, the last reading, the number and quote guards, the feeds' record.
const codexReview = spawnSync(process.execPath, [path.join("scripts", "codex-nov22-selftest.mjs")], { cwd: ROOT, encoding: "utf8" });
if (codexReview.status !== 0) fail("the review of 22 November (scripts/codex-nov22-selftest.mjs)", codexReview.stdout + codexReview.stderr);
console.log("[ok] the evidence archive, the last reading and the number and quote guards pass their known cases");
// Codex's review of 2026-11-23: which stories a run takes and in which order, the front's lead, the week's review.
const weights = spawnSync(process.execPath, [path.join("scripts", "weights-selftest.mjs")], { cwd: ROOT, encoding: "utf8" });
if (weights.status !== 0) fail("the weighting and ranking of news (scripts/weights-selftest.mjs)", weights.stdout + weights.stderr);
console.log("[ok] the weighting and ranking of news pass their known cases");
// Codex's third review of 2026-11-23: the page reader, credits, linked documents, chart figures, the search's markup.
const gathering = spawnSync(process.execPath, [path.join("scripts", "codex-nov23-selftest.mjs")], { cwd: ROOT, encoding: "utf8" });
if (gathering.status !== 0) fail("the review of 23 November (scripts/codex-nov23-selftest.mjs)", gathering.stdout + gathering.stderr);
console.log("[ok] the page reader, credits, linked documents and chart figures pass their known cases");
console.log(`[ok] source metadata, cited primary documents and fetch failures pass offline (${seconds(t)})`);

// Codex's review of the whole site and newsroom, 2026-12-22, and the desk's dead buttons found beside it.
t = Date.now();
const wholeReview = spawnSync(process.execPath, [path.join("scripts", "codex-dec22-selftest.mjs")], { cwd: ROOT, encoding: "utf8" });
if (wholeReview.status !== 0) fail("the review of 22 December (scripts/codex-dec22-selftest.mjs)", wholeReview.stdout + wholeReview.stderr);
console.log(`[ok] the review of 22 December stays fixed: verdicts, signs, corrections, the second look, the desk (${seconds(t)})`);

// Codex's review of 23 December, with 6,000 made-up figures and sums; and the desk's own page, run whole and its buttons
// pressed: until then no test ran it, and every button that says «…ing» had thrown for a day behind a passing gate.
t = Date.now();
const figures = spawnSync(process.execPath, [path.join("scripts", "codex-dec23-selftest.mjs")], { cwd: ROOT, encoding: "utf8" });
if (figures.status !== 0) fail("the review of 23 December (scripts/codex-dec23-selftest.mjs)", figures.stdout + figures.stderr);
// The audit of 25 December: a public correction that was wrong, percentages of an amount, words before a comma, feeds.
const auditDec25 = spawnSync(process.execPath, [path.join("scripts", "audit-dec25-selftest.mjs")], { cwd: ROOT, encoding: "utf8" });
if (auditDec25.status !== 0) fail("the audit of 25 December (scripts/audit-dec25-selftest.mjs)", auditDec25.stdout + auditDec25.stderr);
const auditDec28 = spawnSync(process.execPath, [path.join("scripts", "audit-dec28-selftest.mjs")], { cwd: ROOT, encoding: "utf8" });
if (auditDec28.status !== 0) fail("the work of 28 December (scripts/audit-dec28-selftest.mjs)", auditDec28.stdout + auditDec28.stderr);
// The rounds of 28 and 29 December: a lede lost to its body, a story padded to the floor, a budget of 117%, a name cut in two.
const auditDec29 = spawnSync(process.execPath, [path.join("scripts", "audit-dec29-selftest.mjs")], { cwd: ROOT, encoding: "utf8" });
if (auditDec29.status !== 0) fail("the rounds of 28 and 29 December (scripts/audit-dec29-selftest.mjs)", auditDec29.stdout + auditDec29.stderr);
const wholePiece = spawnSync(process.execPath, [path.join("scripts", "whole-piece-selftest.mjs")], { cwd: ROOT, encoding: "utf8" });
if (wholePiece.status !== 0) fail("a whole lesson and analysis on a stand-in model (scripts/whole-piece-selftest.mjs)", wholePiece.stdout + wholePiece.stderr);
const deskPage = spawnSync(process.execPath, [path.join("scripts", "desk-page-selftest.mjs")], { cwd: ROOT, encoding: "utf8" });
if (deskPage.status !== 0) fail("the desk's page (scripts/desk-page-selftest.mjs)", deskPage.stdout + deskPage.stderr);
console.log(`[ok] figures keep their unit, sign and direction, and the desk's page answers its buttons (${seconds(t)})`);

// 1c-2. The economic calendar's readers decide the institutions' own markup correctly (scripts/calendar-selftest.mjs,
// 2026-11-15): a vote on paper had been stored as a rate decision and a day's events ran out of the order of their hours.
t = Date.now();
const agenda = spawnSync(process.execPath, [path.join("scripts", "calendar-selftest.mjs")], { cwd: ROOT, encoding: "utf8" });
if (agenda.status !== 0) fail("the economic calendar (scripts/calendar-selftest.mjs)", agenda.stdout + agenda.stderr);
console.log(`[ok] the calendar's readers, order and stored fallbacks pass offline (${seconds(t)})`);

// 1d. The picture desk decides its known cases correctly (scripts/images-selftest.mjs, 2026-09-28): the cascade's
// order, the place filter, the repeat guard, accented names, namesake towns, and every library failing at once.
t = Date.now();
const pictures = spawnSync(process.execPath, [path.join("scripts", "images-selftest.mjs")], { cwd: ROOT, encoding: "utf8" });
if (pictures.status !== 0) fail("the picture desk (scripts/images-selftest.mjs)", pictures.stdout + pictures.stderr);
console.log(`[ok] the picture desk passes its known cases (${seconds(t)})`);

// 1e. The contact form's endpoint and inbox (functions/api, Cloudflare Pages Functions, which no build here runs)
// decide their known cases correctly (scripts/contact-selftest.mjs, 2026-11-19).
t = Date.now();
const contact = spawnSync(process.execPath, [path.join("scripts", "contact-selftest.mjs")], { cwd: ROOT, encoding: "utf8" });
if (contact.status !== 0) fail("the contact form (scripts/contact-selftest.mjs)", contact.stdout + contact.stderr);
console.log(`[ok] the contact form's endpoint and inbox pass their known cases (${seconds(t)})`);

// 1f. The news clock decides its known cases, and every scheduled line of the newsroom keeps one slot a day
// (scripts/news-clock-selftest.mjs, 2026-11-20): GitHub drops a line's slots while one firing waits, 8-9 hours by then.
t = Date.now();
const newsClock = spawnSync(process.execPath, [path.join("scripts", "news-clock-selftest.mjs")], { cwd: ROOT, encoding: "utf8" });
if (newsClock.status !== 0) fail("the news clock (scripts/news-clock-selftest.mjs)", newsClock.stdout + newsClock.stderr);
console.log(`[ok] the news clock and the one-slot lines pass their known cases (${seconds(t)})`);

// 2 and 3. The type check and the production build, as the project runs them. From no kept story text: Astro keeps each
// story's rendered text in node_modules/.astro, whatever else has changed since, and the live site builds without it. A
// link in one text to a file of two stories outlived the second story (2026-12-23), and a changed plugin does not show.
rmSync(path.join(ROOT, "node_modules", ".astro", "data-store.json"), { force: true });
for (const [name, command] of [["astro check", "npm run check"], ["npm run build", "npm run build"]]) {
  t = Date.now();
  // One command line through the shell (npm is a .cmd on Windows); nothing in it comes from outside.
  const r = spawnSync(command, { cwd: ROOT, encoding: "utf8", shell: true, maxBuffer: 64 * 1024 * 1024 });
  const out = `${r.stdout ?? ""}\n${r.stderr ?? ""}`;
  if (r.status !== 0) fail(name, out);
  const errors = out.match(/-\s*(\d+)\s+errors?/);
  if (name === "astro check" && errors && Number(errors[1]) > 0) fail(name, out);
  console.log(`[ok] ${name} (${seconds(t)})`);
  // 3a. No page pays for the whole archive (2026-11-15). The section bar's panels read every story against every
  // sub-topic's terms again on each page: about a second a page, so the build grew with the square of the archive, reached
  // 17 to 28 minutes at 660 stories and was cut at the deploy's 20-minute limit on most runs for five days. Astro prints
  // each page's time; the middle one is a few milliseconds when shared work is done once per build (src/lib/topics.ts).
  if (name === "npm run build") {
    const slow = slowPages(out);
    if (slow) fail("the build's time per page", slow);
  }
}

/** The build's pages by Astro's own clock («(+12ms)», «(+1.20s)»): a message when the middle page takes too long. */
function slowPages(out) {
  const LIMIT_MS = 250;
  const times = [...String(out).replace(/\u001b\[[0-9;]*m/g, "").matchAll(/\.html\s+\(\+([\d.]+)(ms|s)\)/g)].map((m) => Number(m[1]) * (m[2] === "s" ? 1000 : 1)).sort((a, b) => a - b);
  if (times.length < 50) return "";
  const middle = times[Math.floor(times.length / 2)];
  console.log(`[ok] ${times.length} pages built, the middle one in ${Math.round(middle)} ms`);
  if (middle <= LIMIT_MS) return "";
  return `The middle page of ${times.length} took ${Math.round(middle)} ms to build (limit ${LIMIT_MS} ms): something reads the whole archive on every page.\nFind it with a CPU profile of the build (.claude/rules/operations.md, 2026-11-15) and compute it once per build.`;
}

// 4. What a reader meets on the built site: links, Arabic right-to-left pages, alt text, dates, sources (2026-09-26).
t = Date.now();
const site = spawnSync(process.execPath, [path.join("scripts", "site-check.mjs")], { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
if (site.status !== 0) fail("the built site's check (scripts/site-check.mjs)", site.stdout + site.stderr);
console.log(`[ok] the built site's pages, links, images, dates and sources (${seconds(t)})`);

const files = fingerprints(ROOT);
mkdirSync(path.join(ROOT, ".gate"), { recursive: true });
writeFileSync(path.join(ROOT, ".gate", "pass.json"), JSON.stringify({ at: new Date().toISOString(), files }, null, 1));
console.log(`\nGATE PASSED in ${seconds(started)}. Recorded ${Object.keys(files).length} file fingerprints in .gate/pass.json.`);
