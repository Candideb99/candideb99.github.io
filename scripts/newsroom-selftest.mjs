// Real shell, private loopback port, no cloud access or model calls.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import vm from "node:vm";

// A disposable checkout and a local stand-in for sync. Never pull, run a model or read owner settings.
const dir = mkdtempSync(join(tmpdir(), "khazendar-newsroom-"));
const env = { ...process.env, KHAZENDAR_OPEN_BROWSER: "" };
for (const name of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE"]) delete env[name];
const git = (...args) => execFileSync("git", args, { cwd: dir, env, windowsHide: true });
git("init", "-q");
for (const folder of ["content/articles", "src/data", "scripts"]) mkdirSync(join(dir, folder), { recursive: true });
writeFileSync(join(dir, "src/data/site.json"), JSON.stringify({ url: "https://example.org", private: true }));
const story = "content/articles/test.md";
const article = title => writeFileSync(join(dir, story), `---\nslug: test\nsection: economy\ntitle: ${title}\npublishedAt: 2026-03-30T12:00:00Z\n---\n`);
article("Original");
writeFileSync(join(dir, "scripts/sync.mjs"), `
  import {existsSync} from "node:fs";
  setInterval(() => { if (existsSync("release")) process.exit(1); }, 40);
  setTimeout(() => process.exit(1), 10000);
`);
const room = spawn(process.execPath, [resolve("scripts/control-room.mjs"), "--desktop", "--port=0"], {
  cwd: dir, stdio: ["pipe", "pipe", "inherit"], env, windowsHide: true,
});
const exit = once(room, "exit");
try {
  const [line] = await once(room.stdout, "data", { signal: AbortSignal.timeout(15000) });
  const base = String(line).match(/http:\/\/127\.0\.0\.1:\d+\//)[0];
  const html = await (await fetch(base)).text();
  const headers = { "x-khazendar-token": html.match(/var TOKEN="([\da-f]+)"/)[1] };
  const readState = async () => (await fetch(base + "api/state", { headers })).json();
  const state = await readState();
  assert.match(state.startupNote, /skipped/);
  assert.equal(state.job.running, false);
  assert.equal(state.drafts[0].title, "Original");
  article("Revised headline");
  assert.equal((await readState()).drafts[0].title, "Revised headline");
  git("add", "--", story);
  assert.equal((await readState()).live[0].title, "Revised headline", "draft status follows Git even on a cache hit");
  assert.equal(state.nextCloudRun, undefined, "a cron slot does not predict when the newsroom writes");
  assert.match(html, /id="composer"/);
  assert.match(html, /id="activity"/);
  assert.equal((await fetch(base + "api/state")).status, 401);
  assert.equal((await fetch(base + "api/state", { headers: { ...headers, origin: "https://example.org" } })).status, 403);
  const ids = [...html.split("<script>")[0].matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length, "each control has one id");
  for (const link of html.matchAll(/data-tab="(\w+)"/g)) assert.ok(ids.includes("pane-" + link[1]));
  const js = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  new vm.Script(js);
  // No pop-up to click away, in the page or the window around it (the owner, 2026-12-20): answers are notes in #toasts,
  // and what cannot be taken back asks on its own button.
  assert.doesNotMatch(js, /(^|[^\w.])(alert|confirm|prompt)\s*\(/, "the page opens no alert, confirm or prompt box");
  assert.match(html, /id="toasts"/);
  for (const act of ["discard", "unpublish", "deleteMessage", "undoChanges"]) assert.match(js, new RegExp(`function ${act}\\([^)]*\\)\\{if\\(!armed\\(|function ${act}\\([^)]*\\)\\{\\s*if\\(!armed\\(`), `${act} asks on its own button`);
  const host = readFileSync(new URL("newsroom/Newsroom.cs", import.meta.url), "utf8");
  assert.doesNotMatch(host.slice(host.indexOf("void OnLine")), /MessageBox\.Show\(this, "The newsroom is still working/, "a busy close is a note, not a box");
  // The desk's questions to GitHub go out together: one after another they took 53 s (2026-12-20).
  const deskSource = readFileSync(new URL("control-room.mjs", import.meta.url), "utf8");
  assert.match(deskSource.slice(deskSource.indexOf("async function health()"), deskSource.indexOf("const ghOk", deskSource.indexOf("async function health()"))), /Promise\.all\(\[/);
  const stats = readFileSync(new URL("newsroom/activity.js", import.meta.url), "utf8");
  const { activityDays } = vm.runInNewContext(stats + "\n;({ activityDays })");
  const date = (d) => new Date(2026, 2, d, 12);
  const series = activityDays([1, 25, 30, 30, 31].map(d => ({ publishedAt: date(d).toISOString() })), 7, date(31));
  assert.equal(series.length, 7);
  assert.equal(series.map(b => b.count).join(","), "1,0,0,0,0,2,1");
  assert.equal(activityDays([], 7, date(31)).some(b => b.count), false);
  assert.equal((await fetch(base + "run?kind=pull", { method:"POST", headers: { ...headers, "content-type":"application/json" } })).status, 200);
  const response = once(room.stdout, "data", { signal: AbortSignal.timeout(4000) });
  room.stdin.write("close\n");
  assert.equal(String((await response)[0]).trim(), "busy", "closing must not interrupt a running task");
  writeFileSync(join(dir, "release"), "");
  for (let n = 0; n < 20 && (await readState()).job.running; n++) await wait(50);
  room.stdin.write("close\n");
  assert.equal(await Promise.race([exit.then(([code]) => code), wait(4000, "timeout", { ref:false })]), 0);
  console.log("Newsroom navigation, archive, session, schedule, activity and shutdown passed.");
} finally {
  if (room.exitCode == null) room.kill();
  await exit;
  if (existsSync(dir)) rmSync(dir, { recursive:true, force:true, maxRetries:3 });
}
