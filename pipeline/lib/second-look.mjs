/**
 * When the second look (pipeline/recheck.mjs) reads a story again, and what it does with one whose correction never ran.
 * Here rather than there so the self-test can run the rules: recheck.mjs starts working as soon as it is loaded.
 */

/**
 * The stories of ours a piece cites that were corrected after it was last read (or written): its text still carries what
 * the correction took back. A Gulf analysis went on saying that oil through Hormuz was back at 18 million barrels a day
 * after the story it cites had been corrected to one Tuesday's figure (Codex, 2026-12-22). Only a correction of the last
 * week counts: 46 such citations stand in the archive, nearly all of September, and the old stories go at launch.
 * @param {{sources?: {url?: string}[]}} story
 * @param {{slug: string, corrections?: {date: string}[]}[]} all
 * @returns {string[]} their slugs
 */
export function correctedSince(story, all, since, { hours = 168, now = Date.now() } = {}) {
  const cited = new Set((story.sources ?? []).map((s) => /^\/articles\/([^/]+)\/?$/.exec(String(s?.url ?? ""))?.[1]).filter(Boolean));
  if (!cited.size) return [];
  const from = Date.parse(since);
  return all.filter((s) => cited.has(s.slug)).filter((s) => {
    const at = Date.parse(s.corrections?.at(-1)?.date);
    return Number.isFinite(at) && !(at <= from) && now - at <= hours * 36e5;
  }).map((s) => s.slug);
}

/**
 * A story already read whose proved error is still in print for no fault of its own: "flagged" while the cloud was told
 * to correct nothing (`--no-correct`, the owner's review mode) or by a run that ended before its corrections, and one
 * whose second correction the model's allowance stopped. «flagged» had been a state nothing reopened (Codex, 2026-12-22).
 * A correction whose second pass was refused or failed, or which could not be read again, is taken up once more, twelve
 * hours on (`again`), as a first one is; after that it is a person's (scripts/editor-precheck.mjs).
 */
export function leftInPrint(entry, { correcting = true, now = Date.now() } = {}) {
  if (!entry || !correcting) return false;
  if (entry.outcome === "flagged" || entry.verified?.secondCorrection === "deferred") return true;
  return unfinished(entry) && (entry.again ?? 0) < 1 && now - Date.parse(entry.verified.at ?? entry.at) >= 12 * 36e5;
}
/** A correction left half done: nobody could read it again, or the other error found in the story was not corrected. */
export const unfinished = (entry) => Boolean(entry?.verified && (entry.verified.error || (entry.verified.resolved !== false && entry.verified.newFound?.length && !["corrected", "stands"].includes(entry.verified.secondCorrection))));

/**
 * A story whose correction never ran, because the model refused the newsroom itself, is read again next run: one already
 * waiting for that goes back to where it stood, with the count it had, any other leaves the ledger. A failed try would
 * spend one of its two chances on a refusal that was never about it.
 */
export function putBack(stories, slug, prior) {
  if (prior && (["refused", "correction-failed"].includes(prior.outcome) || leftInPrint(prior))) stories[slug] = prior;
  else delete stories[slug];
}
