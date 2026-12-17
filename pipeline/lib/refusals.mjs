/**
 * A model that refuses the newsroom's account: a key it no longer takes, or an account its provider has closed for now.
 * On 2026-12-17 at 11:16 UTC Claude answered every call with "This organization can't receive replies from Claude right
 * now. An Admin of this organization can find the next step in the Anthropic Verification Portal" and wrote again by
 * 14:34. Nothing here knew those words: the call was tried three times as a passing fault, two published stories each
 * took a failed reading for it (two and a story is read no more), the round was over in forty seconds with nothing
 * written and still held the next one back 4.5 hours, and the owner was not told.
 * The run's report carries `llm.refused` (pipeline/lib/llm.mjs) and `run`, its number on GitHub (pipeline/run.mjs). Read
 * here by the news clock (which installs nothing, so this file imports nothing), the owner's alert and the morning round.
 */

/** The body mark of an issue the morning round opened or may close (issuesToClose(), health.mjs). */
export const ISSUE_MARK = "Opened by the daily editor's round (scripts/editor-precheck.mjs).";

/** Refused rounds in a row that the clock tries again at its next hour; a longer refusal is asked at the usual times. */
export const REFUSED_TRIES = 3;

/** Whether the account was refused during this run. A refusal ends a run, so it is also how the run ended. */
export const accountRefused = (report) => Number(report?.llm?.refused) > 0;

/** Whether the model answered this run at all. */
const answered = (report) => Number(report?.llm?.calls) > 0;

/** A run refused before a single answer: it cost nothing and did nothing. */
export const refusedWhole = (report) => accountRefused(report) && !answered(report);

/** The newest run that asked the model anything, or null: what the provider last said of the account. */
export function lastAsked(reports) {
  const asked = (reports ?? []).filter((r) => r?.startedAt && (answered(r) || accountRefused(r) || Number(r.llm?.failures) > 0));
  return asked.sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))[0] ?? null;
}

/**
 * What the news clock counts: `runs` (GitHub's) and `reports` without the rounds refused whole, so each is due again at
 * the next hour. Once more than REFUSED_TRIES of them stand in a row since the last answer, those count like any other
 * round, and the account is asked at the newsroom's usual times; the first answer ends the row, and a piece refused
 * inside its window is due again.
 */
export function withoutRefused({ runs = [], reports = [] } = {}) {
  const at = (r) => Date.parse(r.startedAt);
  const last = Math.max(-Infinity, ...reports.filter(answered).map(at).filter(Number.isFinite));
  const whole = reports.filter(refusedWhole);
  const row = whole.filter((r) => at(r) > last);
  const idle = new Set(row.length > REFUSED_TRIES ? whole.filter((r) => !row.includes(r)) : whole);
  const ids = new Set([...idle].map((r) => String(r.run ?? "")).filter(Boolean));
  return { runs: runs.filter((r) => !ids.has(String(r.id))), reports: reports.filter((r) => !idle.has(r)) };
}

/** The model the newsroom writes with, as both the alert and the morning round name it: one title opens and closes the issue. */
export const refusingProvider = (env = process.env) => (env.KHAZENDAR_PROVIDER || "gemini").toUpperCase();
export const refusalTitle = (provider) => `خازندار: ${provider} refuses the newsroom's account`;

/** The owner's issue. The repository is public, so it does not repeat what the provider said of his account. */
export const refusalText = (provider, report) =>
  `The newsroom's run of ${report?.startedAt ?? "today"} was refused by ${provider}: either its key is no longer taken, or ${provider} has closed the account for now and wants something from its owner. No code can settle that. Open ${provider} with the account the newsroom uses and see what it asks of you; if it asks nothing, renew the key in the control room's Settings.\n\nUntil then nothing is written. The newsroom asks again at the next ${REFUSED_TRIES} hourly checks, then at its usual times; no story is lost for it, and a refused run costs nothing. The refusal's own words are in that run's report (pipeline/runs).\n\nOnce ${provider} answers again the morning round closes this issue.`;
