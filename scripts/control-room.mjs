#!/usr/bin/env node
/**
 * خازندار Control Room — the editor's desk.
 *
 * The Windows app and browser share the same loopback server and interface.
 * Scripts and styles are in scripts/newsroom/.
 *
 *   node scripts/control-room.mjs   →  http://127.0.0.1:7777, or the next free port (binds to 127.0.0.1 only)
 */
import http from "node:http";
import { createInterface } from "node:readline";
import { spawn, spawnSync } from "node:child_process";
import { readFile, readdir, stat, unlink, writeFile, rm, mkdtemp } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { randomUUID, randomBytes, timingSafeEqual } from "node:crypto";
import path from "node:path";
import os from "node:os";
import YAML from "yaml";
import { codexStatus, CODEX_REASONING_EFFORT } from "../pipeline/lib/codex.mjs";
import { CLAUDE_EFFORTS, claudeEffort } from "../pipeline/lib/claude-effort.mjs";
import { accountById, listAccounts, beginAccountLogin, loginState, setAccountReminder, setAccountPool, readAccountStore } from "../pipeline/lib/codex-accounts.mjs";
import { validateCodexAuth } from "../pipeline/lib/codex-cloud.mjs";
import { readQuotaState, refreshAccountUsage } from "../pipeline/lib/codex-pool.mjs";
import { NEWSROOM_FILES, changedSince, commitSteps, gitStatus, snapshot, undoChanges } from "./desk-git.mjs";
import { chatRoute } from "./desk-chat.mjs";
import { DESK_ACTIONS, applySettings, deskLock, frontPlaces, jobProgress, newsLine, progressLines, runProgram, setPaused, siteFilesOf, siteLight, withSections } from "./desk-lib.mjs";
import { PACES, paceName } from "../pipeline/lib/pace.mjs";
import { GAP, PIECES } from "./news-clock.mjs";

const root = process.cwd();
// `--port=4777` on the command line comes first: a launcher that can pass arguments but no environment (the Browser
// pane's .claude/launch.json) could not say which port it would open, and waited at 4777 while the desk took 7777.
const PORT = Number(process.argv.find((a) => a.startsWith("--port="))?.slice(7) ?? process.env.KHAZENDAR_CONTROL_PORT ?? 7777);
const SITE_FILE = path.join(root, "src", "data", "site.json");
const ARTICLES = path.join(root, "content", "articles");
const SEEN = path.join(root, "pipeline", "state", "seen.json");
const FONTS = path.join(root, "public", "fonts");
const site = JSON.parse(readFileSync(SITE_FILE, "utf8"));
const LIVE = site.url;
const REPO = "Candideb99/candideb99.github.io";
const REPO_URL = `https://github.com/${REPO}`;
const GIT_ID = ["-c", "user.name=khazendar-control", "-c", "user.email=newsroom@users.noreply.github.com"];
const NEWS_SECTIONS = ["economy", "markets", "energy", "companies", "technology"];
const SECTION_NAME = { economy: "الاقتصاد", markets: "الأسواق", energy: "الطاقة", companies: "الشركات", technology: "التكنولوجيا", analysis: "تحليلات", explainers: "مدخل إلى علم الاقتصاد" };
/** What the cloud runs on its own, started by the news clock (scripts/news-clock.mjs, whose PIECES give the times). UTC;
 * the page shows it in the owner's local time. */
const pieceAt = (mode) => PIECES.find((p) => p.mode === mode).at;
const SCHEDULE = [
  // Read when asked for, from the pace saved in site.json, as the clock reads it: the line had gone on saying 4½ hours
  // at the launch pace's 2½ (2026-11-22).
  { what: "News stories", get when() { return newsLine(PACES[paceName(JSON.parse(readFileSync(SITE_FILE, "utf8")))], GAP.night); }, utc: null },
  { what: "An explainer", when: "daily", utc: pieceAt("explainer") },
  { what: "An economist's idea (الفكر الاقتصادي)", when: "Wednesdays", utc: pieceAt("idea") },
  { what: "An analysis", when: "daily", utc: pieceAt("analysis") },
  { what: "A research paper", when: "Tuesdays and Fridays", utc: pieceAt("paper") },
  { what: "The week's review", when: "Fridays", utc: pieceAt("weekly") },
  { what: "The flagship reports: new editions, from their publishers' own pages", when: "daily", utc: pieceAt("reports") },
  { what: "Second look and learning: the earlier stories re-read against their sources, the proved mistakes corrected and learned", when: "every news round, before it writes", utc: null },
  { what: "Editor's round: photos, freshness, the week's numbers (on GitHub's own timer, which starts it hours after 07:17 UTC; it publishes nothing)", when: "daily", utc: null },
  { what: "Weekly lessons test: keep the new lessons or put back the last approved ones", when: "Mondays", utc: pieceAt("lessons-test") },
  { what: "Market quotes and the calendar", when: "on every build, and every 2 hours", utc: null },
];

// ------------------------------------------------------------------ env / keys
function loadEnv() {
  const file = path.join(root, ".env");
  const env = { ...process.env };
  if (existsSync(file)) {
    for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !line.trim().startsWith("#")) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
  return env;
}
function envFileKeys() {
  const file = path.join(root, ".env");
  const out = {};
  if (!existsSync(file)) return out;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !line.trim().startsWith("#")) out[m[1]] = m[2].trim();
  }
  return out;
}
async function setEnvKey(name, value) {
  // One line per key: a value carrying a line break would write a second key of its choosing into .env.
  if (/[\r\n]/.test(String(value ?? ""))) throw new Error(`${name} must be one line.`);
  const file = path.join(root, ".env");
  const lines = existsSync(file) ? readFileSync(file, "utf8").split(/\r?\n/) : [];
  const kept = lines.filter((l) => !new RegExp(`^\\s*${name}\\s*=`).test(l));
  while (kept.length && !kept[kept.length - 1].trim()) kept.pop();
  if (value) kept.push(`${name}=${value}`);
  kept.push("");
  await writeFile(file, kept.join("\n"), "utf8");
  if (value) process.env[name] = value;
  else delete process.env[name];
}
// ------------------------------------------------------------------ the contact form's inbox
// Readers' messages are kept on the site's host (functions/api/contact.js, Cloudflare KV) and read from here through
// functions/api/inbox.js, which answers only to a key this desk draws once and keeps in .env; the owner pastes the
// same key into Cloudflare as the INBOX_KEY secret («Copy the key» in the Messages pane). Never logged or printed.
const INBOX_URL = process.env.KHAZENDAR_INBOX_URL || `${site.url}/api/inbox`;
async function inboxKey() {
  let key = loadEnv().KHAZENDAR_INBOX_KEY ?? "";
  if (!/^[\w-]{32,}$/.test(key)) {
    key = randomBytes(32).toString("hex");
    await setEnvKey("KHAZENDAR_INBOX_KEY", key);
  }
  return key;
}
/** One request to the inbox: `{ status, data }`, or `{ error }` when the site did not answer. */
async function inboxCall(method, query = "") {
  const key = await inboxKey();
  try {
    const res = await fetch(`${INBOX_URL}${query}`, { method, headers: { authorization: `Bearer ${key}` }, redirect: "error", signal: AbortSignal.timeout(15000) });
    const data = await res.json().catch(() => null);
    return { status: res.status, data };
  } catch {
    return { error: "The live site did not answer. Check the connection and try again." };
  }
}
/** What the Messages pane shows: the messages, or which step of the one-time setup is still open. */
async function inboxState() {
  const r = await inboxCall("GET");
  if (r.error) return { error: r.error };
  // No endpoint yet: the static site answers its own 404 page, which is not JSON.
  if (r.status === 404 || (!r.data && r.status < 500)) return { setup: "deploy" };
  if (r.status === 401 || (r.status === 503 && r.data?.setup?.includes("INBOX_KEY"))) return { setup: "key", note: r.status === 401 ? "The site holds a different key from this control room's: paste this one again as INBOX_KEY." : "" };
  if (r.status === 503 && r.data?.setup?.includes("MESSAGES")) return { setup: "store" };
  if (r.status !== 200 || !Array.isArray(r.data?.messages)) return { error: `The inbox answered ${r.status}. Try again in a minute.` };
  const titles = new Map((await allArticles()).map((a) => [a.slug, a.title]));
  const messages = r.data.messages
    .filter((m) => m && typeof m.key === "string" && typeof m.at === "string")
    .map((m) => ({ key: m.key, at: m.at, topic: String(m.topic ?? "other"), name: String(m.name ?? ""), email: String(m.email ?? ""), message: String(m.message ?? ""), country: String(m.country ?? ""), story: String(m.story ?? ""), storyTitle: titles.get(m.story) ?? "" }))
    .sort((a, b) => (a.at < b.at ? 1 : -1));
  return { messages, checkedAt: new Date().toISOString() };
}

/** A secret goes to GitHub over stdin, never as an argument, so it never shows in a process list. */
function ghSecret(name, value) {
  const r = spawnSync("gh", ["secret", "set", name, "--repo", REPO], { input: value, encoding: "utf8", shell: false, windowsHide: true });
  return r.status === 0 ? "ok" : (r.stderr || r.stdout || "gh failed").slice(0, 200);
}
function ghArgs(args) {
  const r = spawnSync("gh", args, { encoding: "utf8", windowsHide: true, shell: false, timeout: 30000 });
  if (r.status !== 0) throw new Error("GitHub could not complete that action. Check gh auth status and repository access.");
  return r.stdout.trim();
}
let cloudAccountChanging = false;
let cloudUsage = { accounts: {} };
async function refreshCloudUsage() {
  const { artifacts = [] } = JSON.parse(ghArgs(["api", `repos/${REPO}/actions/artifacts?name=chatgpt-usage&per_page=10`]));
  const latest = artifacts.filter((a) => !a.expired).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  if (!latest) throw new Error("No cloud allowance report yet. It appears after the first connected Sol run.");
  const temp = await mkdtemp(path.join(os.tmpdir(), "khazendar-cloud-usage-"));
  try {
    ghArgs(["run", "download", String(latest.workflow_run.id), "--repo", REPO, "--name", "chatgpt-usage", "--dir", temp]);
    const report = JSON.parse(await readFile(path.join(temp, "khazendar-chatgpt-usage.json"), "utf8"));
    cloudUsage = { updatedAt: report.updatedAt, active: report.active, accounts: Object.fromEntries(Object.entries(report.accounts || {}).map(([id, q]) => [id, { checkedAt: q.checkedAt, windows: q.windows, exhausted: q.exhausted, retryAt: q.retryAt }])) };
    return cloudUsage;
  } finally {
    if (path.dirname(temp) === path.resolve(os.tmpdir()) && path.basename(temp).startsWith("khazendar-cloud-usage-")) await rm(temp, { recursive: true, force: true });
  }
}
async function activateCloudAccount(id, backup = "") {
  if (cloudAccountChanging) throw new Error("A scheduled-publishing account connection is already in progress.");
  cloudAccountChanging = true;
  try { return await configureCloudAccount(id, backup); }
  finally { cloudAccountChanging = false; }
}
async function configureCloudAccount(id, backup = "") {
  const account = accountById(id);
  const pair = [account, ...(backup ? [accountById(backup)] : [])];
  if (pair.some((a) => a.target !== "cloud")) throw new Error("Connect separate account sessions for scheduled publishing first. This keeps cloud refreshes independent of the desktop login.");
  if (pair.length === 2 && (id === backup || (listAccounts().find((a) => a.id === id)?.email && listAccounts().find((a) => a.id === id)?.email === listAccounts().find((a) => a.id === backup)?.email))) throw new Error("Choose two different ChatGPT accounts; two sign-ins to one account share the same allowance.");
  try { ghArgs(["api", `repos/${REPO}/contents/scripts/codex-cloud-auth.mjs?ref=main`]); }
  catch { throw new Error("The Sol cloud integration is prepared locally but has not been deployed to main yet. Deploy it before changing the scheduled provider."); }
  const vars = ghArgs(["variable", "list", "--repo", REPO]);
  const currentPair = [(vars.match(/KHAZENDAR_CODEX_ACCOUNT\s+(\S+)/) ?? [])[1], ((vars.match(/KHAZENDAR_CODEX_BACKUP\s+(\S+)/) ?? [])[1] || "").replace(/^none$/, "")];
  if (currentPair[0] === id && currentPair[1] === backup && /KHAZENDAR_PROVIDER\s+codex/.test(vars)) return "These accounts are already connected for scheduled publishing. Their sessions refresh automatically.";
  if (/KHAZENDAR_PROVIDER\s+codex/.test(vars) && pair.some((a) => currentPair.includes(a.id))) throw new Error("That session is now managed by GitHub. Reconnect it before replacing the cloud account pair so an old refresh token cannot overwrite the live session.");
  const paused = /KHAZENDAR_PAUSED\s+1/.test(vars);
  let credentialsChanged = false, complete = false;
  ghArgs(["variable", "set", "KHAZENDAR_PAUSED", "--repo", REPO, "--body", "1"]);
  try {
    const runs = JSON.parse(ghArgs(["run", "list", "--repo", REPO, "--limit", "30", "--json", "status,workflowName"]));
    if (runs.some((r) => ["Newsroom", "Editor"].includes(r.workflowName) && ["in_progress", "queued", "waiting"].includes(r.status))) throw new Error("A cloud newsroom/editor run is still active. Let it finish before changing the account.");
    const quotaState = { accounts: {} }, accounts = [];
    for (const a of pair) {
      quotaState.accounts[a.id] = await refreshAccountUsage(a);
      accounts.push({ id: a.id, auth: validateCodexAuth(await readFile(path.join(a.home, "auth.json"), "utf8")) });
    }
    const auth = JSON.stringify({ version: 2, primary: id, backup, accounts, quotaState });
    validateCodexAuth(auth);
    const key = randomBytes(32).toString("hex");
    credentialsChanged = true;
    if (ghSecret("KHAZENDAR_CODEX_AUTH_JSON", auth) !== "ok" || ghSecret("KHAZENDAR_CODEX_STATE_KEY", key) !== "ok") throw new Error("GitHub refused the cloud sign-in secrets. The provider was not changed.");
    for (const [name, value] of [["KHAZENDAR_CODEX_SESSION", randomUUID()], ["KHAZENDAR_CODEX_ACCOUNT", id], ["KHAZENDAR_CODEX_BACKUP", backup || "none"], ["KHAZENDAR_CODEX_MODEL", "gpt-6.1-sol"], ["KHAZENDAR_MODEL", "gpt-6.1-sol"], ["KHAZENDAR_PROVIDER", "codex"]]) ghArgs(["variable", "set", name, "--repo", REPO, "--body", value]);
    complete = true;
    return "Scheduled publishing now uses gpt-6.1-sol through the selected ChatGPT account(s). The primary is preferred; an available backup is used only on quota exhaustion. Both exhausted: wait for a reported reset. No Platform API key is used.";
  } catch (error) {
    if (credentialsChanged) error.message += " Cloud runs remain paused until this connection is completed successfully.";
    throw error;
  } finally {
    if (!paused && (!credentialsChanged || complete)) ghArgs(["variable", "set", "KHAZENDAR_PAUSED", "--repo", REPO, "--body", "0"]);
  }
}

// --------------------------------------------------------------------- shell
/**
 * A program with its arguments as an array and no shell, so nothing a request carries can become a second command
 * (2026-10-23: `/writers` had put the model name it was sent into a shell line, and a page could run any program on
 * the laptop through it). Answers stdout and stderr together, trimmed; a program that cannot start answers its error.
 */
function exec(command, args) {
  return run(command, args).then((r) => r.out);
}
/** The same, with whether the program succeeded, by its exit code and never by its words: { ok, out } (desk-lib.mjs). */
const run = (command, args) => runProgram(command, args, root);
/** Sets a repository variable; answers "" when GitHub took it, or what gh said when it did not. */
async function setCloudVariable(name, value) {
  const r = await run("gh", ["variable", "set", name, "--repo", REPO, `--body=${value}`]);
  return r.ok ? "" : r.out.slice(0, 160) || "gh could not reach GitHub";
}
const porcelain = () => gitStatus(root);
/** Kill a job and everything it spawned; `child.kill()` alone leaves node→shell→node grandchildren alive on Windows. */
function killTree(child) {
  if (!child?.pid) return;
  if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true });
  else child.kill("SIGTERM");
}

// ----------------------------------------------------------------- the one job
const job = { running: null, name: "", kind: "", log: [], startedAt: null, exitCode: null, finishedAt: null, stopped: false, link: null };
const PREVIEW_PORT = 4325;
let startupNote = "";
function pushLog(line) {
  job.log.push(line);
  if (job.log.length > 3000) job.log.shift();
  // The local preview says where it listens once it is up: the desk shows that address as a link (until 2026-11-10
  // «Preview locally first» started a build and nothing said where to look).
  if (job.kind === "build" && line.replace(/\x1b\[[0-9;]*m/g, "").includes(`127.0.0.1:${PREVIEW_PORT}`)) job.link = `http://127.0.0.1:${PREVIEW_PORT}/`;
}
/**
 * Runs `steps`, [program, args] pairs, one after another and stops at the first that fails, as `a && b` did. No shell:
 * git and node are programs and take their arguments as they are. npm and npx are .cmd files on Windows, which Node
 * starts only through a shell; every argument they are given here is fixed in this file.
 */
function runJob(name, kind, steps, opts = {}) {
  if (job.running) return false;
  Object.assign(job, { name, kind, log: [], startedAt: Date.now(), exitCode: null, finishedAt: null, stopped: false, link: null });
  const env = { ...loadEnv(), ...(opts.env ?? {}) };
  const step = (i) => {
    const [command, args] = steps[i];
    pushLog(`$ ${command} ${args.join(" ")}`);
    const shell = process.platform === "win32" && (command === "npm" || command === "npx");
    const child = spawn(command === "node" ? process.execPath : command, args, { cwd: root, env, shell, windowsHide: true });
    job.running = child;
    if (kind === "pull") startupNote = "";
    const feed = (chunk) => String(chunk).split(/\r?\n/).filter(Boolean).forEach(pushLog);
    child.stdout.on("data", feed);
    child.stderr.on("data", feed);
    let ended = false;
    const end = (code) => {
      if (ended) return;
      ended = true;
      if (code === 0 && !job.stopped && i + 1 < steps.length) return step(i + 1);
      job.exitCode = code;
      job.running = null;
      job.finishedAt = Date.now();
      pushLog(`— finished (${name}) with exit code ${code} —`);
    };
    child.on("error", (error) => {
      pushLog(error.message);
      end(1);
    });
    child.on("close", end);
  };
  step(0);
  return true;
}
// What the running box shows of a job (its meaningful lines, «2 of 4 written»): scripts/desk-lib.mjs.
/**
 * How many of this copy's commits the cloud does not hold yet, by the last sync or push (the remote's own branch as this
 * copy last saw it). A publish whose sync or push failed (no network, GitHub down) left its commit here: the story was
 * no longer a draft, the desk listed it as live, and nothing offered to send it again (2026-11-10).
 */
const REMOTE_MAIN = "pages/main";
async function unsent() {
  const n = Number(await exec("git", ["rev-list", "--count", `${REMOTE_MAIN}..HEAD`]));
  return Number.isInteger(n) ? n : 0;
}

// ------------------------------------------------------------------- articles
function parseArticle(file, raw) {
  const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!fm) return null;
  let d;
  try {
    d = YAML.parse(fm[1]);
  } catch {
    return null;
  }
  return { file, data: d, body: fm[2] ?? "" };
}
// Polling during a job must not reparse hundreds of YAML documents every three seconds.
// Cache front matter only. Git decides draft state independently on each poll.
const archive = new Map();
async function articleData(file) {
  const full = path.join(ARTICLES, file);
  const st = await stat(full);
  const version = [st.ino, st.ctimeMs, st.mtimeMs, st.size].join(":");
  if (archive.get(file)?.version === version) return archive.get(file).data;
  const data = parseArticle(file, await readFile(full, "utf8"))?.data;
  archive.set(file, { version, data });
  return data;
}
async function allArticles() {
  const files = (await readdir(ARTICLES)).filter((f) => f.endsWith(".md"));
  // Git can collapse a whole untracked directory into one row. Every new file is a draft.
  const status = await gitStatus(root, { all: true });
  const out = [];
  const present = new Set(files);
  for (const file of archive.keys()) if (!present.has(file)) archive.delete(file);
  for (const file of files) {
    const d = await articleData(file);
    if (!d) continue;
    const untracked = (status.get(`content/articles/${file}`) ?? "").includes("?");
    out.push({
      file,
      slug: d.slug,
      title: d.title,
      subtitle: d.subtitle ?? "",
      section: d.section,
      kind: d.kind ?? "news",
      publishedAt: String(d.publishedAt ?? ""),
      score: d.quality?.score ?? null,
      verdict: d.quality?.verdict ?? "",
      image: d.image?.url ?? null,
      sources: (d.sources ?? []).map((s) => ({ name: s.name, nameEn: s.nameEn, title: s.title, url: s.url })),
      hasChart: Boolean(d.chart),
      hasTable: Boolean(d.table),
      importance: d.quality?.importance ?? null,
      featured: d.featured === true,
      featuredAt: d.featuredAt ? String(d.featuredAt) : null,
      format: d.format ?? null,
      models: d.models ?? {},
      // A draft is what the pipeline flagged as one, or a brand-new file git has never seen.
      isDraft: d.draft === true || untracked,
      committed: !untracked,
    });
  }
  return out.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}
/** The daily checks' own records (the editor round writes them, 2026-09-25): photos and freshness, and the week's numbers. */
async function stateFile(name) {
  try {
    return JSON.parse(await readFile(path.join(root, "pipeline", "state", name), "utf8"));
  } catch {
    return null;
  }
}
async function latestRun() {
  try {
    return JSON.parse(await readFile(path.join(root, "pipeline", "runs", "latest.json"), "utf8"));
  } catch {
    return null;
  }
}
/**
 * Where each live story sits: as the live front page prints it (`front`, from frontPlaces()), and until that page has
 * been read, or when it does not answer, by the front's own arithmetic for its first screen (src/pages/index.astro and
 * src/lib/articles.ts pickLead), module by module, each taking only what no module above it placed: the lead (the newest story featured within 48 hours of
 * `featuredAt`, else the strongest full story: importance − hours/12 + 1.5 for a photo); the cover (the lead and the four
 * strongest of the freshest twelve, no short story); the three readings beside it; the two secondary cards; the eleven of
 * «الأخبار في سطور». The front's rule that one event appears once (repeatedEvents) is not repeated here.
 */
function placeOnFront(live, front = null) {
  if (front) {
    // The front always prints the newest news, so a story newer than all of its own has not reached the live site yet.
    const newest = live.filter((a) => a.kind === "news" && front.has(a.slug)).reduce((n, a) => Math.max(n, Date.parse(a.publishedAt)), 0);
    for (const a of live) a.where = front.get(a.slug) ?? (a.kind !== "news" ? "hub" : newest && Date.parse(a.publishedAt) > newest ? "new" : "section");
    return live;
  }
  const now = Date.now();
  const hours = (a) => (now - Date.parse(a.publishedAt)) / 36e5;
  const all = live.filter((a) => a.kind === "news").sort((x, y) => Date.parse(y.publishedAt) - Date.parse(x.publishedAt));
  for (const a of live) a.where = a.kind === "news" ? "section" : "hub";
  if (!all.length) return live;
  const full = all.filter((a) => a.format !== "short");
  const pool = full.length ? full : all;
  const featuredFor = (a) => (now - Date.parse(a.featuredAt || a.publishedAt)) / 36e5;
  const featured = all.filter((a) => a.featured && featuredFor(a) < 48).sort((x, y) => Date.parse(y.featuredAt || y.publishedAt) - Date.parse(x.featuredAt || x.publishedAt));
  // Of the last day when it has a full story, as the site's pickLead() (2026-11-23).
  const fresh = pool.filter((a) => hours(a) < 24);
  const lead = featured[0] ?? [...(fresh.length ? fresh : pool)].sort((x, y) => ((y.importance ?? 5) - hours(y) / 12 + (y.image ? 1.5 : 0)) - ((x.importance ?? 5) - hours(x) / 12 + (x.image ? 1.5 : 0)))[0];
  const imp = (a) => (a.importance ?? 5) + (a.image ? 0.5 : 0);
  const byImp = (list) => [...list].sort((x, y) => imp(y) - imp(x));
  const placed = new Set();
  const unplaced = (list) => list.filter((a) => !placed.has(a));
  const put = (list, where) => list.forEach((a, i) => {
    placed.add(a);
    a.where = typeof where === "function" ? where(i) : where;
  });
  put([lead, ...byImp(unplaced(all).filter((a) => a !== lead && a.format !== "short").slice(0, 12)).slice(0, 4)], (i) => (i === 0 ? "lead" : `cover ${i + 1}`));
  const hub = (kinds) => live.filter((a) => kinds.includes(a.kind)).sort((x, y) => Date.parse(y.publishedAt) - Date.parse(x.publishedAt));
  const freshFeature = hub(["feature"]).find((a) => hours(a) < 72);
  // The week's idea takes the explainer's place for its first two days (index.astro freshIdea).
  const freshIdea = hub(["idea"]).find((a) => hours(a) < 48);
  put([...hub(["weekly", "analysis"]).slice(0, 1), ...(freshIdea ? [freshIdea] : hub(["explainer"]).slice(0, 1)), ...(freshFeature ? [freshFeature] : hub(["paper"]).slice(0, 1))], "reading");
  put(byImp(unplaced(all).filter((a) => a.format !== "short").slice(0, 8)).slice(0, 2), "secondary");
  put(unplaced(all).slice(0, 11), "digest");
  return live;
}
/**
 * The live front page's places, as last read. The desk's state is asked for every few seconds, so it never waits for
 * the page: what is known is answered, and a reading older than three minutes is taken again behind it.
 */
const frontRead = { places: null, at: 0, going: false };
function frontNow() {
  if (!frontRead.going && Date.now() - frontRead.at > 180000) {
    frontRead.going = true;
    fetch(`${LIVE}/`, { signal: AbortSignal.timeout(12000), headers: { "user-agent": "khazendar-control-room" } })
      .then((r) => (r.ok ? r.text() : ""))
      .then((html) => { frontRead.places = frontPlaces(html) ?? frontRead.places; })
      .catch(() => {})
      .finally(() => { frontRead.at = Date.now(); frontRead.going = false; });
  }
  return frontRead.places;
}
/** Per section: stories in the last 24 h and 7 days, and the newest one — the answer to "is the whole paper alive?". */
function coverage(live) {
  const now = Date.now();
  const rows = {};
  for (const id of NEWS_SECTIONS) rows[id] = { id, name: SECTION_NAME[id], day: 0, week: 0, last: null };
  // «في العمق» is stopped (the owner, 2026-10-19): no row of its own, which read "last 36 days ago" as if it were late.
  for (const k of ["explainer", "idea", "analysis", "paper", "weekly"]) rows[k] = { id: k, name: { explainer: "Explainers", idea: "Economists' ideas", analysis: "Analyses", paper: "Paper readings", weekly: "Week's review" }[k], day: 0, week: 0, last: null };
  for (const a of live) {
    const key = a.kind === "news" ? a.section : a.kind;
    const r = rows[key];
    if (!r) continue;
    const h = (now - Date.parse(a.publishedAt)) / 36e5;
    if (h < 24) r.day += 1;
    if (h < 168) r.week += 1;
    if (!r.last || a.publishedAt > r.last) r.last = a.publishedAt;
  }
  return Object.values(rows);
}
/** Flip a draft to live in place. */
async function markPublished(file) {
  const full = path.join(ARTICLES, file);
  let raw = await readFile(full, "utf8");
  const wasDraft = /^draft:\s*true\r?\n/m.test(raw);
  raw = raw.replace(/^draft:\s*true\r?\n/m, "");
  // A draft goes live now, and that is its time: kept at the hour it was written, a story approved hours later entered the
  // cover already aged, and an «updatedAt» on its first publication said it had been changed (2026-10-31).
  if (wasDraft && /^publishedAt:/m.test(raw)) raw = raw.replace(/^publishedAt:.*$/m, `publishedAt: ${new Date().toISOString()}`);
  else raw = raw.replace(/^(---\r?\n[\s\S]*?)(\r?\n---)/, (m, head, tail) => `${head}\nupdatedAt: ${new Date().toISOString()}${tail}`);
  await writeFile(full, raw, "utf8");
}
/** A discarded story must not come back on the next run. */
async function markDiscarded(slug) {
  try {
    const state = JSON.parse(await readFile(SEEN, "utf8"));
    let n = 0;
    for (const entry of Object.values(state.items ?? {})) {
      if (entry.slug === slug) {
        entry.decision = "discarded";
        entry.at = new Date().toISOString();
        n += 1;
      }
    }
    if (n) await writeFile(SEEN, `${JSON.stringify(state, null, 2)}\n`, "utf8");
    return n;
  } catch {
    /* optional */
    return 0;
  }
}
/** Set or clear `featured`; only one story is featured at a time. */
async function setFeatured(file, on) {
  const files = (await readdir(ARTICLES)).filter((f) => f.endsWith(".md"));
  const touched = [];
  for (const f of files) {
    const full = path.join(ARTICLES, f);
    let raw = await readFile(full, "utf8");
    const had = /^featured:\s*true\r?\n/m.test(raw);
    const want = on && f === file;
    if (had === want && !want) continue;
    raw = raw.replace(/^featured:\s*true\r?\n/m, "").replace(/^featuredAt:.*\r?\n/m, "");
    // The 48 hours run from the click (`featuredAt`, read by the site's pickLead); featuring a story again restarts them.
    if (want) raw = raw.replace(/^(---\r?\n[\s\S]*?)(\r?\n---)/, (m, head, tail) => `${head}\nfeatured: true\nfeaturedAt: ${new Date().toISOString()}${tail}`);
    await writeFile(full, raw, "utf8");
    touched.push(`content/articles/${f}`);
  }
  return touched;
}
function esc(s) {
  return String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}
/** The bodies are plain paragraphs with the odd bold or sub-heading; that is all this renders. */
function bodyHtml(md) {
  return md
    .trim()
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      if (/^#{2,3}\s/.test(p)) return `<h3>${esc(p.replace(/^#+\s*/, ""))}</h3>`;
      return `<p>${esc(p).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\r?\n/g, "<br>")}</p>`;
    })
    .join("\n");
}

let cachedGeminiModels = null;
let lastGeminiModelsFetch = 0;

async function fetchLiveGeminiModels(apiKey) {
  if (!apiKey) return null;
  const now = Date.now();
  if (cachedGeminiModels && (now - lastGeminiModelsFetch < 3600000)) return cachedGeminiModels;
  try {
    // The key goes in a header, never in the address: an address ends up in error messages and logs.
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models", { headers: { "x-goog-api-key": apiKey }, signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const data = await res.json();
    if (Array.isArray(data.models)) {
      const list = data.models
        .map((m) => m.name.replace(/^models\//, ""))
        .filter((n) => n.startsWith("gemini") && !n.includes("-tts") && !n.includes("-embedding") && !n.includes("-transcribe") && !n.includes("-audio") && !n.includes("-robotics"));
      if (list.length > 0) {
        cachedGeminiModels = list;
        lastGeminiModelsFetch = now;
        return list;
      }
    }
  } catch {
    /* fallback to curated list */
  }
  return null;
}

// --------------------------------------------------------------------- health
/** How long a pushed story is given to appear on the live site before its absence counts (the host builds on every push). */
const SETTLE_MS = 20 * 60 * 1000;
/**
 * Whether the live site carries the newest story the cloud holds: the newest story of this copy that is in the remote's
 * branch and was committed long enough ago for the host to have built it, asked for at its own address. `ok` null: the
 * site gave neither a page nor a plain "not found" (no network here, or the host is down). Null: no such story to ask for.
 */
async function liveSite() {
  try {
    const newest = (await allArticles()).filter((a) => !a.isDraft && a.slug).slice(0, 6);
    for (const a of newest) {
      const file = `content/articles/${a.file}`;
      const at = Number(await exec("git", ["log", "-1", "--format=%ct", REMOTE_MAIN, "--", file])) * 1000;
      if (!at || Date.now() - at < SETTLE_MS) continue;
      // The remote must hold the story as it stands here: a cloud draft approved on this laptop and not yet sent is in
      // the remote's branch as a draft, which the site never builds, and its absence would read as a site not updating.
      if (!(await run("git", ["diff", "--quiet", REMOTE_MAIN, "--", file])).ok) continue;
      const found = { slug: a.slug, title: a.title, publishedAt: a.publishedAt, checkedAt: new Date().toISOString() };
      try {
        const res = await fetch(`${LIVE}/articles/${a.slug}/`, { redirect: "follow", signal: AbortSignal.timeout(8000), headers: { "user-agent": "khazendar-control-room" } });
        return { ...found, ok: res.status === 200 ? true : res.status === 404 ? false : null, status: res.status };
      } catch {
        return { ...found, ok: null };
      }
    }
  } catch {
    /* unknown */
  }
  return null;
}
async function health() {
  // Every question to GitHub at once, and the live site beside them. Asked one after another they took 53 s on
  // 2026-12-20, when GitHub answered this laptop in 4 to 16 s a call, and the desk showed no Pause button until the
  // last came back (the owner: "the news room app takes too long to register my click").
  const sitePending = liveSite();
  // gh's exit code, not its words (run()): a signed-out gh used to pass for a signed-in one.
  const [listed, listedVars, deployList, open, last] = await Promise.all([
    run("gh", ["secret", "list", "--repo", REPO]),
    run("gh", ["variable", "list", "--repo", REPO]),
    run("gh", ["run", "list", "--repo", REPO, "--workflow", "deploy.yml", "-L", "8", "--json", "databaseId,status,conclusion,createdAt,headSha,url"]),
    run("gh", ["issue", "list", "--repo", REPO, "--state", "open", "--limit", "50", "--json", "title"]),
    run("gh", ["run", "list", "--repo", REPO, "--workflow", "editor.yml", "-L", "1", "--json", "startedAt,updatedAt,conclusion"]),
  ]);
  const ghOk = listed.ok && listedVars.ok;
  const secrets = ghOk ? listed.out : "";
  const vars = ghOk ? listedVars.out : "";
  const local = envFileKeys();
  let editorReal = null;
  let deploy = null;
  let openIssues = null;
  if (ghOk) {
    // Judged on the last deploy that finished: a deploy still running has no result yet, and the newest run alone had shown
    // "THE SITE IS NOT UPDATING" through each of the day's twenty-odd deploys; a cancelled one was replaced by a newer
    // one (2026-10-31). This workflow publishes the GitHub Pages mirror; the live site is asked itself (liveSite()).
    try {
      const runs = JSON.parse(deployList.out);
      const r = runs.find((x) => x.status === "completed" && !["cancelled", "skipped"].includes(x.conclusion));
      if (r) deploy = { ok: r.conclusion === "success", when: r.createdAt, sha: (r.headSha ?? "").slice(0, 7), url: r.url, deploying: Boolean(runs[0] && runs[0].status !== "completed") };
      // Which half failed: the site's build (ours to fix) or GitHub's own publish step, which can stall with a clean build.
      if (r && !deploy.ok && r.databaseId) {
        try {
          const { jobs = [] } = JSON.parse(await exec("gh", ["run", "view", String(r.databaseId), "--repo", REPO, "--json", "jobs"]));
          const build = jobs.find((j) => /build/i.test(j.name));
          if (build) deploy.stage = build.conclusion === "success" ? "publish" : "build";
        } catch {
          /* the stage stays unnamed */
        }
      }
    } catch {
      /* none yet */
    }
    // The owner's issues still open: «Needs you» lists the titles the last morning round reported, and an issue closed
    // since (by hand, or while the paused newsroom runs no round) stood there until the next round (2026-11-20).
    if (open.ok) try { openIssues = JSON.parse(open.out).map((i) => i.title); } catch { /* unknown: the list stays whole */ }
    try {
      const [r] = JSON.parse(last.out);
      if (r) {
        const s = (new Date(r.updatedAt) - new Date(r.startedAt)) / 1000;
        editorReal = { seconds: Math.round(s), working: s > 90 };
      }
    } catch {
      /* none */
    }
  }

  const activeProvider = (local.KHAZENDAR_PROVIDER || (vars.match(/KHAZENDAR_PROVIDER\s+(\S+)/) ?? [])[1] || "gemini").toLowerCase();
  const cloudProvider = (vars.match(/KHAZENDAR_PROVIDER\s+(\S+)/) ?? [])[1] || "gemini";
  const geminiKey = local.GEMINI_API_KEY || local.GOOGLE_API_KEY;
  if (!cachedGeminiModels && geminiKey) {
    fetchLiveGeminiModels(geminiKey).catch(() => {});
  }
  const geminiModels = cachedGeminiModels || ["gemini-3.8-flash", "gemini-4-argon", "gemini-3.7-flash", "gemini-3.5-flash", "gemini-3.1-pro-preview", "gemini-flash-latest", "gemini-pro-latest"];
  const codex = codexStatus(spawnSync, loadEnv());
  const cloudAccountId = cloudProvider === "codex" ? (vars.match(/KHAZENDAR_CODEX_ACCOUNT\s+(\S+)/) ?? [])[1] : "";
  const cloudBackupId = cloudProvider === "codex" ? (vars.match(/KHAZENDAR_CODEX_BACKUP\s+(\S+)/) ?? [])[1] : "";
  const localUsage = readQuotaState();
  const accounts = listAccounts(loadEnv()).map((a) => ({ ...a, cloudActive: a.id === cloudAccountId || a.id === cloudBackupId,
    quota: (a.target === "cloud" ? cloudUsage : localUsage).accounts[a.id], inUse: (a.target === "cloud" ? cloudUsage : localUsage).active === a.id }));

  const providers = {
    codex: {
      id: "codex", name: "ChatGPT subscription (Codex)", active: activeProvider === "codex",
      subscription: codex.subscription, available: codex.available, note: codex.message,
      keySet: false, cloudKeySet: false,
      model: local.KHAZENDAR_CODEX_MODEL || "gpt-6.1-sol", models: ["gpt-6.1-sol"],
    },
    gemini: {
      id: "gemini",
      name: "Google Gemini",
      active: activeProvider === "gemini",
      keySet: Boolean(geminiKey),
      cloudKeySet: /GEMINI_API_KEY|GOOGLE_API_KEY/.test(secrets),
      model: local.KHAZENDAR_GEMINI_MODEL || (activeProvider === "gemini" ? local.KHAZENDAR_MODEL : "") || "gemini-3.8-flash",
      models: geminiModels,
      thinkingBudget: local.KHAZENDAR_THINKING_BUDGET || "-1",
    },
    claude: {
      id: "claude",
      name: "Anthropic Claude",
      active: activeProvider === "claude",
      keySet: Boolean(local.ANTHROPIC_API_KEY),
      tokenSet: Boolean(local.CLAUDE_CODE_OAUTH_TOKEN),
      cloudKeySet: /ANTHROPIC_API_KEY/.test(secrets),
      cloudTokenSet: /CLAUDE_CODE_OAUTH_TOKEN/.test(secrets),
      model: local.KHAZENDAR_CLAUDE_MODEL || (activeProvider === "claude" ? local.KHAZENDAR_MODEL : "") || "claude-opus-5-6",
      // The current Claude models (the 3.5 models of 2024 offered here until 2026-10-31 are retired: chosen, the newsroom
      // would stop).
      models: ["claude-opus-5-6", "claude-sonnet-5-6", "claude-opus-5-5", "claude-haiku-5-5"],
    },
    openai: {
      id: "openai",
      name: "OpenAI API (separate billing)",
      active: activeProvider === "openai",
      keySet: Boolean(local.OPENAI_API_KEY),
      cloudKeySet: /OPENAI_API_KEY/.test(secrets),
      model: local.KHAZENDAR_OPENAI_MODEL || (activeProvider === "openai" ? local.KHAZENDAR_MODEL : "") || "gpt-6.1-sol",
      models: ["gpt-6.1-sol", "gpt-4o", "gpt-4o-mini", "o3-mini", "gpt-4.5-preview"],
    },
    qwen: {
      id: "qwen",
      name: "Alibaba Qwen",
      active: activeProvider === "qwen",
      keySet: Boolean(local.DASHSCOPE_API_KEY || local.QWEN_API_KEY),
      cloudKeySet: /DASHSCOPE_API_KEY|QWEN_API_KEY/.test(secrets),
      model: local.KHAZENDAR_QWEN_MODEL || (activeProvider === "qwen" ? local.KHAZENDAR_MODEL : "") || "qwen-plus",
      models: ["qwen-plus", "qwen-max", "qwen-turbo", "qwen2.5-72b-instruct"],
    },
    openrouter: {
      id: "openrouter",
      name: "OpenRouter",
      active: activeProvider === "openrouter",
      keySet: Boolean(local.OPENROUTER_API_KEY),
      cloudKeySet: /OPENROUTER_API_KEY/.test(secrets),
      model: local.KHAZENDAR_OPENROUTER_MODEL || (activeProvider === "openrouter" ? local.KHAZENDAR_MODEL : "") || "google/gemini-3.8-flash",
      models: ["google/gemini-3.8-flash", "anthropic/claude-3.5-sonnet", "deepseek/deepseek-chat", "qwen/qwen-2.5-72b-instruct"],
    },
  };

  const active = providers[activeProvider] || providers.gemini;
  const activeKeySet = active.subscription || active.keySet || (active.id === "claude" && active.tokenSet);
  // The chat runs Claude Code whenever it can, whatever writes the news (desk-chat.mjs), so its readiness is Claude
  // Code's: until 2026-11-10 this line read the newsroom's provider, and said «needs an active key» of a working chat.
  const chatMode = chatRoute(activeProvider, { cli: CLI, keys: local });
  const chatReady = chatMode === "claude" ? Boolean(CLI && (local.CLAUDE_CODE_OAUTH_TOKEN || local.ANTHROPIC_API_KEY)) : Boolean(activeKeySet);
  const site = await sitePending;
  const cloudActive = providers[cloudProvider] || providers.gemini;
  const activeCloudKeySet = cloudProvider === "codex" ? /KHAZENDAR_CODEX_AUTH_JSON/.test(secrets) && /KHAZENDAR_CODEX_STATE_KEY/.test(secrets) : cloudActive.cloudKeySet || (cloudActive.id === "claude" && cloudActive.cloudTokenSet);

  return {
    ghOk,
    openIssues,
    activeProvider,
    providers,
    // The picture desk's free libraries (photolibs.mjs): Settings had no box for them, so Unsplash, wired since 2026-09-24,
    // never ran (2026-11-06).
    photoLibraries: {
      pexels: { keySet: Boolean(local.PEXELS_API_KEY), cloudKeySet: /PEXELS_API_KEY/.test(secrets) },
      unsplash: { keySet: Boolean(local.UNSPLASH_ACCESS_KEY), cloudKeySet: /UNSPLASH_ACCESS_KEY/.test(secrets) },
    },
    chatgptAccounts: accounts,
    chatgptPool: { local: readAccountStore().pool || { enabled: false }, cloud: { enabled: Boolean(cloudBackupId && cloudBackupId !== "none"), primary: cloudAccountId, backup: cloudBackupId } },
    cloud: {
      // False when GitHub did not answer: everything below is then a default, not a reading, and the page says so
      // (it had said «Publishes on its own» and «The daily editor: switched off» of a cloud it could not see).
      known: ghOk,
      activeProvider: cloudProvider,
      newsroomModel: (vars.match(/KHAZENDAR_MODEL\s+(\S+)/) ?? [])[1] || cloudActive.model,
      editorOn: /KHAZENDAR_EDITOR\s+1/.test(vars),
      review: /KHAZENDAR_REVIEW\s+1/.test(vars),
      paused: /KHAZENDAR_PAUSED\s+1/.test(vars),
      hasKey: activeCloudKeySet,
      anthropic: /ANTHROPIC_API_KEY/.test(secrets),
      oauth: /CLAUDE_CODE_OAUTH_TOKEN/.test(secrets),
      gemini: /GEMINI_API_KEY|GOOGLE_API_KEY/.test(secrets),
    },
    local: {
      activeProvider,
      activeModel: active.model,
      hasKey: activeKeySet,
      gemini: Boolean(local.GEMINI_API_KEY || local.GOOGLE_API_KEY),
      anthropic: Boolean(local.ANTHROPIC_API_KEY),
      oauth: Boolean(local.CLAUDE_CODE_OAUTH_TOKEN),
      openai: Boolean(local.OPENAI_API_KEY),
      qwen: Boolean(local.DASHSCOPE_API_KEY || local.QWEN_API_KEY),
      openrouter: Boolean(local.OPENROUTER_API_KEY),
    },
    chatModel: local.KHAZENDAR_CHAT_MODEL || "default",
    thinkingBudget: local.KHAZENDAR_THINKING_BUDGET || "-1",
    claudeEffort: claudeEffort(local),
    editorReal,
    deploy,
    site,
    light: siteLight({ site, mirror: deploy }),
    chatReady,
    chatMode,
  };
}

// ------------------------------------------------- the chat ("Change the site")
// Claude Code 2.1.2xx ships a native bin/claude.exe and no cli.js (2026-09-24, updated for Opus 5.5); older
// installs keep the node route. Either way the process starts without a shell. `CLI` is [command, ...leading args].
const CLI_ROOTS = [
  path.join(process.env.APPDATA ?? "", "npm", "node_modules", "@anthropic-ai", "claude-code"),
  path.join(process.env.HOME ?? "", ".npm-global", "lib", "node_modules", "@anthropic-ai", "claude-code"),
  "/usr/local/lib/node_modules/@anthropic-ai/claude-code",
];
const CLI_BIN = CLI_ROOTS.map((root) => path.join(root, "bin", "claude.exe")).find((p) => existsSync(p));
const CLI_JS = CLI_BIN ? undefined : CLI_ROOTS.map((root) => path.join(root, "cli.js")).find((p) => existsSync(p));
const CLI = CLI_BIN ? [CLI_BIN] : CLI_JS ? [process.execPath, CLI_JS] : null;

function chatEnv() {
  const env = loadEnv();
  const oauth = env.CLAUDE_CODE_OAUTH_TOKEN;
  const apiKey = env.ANTHROPIC_API_KEY;
  for (const key of Object.keys(env)) {
    if (/^CLAUDECODE$|^CLAUDE_/.test(key) || key === "ANTHROPIC_BASE_URL" || key === "ANTHROPIC_AUTH_TOKEN") delete env[key];
    // The chat needs its own Claude credential and no other: the newsroom's keys stay out of its reach, so a file
    // that talks it into running something finds nothing to send anywhere.
    else if (/(?:_KEY|_TOKEN|_SECRET)$|^KHAZENDAR_CODEX_AUTH/.test(key)) delete env[key];
  }
  if (oauth) env.CLAUDE_CODE_OAUTH_TOKEN = oauth;
  // With a subscription token, never the API key too: Claude Code uses a key ahead of a token, and the chat would bill
  // the API (the newsroom drops the key the same way, llm.mjs claudeCliEnv()).
  else if (apiKey) env.ANTHROPIC_API_KEY = apiKey;
  // 2026-11-17 (the owner: "did you take care of similar risks so no one can take over my claude secret"): the chat
  // reads files made from strangers' pages (evidence/, articles), so Claude Code strips its own credential from every
  // command it runs. A probe that day found the shell already refused to print the token or read .env without approval;
  // this keeps the token out of a command's reach even if a command is ever allowed.
  env.CLAUDE_CODE_SUBPROCESS_ENV_SCRUB = "1";
  return env;
}
const CHAT_RULES = `You are the site assistant for خازندار, an automated Arabic economics newspaper owned by Ahmed.
You are being driven from the paper's control room, not a terminal. Ahmed is not a programmer.
This chat is for CHANGING THE SITE — its design, its pages, the newsroom's rules and sources. Running
the newsroom, reviewing and publishing stories are done from the Desk, not here; if he asks for
those, tell him in one line to use the Desk.

READ FIRST: CLAUDE.md, START_HERE.md, DESIGN.md and STYLE.md. They bind you like every other agent here.

HOW YOU ANSWER
- In the language he wrote in, Arabic or English. Short plain sentences. Lead with what changed and
  what it means for the paper. Never paste diffs, stack traces, commands or code unless asked.
- Unsure what he means? Ask one short question instead of guessing.

WHAT YOU MAY DO
- Read anything. Change files in src/, pipeline/lib/, pipeline/sources.json, DESIGN.md, STYLE.md.
- Run npm run check and npm run build, and say plainly whether they passed.

WHAT YOU MUST NEVER DO — HE PUBLISHES, NOT YOU
- NEVER run git commit, push, stash, reset, checkout, restore, rebase or clean. Leave every change
  UNCOMMITTED; the panel shows him what changed and he decides. This is his only control.
- Never hand-write or edit a news article. Never invent a figure, a quote or a source. Never generate
  a picture. Never print, copy or commit .env, a key or a token.

END EVERY TURN with one line: what changed, and whether the site still builds.`;
/** The chat without Claude Code (desk-chat.mjs chatRoute()): a text model that reads no file and changes none. */
const ANSWER_ONLY_RULES = `You are the site assistant for خازندار, an automated Arabic economics newspaper owned by Ahmed, answering in
the paper's control room. Ahmed is not a programmer.
In this chat you can neither read nor change the site's files: only Claude Code can, and it is not set up on this
laptop. Answer questions about the site and the newsroom in plain words. Never say or imply that you changed, checked,
built or published anything. When he asks for a change, say what the change would be and, in one line, that making it
needs Claude Code with a Claude token, added in Settings.
Answer in the language he wrote in, Arabic or English, in short plain sentences.`;
// Also out of the chat's reach: the keys file, and the workflows, which run in the cloud with every key the site has.
const BLOCKED_TOOLS = ["Bash(git commit:*)", "Bash(git push:*)", "Bash(git reset:*)", "Bash(git checkout:*)", "Bash(git restore:*)", "Bash(git clean:*)", "Bash(git stash:*)", "Bash(git rebase:*)", "Read(./.env)", "Read(./.env.*)", "Edit(./.github/workflows/**)"];
// `before`: the working tree as the last message found it (desk-git.mjs snapshot()); `touched`: what that message changed.
const chat = { running: null, sessionId: null, clients: new Set(), turns: [], before: null, touched: [], stopped: false };
function chatSend(event) {
  for (const res of chat.clients) res.write(`data: ${JSON.stringify(event)}\n\n`);
}
/**
 * A message the chat cannot take: said in the thread, and the box is given back («idle»). Until 2026-11-10 the page
 * unlocked its box only on a finished answer, so a refusal here, an answer that failed, or a Claude Code that stopped
 * without one (Stop, a crash) left the box and Send disabled until the page was reloaded.
 */
function chatRefuse(text) {
  chatSend({ t: "error", text });
  chatSend({ t: "idle" });
}
async function startChat(message) {
  if (chat.running) return false;
  const keys = envFileKeys();
  const activeProvider = (keys.KHAZENDAR_PROVIDER || "gemini").toLowerCase();

  // Claude Code whenever it can run, whatever writes the news: nothing else here can change a file (desk-chat.mjs).
  if (chatRoute(activeProvider, { cli: CLI, keys }) === "claude") {
    if (!CLI) {
      chatRefuse("Claude Code is not installed on this machine, and only Claude Code can change the site's files.");
      return true;
    }
    if (!keys.CLAUDE_CODE_OAUTH_TOKEN && !keys.ANTHROPIC_API_KEY) {
      chatRefuse("Claude is active but no key or token is saved. Open Settings and add one.");
      return true;
    }
    chat.before = await snapshot(root);
    chat.touched = [];
    chat.stopped = false;
    chat.turns.push({ role: "you", text: message });
    chatSend({ t: "you", text: message });
    const args = [...CLI.slice(1), "-p", "--output-format", "stream-json", "--verbose", "--permission-mode", "acceptEdits", "--append-system-prompt", CHAT_RULES];
    // The chat runs Claude Code, so its model is a Claude model; "Default (same as newsroom)" is the newsroom's own (until
    // 2026-10-31 it passed none, and the CLI's own default answered; the menu also offered Gemini and GPT models it cannot run).
    args.push("--model", /^claude-/.test(keys.KHAZENDAR_CHAT_MODEL ?? "") ? keys.KHAZENDAR_CHAT_MODEL : keys.KHAZENDAR_CLAUDE_MODEL || "claude-opus-5-6");
    // The conversation is resumed only once Claude Code has said it exists (every line it prints carries its session):
    // an id kept from a run that never started made every later message resume a conversation that was not there.
    if (chat.sessionId) args.push("--resume", chat.sessionId);
    else args.push("--session-id", randomUUID());
    args.push("--disallowed-tools", ...BLOCKED_TOOLS);
    let answered = false;
    let lastSaid = "";
    let ended = false;
    // Once, however the run ends: a program that cannot start raises «error» and may raise «close» after it.
    const finish = async (problem) => {
      if (ended) return;
      ended = true;
      chat.running = null;
      try {
        if (problem) chatSend({ t: "error", text: problem });
        chat.touched = await changedSince(root, chat.before);
        chatSend({ t: "changes", changes: await siteChanges() });
      } catch {
        /* the list of changes is read again when the page next loads */
      } finally {
        chatSend({ t: "idle" });
      }
    };
    let child;
    try {
      child = spawn(CLI[0], args, { cwd: root, env: chatEnv(), windowsHide: true, shell: false });
    } catch (error) {
      await finish(`Claude Code could not start: ${error.message}. Reinstall it, then restart the control room.`);
      return true;
    }
    chat.running = child;
    chatSend({ t: "busy" });
    // A program that has gone since the desk started (an update replaces it) raises «error» with nobody listening, and
    // Node then stops the whole control room, a running job with it (reproduced 2026-11-10).
    child.on("error", (error) => finish(`Claude Code could not start: ${error.message}. Reinstall it, then restart the control room.`));
    child.stdin.on("error", () => {});
    child.stdin.write(message);
    child.stdin.end();
    let buffer = "";
    child.stdout.on("data", (chunk) => {
      buffer += chunk;
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        let ev;
        try {
          ev = JSON.parse(line);
        } catch {
          continue;
        }
        if (typeof ev.session_id === "string" && ev.session_id) chat.sessionId = ev.session_id;
        if (ev.type === "assistant") {
          for (const part of ev.message?.content ?? []) {
            if (part.type === "text" && part.text.trim()) {
              lastSaid = part.text.trim();
              chat.turns.push({ role: "paper", text: part.text });
              chatSend({ t: "paper", text: part.text });
            }
            if (part.type === "tool_use") {
              const what = part.input?.file_path ?? part.input?.command ?? part.input?.pattern ?? "";
              chatSend({ t: "step", text: `${part.name} ${String(what).replace(root, "").replace(/^[\\/]/, "")}`.trim() });
            }
          }
        }
        if (ev.type === "result") {
          answered = true;
          // A run that ends in an error says why in its result (the plan's limit, a refused login), often with no answer
          // before it: the thread showed «finished in 0s» and nothing else.
          const why = ev.is_error ? String(ev.result ?? "").trim() : "";
          if (ev.is_error && (!why || why !== lastSaid)) chatSend({ t: "error", text: (why || "Claude Code stopped with an error.").slice(0, 600) });
          chatSend({ t: "done", ok: !ev.is_error, seconds: Math.round((ev.duration_ms ?? 0) / 1000) });
        }
      }
    });
    let complaint = "";
    child.stderr.on("data", (d) => {
      const text = String(d).trim();
      if (!text) return;
      complaint = text.slice(-300);
      chatSend({ t: "step", text: text.slice(0, 300) });
    });
    child.on("close", () => finish(answered ? "" : chat.stopped ? "Stopped." : `Claude Code stopped before it answered${complaint ? `: ${complaint}` : "."}`));
    return true;
  }

  // No Claude Code here: the newsroom's provider (Gemini, ChatGPT, OpenAI, Qwen or OpenRouter) answers, and changes nothing.
  const hasKey = activeProvider === "gemini" ? Boolean(keys.GEMINI_API_KEY || keys.GOOGLE_API_KEY)
    : activeProvider === "codex" ? codexStatus(spawnSync, loadEnv()).subscription
    : activeProvider === "openai" ? Boolean(keys.OPENAI_API_KEY)
    : activeProvider === "qwen" ? Boolean(keys.DASHSCOPE_API_KEY || keys.QWEN_API_KEY)
    : activeProvider === "openrouter" ? Boolean(keys.OPENROUTER_API_KEY)
    : false;

  if (!hasKey) {
    chatRefuse(`Active provider "${activeProvider}" has no API key saved yet. Open Settings and add the key to start.`);
    return true;
  }

  // Busy from here on, with no program to stop: a second message sent while this one was being answered used to start
  // a second answer beside it, since nothing marked the chat as running.
  chat.running = { answering: true };
  chat.before = await snapshot(root);
  chat.touched = [];
  chat.turns.push({ role: "you", text: message });
  chatSend({ t: "you", text: message });
  chatSend({ t: "busy" });
  chatSend({ t: "step", text: `Answering with ${activeProvider.toUpperCase()}, which cannot change the site's files: that needs Claude Code with a Claude token (Settings).` });

  (async () => {
    try {
      const { chat: llmChat } = await import("../pipeline/lib/llm.mjs");
      const history = chat.turns.slice(-6).map((t) => `${t.role === "you" ? "User" : "Assistant"}: ${t.text}`).join("\n\n");
      const res = await llmChat({
        role: "assistant",
        system: ANSWER_ONLY_RULES,
        user: `${history}\n\nUser request: ${message}`,
        json: false,
        timeoutMs: 120000,
      });
      chat.turns.push({ role: "paper", text: res.text });
      chatSend({ t: "paper", text: res.text });
      chatSend({ t: "done", text: "done", seconds: Math.round(res.ms / 1000) });
    } catch (err) {
      chatSend({ t: "error", text: `${activeProvider} error: ${err.message}` });
    } finally {
      chat.running = null;
      try {
        chat.touched = await changedSince(root, chat.before);
        chatSend({ t: "changes", changes: await siteChanges() });
      } catch {
        /* the list of changes is read again when the page next loads */
      }
      chatSend({ t: "idle" });
    }
  })();

  return true;
}
function describe(file) {
  if (file.startsWith("src/styles/")) return "how the site looks";
  if (file.startsWith("src/components/") || file.startsWith("src/layouts/")) return "a part of the page";
  if (file.startsWith("src/pages/")) return "a page";
  if (file === "src/data/site.json") return "the site's settings";
  if (file.startsWith("src/data/")) return "site data";
  if (file.startsWith("pipeline/lib/")) return "a newsroom rule";
  if (file === "pipeline/sources.json") return "the list of sources";
  if (file.startsWith("pipeline/")) return "the newsroom";
  if (file.startsWith(".github/")) return "an automatic job";
  if (file.startsWith("scripts/")) return "this control room";
  if (/\.md$/.test(file)) return "a notes page";
  return "a project file";
}
async function siteChanges() {
  const map = await porcelain();
  const files = [...map.entries()]
    .filter(([f]) => !NEWSROOM_FILES.test(f))
    .map(([file, code]) => ({ file, what: describe(file), how: code.includes("?") ? "new" : code.includes("D") ? "removed" : "changed" }));
  return { files, count: files.length };
}

// ------------------------------------------------------------------------ page
const icon = d => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
const ICON = {
  calendar: icon("M3 5h18v16H3zM3 10h18M8 3v4m8-4v4M8 14h2m4 0h2m-8 3h2"),
  edit: icon("M14 5H4v15h15V10M9 15l4-1L22 5l-3-3-9 9zM16 5l3 3"),
  tools: icon("M14 4a5 5 0 0 0-1.6 5.7L3 19a1.6 1.6 0 0 0 2 2l9.4-9.4A5 5 0 0 0 21 5l-3.5 3.5-2-2L19 3a5 5 0 0 0-5 1Z"),
  shield: icon("M12 2l8 3v6q0 7-8 11-8-4-8-11V5zM8 11l3 3 5-5"),
  plus: icon("M5 12h14M12 5v14"),
  arrow: icon("M4 12h16M14 6l6 6-6 6"),
  refresh: icon("M20 10a8 8 0 1 0-1 7M20 4v6h-6"),
  close: icon("M6 6l12 12M18 6L6 18"),
  menu: icon("M3 6h18M3 12h18M3 18h18"),
  mail: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="4.5" width="15" height="11" rx="1.5"/><path d="M3 5.5l7 5.5 7-5.5"/></svg>',
  desk: icon("M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"),
  stories: icon("M6 3h15v16a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7h3v12M10 8h7M10 12h7M10 16h4"),
  settings: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 6h9M15 6h2M3 14h2M8 14h9"/><circle cx="13" cy="6" r="2"/><circle cx="6" cy="14" r="2"/></svg>',
  change: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4.5h14v9H8l-4 3v-3H3z"/></svg>',
  out: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4H4v12h12v-4M11 4h5v5M16 4l-7 7"/></svg>',
  dots: '<svg viewBox="0 0 20 20" fill="currentColor"><circle cx="5" cy="10" r="1.6"/><circle cx="10" cy="10" r="1.6"/><circle cx="15" cy="10" r="1.6"/></svg>',
  spin: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 3a7 7 0 1 1-6.3 4"/></svg>',
};

/** What a pace means, in the words both the setting and the reminder use. */
const paceLine = (name) => `about ${PACES[name].about} news stories a day, a round every ${PACES[name].gapDay} hours by day`;

/**
 * The reminder the owner asked for (2026-11-22: "add this as visible alert in the news room so i do not forget"): the
 * launch pace is his to switch on when the site opens, and until he does, the Desk says so. Gone once it is on.
 */
function launchNote(current) {
  if (paceName(current) === "launch") return "";
  const open = current.private === false;
  return `<details class="notice" id="launch-note">
    <summary>${open ? "Site public · standard pace" : "Launch reminder · news pace"}</summary>
    <p>Standard targets ${paceLine("standard")}. Launch targets ${paceLine("launch")} and costs about 40% more.</p>
    <a href="#set" onclick="showSub('publish')">Review publishing settings →</a>
  </details>`;
}

// The operator's interface stays outside the public site. Only the rendered page
// gets a session token. Substitution is a single pass so user text stays text.
const asset = name => readFileSync(new URL("./newsroom/" + name, import.meta.url), "utf8");
const shell = asset("index.html");
const resources = { style: asset("desk.css"), activity: asset("activity.js"), app: asset("app.js") };
function page() {
  const current = JSON.parse(readFileSync(SITE_FILE, "utf8"));
  const values = {
    ...resources, ...ICON,
    boot: `var TOKEN=${JSON.stringify(DESK_TOKEN)};
var LIVE_URL=${JSON.stringify(LIVE)};
var SECTION=${JSON.stringify(SECTION_NAME)};
var DOTS=${JSON.stringify(ICON.dots)};`.replaceAll("<", "\\u003c"),
    live: esc(LIVE),
    repo: esc(REPO_URL),
    launch: launchNote(current),
    effort: CODEX_REASONING_EFFORT,
    contact: esc(current.contactEmail),
    publisher: esc(current.publisher),
    adsense: esc(current.adsenseClient),
    verify: esc(current.googleSiteVerification),
    unlisted: current.private ? " selected" : "",
    listed: current.private ? "" : " selected",
    standard: paceName(current) === "standard" ? " selected" : "",
    standardText: paceLine("standard"),
    fast: paceName(current) === "launch" ? " selected" : "",
    fastText: paceLine("launch"),
  };
  return shell.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (!Object.hasOwn(values, key)) throw new Error("Missing desk resource " + key);
    return values[key];
  });
}

// ----------------------------------------------------------------------- door
// The desk listens on 127.0.0.1 only, but every web page open in the owner's browser can send requests to that
// address too, and a page on a domain that re-points itself at 127.0.0.1 (DNS rebinding) can even read the answers.
// Found 2026-10-23: any site visited while the desk was open could publish, unpublish, replace the keys, put its own
// AdSense account on the paper or, through /writers, run a program on the laptop. So the desk obeys only the page it
// served: a token drawn fresh at every launch goes with every request, the address asked for must be the desk's own,
// a request a browser marks as sent by another site is refused, and the desk's page cannot be framed.
const DESK_TOKEN = randomBytes(32).toString("hex");
/** gemini-3.8-flash, claude-opus-5-6, google/gemini-3.8-flash:free: what a model name may contain, and nothing else. */
const MODEL_NAME = /^[A-Za-z0-9][A-Za-z0-9._:/@-]{0,127}$/;
const BRAND = new Set(["/logo-dark.svg", "/favicon.svg"]);
const SECURITY_HEADERS = {
  "content-security-policy": "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'none'",
  "x-frame-options": "DENY",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "cross-origin-opener-policy": "same-origin",
  "cross-origin-resource-policy": "same-origin",
  "cache-control": "no-store",
};
/** Why a request is refused, or null when it is the desk's own page asking. */
function doorCheck(req, url) {
  const port = server.address().port;
  const own = [`127.0.0.1:${port}`, `localhost:${port}`];
  if (!own.includes(req.headers.host ?? "")) return [403, "This is the Khazendar control room. Open it at its own address."];
  const origin = req.headers.origin;
  if (origin && !own.some((h) => origin === `http://${h}`)) return [403, "Refused: the request came from another website."];
  // The page itself, its fonts and a draft's handout photograph (an <img> sends no token; the files are the site's own
  // public ones) open from anywhere (the launcher, a bookmark); everything else is asked by the page.
  if (req.method === "GET" && (url.pathname === "/" || BRAND.has(url.pathname) || url.pathname.startsWith("/fonts/") || url.pathname.startsWith("/photos/handouts/"))) return null;
  const site = req.headers["sec-fetch-site"];
  if (site && site !== "same-origin") return [403, "Refused: the request came from another website."];
  // An EventSource cannot send a header, so the chat's stream alone takes the token in its address.
  const given = Buffer.from(String(req.headers["x-khazendar-token"] ?? (url.pathname === "/chat/events" ? url.searchParams.get("t") ?? "" : "")));
  const token = Buffer.from(DESK_TOKEN);
  if (given.length !== token.length || !timingSafeEqual(given, token)) return [401, "The control room was restarted. Reload this page."];
  if (req.method !== "GET" && !/^application\/json\b/i.test(req.headers["content-type"] ?? "")) return [415, "Refused: not a request from the control room's page."];
  return null;
}

// ---------------------------------------------------------------------- routes
function body(req) {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (d) => (data += d));
    req.on("end", () => {
      try {
        resolve(JSON.parse(data || "{}"));
      } catch {
        resolve({});
      }
    });
  });
}
// --autostash: the chat leaves edits uncommitted on purpose and a plain rebase refuses to run over them.
// No -X theirs since 2026-11-01: it kept this copy's lines over a cloud fix to the same lines (scripts/sync.mjs).
// scripts/sync.mjs: the pull, without the conflict markers a bare `git pull --autostash` left in the run summary.
const SYNC = ["node", ["scripts/sync.mjs", "pages", "main"]];
const PUSH = [SYNC, ["git", ["push", "pages", "HEAD:main"]]];
/**
 * What a story carries besides its file, which the cloud commits with it (newsroom.yml): its evidence and a handout
 * photograph kept on the site. Published from the desk without them, a handout ran as a broken image and the evidence
 * never reached the repository (2026-10-31).
 */
async function filesOf(articleFiles) {
  const extra = [];
  for (const file of articleFiles) {
    const parsed = parseArticle(file, await readFile(path.join(ARTICLES, file), "utf8").catch(() => ""));
    const slug = parsed?.data?.slug;
    if (slug && existsSync(path.join(root, "evidence", `${slug}.json.gz`))) extra.push(`evidence/${slug}.json.gz`);
    for (const file of siteFilesOf(parsed?.data)) if (existsSync(path.join(root, "public", file))) extra.push(`public${file}`);
  }
  return extra;
}
/**
 * The runs' own reports, never the run summary (latest.json), which every run rewrites and the sync takes from the
 * cloud: committed here, it clashed with the cloud's whenever both had run since the last sync, a clash `-X theirs`
 * had settled silently (2026-11-01).
 */
const RUN_REPORTS = ["pipeline/runs", ":(exclude)pipeline/runs/latest.json"];
// The paths alone are committed (desk-git.mjs commitSteps()): whatever else is staged stays out of the commit.
function commitAndPush(name, paths, message) {
  return runJob(name, "publish", [...commitSteps(paths, message, GIT_ID), ...PUSH]);
}

/** One action over the desk's files at a time (deskLock(), scripts/desk-lib.mjs). */
const deskBusy = deskLock();
const desktop = process.argv.includes("--desktop");
let writes = 0;
const server = http.createServer(async (req, res) => {
  // A malformed address («GET //[») threw here, before the door and outside every handler, and the control room exited:
  // any page open in the browser could stop it (a review of 2026-11-01). It is refused like any bad request.
  let url;
  try {
    url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  } catch {
    res.writeHead(400, { "content-type": "text/plain; charset=utf-8" });
    return res.end("Bad request.");
  }
  const text = (code, s) => {
    res.writeHead(code, { "content-type": "text/plain; charset=utf-8" });
    res.end(s);
  };
  const json = (o) => {
    res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(o));
  };
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value);
  let holding = false;
  try {
    const refused = doorCheck(req, url);
    if (refused) return text(...refused);
    if (req.method === "POST" && DESK_ACTIONS.has(url.pathname)) {
      holding = deskBusy.take(DESK_ACTIONS.get(url.pathname));
      if (!holding) return text(409, `Still busy with ${deskBusy.holder}. Try again in a moment.`);
    }
    if (desktop && req.method === "POST") {
      writes++;
      res.once("close", () => { writes--; });
    }
    if (url.pathname === "/" && req.method === "GET") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return res.end(page());
    }
    if (BRAND.has(url.pathname)) {
      const bytes = await readFile(new URL("../public" + url.pathname, import.meta.url));
      res.writeHead(200, { "content-type": "image/svg+xml" });
      return res.end(bytes);
    }
    if (url.pathname.startsWith("/fonts/")) {
      const file = path.join(FONTS, path.basename(url.pathname));
      if (!file.endsWith(".woff2") || !existsSync(file)) return text(404, "not found");
      // Read first, answer after: a file that went between the two left the answer begun, and the 500 below then threw.
      const bytes = await readFile(file);
      res.writeHead(200, { "content-type": "font/woff2", "cache-control": "public, max-age=604800" });
      return res.end(bytes);
    }
    // A handout photograph is kept on the site (public/photos/handouts), so a draft names it by the site's own path:
    // asked of the desk, that path answered 401 and the draft's card and preview showed a broken picture (2026-11-10).
    if (url.pathname.startsWith("/photos/handouts/") && req.method === "GET") {
      const file = path.join(root, "public", "photos", "handouts", path.basename(url.pathname));
      const type = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" }[path.extname(file).toLowerCase()];
      if (!type || !existsSync(file)) return text(404, "not found");
      const bytes = await readFile(file);
      res.writeHead(200, { "content-type": type });
      return res.end(bytes);
    }
    if (url.pathname === "/api/state") {
      const arts = await allArticles();
      const live = placeOnFront(arts.filter((a) => !a.isDraft), frontNow());
      return json({
        job: { running: Boolean(job.running), name: job.name, kind: job.kind, startedAt: job.startedAt, exitCode: job.exitCode, finishedAt: job.finishedAt, link: job.running ? job.link : null, progress: job.running ? progressLines(job.log) : [], counts: job.running ? jobProgress(job.log) : null, log: job.log.slice(-400) },
        drafts: arts.filter((a) => a.isDraft),
        live,
        unsent: await unsent(),
        coverage: coverage(live),
        // Which models actually wrote the last 24 hours' stories — read from the articles themselves,
        // so it is true whatever the settings say.
        modelsUsed: (() => {
          const cut = Date.now() - 24 * 36e5;
          const count = {};
          for (const a of live) {
            if (Date.parse(a.publishedAt) < cut) continue;
            const w = String(a.models?.writer ?? "").split("→").pop().trim();
            if (w) count[w] = (count[w] ?? 0) + 1;
          }
          return Object.entries(count).sort((x, y) => y[1] - x[1]).map(([id, n]) => ({ id, n }));
        })(),
        schedule: SCHEDULE,
        lastRun: await latestRun(),
        quality: await stateFile("quality.json"),
        health: await stateFile("health.json"),
        lessons: await stateFile("lessons.json"),
        startupNote,
        launch: launchNote(JSON.parse(readFileSync(SITE_FILE, "utf8"))),
      });
    }
    if (url.pathname === "/draft") {
      const file = path.basename(url.searchParams.get("file") ?? "");
      const full = path.join(ARTICLES, file);
      if (!file.endsWith(".md") || !existsSync(full)) return text(404, "not found");
      const parsed = parseArticle(file, await readFile(full, "utf8"));
      return json({ data: parsed.data, bodyHtml: bodyHtml(parsed.body) });
    }
    if (url.pathname === "/run" && req.method === "POST") {
      const kind = url.searchParams.get("kind");
      const limit = Math.max(1, Math.min(Math.floor(Number(url.searchParams.get("limit"))) || 4, 4));
      // Every run starts from the cloud's latest stories and state (SYNC): from a stale copy the desk drafted events the
      // cloud had already published, and Publish pushed the repeats (2026-10-31).
      const plans = {
        dry: ["test one story", [SYNC, ["node", ["pipeline/run.mjs", "--dry-run", "--limit=1"]]]],
        news: ["news stories", [SYNC, ["node", ["pipeline/run.mjs", "--draft", `--limit=${limit}`]]]],
        explainer: ["an explainer", [SYNC, ["node", ["pipeline/run.mjs", "--draft", "--mode=explainer"]]]],
        idea: ["an economist's idea (الفكر الاقتصادي)", [SYNC, ["node", ["pipeline/run.mjs", "--draft", "--mode=idea"]]]],
        analysis: ["an analysis", [SYNC, ["node", ["pipeline/run.mjs", "--draft", "--mode=analysis"]]]],
        paper: ["a research paper", [SYNC, ["node", ["pipeline/run.mjs", "--draft", "--mode=paper"]]]],
        weekly: ["the week's review", [SYNC, ["node", ["pipeline/run.mjs", "--draft", "--mode=weekly"]]]],
        feature: ["an in-depth piece (في العمق)", [SYNC, ["node", ["pipeline/run.mjs", "--draft", "--mode=feature"]]]],
        build: ["build & local preview", [["npm", ["run", "build"]], ["npx", ["astro", "preview", "--port", "4325", "--host", "127.0.0.1"]]], { env: { KHAZENDAR_SHOW_DRAFTS: "1" } }],
        pull: ["sync from GitHub", [SYNC]],
      };
      const plan = plans[kind];
      if (!plan) return text(400, "unknown action");
      const sections = (url.searchParams.get("sections") ?? "").replace(/[^a-z,]/g, "");
      if (sections && (kind === "news" || kind === "analysis")) {
        plan[1] = withSections(plan[1], sections);
        plan[0] += ` (${sections})`;
      }
      if (!runJob(plan[0], kind, plan[1], plan[2])) return text(409, `Still busy with "${job.name}". Wait for it to finish, or press Stop.`);
      return text(200, "started");
    }
    if (url.pathname === "/stop" && req.method === "POST") {
      job.stopped = true;
      chat.stopped = true;
      killTree(job.running);
      killTree(chat.running);
      return text(200, "stopping");
    }
    // What a publish left here when its sync or push could not finish (unsent()): sent again, by the owner's button.
    if (url.pathname === "/push" && req.method === "POST") {
      if (job.running) return text(409, `Still busy with "${job.name}". Wait for it to finish first.`);
      if (!(await unsent())) return text(200, "Nothing waits: the cloud holds everything this laptop has.");
      // Stories and their state go as they are, as when they were published. Anything else among the waiting commits
      // (the site's code, the newsroom's rules) passes the site's gate first, as the chat's changes do.
      const waiting = (await exec("git", ["log", "--name-only", "--format=", `${REMOTE_MAIN}..HEAD`])).split(/\r?\n/).filter(Boolean);
      const code = waiting.some((f) => !NEWSROOM_FILES.test(f) && f !== "src/data/site.json");
      runJob("send this laptop's saved changes to the site", "publish", [...(code ? [["node", ["scripts/gate.mjs"]]] : []), ...PUSH]);
      return text(200, code ? "Checking the site, then sending — about ten minutes." : "Sending — live in about a minute.");
    }
    if (url.pathname === "/publish" && req.method === "POST") {
      const file = path.basename(url.searchParams.get("file") ?? "");
      if (!file.endsWith(".md") || !existsSync(path.join(ARTICLES, file))) return text(404, "not found");
      if (job.running) return text(409, `Still busy with "${job.name}". Wait for it to finish first.`);
      await markPublished(file);
      commitAndPush("publish 1 story", [`content/articles/${file}`, ...(await filesOf([file])), "pipeline/state", ...RUN_REPORTS], `newsroom: publish ${file.replace(/\.md$/, "")}`);
      return text(200, "Publishing — it is live in about a minute.");
    }
    if (url.pathname === "/publish-all" && req.method === "POST") {
      if (job.running) return text(409, `Still busy with "${job.name}". Wait for it to finish first.`);
      const drafts = (await allArticles()).filter((a) => a.isDraft);
      if (!drafts.length) return text(200, "Nothing to publish.");
      for (const d of drafts) await markPublished(d.file);
      commitAndPush(`publish ${drafts.length} stories`, [...drafts.map((d) => `content/articles/${d.file}`), ...(await filesOf(drafts.map((d) => d.file))), "pipeline/state", ...RUN_REPORTS], `newsroom: publish ${drafts.length} item(s) from the desk`);
      return text(200, "Publishing — they are live in about a minute.");
    }
    if (url.pathname === "/discard" && req.method === "POST") {
      const file = path.basename(url.searchParams.get("file") ?? "");
      const full = path.join(ARTICLES, file);
      if (!file.endsWith(".md") || !existsSync(full)) return text(404, "not found");
      const status = await porcelain();
      const tracked = !(status.get(`content/articles/${file}`) ?? "").includes("?");
      // A cloud draft's removal is a commit, and a commit waits its turn like every other: discarded during a job, the
      // file went from this copy only, uncommitted, and the cloud kept the draft.
      if (tracked && job.running) return text(409, `Still busy with "${job.name}". Discard this one when it finishes.`);
      // What the draft brought with it and nothing else holds: its evidence and a handout photograph, never committed.
      const extras = (await filesOf([file])).filter((f) => (status.get(f) ?? "").includes("?"));
      await unlink(full);
      for (const f of extras) await rm(path.join(root, f), { force: true });
      const marked = await markDiscarded(url.searchParams.get("slug") ?? "");
      // The mark that keeps it from coming back goes to the cloud too, a local draft's as a cloud draft's: kept on the
      // laptop alone, the cloud could write the same story on its next run (2026-10-31).
      if (!job.running && (tracked || marked)) commitAndPush(tracked ? "discard a cloud draft" : "record a discarded draft", tracked ? ["-A", `content/articles/${file}`, "pipeline/state"] : ["pipeline/state"], `newsroom: discard ${file.replace(/\.md$/, "")}`);
      return text(200, "discarded");
    }
    if (url.pathname === "/feature" && req.method === "POST") {
      const file = path.basename(url.searchParams.get("file") ?? "");
      const on = url.searchParams.get("on") === "1";
      if (!file.endsWith(".md") || !existsSync(path.join(ARTICLES, file))) return text(404, "not found");
      if (job.running) return text(409, `Still busy with "${job.name}". Wait for it to finish first.`);
      const touched = await setFeatured(file, on);
      if (!touched.length) return text(200, on ? "It already leads." : "It was not featured.");
      commitAndPush(on ? "feature a story" : "unfeature a story", touched, `front page: ${on ? "feature" : "unfeature"} ${file.replace(/\.md$/, "")}`);
      return text(200, on ? "Done — it leads the front page for the next 48 hours, live in about a minute." : "Done — the front page goes back to the formula, live in about a minute.");
    }
    if (url.pathname === "/move" && req.method === "POST") {
      const file = path.basename(url.searchParams.get("file") ?? "");
      const section = url.searchParams.get("section") ?? "";
      const full = path.join(ARTICLES, file);
      if (!file.endsWith(".md") || !existsSync(full)) return text(404, "not found");
      if (!NEWS_SECTIONS.includes(section)) return text(400, "unknown section");
      if (job.running) return text(409, `Still busy with "${job.name}". Wait for it to finish first.`);
      const raw = await readFile(full, "utf8");
      const next = raw.replace(/^section:\s*\S+/m, `section: ${section}`);
      if (next === raw) return text(200, "It is already there.");
      await writeFile(full, next, "utf8");
      commitAndPush("move a story", [`content/articles/${file}`], `section: move ${file.replace(/\.md$/, "")} to ${section}`);
      return text(200, `Moved to ${SECTION_NAME[section]} — live in about a minute.`);
    }
    if (url.pathname === "/unpublish" && req.method === "POST") {
      const file = path.basename(url.searchParams.get("file") ?? "");
      const full = path.join(ARTICLES, file);
      if (!file.endsWith(".md") || !existsSync(full)) return text(404, "not found");
      if (job.running) return text(409, `Still busy with "${job.name}". Wait for it to finish first.`);
      await unlink(full);
      // Only this story's removal: «-A content/articles» had also pushed every local draft and any article another session
      // was editing (2026-10-31).
      commitAndPush("unpublish", ["-A", `content/articles/${file}`], `unpublish: ${file.replace(/\.md$/, "")}`);
      return text(200, "Removed. The site updates in about a minute.");
    }
    if (url.pathname === "/health") return json(await health());
    if (url.pathname === "/accounts") return json({ accounts: listAccounts(loadEnv()), login: loginState() });
    if (url.pathname === "/accounts/login" && req.method === "POST") {
      try { return json(beginAccountLogin(await body(req))); } catch (error) { return json({ error: error.message }); }
    }
    if (url.pathname === "/accounts/reminder" && req.method === "POST") {
      const { id, date = "" } = await body(req);
      setAccountReminder(id, date);
      return text(200, "Reminder saved. It is your expected date, not a verified billing expiry.");
    }
    if (url.pathname === "/accounts/pool" && req.method === "POST") {
      if (job.running || chat.running) return text(409, "Finish the current job before changing its account pair.");
      const pool = setAccountPool(await body(req));
      const primary = accountById(pool.primary);
      await setEnvKey("KHAZENDAR_CODEX_HOME", primary.id === "desktop" ? "" : primary.home);
      await setEnvKey("KHAZENDAR_CODEX_MODEL", "gpt-6.1-sol");
      await setEnvKey("KHAZENDAR_PROVIDER", "codex");
      return text(200, pool.enabled ? "Primary and backup saved. Quota fallback is active for this laptop; both accounts stay signed in." : "Quota fallback disabled. This laptop uses the selected primary account.");
    }
    if (url.pathname === "/accounts/usage" && req.method === "POST") {
      try {
        const { id } = await body(req); const account = accountById(id);
        if (account.target !== "local") throw new Error("Read the latest cloud report instead; GitHub owns that session's refreshes.");
        return json({ quota: await refreshAccountUsage(account) });
      } catch (error) { return json({ error: error.message }); }
    }
    if (url.pathname === "/accounts/cloud-usage" && req.method === "POST") {
      await refreshCloudUsage();
      return text(200, "Cloud allowance report loaded. Check each account's usage and last-check time below.");
    }
    if (url.pathname === "/accounts/use" && req.method === "POST") {
      if (job.running || chat.running) return text(409, "Finish the current job before switching its account.");
      const { id } = await body(req); const account = accountById(id);
      if (account.target !== "local") return text(400, "Use the scheduled-publishing button for this separate cloud session.");
      if (!codexStatus(spawnSync, { ...loadEnv(), KHAZENDAR_CODEX_HOME: account.home }).subscription) return text(400, "That account needs a ChatGPT sign-in first.");
      setAccountPool({ primary: id, enabled: false });
      await setEnvKey("KHAZENDAR_CODEX_HOME", id === "desktop" ? "" : account.home);
      await setEnvKey("KHAZENDAR_CODEX_MODEL", "gpt-6.1-sol");
      await setEnvKey("KHAZENDAR_PROVIDER", "codex");
      return text(200, "This laptop now uses the selected ChatGPT account with gpt-6.1-sol. Cloud runs are unchanged.");
    }
    if (url.pathname === "/accounts/cloud" && req.method === "POST") {
      const { id, backup = "" } = await body(req);
      return text(200, await activateCloudAccount(id, backup));
    }
    if (url.pathname === "/providers/codex/test" && req.method === "POST") {
      try {
        const { testCodexConnection } = await import("../pipeline/lib/llm.mjs");
        return json(await testCodexConnection());
      } catch (error) { return json({ ok: false, error: error.message }); }
    }
    if (url.pathname === "/providers/openai/test" && req.method === "POST") {
      const { model = "gpt-6.1-sol" } = await body(req);
      if (typeof model !== "string" || !/^(?:gpt-|o[134](?:-|$))[a-zA-Z0-9._-]*$/.test(model)) return json({ ok: false, error: "Choose an OpenAI model first." });
      const apiKey = loadEnv().OPENAI_API_KEY;
      if (!apiKey) return json({ ok: false, error: "Save an OpenAI API key in Settings first. Create one at platform.openai.com/api-keys and enable API billing." });
      try {
        const { testOpenAIConnection } = await import("../pipeline/lib/llm.mjs");
        return json(await testOpenAIConnection({ apiKey, model }));
      } catch (error) {
        return json({ ok: false, error: String(error.message).split(apiKey).join("[redacted]") });
      }
    }
    if (url.pathname === "/models/refresh") {
      const prov = url.searchParams.get("provider") || "gemini";
      if (prov === "gemini") {
        const local = envFileKeys();
        const gemKey = local.GEMINI_API_KEY || local.GOOGLE_API_KEY;
        if (!gemKey) return json({ error: "No Gemini API key in .env" });
        cachedGeminiModels = null;
        const live = await fetchLiveGeminiModels(gemKey);
        return json({ provider: "gemini", models: live || [] });
      }
      return json({ provider: prov, models: [] });
    }
    if (url.pathname === "/writers" && req.method === "POST") {
      const { provider, model, newsroomModel, chatModel, thinkingBudget, claudeEffort: effort, localOnly } = await body(req);
      const prov = ["codex", "gemini", "claude", "openai", "qwen", "openrouter"].includes(provider) ? provider : "gemini";
      const picked = model || newsroomModel;
      const actualModel = typeof picked === "string" ? picked.trim() : "";
      const cm = typeof chatModel === "string" ? chatModel.trim() : "";
      if ([actualModel, cm].some((m) => m && !MODEL_NAME.test(m))) return text(400, "That model name has characters no model name has.");
      if (thinkingBudget !== undefined && !(typeof thinkingBudget === "string" && /^-?\d{1,6}$/.test(thinkingBudget))) return text(400, "The thinking budget must be a whole number.");
      if (effort !== undefined && effort !== "" && !CLAUDE_EFFORTS.includes(effort)) return text(400, `Claude's effort is one of ${CLAUDE_EFFORTS.join(", ")}.`);

      await setEnvKey("KHAZENDAR_PROVIDER", prov);
      if (actualModel) {
        await setEnvKey("KHAZENDAR_MODEL", actualModel);
        if (prov === "gemini") await setEnvKey("KHAZENDAR_GEMINI_MODEL", actualModel);
        if (prov === "claude") await setEnvKey("KHAZENDAR_CLAUDE_MODEL", actualModel);
        if (prov === "openai") await setEnvKey("KHAZENDAR_OPENAI_MODEL", actualModel);
        if (prov === "codex") await setEnvKey("KHAZENDAR_CODEX_MODEL", actualModel);
        if (prov === "qwen") await setEnvKey("KHAZENDAR_QWEN_MODEL", actualModel);
        if (prov === "openrouter") await setEnvKey("KHAZENDAR_OPENROUTER_MODEL", actualModel);
      }
      await setEnvKey("KHAZENDAR_CHAT_MODEL", cm);
      if (typeof thinkingBudget === "string") {
        await setEnvKey("KHAZENDAR_THINKING_BUDGET", thinkingBudget);
      }
      if (CLAUDE_EFFORTS.includes(effort)) await setEnvKey("KHAZENDAR_CLAUDE_EFFORT", effort);

      if (localOnly === true || prov === "codex") return text(200, `Saved on this laptop for testing: ${prov.toUpperCase()} (${actualModel || "default"}). Scheduled cloud runs are unchanged.`);
      // Every variable the cloud reads, in the order they were always set, each judged by its exit code (only the
      // provider's own answer was read before, by its words). The first GitHub refuses ends the list, and the answer
      // says whether the cloud was left as it was or holds part of the change.
      const cloudVars = [
        ...(typeof thinkingBudget === "string" ? [["KHAZENDAR_THINKING_BUDGET", thinkingBudget]] : []),
        ...(CLAUDE_EFFORTS.includes(effort) ? [["KHAZENDAR_CLAUDE_EFFORT", effort]] : []),
        ["KHAZENDAR_PROVIDER", prov],
        // The cloud reads Claude's model from its own variable first (newsroom.yml, llm.mjs): set alone, KHAZENDAR_MODEL
        // changed nothing there while Settings showed it as the cloud's (2026-10-31).
        ...(actualModel ? [["KHAZENDAR_MODEL", actualModel], ...(prov === "claude" ? [["KHAZENDAR_CLAUDE_MODEL", actualModel]] : [])] : []),
      ];
      for (const [i, [name, value]] of cloudVars.entries()) {
        const bad = await setCloudVariable(name, value);
        if (bad) return text(200, i === 0 ? `Saved on this laptop only: GitHub did not take the change, so the cloud runs as before. ${bad.slice(0, 100)}` : `Saved on this laptop. GitHub took part of the change and then refused ${name}: press Apply again, or the cloud runs on a mix of the old and the new. ${bad.slice(0, 100)}`);
      }
      return text(200, `Done — active controller is now ${prov.toUpperCase()} (${actualModel || "default"}). Other models are in idle mode.`);
    }
    if (url.pathname === "/keys" && req.method === "POST") {
      const { name, value, github } = await body(req);
      const v = String(value ?? "").trim();
      const validKeys = [
        "GEMINI_API_KEY", "GOOGLE_API_KEY",
        "CLAUDE_CODE_OAUTH_TOKEN", "ANTHROPIC_API_KEY",
        "OPENAI_API_KEY",
        "DASHSCOPE_API_KEY", "QWEN_API_KEY",
        "OPENROUTER_API_KEY",
        "PEXELS_API_KEY", "UNSPLASH_ACCESS_KEY",
      ];
      if (!validKeys.includes(name)) return text(400, "unknown key name");
      if (!v || /\s/.test(v)) return text(400, "That does not look like a key — it should be one unbroken string.");
      if (name === "ANTHROPIC_API_KEY" && /^sk-ant-oat/.test(v)) return text(400, "That is a subscription token (sk-ant-oat…), not an API key — paste it in the token box instead.");
      if (name === "CLAUDE_CODE_OAUTH_TOKEN" && /^sk-ant-api/.test(v)) return text(400, "That is an API key (sk-ant-api…), not a subscription token — paste it in the API key box instead.");
      await setEnvKey(name, v);
      let note = "Saved on this laptop.";
      if (github) {
        const r = ghSecret(name, v);
        note += r === "ok" ? " Sent to GitHub too." : ` GitHub refused it: ${r}`;
      }
      return text(200, note);
    }
    // "Pause everything": the news clock, the newsroom and the daily editor skip every run until resumed, and the runs
    // already going are stopped (setPaused(), scripts/desk-lib.mjs).
    if (url.pathname === "/pause" && req.method === "POST") {
      return text(200, await setPaused(url.searchParams.get("value") === "1", { run, repo: REPO }));
    }
    if (url.pathname === "/review" && req.method === "POST") {
      const value = url.searchParams.get("value") === "1" ? "1" : "0";
      const bad = await setCloudVariable("KHAZENDAR_REVIEW", value);
      return text(200, bad ? `Could not: GitHub did not take it, and the cloud runs as before. ${bad}` : value === "1" ? "Done — from the next run the cloud writes drafts and waits for you." : "Done — the cloud publishes on its own.");
    }
    if (url.pathname === "/settings" && req.method === "POST") {
      // Saved during a job, a setting never went live: later publishes commit only their own stories (2026-10-31).
      if (job.running) return text(409, `Still busy with "${job.name}". Nothing was saved: save again when it finishes.`);
      // The forms a value must have, and whether anything changed: scripts/desk-lib.mjs applySettings().
      const saved = applySettings(JSON.parse(readFileSync(SITE_FILE, "utf8")), await body(req));
      if (saved.error) return text(400, saved.error);
      if (!saved.changed) return text(200, "Nothing changed, so nothing was published.");
      await writeFile(SITE_FILE, `${JSON.stringify(saved.next, null, 2)}\n`, "utf8");
      commitAndPush("publish settings", ["src/data/site.json"], "settings: from the control room");
      return text(200, "Saved and publishing — live in about a minute.");
    }
    // ---- readers' messages (the site's contact form)
    if (url.pathname === "/messages" && req.method === "GET") return json(await inboxState());
    // The key leaves the desk only on this press, to the owner's clipboard, for Cloudflare's INBOX_KEY secret.
    if (url.pathname === "/messages/key" && req.method === "POST") return json({ key: await inboxKey() });
    if (url.pathname === "/messages/delete" && req.method === "POST") {
      const { key } = await body(req);
      if (!/^msg:\d{13}:[0-9a-f]{8}$/.test(String(key ?? ""))) return text(400, "Not a message.");
      const r = await inboxCall("DELETE", `?key=${encodeURIComponent(key)}`);
      return r.status === 200 ? text(200, "Deleted.") : text(502, r.error ?? "The site did not delete it.");
    }
    // ---- chat
    if (url.pathname === "/chat/events") {
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
      chat.clients.add(res);
      for (const turn of chat.turns) res.write(`data: ${JSON.stringify({ t: turn.role === "you" ? "you" : "paper", text: turn.text })}\n\n`);
      // A page opened while the chat is at work is told so: its box waits for the answer like the page that asked.
      if (chat.running) res.write(`data: ${JSON.stringify({ t: "busy" })}\n\n`);
      req.on("close", () => chat.clients.delete(res));
      return;
    }
    if (url.pathname === "/chat" && req.method === "POST") {
      const { message } = await body(req);
      if (!message || !message.trim()) return text(400, "empty");
      if (chat.running) return text(409, "It is still working on the last thing you asked.");
      await startChat(message.trim());
      return text(200, "started");
    }
    if (url.pathname === "/changes") return json(await siteChanges());
    if (url.pathname === "/publish-changes" && req.method === "POST") {
      const c = await siteChanges();
      if (!c.count) return text(200, "Nothing to publish.");
      // An automatic job runs in the cloud with every key the site has, so a change to one is never published from here.
      const files = c.files.filter((f) => !f.file.startsWith(".github/"));
      if (!files.length) return text(200, "Only a change to an automatic job waits, and those are never published from the desk. Ask Claude Code to look at it.");
      if (job.running) return text(409, `Still busy with "${job.name}".`);
      // The site's gate first (scripts/gate.mjs: every script parses, the type check, the build, the self-tests), as for any
      // change to the site's code: until 2026-10-31 the chat's changes went to main unchecked. A failure stops the job.
      runJob("check and publish site changes", "publish", [["node", ["scripts/gate.mjs"]], ...commitSteps(files.map((f) => f.file), "site: changes from the control room", GIT_ID, await porcelain()), ...PUSH]);
      return text(200, files.length < c.count ? "Checking the site, then publishing — about ten minutes. A change to an automatic job stays unpublished: those never go out from the desk." : "Checking the site, then publishing — about ten minutes.");
    }
    if (url.pathname === "/undo" && req.method === "POST") {
      if (chat.running) return text(409, "It is still working. Press Stop first.");
      if (!chat.touched.length) return text(200, "Nothing to undo from the last chat.");
      const n = await undoChanges(root, chat.before, chat.touched);
      chat.touched = [];
      return text(200, `Undone: ${n} file(s) put back.`);
    }
    res.writeHead(404);
    res.end("not found");
  } catch (error) {
    // An answer already begun cannot be begun again: a second writeHead throws, and with nobody to catch it Node stops
    // the control room.
    if (res.headersSent) return res.end();
    res.writeHead(500);
    res.end(String(error.message));
  } finally {
    if (holding) deskBusy.free();
  }
});

// Windows reserves blocks of ports for Hyper-V and WSL, and the blocks move at each restart: on 2026-09-24 the
// range 7722-7821 held 7777, so the control room could not start at all. It tries the usual port, then a few
// others, then any free one, and opens the browser at whichever it got (OPEN_CONTROL_ROOM.cmd no longer guesses).
const TRY_PORTS = [PORT, 4777, 17777, 27777, 0];
function listenOn(i = 0) {
  // One pair of handlers per attempt, each removing the other: a failed attempt's "listening" handler left in
  // place fired again on the next port's success and would open the browser twice.
  const onError = (error) => {
    server.off("listening", onListening);
    if (i + 1 < TRY_PORTS.length && ["EACCES", "EADDRINUSE"].includes(error.code)) return listenOn(i + 1);
    console.error(`The control room could not start: ${error.message}`);
    process.exit(1);
  };
  const onListening = () => {
    server.off("error", onError);
    const activePort = server.address().port;
    const url = `http://127.0.0.1:${activePort}/`;
    console.log(`خازندار control room: ${url}`);
    if (!desktop && activePort !== 17777) {
      try {
        const redir = http.createServer((req, res) => {
          res.writeHead(302, { Location: `http://127.0.0.1:${activePort}${req.url}` });
          res.end();
        });
        redir.once("error", () => {});
        redir.listen(17777, "127.0.0.1");
      } catch {}
    }
    if (desktop || process.env.KHAZENDAR_OPEN_BROWSER === "1") {
      // The sync rebases with autostash. Do not rewrite an editor's work in progress on launch.
      const status = spawnSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8", windowsHide: true });
      if (status.status !== 0) startupNote = "Could not check the workspace. Showing local stories.";
      else if (status.stdout.trim()) startupNote = "Local changes detected. Automatic sync skipped.";
      else runJob("sync from GitHub", "pull", [SYNC]);
      if (!desktop) spawn("cmd", ["/c", "start", "", url], { shell: false, windowsHide: true, stdio: "ignore", detached: true }).unref();
    }
  };
  server.once("error", onError);
  server.once("listening", onListening);
  server.listen(TRY_PORTS[i], "127.0.0.1");
}
// The native host alone owns this pipe. Closing a window must never strand a child
// halfway through a draft, push or login. If the host crashes, finish active work first.
if (desktop) {
  const busy = () => job.running || chat.running || cloudAccountChanging || loginState().running || writes;
  // No new request is taken, then a moment for Node's own background threads: one that reports back to a process already
  // ending crashes it (0xC0000409, "UV_HANDLE_CLOSING"; about one close in seven straight after a job, 2026-12-25).
  const leave = () => {
    server.close();
    server.closeAllConnections();
    setTimeout(() => process.exit(0), 250);
  };
  const host = createInterface({ input: process.stdin });
  host.on("line", command => {
    if (command !== "close") return;
    if (busy()) console.log("busy");
    else leave();
  });
  host.on("close", () => {
    const finish = () => busy() ? setTimeout(finish, 1000) : leave();
    finish();
  });
}
listenOn();
