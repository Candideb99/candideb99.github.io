---
paths:
  - "pipeline/lib/disagree.mjs"
  - "pipeline/lib/{write,editorial,style,copydesk,verify,select,lesson,coldread,datacharts,ideas,exhibits}.mjs"
  - "pipeline/run.mjs"
  - "pipeline/ideas.json"
  - "pipeline/datachart.mjs"
  - "scripts/exhibits-selftest.mjs"
  - "src/components/{Diagram,WorkedExample,KeyFacts,Exhibit}.astro"
  - "src/lib/{lesson-layout.mjs,analysis.ts}"
  - "src/pages/explainers/**"
---

# Hub pieces, 4: from the first lesson on the cold reader's code

Goes on from writing-hub-pieces-3.md.

- The first live lesson on the code of 28 December (the owner: "do a newsroom run now and test"), «تداولات الأسهم السعودية عند أدنى مستوى في 16 عاماً، فهل خرجت الأموال منها؟», read whole beside its story. The path ran as built: the first draft followed whole by the lay reader and 8 from the critic; after the revision he followed part of it and the critic gave 10; the last mend took both their notes and nobody read it. Asked again on the printed page, he followed it whole, left nowhere, met no word he did not know, and retold the answer rightly. So a revision can cost him clarity while the critic's mark goes up, and the mend that hears both gave it back; one piece, n=1.
  - One fault, ours: «ولو كانت شركة في مثالنا توزع على كل سهم 5 ريالات» stood before any example. The mend had added a second example, as he asked for one, and our rule had an invented amount say «في مثالنا» without saying that the words point back to an example already told. Both prompts now say it (write.mjs, AN EXAMPLE YOU INVENT, and the line on invented examples in the lesson's own): a first or a second example opens on «ولنفترض» or «ولو». Seen by no test: it is the prompt's.
- **Where a story's own sources disagree**, 2026-12-28 (the owner: "Fix it"). The first live analysis on that day's code, on the ban on transfers to Somalia, argued that the loss falls on few families because 15% of households receive them; Al Jazeera, a source of the very story it rests on, gives 40 to 60%. The check before publication had marked it ("conflict") and the note stayed in the evidence. 119 of the 882 published pieces carry such a mark, and 45 of 123 explainers, analyses and reviews rest on one that does. `lib/disagree.mjs` reads the marks from the evidence, with no model call: under the story for the writer of every hub piece; to the editor who picks an analysis's question, when the two differ in a figure; and as a source of its own, the outlet's passage with its address, to the checks, the critic, the reviser and the last check. The rule: a disputed figure carries no step by itself; the step holds for both and gives both as a range or by institution, or rests on something else. Which outlet printed which is never told (the rule of 24 September). A price read at another hour, a rounding or another base is left alone: that is the model's to judge, since a third of December's marks are such.
  - The outlet is filed under the piece only when the text took its figure, and the list is then headed «المصادر». A figure is known by its company: the trial printed «ما بين 40 و60%» and filed nobody, since its story has a 60 of its own in «ما بين 60 و80%» of one bank's transfers.
  - One paid trial, the same question asked again: from its first draft it gave «من نحو 15% في مسح للبنك الدولي إلى ما بين 40 و60% في أرقام حديثة أوردها البنك. وأياً كانت النسبة…», the argument from few families was gone, and the critic held the sentence to the outlet's passage. n=1. The path is pinned in whole-piece-selftest.mjs, the cases in audit-dec28-selftest.mjs; the weekly's and the explainer's prompts were read once with a stand-in, and are pinned by neither.
  - Found in the trial and left: a sound sum was cut as "in no source", 16% of transfers that are 24% of output being 3.8% of output, half of what the analysis had been asked. Two causes: `derivedFigures()` (verify.mjs) knows no share of a share, and `rangeUnits()` (util.mjs) gives a range's first figure its unit only after «من» or «بين», so in «نحو 500 إلى 630 مليون دولار» the 500 is no amount and the 16% is not worked out either. `rangeUnits()` serves the copy desk's guard too: count over the archive before widening it.
