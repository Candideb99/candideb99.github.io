#!/usr/bin/env node
/**
 * The reviewer's exam (2026-12-28, the owner: "do not leave the exam"). The pieces he judged himself, as he read them
 * (fixtures/reader-exam.json), given to the lay reader of coldread.mjs: the ones he called badly written should stop him,
 * the ones he found clean should not. For a change to that reader's question or its bar; it is no part of the gate and
 * publishes nothing.
 *
 * What it cannot say yet: every piece he called clean is an attack or an incident and every one he called bad is economics, and
 * twelve finance stories picked by count stop the reader as the bad ones do. It shows that he finds what is hard, not that he
 * tells good finance writing from bad; that takes finance pieces the owner calls clean ("good" in the fixture).
 *
 *   node scripts/reader-exam.mjs                 # what is known already, and what a run would ask: no call
 *   node scripts/reader-exam.mjs --live          # asks only what no stored answer covers
 *   node scripts/reader-exam.mjs --live --reads=3   # reads again, up to three times, only the pieces it got wrong or nearly did
 *   node scripts/reader-exam.mjs --live --reads=2 --all   # reads every piece twice: how far one reading can be trusted
 *
 * An answer is stored with its model under a fingerprint of the question and the draw (fixtures/reader-exam-answers.json), so the
 * same question is never paid for twice, and a change of the bar alone (lostReader()) is judged on the stored answers for nothing.
 */
import "../pipeline/lib/env.mjs";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { coldRead, lostReader } from "../pipeline/lib/coldread.mjs";
import { chat, getActiveModel, usage } from "../pipeline/lib/llm.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const STORE = path.join(HERE, "fixtures", "reader-exam-answers.json");
const LIVE = process.argv.includes("--live");
const ALL = process.argv.includes("--all");
const READS = Number(process.argv.find((a) => a.startsWith("--reads="))?.slice(8) ?? 1);
const { cases } = JSON.parse(readFileSync(path.join(HERE, "fixtures", "reader-exam.json"), "utf8"));
const store = existsSync(STORE) ? JSON.parse(readFileSync(STORE, "utf8")) : {};

/** One reading: the stored answer to this very question, or a call. coldRead() asks and reads the answer as in the newsroom. */
function read(piece, draw) {
  return coldRead(piece, {
    chatWith: async (asked) => {
      const key = createHash("sha256").update(JSON.stringify([asked.system, asked.user, draw])).digest("hex").slice(0, 16);
      // Another model's answer is shown when nothing is asked, and asked for again in a live run.
      if (store[key] && (!LIVE || String(store[key].model).endsWith(getActiveModel()))) return { data: store[key].data };
      if (!LIVE) throw new Error("not asked yet");
      const { data, model } = await chat(asked);
      store[key] = { slug: piece.slug, draw, model, at: new Date().toISOString().slice(0, 10), data };
      writeFileSync(STORE, `${JSON.stringify(store, null, 1)}\n`);
      return { data };
    },
  });
}

const WANTED = { bad: true, good: false };
const near = (r) => r.understood !== "كله" && Math.max(r.unknown.length, r.lost.length, r.foreign.length) >= 2;
async function judge(piece) {
  const first = await read(piece, 1);
  const reads = [first];
  const doubtful = first && ((piece.verdict in WANTED && lostReader(first) !== WANTED[piece.verdict]) || (!lostReader(first) && near(first)));
  if (doubtful || ALL) for (let draw = 2; draw <= READS; draw += 1) reads.push(await read(piece, draw));
  const said = reads.filter(Boolean);
  const stopped = said.filter(lostReader).length;
  return { piece, reads: said, stopped, lost: said.length ? stopped * 2 > said.length : null, split: said.length > 0 && stopped * 2 === said.length };
}

// Six at a time: the calls wait on the model, not on this computer.
const results = [];
const queue = cases.map((piece, i) => [piece, i]);
await Promise.all(
  Array.from({ length: 6 }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) results[next[1]] = await judge(next[0]);
  }),
);

for (const { piece, reads, stopped, lost, split } of results) {
  const right = lost === null ? "?   " : !(piece.verdict in WANTED) ? "    " : split ? "half" : lost === WANTED[piece.verdict] ? "ok  " : "MISS";
  const seen = reads.map((r) => `${r.understood} lost ${r.lost.length} words ${r.unknown.length} foreign ${r.foreign.length}${r.stop ? " leaves" : ""}`).join(" ; ");
  console.log(`${right} ${piece.verdict.padEnd(6)} critic ${String(piece.critic).padEnd(2)} ${piece.kind.padEnd(9)} ${lost === null ? "not read" : `stopped ${stopped} of ${reads.length}`} | ${seen} | ${piece.title.slice(0, 70)}`);
}
const count = (verdict) => {
  const of = results.filter((r) => r.piece.verdict === verdict);
  return `${of.reduce((n, r) => n + r.stopped, 0)} of ${of.reduce((n, r) => n + r.reads.length, 0)}`;
};
console.log(`\nreadings stopped: badly written ${count("bad")}; clean ${count("good")}; nothing said ${count("unsaid")}`);
if (LIVE) console.log(`spent: ${JSON.stringify(typeof usage === "function" ? usage() : usage).slice(0, 400)}`);
