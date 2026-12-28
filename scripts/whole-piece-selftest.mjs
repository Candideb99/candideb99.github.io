#!/usr/bin/env node
/**
 * A lesson and an analysis taken through the newsroom whole (pipeline/run.mjs, finishHubPiece()), with a stand-in for Claude
 * (scripts/fixtures/stand-in-model.mjs). Until 2026-12-28 no test ran that function: each hand was tested alone, and a name
 * misspelt between two of them would have cost the day's piece in the cloud. Its texts are its own (fixtures/whole-piece.json),
 * so it stands when the published stories are deleted. Run by scripts/gate.mjs.
 */
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { fileURLToPath, pathToFileURL } from "node:url";
import YAML from "yaml";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const texts = JSON.parse(readFileSync(path.join(ROOT, "scripts", "fixtures", "whole-piece.json"), "utf8"));
const tmp = mkdtempSync(path.join(os.tmpdir(), "khz-whole-"));
const hoursAgo = (h) => new Date(Date.now() - h * 3_600_000).toISOString();

const quotes = (draft) => draft.body.split(/(?<=[.؟!])\s+|\n+/).filter((s) => s.length > 40 && !/^[#|]/.test(s));
const critic = (verdict, score, ...issues) => ({ verdict, score, issues, summary: "ملخص", reader: { holds: true, stops_at: "", why: "واضح", repair: "" } });
const cold = (draft, understood, lost = 0) => ({ understood, retell: "يحكي ما فهمه.", stop: "", lost: quotes(draft).slice(0, lost).map((quote) => ({ quote, why: "كلام لا أعرفه" })), unknown: [], foreign: [] });
/** A sentence of the analysis's story, and what another of the story's sources gives for the same thing. */
const OURS = "وتمر شبكة «فايبرتك» بأكثر من 1.7 مليون وحدة سكنية وتجارية، لكن الاشتراكات لا تمثل سوى نحو 15% من هذه الوحدات.";
const PASSAGE = "The Fibertech network passes 1.7 million homes and shops, of which about 22 percent have subscribed, the company said.";
const ranged = (d) => ({ body: d.body.replace("ولا تتجاوز الاشتراكات فيها نحو 15% من هذه الوحدات", "وتتراوح نسبة المشتركين فيها بين 15% و22% من هذه الوحدات") });
const QUOTA = { fails: "You've hit your limit", meta: { quota: true } };

/** One piece through the newsroom; its log, how it ended, and what it wrote. */
function run(name, kind, calls) {
  const { story, draft } = texts[kind];
  const home = path.join(tmp, name);
  const articles = path.join(home, "articles");
  const evidence = path.join(home, "evidence");
  const preview = path.join(home, "preview");
  mkdirSync(articles, { recursive: true });
  mkdirSync(evidence, { recursive: true });
  const file = (slug, front, body) => writeFileSync(path.join(articles, `${slug}.md`), `---\n${YAML.stringify({ slug, ...front })}---\n\n${body}\n`);
  const { body, ...front } = story;
  file("the-story", { ...front, kind: "news", publishedAt: hoursAgo(20) }, body);
  // An analysis is written on a day that has three stories to choose from.
  for (const n of [1, 2]) file(`another-${n}`, { title: `بلدية تفتح الحديقة رقم ${n + 20} للزوار`, subtitle: "الدخول مجاني", lede: "فتحت البلدية حديقة جديدة.", section: "economy", kind: "news", publishedAt: hoursAgo(30 + n) }, "فتحت البلدية الحديقة صباح اليوم.");
  if (kind === "lesson") file("the-lesson", { title: draft.title, subtitle: draft.subtitle, lede: draft.lede, section: "explainers", kind: "explainer", publishedAt: hoursAgo(1), sources: [{ name: "خازندار", title: story.title, url: "/articles/the-story/" }] }, draft.body);
  const topic = kind === "lesson"
    ? { question_ar: draft.title, concept_ar: "علاوة المخاطر", concept_en: "Risk premium", answer_ar: draft.lessonPlan.plain, peg_titles: [story.title], background_titles: [] }
    : { theme_ar: "ثمن «أمنية»", question_ar: "كم تدفع «إس تي سي» في «أمنية»؟", adds: "الثمن بعدد سنوات الربح", measure: "ثمن الشراء بعدد سنوات الربح", joins: "", figures: ["575 مليون دولار", "599 مليون دولار", "126 مليون ريال"], related_titles: [story.title], slug_en: "stc-umniah" };
  const invented = "وتبلغ الكلفة الإجمالية 47.3 مليار درهم.";
  const spoilt = { subtitle: "تبلغ الكلفة 47.3 مليار درهم كل سنة وفق الحساب نفسه", body: `${draft.body}\n\n${invented}` };
  const scene = path.join(home, "scene.json");
  if (calls(draft).passage) {
    const claim = { field: "body", sentence: OURS, verdict: "conflict", status: "conflict", source: 2, quote: calls(draft).passage };
    const sources = [{ url: "https://example.com/first", name: "الأولى", nameEn: "First", title: "stc buys Umniah" }, { url: "https://example.com/other", name: "الجريدة الأخرى", nameEn: "The Other Paper", title: "stc agrees Umniah deal", lang: "en" }];
    writeFileSync(path.join(evidence, "the-story.json.gz"), gzipSync(JSON.stringify({ slug: "the-story", savedAt: hoursAgo(20), sources, claims: [claim] })));
  }
  writeFileSync(scene, JSON.stringify({ articles, evidence, topic, good: draft, spoilt, critic: [], cold: [], writer: ["good"], ...calls(draft) }));
  const args = ["--import", pathToFileURL(path.join(ROOT, "scripts", "fixtures", "stand-in-model.mjs")).href, path.join("pipeline", "run.mjs"), ...(kind === "lesson" ? ["--mode=rewrite", "--slugs=the-lesson"] : ["--mode=analysis"]), "--dry-run", "--text-only", `--preview=${preview}`];
  return new Promise((resolve) => {
    let log = "";
    const child = spawn(process.execPath, args, { cwd: ROOT, env: { ...process.env, WHOLE_PIECE: scene } });
    const timer = setTimeout(() => child.kill(), 90_000);
    for (const out of [child.stdout, child.stderr]) out.on("data", (d) => (log += d));
    child.on("close", (code) => {
      clearTimeout(timer);
      let written = "";
      try {
        written = readdirSync(preview).filter((f) => f.endsWith(".md")).map((f) => readFileSync(path.join(preview, f), "utf8")).join("\n");
      } catch {
        // Nothing was published.
      }
      const revisions = (log.match(/^WRITER ASKED/gm) ?? []).length - 1;
      const shown = [...new Set([...log.matchAll(/^SHOWN THE OTHER FIGURE: (\w+)/gm)].map((m) => m[1]))].sort().join(" ");
      resolve({ name, log, code, published: Boolean(written), shown, range: written.includes("بين 15% و22%"), filed: written.includes("https://example.com/other"), invented: written.includes("47.3"), revisions, heard: /^WRITER ASKED, with/m.test(log) });
    });
  });
}

let failures = 0;
function check(name, result, want) {
  const got = Object.fromEntries(Object.keys(want).map((k) => [k, k in result ? result[k] : null]));
  if (JSON.stringify(got) === JSON.stringify(want)) return console.log(`ok   ${name}`);
  failures += 1;
  console.log(`FAIL ${name}\n     got  ${JSON.stringify(got)}\n     want ${JSON.stringify(want)}\n${result.log.split("\n").filter((l) => l.trim()).slice(-14).map((l) => `     | ${l.slice(0, 200)}`).join("\n")}`);
}
const says = (result, re) => ({ ...result, said: re.test(result.log) });

try {
  const [clean, unread, twice, lost, noReader, limit, mendLost, analysis, analysisTwice, disputed, unused] = await Promise.all([
    run("clean", "lesson", (d) => ({ critic: [critic("publish", 9)], cold: [cold(d, "كله")] })),
    run("unread", "lesson", (d) => ({ critic: [critic("publish", 9), critic("publish", 9)], cold: [cold(d, "بعضه", 3), cold(d, "كله")], writer: ["good", "good"] })),
    run("twice", "lesson", (d) => ({ critic: [critic("revise", 7, "العنوان الفرعي الأول مبهم"), critic("publish", 9)], cold: [cold(d, "كله"), cold(d, "كله")], writer: ["good", "spoilt", "good"] })),
    run("lost", "lesson", (d) => ({ critic: [critic("revise", 7, "العنوان الفرعي الأول مبهم")], cold: [cold(d, "كله")], writer: ["good", "spoilt", "spoilt"] })),
    run("no-reader", "lesson", () => ({ critic: [critic("publish", 9)], cold: [{ fails: "no answer" }] })),
    run("limit", "lesson", () => ({ critic: [critic("publish", 9)], cold: [QUOTA] })),
    run("mend-lost", "lesson", (d) => ({ critic: [critic("revise", 7, "العنوان الفرعي الأول مبهم"), critic("revise", 8, "الجملة الأخيرة تعيد ما سبقها")], cold: [cold(d, "كله"), cold(d, "كله")], writer: ["good", "good", { fails: "no answer" }] })),
    run("analysis", "analysis", (d) => ({ critic: [critic("revise", 7, "العنوان الفرعي الأول مبهم"), critic("revise", 8, "الجملة الأخيرة تعيد ما سبقها")], cold: [cold(d, "بعضه", 1), cold(d, "لا", 2)], writer: ["good", "good", "good"] })),
    run("analysis-twice", "analysis", (d) => ({ critic: [critic("revise", 7, "العنوان الفرعي الأول مبهم"), critic("publish", 9)], cold: [cold(d, "كله"), cold(d, "كله")], writer: ["good", "spoilt", "good", "good"] })),
    run("disputed", "analysis", (d) => ({ passage: PASSAGE, spoilt: ranged(d), critic: [critic("publish", 9), critic("publish", 9)], cold: [cold(d, "كله"), cold(d, "كله")], writer: ["spoilt", "spoilt"] })),
    run("disputed-unused", "analysis", (d) => ({ passage: PASSAGE, critic: [critic("publish", 9), critic("publish", 9)], cold: [cold(d, "كله"), cold(d, "كله")], writer: ["good", "good"] })),
  ]);
  check("a lesson its critic passes and its lay reader follows goes out as written", clean, { code: 0, published: true, revisions: 0 });
  check("one the critic passes and the lay reader does not follow is revised, with what stopped him", unread, { code: 0, published: true, revisions: 1, heard: true });
  check("a figure of no source is corrected in a second turn, and does not go out", says(twice, /one more correction before the piece is lost/), { code: 0, published: true, invented: false, revisions: 2, said: true });
  check("still there after the second, it costs the piece", says(lost, /rejected after revision/), { code: 0, published: false, revisions: 2, said: true });
  check("a lay reader who gives no answer costs nothing", noReader, { code: 0, published: true, revisions: 0 });
  check("a spent allowance puts the piece off, and says so", says(limit, /deferred: the model's allowance is spent/), { code: 0, published: false, said: true });
  check("a last mend that fails leaves the reviewed draft", says(mendLost, /mend failed .*the reviewed draft goes on/), { code: 0, published: true, revisions: 1, said: true });
  check("an analysis on one story is revised, mended for its reader, checked and written", says(analysis, /precheck analysis .*: clean/), { code: 0, published: true, revisions: 2, heard: true, said: true });
  check("and corrected in a second turn as a lesson is", says(analysisTwice, /one more correction before the piece is lost/), { code: 0, published: true, invented: false, said: true });
  // The remittance-ban analysis of 28 December argued from 15% of households; a source of its own story gave 40 to 60.
  check("a figure one of the story's sources disputes reaches the editor, the writer, the critic and the last check, and the piece may give both", disputed, { code: 0, published: true, shown: "checker critic editor writer", range: true, filed: true });
  check("the other outlet is not filed under a piece that takes nothing from it", unused, { code: 0, published: true, shown: "checker critic editor writer", range: false, filed: false });
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
console.log(failures ? `\n${failures} check(s) FAILED` : "\nall checks passed");
process.exit(failures ? 1 : 0);
