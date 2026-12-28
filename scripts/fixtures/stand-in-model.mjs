/**
 * Loaded before pipeline/run.mjs by scripts/whole-piece-selftest.mjs (`node --import`): the newsroom's own code runs, with
 * `chat()` answered from WHOLE_PIECE (a scene in JSON) instead of by Claude, and the articles and their evidence read from
 * folders of the test's. Nothing is asked of the network or the plan's allowance.
 */
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const scene = JSON.parse(readFileSync(process.env.WHOLE_PIECE, "utf8"));
const put = (url, from, to) => {
  const src = readFileSync(fileURLToPath(url), "utf8");
  if (src.split(from).length !== 2) throw new Error(`the stand-in no longer fits ${url}: «${from}»`);
  return { format: "module", source: src.replace(from, () => to), shortCircuit: true };
};
registerHooks({
  load(url, context, next) {
    if (/\/pipeline\/lib\/llm\.mjs$/.test(url)) return put(url, "export async function chat(", "export const chat = (asked) => globalThis.__answer(asked);\nasync function realChat(");
    if (/\/pipeline\/lib\/article\.mjs$/.test(url)) return put(url, `path.join(process.cwd(), "content", "articles")`, JSON.stringify(scene.articles));
    if (/\/pipeline\/lib\/snapshots\.mjs$/.test(url)) return put(url, `path.join(process.cwd(), "evidence")`, JSON.stringify(scene.evidence));
    return next(url, context);
  },
});

const { good, spoilt } = scene;
const taken = {};
const next = (list) => {
  const answer = scene[list][(taken[list] = (taken[list] ?? 0) + 1) - 1];
  if (answer === undefined) throw new Error(`unexpected call: ${list} ${taken[list]}`);
  if (answer?.fails) throw Object.assign(new Error(answer.fails), { meta: answer.meta });
  return answer;
};
function answerTo({ role, system, user, validate }) {
  if (role === "editor") return /graphics editor/.test(system) ? { chart: null } : scene.topic;
  if (role === "planner") return good.lessonPlan;
  if (role === "desk") return { title: good.title, subtitle: good.subtitle, lede: good.lede, body: good.body, whyItMatters: good.whyItMatters };
  if (role === "critic") return /"understood"/.test(user) ? next("cold") : next("critic");
  if (role === "writer") return next("writer") === "spoilt" ? { ...good, ...spoilt } : good;
  // The check before publication: nothing shown wrong, in whichever of its three questions this is.
  if (/"totals"/.test(user)) return { totals: [] };
  for (let n = 1; n <= 200; n += 1) {
    const rows = Array.from({ length: n }, (_, i) => ({ id: i + 1, source: null, quote: "" }));
    const answer = /"sentences"/.test(user) ? { sentences: rows.map((r) => ({ ...r, verdict: "definition" })) } : { checks: rows.map((r) => ({ ...r, verdict: "not_found" })) };
    try {
      validate(answer, { attempt: 1, last: false });
      return answer;
    } catch {
      // Not yet as many sentences as the piece has.
    }
  }
  throw new Error(`no answer fits a ${role}'s call`);
}
globalThis.__answer = async (asked) => {
  const data = structuredClone(answerTo(asked));
  if (asked.role === "writer") console.log(`WRITER ASKED${/كلام لا أعرفه/.test(asked.user) ? ", with what stopped the lay reader" : ""}`);
  // Who was shown the passage of the source that says otherwise (lib/disagree.mjs).
  if (scene.passage && asked.user.includes(scene.passage)) console.log(`SHOWN THE OTHER FIGURE: ${asked.role}`);
  asked.validate?.(data, { attempt: 1, last: false });
  return { data, text: JSON.stringify(data), model: "stand-in", ms: 1, usage: {} };
};
