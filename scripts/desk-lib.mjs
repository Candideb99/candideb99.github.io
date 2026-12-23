/**
 * What the control room reads off a job's log, says about the site's health and saves as the site's settings
 * (scripts/control-room.mjs), kept apart from the server, which starts listening as soon as it is loaded, so that
 * scripts/pipeline-selftest.mjs can run it.
 */
import { PACES } from "../pipeline/lib/pace.mjs";
import { spawn } from "node:child_process";

/**
 * Runs a program with its arguments as an array and no shell, and answers whether it succeeded with what it printed:
 * { ok, out }. A program's words are not its verdict. Signed out, gh prints «To get started with GitHub CLI, please
 * run: gh auth login», which holds none of the words the desk looked for («error», «not logged», «could not»), so the
 * desk said «gh is signed in», read its own defaults as the cloud's state and answered «Paused» to a pause that never
 * reached GitHub (2026-11-10). The exit code says it plainly; a program that cannot start has failed too.
 */
export function runProgram(command, args, cwd) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd, shell: false, windowsHide: true });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("error", (error) => resolve({ ok: false, out: `error: ${error.message}` }));
    child.on("close", (code) => resolve({ ok: code === 0, out: out.trim() }));
  });
}

/** The workflows "Pause everything" stops: those that write, publish or correct stories (a deploy publishes only what is
 * already committed, and stays). */
export const PAUSED_WORKFLOWS = ["newsroom.yml", "news-clock.yml", "editor.yml"];
/** The scheduled ones, which GitHub switches off in a public repository after 60 days without activity. */
const SCHEDULED_WORKFLOWS = ["news-clock.yml", "editor.yml"];

/**
 * "Pause everything" and "Resume" (the owner, 2026-11-20: "did you account for the fact that I might manually stop
 * publishing by pausing the news room? so nothing goes wrong"). Until then the pause only set KHAZENDAR_PAUSED, which a
 * run reads when its job starts: a newsroom run already writing went on and published its stories up to an hour after
 * the owner pressed Pause. Now the switch is set first, so nothing new starts, and then every run of the newsroom, the
 * news clock and the editor still queued, waiting or going is cancelled: a run commits nothing before its last step, so
 * what a stopped run had not yet published is not, and its stories are read again after Resume. Resume clears the
 * switch and switches the scheduled workflows on again (a pause of 60 days would have let GitHub switch them off);
 * the news clock then starts the next round within the hour and writes nothing it missed while paused
 * (scripts/news-clock.mjs). `run` has runProgram()'s shape, so the self-test stands in for gh. Answers what to tell him.
 */
export async function setPaused(on, { run, repo }) {
  // The switch, and the runs it must stop, asked of GitHub at the same time: one after another, a pause took about 25 s
  // on 2026-12-20, when GitHub answered this laptop in 4 to 16 s a call. A run is cancelled only once the switch took.
  const setting = run("gh", ["variable", "set", "KHAZENDAR_PAUSED", "--repo", repo, `--body=${on ? 1 : 0}`]);
  if (!on) {
    const [set, ...enabled] = await Promise.all([setting, ...SCHEDULED_WORKFLOWS.map((workflow) => run("gh", ["api", "-X", "PUT", `repos/${repo}/actions/workflows/${workflow}/enable`]))]);
    if (!set.ok) return `Could not resume: GitHub did not take it, and the cloud stays paused. ${set.out.slice(0, 160) || "gh could not reach GitHub"}`;
    const off = SCHEDULED_WORKFLOWS.filter((_, i) => !enabled[i].ok);
    return `Resumed — the newsroom's next round starts within the hour; nothing it missed while paused is written late.${off.length ? ` GitHub did not confirm that ${off.join(" and ")} ${off.length === 1 ? "is" : "are"} switched on: look at the repository's Actions page.` : ""}`;
  }
  const list = () => PAUSED_WORKFLOWS.map((workflow) => run("gh", ["run", "list", "--workflow", workflow, "--repo", repo, "--limit", "20", "--json", "databaseId,status"]));
  const [set, ...lists] = await Promise.all([setting, ...list()]);
  if (!set.ok) return `Could not pause: GitHub did not take it, and the cloud runs as before. ${set.out.slice(0, 160) || "gh could not reach GitHub"}`;
  const stopped = [];
  const unsure = [];
  const seen = new Set();
  /** The runs of one listing that are still going and were in none before it; a workflow it could not read is `unread`. */
  const goingIn = (answers) => {
    const unread = [];
    const going = [];
    PAUSED_WORKFLOWS.forEach((workflow, i) => {
      let runs = null;
      try {
        runs = answers[i].ok ? JSON.parse(answers[i].out) : null;
      } catch {
        runs = null;
      }
      if (!Array.isArray(runs)) unread.push(workflow);
      else for (const r of runs) if (r.status !== "completed" && !seen.has(r.databaseId)) {
        seen.add(r.databaseId);
        going.push(r);
      }
    });
    return { unread, going };
  };
  const cancel = async (going) => {
    const answers = await Promise.all(going.map((r) => run("gh", ["run", "cancel", String(r.databaseId), "--repo", repo])));
    going.forEach((r, i) => (answers[i].ok ? stopped.push(r.databaseId) : unsure.push(`run ${r.databaseId} would not stop`)));
  };
  // Asked once more now that the switch holds, beside the first cancellations: a run that began while the switch was
  // being set was in neither the first list nor, having read the old value, held back by the switch, and it published
  // (Codex, 2026-12-22, on the two calls made one in December for speed). This list is the one that has to be whole.
  const [, ...after] = await Promise.all([cancel(goingIn(lists).going), ...list()]);
  const late = goingIn(after);
  await cancel(late.going);
  for (const workflow of late.unread) unsure.push(`the runs of ${workflow} could not be read`);
  const n = stopped.length;
  return [
    "Paused — nothing will be written or published until you press Resume. Stories already live stay live.",
    n ? `${n === 1 ? "One run was" : `${n} runs were`} still going and ${n === 1 ? "was" : "were"} stopped (${stopped.join(", ")}): what ${n === 1 ? "it" : "they"} had not yet published will not be.` : "",
    unsure.length ? `But ${unsure.join(" and ")}, so a run already writing may still publish: look at the repository's Actions page.` : "",
  ].filter(Boolean).join(" ");
}

/**
 * One action at a time over the desk's files. Each action looked at the running job and then read and wrote its files
 * before its own job began, so two sent together both passed, both answered «live in about a minute», and the second
 * one's job never started: its change stayed on this laptop, uncommitted (Codex, 2026-12-22). `take()` is the look and
 * the claim in one step.
 */
export function deskLock() {
  let holder = "";
  return {
    take: (name) => (holder ? false : Boolean((holder = name))),
    free: () => { holder = ""; },
    get holder() { return holder; },
  };
}
/** The desk's actions that change its files or start a job, with the name another one is told while they run. */
export const DESK_ACTIONS = new Map([
  ["/run", "starting a job"], ["/push", "sending this laptop's changes"], ["/publish", "publishing a story"],
  ["/publish-all", "publishing the drafts"], ["/discard", "discarding a draft"], ["/feature", "changing the lead"],
  ["/move", "moving a story"], ["/unpublish", "removing a story"], ["/settings", "saving the settings"],
  ["/publish-changes", "publishing site changes"], ["/undo", "undoing the last chat"],
]);

/**
 * Where the live front page prints each story, read from the page itself: every module names itself with `data-front`
 * (src/pages/index.astro and the front's components), and a story's place is the first module that links to it. The desk
 * had kept its own copy of the front's arithmetic, which fell behind each time the front changed (31 October, 10
 * November, and since 21 November 17 of the 35 stories on the front were under a wrong name or called «Section page»;
 * Codex, 2026-12-22). Null when the page names no module: an older build, or not the front page.
 */
export function frontPlaces(html) {
  const page = String(html ?? "");
  const main = page.slice(page.indexOf("<main"), page.lastIndexOf("</main>"));
  const places = new Map();
  let module = "";
  for (const m of main.matchAll(/\bdata-front="([^"]+)"|\bhref="\/articles\/([^/"#]+)\//g)) {
    if (m[1]) module = m[1];
    else if (module && !places.has(m[2])) places.set(m[2], module);
  }
  return places.size ? places : null;
}

/** A log line without the newsroom's clock («[17:14:06] »). */
const bare = (line) => String(line).replace(/^\[\d\d:\d\d:\d\d\] /, "");
/** The newsroom's lines that mean something to an editor, not to a programmer (pipeline/run.mjs log()). */
const EDITORS_LINES = /^(?:drafted|published|refreshed|reject|skip|held|story failed|deferred|desk |critic|editor|research editor|candidates|precheck|mended|short story|image:|report |section balance|region balance|run budget|daily budget|llm fail|sync:|—)/i;

/**
 * The last lines of a job's log worth showing while it runs. Until 2026-11-10 the words were looked for at the start
 * of the line, where every newsroom line carries its clock, so none ever matched: the box showed only lines that
 * happened to hold a quotation mark, and «starting…» through the minutes a run spends reading its feeds and choosing.
 * A job that prints none of these (the sync, a build) shows its last two lines instead.
 */
export function progressLines(log) {
  const lines = log.filter((l) => l && !/^\$ /.test(l));
  const meaningful = lines.filter((l) => EDITORS_LINES.test(bare(l)));
  return (meaningful.length ? meaningful.slice(-4) : lines.slice(-2)).map((l) => l.slice(0, 180));
}

/**
 * A run's steps with the desk's choice of sections on the newsroom's own step. A new list each time: the choice was
 * pushed onto the first step run by `node`, which since the sync became scripts/sync.mjs (2026-10-31) is the sync, a
 * list every job shares, so «Energy» reached the Git sync and never the writer (a review of 2026-11-22).
 */
export function withSections(steps, sections) {
  return steps.map(([command, args, ...rest]) => (command === "node" && args[0] === "pipeline/run.mjs" ? [command, [...args, `--sections=${sections}`], ...rest] : [command, args, ...rest]));
}

/** The schedule's line on news rounds, from the pace in force (pipeline/lib/pace.mjs) and the clock's night gap. */
export function newsLine(pace, night) {
  return `a round once ${String(pace.gapDay).replace(".5", "½")} hours have passed since the last, ${night} at night (19:00-04:00 UTC): about ${pace.about} stories a day`;
}

/**
 * The files on the site a story's own file names: a handout photograph and, for an idea piece, the drawing the newsroom
 * chose (lib/exhibit-desk.mjs). Published from the desk without them, each ran as a broken image (the handout
 * 2026-10-31, the drawing 2026-11-22). Paths under public/, as the story writes them.
 */
export function siteFilesOf(data) {
  const photo = String(data?.image?.url ?? "");
  const drawing = String(data?.exhibit?.file ?? "");
  return [/^\/photos\/handouts\/[\w.-]+$/.test(photo) ? photo : null, /^\/photos\/exhibits\/[\w.-]+$/.test(drawing) ? drawing : null].filter(Boolean);
}

/** «2 of 4 written · 1 refused», counted from the run's own log lines, so it is never a guess. */
export function jobProgress(log) {
  const written = log.filter((l) => /\] (drafted|published) "/.test(l)).length;
  // Refused, held by the check before publication, failed, or left for the next run: each a story not written (until
  // 2026-10-31 only "reject" and "skip" lines were counted, and the second-pass critic printed none).
  const refused = log.filter((l) => /\] (?:reject|skip|held|story failed) /.test(l) || /\] run budget of .* waits for the next run/.test(l)).length;
  // The run's own command line, not the job's first: since every job opens with the sync (2026-10-31) the first line
  // is the pull, and "1 of 4 written" had become "1 written".
  const m = log.find((l) => /^\$ .*--limit=\d+/.test(l))?.match(/--limit=(\d+)/);
  return { written, refused, target: m ? Number(m[1]) : null };
}

/**
 * The rail's light. `site`: whether the live site (site.json's url, built by Cloudflare Pages from every push) carries
 * the newest story this copy knows the cloud holds: { ok: true | false | null }. `mirror`: the last finished run of
 * deploy.yml, which publishes the GitHub Pages mirror: { ok, stage: "build" | "publish" | undefined, url }.
 *
 * Until 2026-11-10 the light read the mirror's run alone. On that evening GitHub's own publish step stalled («syncing_files»,
 * then "Timeout reached") after a clean build, and the desk said THE SITE IS NOT UPDATING while the live site carried
 * the newest story: the alarm was about a copy no reader is sent to. Now the live site decides, and the mirror is
 * named for what it is.
 */
export function siteLight({ site = null, mirror = null } = {}) {
  const mirrorFailed = Boolean(mirror) && mirror.ok === false;
  const url = mirrorFailed ? mirror.url : undefined;
  // Only GitHub's own publish step, after a clean build, is the mirror's affair alone. A build that failed is the
  // site's: the live site's host builds the same pages, so it stays an alarm even while the newest story this copy
  // knows of is live (a later commit may be the one that broke it; an independent review, 2026-11-11).
  const stalled = mirrorFailed && mirror.stage === "publish";
  const stalledNote = "Its GitHub mirror's last publish failed on GitHub's side; the next deploy tries again.";
  if (site?.ok === false) return { level: "no", alarm: true, text: `THE LIVE SITE IS NOT UPDATING: it does not carry the newest story yet${mirrorFailed ? ", and the last deploy failed" : ""}.`, url };
  if (mirrorFailed && !stalled) return { level: "no", alarm: true, text: `${mirror.stage === "build" ? "THE SITE'S BUILD IS FAILING" : "THE SITE'S LAST DEPLOY FAILED"}${site?.ok === true ? ": the newest story this laptop knows of is live, but a newer one may not be" : ""}.`, url };
  if (site?.ok === true) return stalled ? { level: "warn", text: `The live site is up to date. ${stalledNote}`, url } : { level: "ok", text: "The live site is up to date" };
  // Nothing to ask the live site for (`site` null: every story here is minutes old, or none is in the remote's branch),
  // or it gave no answer (`ok` null).
  const unasked = site ? "The live site did not answer this laptop." : "";
  if (!mirror) return { level: "unknown", text: site ? "Could not check the site: neither it nor GitHub answered this laptop." : "Could not check the site: GitHub did not answer this laptop." };
  if (stalled) return { level: "warn", text: `${unasked} ${stalledNote}`.trim().replace(/^Its GitHub/, "The GitHub"), url };
  return { level: "ok", text: `Last deploy OK${site ? " (the live site itself did not answer this laptop)" : ""}` };
}

const FORMS = {
  adsenseClient: [/^(?:ca-)?pub-\d{10,20}$/, "AdSense ID (ca-pub- and digits)"],
  googleSiteVerification: [/^[A-Za-z0-9_-]{10,100}$/, "Google verification code"],
  contactEmail: [/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/, "contact email"],
};

/**
 * The site's settings with the form's values put in: { next, changed } or { error }. The AdSense ID decides who is paid
 * for the paper's ads and the verification code whom Google takes for its owner; both go live at once, so a value in
 * neither form is refused (a pasted meta tag gives up its code). `changed` false: nothing to publish. Until 2026-11-10
 * a save that changed nothing answered «Saved and publishing» and then failed, since there was nothing to commit.
 */
export function applySettings(current, patch = {}) {
  const given = { ...patch };
  if (typeof given.googleSiteVerification === "string") given.googleSiteVerification = (given.googleSiteVerification.match(/content=["']([^"']+)["']/) ?? [])[1] ?? given.googleSiteVerification;
  for (const [key, [form, label]] of Object.entries(FORMS)) {
    if (typeof given[key] === "string" && given[key].trim() && !form.test(given[key].trim())) return { error: `That ${label} does not look right, so nothing was saved.` };
  }
  const next = { ...current };
  for (const key of ["contactEmail", "publisher", "adsenseClient", "googleSiteVerification"]) if (typeof given[key] === "string") next[key] = given[key].trim();
  if (typeof given.private === "boolean") next.private = given.private;
  // The news pace (pipeline/lib/pace.mjs): only a pace that exists, so a stray value never reaches the clock.
  if (Object.hasOwn(PACES, given.pace)) next.pace = given.pace;
  return { next, changed: JSON.stringify(next) !== JSON.stringify(current) };
}
