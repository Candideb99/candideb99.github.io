/**
 * Where a story's «اقرأ أيضاً» stories print (2026-12-16). The first of them runs once inside the text, after the third
 * paragraph, as the desks place it, and the rest in the list beside the text; a story under five paragraphs is not
 * interrupted (2026-10-19), so there the first one opens the list.
 *
 * Until that day the page printed the line at the end of the text, hidden by its style, for a script to move into
 * place, while the list always began with the second story. Each half was right by itself on 2026-10-19 (the leftover
 * line had repeated the list's first headline); together they left 75 short stories with a first recommendation nobody
 * could see, the explanation of Emaar's buyout under the story of its offer among them, and a reader without scripts
 * with none on any of the 569 stories that had one. Decided when the page is built: nothing is hidden and nothing moves
 * as it loads. Plain JavaScript, so the pipeline's self-test can run it; readAlsoFaults() (scripts/site-furniture.mjs)
 * reads the built pages.
 */
import { topParagraphs } from "./lesson-layout.mjs";

/** The fewest paragraphs a story has for a line to stand inside it. */
export const READ_ALSO_MIN = 5;

/**
 * @template T
 * @param {T[]} stories the related stories, the first of them the one for the text
 * @param {Array<{ html: string } | { part: "diagram" | "worked" }> | null} pieces the body's rendered HTML, whole or cut
 *   around a lesson's figure and worked example; null when it cannot be read
 * @returns {{ inText: T | undefined, beside: T[], pieces: Array<{ html: string, after?: string } | { part: "diagram" | "worked" }> | null }}
 *   the story for the text, if one stands there (its piece then carries the HTML that follows the line in `after`), and
 *   those for the list beside it
 */
export function placeReadAlso(stories, pieces) {
  const inList = { inText: undefined, beside: stories, pieces };
  if (!stories.length || !pieces) return inList;
  const paragraphs = pieces.flatMap((piece, at) => ("html" in piece ? topParagraphs(piece.html).map((p) => ({ at, end: p.end, last: !piece.html.slice(p.end).trim() })) : []));
  if (paragraphs.length < READ_ALSO_MIN) return inList;
  // After the third paragraph or the first one past it that does not close its piece: the last of a piece leads into the
  // figure or the example printed under it, and the story's own last paragraph has nothing after it to read.
  const spot = paragraphs.slice(2, -1).find((p) => !p.last);
  if (!spot) return inList;
  return {
    inText: stories[0],
    beside: stories.slice(1),
    pieces: pieces.map((piece, at) => (at === spot.at && "html" in piece ? { html: piece.html.slice(0, spot.end), after: piece.html.slice(spot.end) } : piece)),
  };
}
