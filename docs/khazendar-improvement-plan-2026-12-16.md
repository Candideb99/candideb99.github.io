# Khazendar | A reader’s path from news to understanding

**Improvement plan for Claude Code · 16 December 2026 · Private preview**

**Keep the five news sections.** Give the reader an easier way to understand a number, find the explanation behind it and follow the next release. Start on article pages. The strongest new feature is a searchable Arabic guide to economic concepts built from the explanations خازندار already publishes.

Consider the [Egypt inflation report](https://khazendar.pages.dev/articles/egypt-urban-inflation-slows-nine-month-low-e8bbed/). Annual urban inflation slowed from 13.9% to 12.7%, yet prices rose 0.7% in October. The story already explains how both can be true. Make that quality easy to find from search, the inflation topic page and the next relevant news story. The five desks already share a daily budget of at most 20 news stories. A sixth desk would have to earn its place from the same supply.

## 1. Give Claude this first assignment

> Read this plan and the project instructions. Read §3 for context and report the current publication dates without intervening. Implement §4A only. Identify the version you are working on and protect all existing local changes. Reproduce the Emaar case, add a failing regression test, fix the shared article component locally and prove the link appears exactly once on short and long stories, on a phone and desktop, with scripts enabled and disabled. Preserve the owner’s decisions and existing design. Run the project gate once the checkout is free. Return the changed files, before and after evidence, tests and remaining risks. Stop there. Leave the newsroom, content, schedules and deployment untouched. The rest of the plan is a prioritized backlog.

Use a separate Claude session or change set for each later assignment. For editorial changes, ask for a local demonstration against the cases in this plan before adopting a rule. No part of this document authorizes publishing.

| Order | Work | What a reader gains | Relative effort | Extra routine model calls intended |
|---|---|---|---|---|
| 0 | Verify publication status and reader-facing promises | Trust in dates and evidence | Small audit | 0 |
| 1 | Repair missing recommendations, then rank direct explainers | A reliable next read | Small, then medium | 0 |
| 2 | Improve headline scope, long conclusions and research openings | A clearer answer on the first read | Medium | 0, reuse existing passes |
| 3 | Pilot «دليل المفاهيم» and improve lesson examples | An answer in context and a route back to the news | Medium | 0 |
| 4 | Improve photo retrieval for markets and technology | More relevant pictures where coverage is weakest | Medium | Hold the current search budget |
| 5 | Test Arab release calendars, then link releases to coverage | A reason to return on the right day | Medium | 0 for calendar parsing |
| 6 | Test one reader need within existing topics | Evidence for any future category decision | Small experiment | 0 |

Effort is a planning judgment. Targets below are proposed tests for an individual change. None changes article publication criteria.

## 2. What the audit found

I used Git snapshot `9b7cd42b` from `pages/main` and checked the deployed HTML at [Khazendar](https://khazendar.pages.dev/). Its [latest page](https://khazendar.pages.dev/latest/) ended on 24 November 2026. The comparison window is the preceding 30 complete UTC days, **25 October through 23 November**, inclusive. The archive contained 731 items. The window contained 365 items, including 304 news stories, 26 explainers and 26 analyses. The counts describe the available reporting and how it appears on the site. Reader demand is still unmeasured.

| News desk | Stories | No photo | Share without a photo | Alt text marked «تعبيرية» |
|---|---:|---:|---:|---:|
| الاقتصاد | 114 | 14 | 12% | 24 |
| الطاقة | 68 | 11 | 16% | 13 |
| الشركات | 48 | 12 | 25% | 12 |
| الأسواق | 41 | 16 | 39% | 8 |
| التكنولوجيا | 33 | 11 | 33% | 3 |
| **Total** | **304** | **64** | **21%** | **60** |

- **Links.** For each of the 26 explainers, I checked the first news article in its sources for a link back. The deployed HTML had 14 links eligible for inline placement, six on other cards, one hidden inline link and five absent links. Eligibility was inferred from the page markup and placement code. A citation alone does not establish that the lesson is a good recommendation.
- **Arabic.** Of 274 full news reports, 74 had a «لماذا يهمّ» passage with more than 35 whitespace-separated words between sentence breaks, counting Arabic semicolons as breaks. Seven exceeded 45. These are candidates for reading aloud. A length count cannot judge the prose.
- **Teaching.** Across the full archive, 53 explainers and one idea piece contained 206 glossary entries with 196 distinct label strings. Several labels have more than one context. There is enough material to test a guide without asking the writer to generate a dictionary.
- **Regional balance.** Region labels appeared on 130 Gulf stories, 39 Egyptian stories and five Maghreb stories. Regions overlap. The calendar snapshot had 11 schedule sources and none from Arab institutions. The small Maghreb sample justifies examining the news supply before changing the menu.
- **Evidence.** 303 of 304 news articles listed multiple source items. The remaining one covered the FAO’s own index. The pipeline checks reporting origins separately. Multiple URLs can come from one institution or one wire. I found no reason in these counts to weaken or raise the gate.

The public HTML and content scans are separate from a **clean rebuild on 16 December**. The project gate passed on that isolated snapshot, including Astro checks, the production build and the built-site checks, with 1,480 pages. Date-dependent recommendations can change between builds.

## 3. Check freshness and trust before expanding

**First establish whether the pause is intentional.** The site was configured private, and both the deployed latest page and the remote branch stopped in November. That establishes a date gap. The reason is unknown. The local `rebuild` branch had uncommitted changes and was two commits ahead of, and 40 behind, the tracked branch. Recheck these facts before editing. Do not reset, stash, merge, switch providers, start paid runs or resume a schedule on this evidence.

1. In the Control Room compare the owner’s pause setting, last successful news run, last attempted run, last deploy, newest article and the market and calendar timestamps. If paused, respect it. If unexplained, show the first missing step and the existing alert that should have caught it. Check `scripts/news-clock.mjs` and `scripts/editor-precheck.mjs` before proposing another monitor.
2. Preview an old build with and without JavaScript. Check the [market board](https://khazendar.pages.dev/markets/data/), strips, [agenda](https://khazendar.pages.dev/calendar/) and home page. An old build must not suggest a price was just refreshed. Prefer an absolute timestamp in static markup, enhanced to relative time on the client where needed. Keep instrument times distinct from the board refresh. Preserve delayed-data notices and all motion.
3. Reconcile [المصادر والمنهجية](https://khazendar.pages.dev/methodology/) with actual behavior. It makes absolute claims about rounding and finding every number in the sources. Compare those with house rules for approximate large counts, computed results and explicitly assumed lesson inputs. Explain how readers can tell the difference. Keep the independent-origin rule, attribution, corrections, byline and end disclosure intact.

**Acceptance** — Document the timeline with evidence or mark the unknowns. Use an old-build fixture, a failed refresh and an intentionally paused run. An old quote should carry the right date even before scripts load. Keep launch and resumption entirely with the owner.

## 4. Make the right explanation reachable

### A. Fix the recommendation that disappears

Reproduce on [Emaar’s proposed purchase](https://khazendar.pages.dev/articles/emaar-properties-offer-emaar-development-full-control-c3b92d/) and [the explanation of the minority buyout](https://khazendar.pages.dev/articles/why-emaar-buys-out-minority-shareholders-emaar-development-3bc2ac/). The news page contains three body paragraphs. Its only link to the explanation in `main` sits in an aside hidden by CSS.

In `src/pages/articles/[slug].astro`, the first related article is reserved for the inline aside. The rail takes `more.slice(1)`. The placement script returns on fewer than five paragraphs, leaving the first item hidden. The December rebuild reproduced this general pattern on **25 of the 263 news pages in the sample that had an inline recommendation**. Of these, 24 were short stories. In each case the chosen destination appeared only once inside `main`. The existing choice to avoid an inline interruption on short stories makes sense.

- Render the first recommendation in the existing related list by default. Move that same item into the article only after finding a suitable paragraph. A server-rendered solution with the same fallback is also fine. Keep the hidden inline state separate from the visible list styling. Keep a single accessible link, preserve the list order and remove any empty label left behind.
- Keep the inline position after paragraph three when eligible. Keep a diagram or worked example beside its introducing paragraph. Leave the absence of related stories alone.
- Add a fixture for zero, one and several recommendations, three and five body paragraphs, a segmented lesson and scripts disabled. Inspect visibility and keyboard access. A passing count of HTML links missed this fault.
- **Pass when** every selected first recommendation in this test set has one visible destination, short articles remain uninterrupted and no duplicate appears in the rail, «المزيد» or ticker. Rebuild the same sample and report any remaining hidden links separately.

### B. Prefer a directly relevant explainer

Start with the [US growth story](https://khazendar.pages.dev/articles/us-economy-grows-third-quarter-ai-investment-fe5e9f/) and its [US–euro area comparison](https://khazendar.pages.dev/articles/us-eurozone-gdp-annualized-vs-quarterly-growth-90aa89/). The answer to the obvious comparison question exists. The news page lacked a direct link to it during the audit.

1. In `src/lib/articles.ts` use the internal article references already read by `citedStories()`. Construct a reverse map once per build. Keep the existing `related()` and `onTheSameTopic()` ranking as the fallback.
2. Consider a lesson when it cites this story and answers a question about its main event or measure. Start with one-story citations and high-confidence matches on the central subject. A secondary citation, country or shared broad tag is insufficient. Suppress ambiguous, unavailable or superseded matches. Preserve the existing exclusion lists.
3. Put at most one qualifying lesson in the existing recommendation space and use the label «شرح مبسّط» where useful. Keep link text descriptive. For a dated lesson, make its date visible. Do not generate alternative claims for the link.
4. Review the five missing pairs in §10 and ten unrelated pairs that mention the same company, country or market. A story about Emaar’s quarterly sales should not trigger the buyout explanation on the company name alone. Report the useful matches recovered and every wrong match. Avoid forcing 26 out of 26.

**Design constraint** — No new row above the cover or above the article lead. Use the existing rule, type tokens and link treatment. On phones the reader should reach the lesson without opening the menu.

## 5. Improve the Arabic where meaning gets lost

Keep the existing Arabic voice, desk notes, copy desk, critic and fact checks. Prioritize three editorial problems. The examples below are **test cases only**. Never paste them into production prompts or hand-edit published articles.

### A. Keep the decisive condition in the headline

The [Taiwan news story](https://khazendar.pages.dev/articles/taiwan-expands-short-selling-curbs-stocks-8b10d3/) names restrictions. Its [explainer](https://khazendar.pages.dev/articles/taiwan-short-selling-ban-why-stocks-may-keep-falling-d364f9/) opens its headline with «منعت تايوان البيع على المكشوف». The lead narrows the measure to short sales below the previous close. A reader seeing the card alone could understand a blanket ban.

**Proposed explainer headline**

> لماذا قد تهبط الأسهم رغم تشديد تايوان قيود البيع على المكشوف؟

**Proposed supporting line**

> حظرت تايوان البيع على المكشوف بأقل من سعر الإغلاق السابق، وبقي بوسع مالكي الأسهم بيعها بأي سعر يقبلونه.

Run the headline, supporting line and lead against one question in the existing review. **Could the headline be false while the qualified sentence in the body is true?** Check against the source-backed notes. Test partial bans, proposals awaiting approval, an effective date in the future, a subset of households and a forecast conditional on a price. Include correct controls so the critic can leave sound copy alone. Look at cards, truncated summaries and final repairs, since a qualification can disappear after review.

### B. Let «لماذا يهمّ» explain one consequence

The [Morgan Stanley story](https://khazendar.pages.dev/articles/morgan-stanley-upgrades-uae-equities-overweight-533d13/) explains the bank’s relative recommendation in its body. The final passage carries the index level, interpretation and a geopolitical condition in one long sentence. Try this reading of the same premises in a test fixture.

> بلغ مؤشر سوق دبي أعلى مستوياته منذ فبراير، حين اندلعت الحرب. وقد يكون صعوده استبق بعض التحسن الذي يتوقعه مورغان ستانلي. أما فرص تحقيق مكاسب إضافية فقد تتسع إذا ظهرت دلائل أخرى على انحسار التصعيد.

Ask the desk to retain the observable fact, separate the inference where needed and keep the condition attached. Leave a strong single sentence intact. Avoid a fixed three-sentence template. Use [the Egypt inflation report](https://khazendar.pages.dev/articles/egypt-urban-inflation-slows-nine-month-low-e8bbed/) as a positive control for explaining a distinction beside the number. Preserve short news without this box.

### C. Give the research finding the opening

Six of the eleven research readings in the archive have leads of at least 60 whitespace-separated words. The [oil and core inflation reading](https://khazendar.pages.dev/articles/oil-prices-core-inflation-fed-study-d9df4b/) places four bilingual author names between the opening verb and the finding. Test a finding-first opening.

> وجد باحثون في مجلس الاحتياطي الفيدرالي أن غلاء النفط بات يمتدّ منذ الجائحة إلى أسعار سلع وخدمات خارج قطاعي الطاقة والغذاء في الاقتصادات المتقدمة الكبرى. وكان هذا الأثر شبه معدوم قبل الجائحة.

Put full Arabic and Latin author credits immediately after the finding in the existing prose, preserving affiliations, method and caveats. Inspect the writer schema, revision prompt and `missingAuthors()` together. The prompt mentions a first-author shortcut for longer lists and the helper scans both lead and body. Make the desired credit policy consistent across them. Never lose coauthors as a side effect of shortening.

**Implementation and evaluation**

- Inspect `pipeline/lib/editorial.mjs`, `write.mjs`, `copydesk.mjs`, `style.mjs` and `verify.mjs`, then trace the final repair path in `pipeline/run.mjs`. Locate the stage responsible before changing it. Keep the prompt short. Count each suspected pattern across the archive and comparable Arabic reporting before proposing a new rule.
- Start with the existing `scripts/editorial-eval.mjs` fixtures, then a small blind comparison of 12 unseen pieces spanning reports, briefs, lessons and research. Ask which version better conveys who is affected, the comparison, cause or limitation, and what remains uncertain. Record wins, ties, losses and the words that caused each judgment.
- For a pilot, look for at least eight clearer versions in 12, no new unsupported claim, no changed figure, lost condition, false attribution or missing credit. Any factual regression sends the experiment back for revision. Treat a small or same-model review as directional. Repeat on a different batch before keeping a prompt change. These criteria apply to the experiment alone.

## 6. Build a searchable Arabic guide to economics

### «دليل المفاهيم» inside «مدخل إلى علم الاقتصاد»

Give readers a second way into the [learning hub](https://khazendar.pages.dev/explainers/). The existing page answers “what’s new?” The guide would answer “what does this term mean in the story I’m reading?”

**A first version people can use**

1. Start with about 12 terms already taught. Candidate searches include «التضخم الأساسي»، «عائد السند»، «عبء الضريبة»، «البيع على المكشوف» and «العائد الحقيقي». Choose the rest by how often they arise in news and how clearly one existing lesson explains them. Verify every label against the archive. Keep a small tested mapping of spellings and exact equivalents.
2. Build an index from the glossary entries in `keyFacts` for `explainer` and `idea` only. Store a stable ID, display term, aliases and destination. Prefer a link to the lesson’s own definition with enough surrounding prose to understand it. Use stable anchors on the existing glossary. Ensure the mobile and desktop variants do not duplicate IDs or send readers to hidden content.
3. Link the guide from the learning hub and surface an exact concept match in [search](https://khazendar.pages.dev/search/). Reuse the current Pagefind and spelling logic. When a standing topic already exists, put the explanation on that page or link to it from the result. Keep one canonical destination per purpose. Avoid creating 196 thin pages.
4. Use plain, alphabetically grouped links with a short topic qualifier where needed. Leave results navigable by keyboard and by ordinary links without a script. Keep the existing article body free of automatic pop-ups and extra underlining.
5. Handle ambiguity explicitly. All three archived entries named «العقود الآجلة» describe oil. A search about equities must not receive an oil-specific definition as a universal one. A safe label is «العقود الآجلة في سوق النفط». A source article that goes away takes its derived entry with it.

**Reader test** — From a phone, find what core inflation excludes, why a bond’s yield can rise as its price falls, and which trades Taiwan restricted. A reader should reach a relevant explanation within two actions from the learning hub or search results and return to the originating story with Back. Test Arabic spelling variants, an unknown term and ambiguous matches. Check how it behaves with an empty archive after launch.

### Make examples answer the question in the headline

The site already has diagrams, worked calculations, glossaries, official series and data tables. Preserve this investment. The November fixes already added products and mixed assumed and reported inputs to worked examples. Test whether the explanation chooses the **right quantity** and shows why it matters.

- **Comparison.** In the US–euro area growth lesson, one rate is annualized and one measures a single quarter. The useful step is to put both on the same basis. Label the period on both values and explain that compounding must be reversed. If the existing calculation library cannot express this, design a tested conversion with unit, precision and domain checks before showing a derived figure. Never let prose silently supply the result.
- **Mechanism.** In the [Saudi land-fee lesson](https://khazendar.pages.dev/articles/why-saudi-white-land-fees-do-not-raise-prices-for-buyers-a37df8/), total land area and the quantity owners offer for sale are different. Explain that distinction before shifting the graph. The assumed holding period belongs next to the calculation. Avoid implying that a hypothetical discount predicts actual selling prices.
- **Pressure test.** Ask the existing reviewer what a reader could mistakenly infer from the diagram or worked answer. For the [gas-price lesson](https://khazendar.pages.dev/articles/why-european-gas-jumps-on-cold-forecast-4ef471/), a calculation of the quantity response to a price move does not, by itself, explain the size of that price move. If the evidence supports only a direction, explain the mechanism and leave the unsupported magnitude out.

Use `pipeline/lib/lesson.mjs`, `src/lib/worked.mjs`, `src/lib/lesson-layout.mjs`, `Diagram.astro` and `WorkedExample.astro`. Keep illustrations explicitly hypothetical and the story’s real figures tied to their sources. Do not require external citations for standard explainer definitions. Keep research readings tied to the open paper, analyses tied to Khazendar stories and idea pieces to their approved references.

**Later experiment** — If readers still confuse levels and rates, try one optional «جرّب بنفسك» example in a suitable lesson. Change a single explicitly assumed input locally and show how the answer changes. Keep the static calculation available without scripts. No personal data, saved values, advice or generated forecasts. Test it on one lesson type before building a library of calculators.

## 7. Improve image finding without lowering the standard

**Start with markets and technology.** Together they accounted for 27 of the 64 text-only stories in the sample. Evaluate the story match and the crop before celebrating a higher photo count. A missing picture may be the correct result.

The [US market sell-off](https://khazendar.pages.dev/articles/sp500-dow-enter-correction-ai-selloff-d281d3/) run considered an RBC trading floor identified as Toronto and rejected it. The [Absher story](https://khazendar.pages.dev/articles/saudi-digital-government-26-billion-riyal-savings-absher-8fd42f/) rejected unrelated airport and transit kiosks and server racks. These are useful **correct refusals**. See `pipeline/runs/2026-11-21T01-16-25-458Z.json` and `pipeline/runs/2026-11-22T23-29-05-084Z.json` in the baseline snapshot. The saved log retains only the last 150 non-feed lines. Earlier stories can lose their rejection history.

### Pilot in three steps

1. **Keep a compact per-story search record.** Add counts and reason codes to the existing run report before log truncation. For each tier record the number retrieved, distinct, eligible, viewed and selected, plus elapsed time and model calls. Distinguish no relevant supply, unreadable provider, rights unclear, geography conflict, forbidden reuse, mismatched subject, low visual quality and time limit. Do not save image bytes, private tokens, raw prompts or signed URLs in public logs. Expose the summary in the existing Control Room report.
2. **Improve candidate retrieval inside each existing tier.** For ten recurring entities, test verified Arabic, English and local-language names, the exact exchange, building, campus or operating site and the institution’s existing approved media source. Compare with current `arabicSearches()`, simplified queries and category search first. Add one bounded Wikimedia Commons search using a verified entity ID and [structured “depicts” queries](https://commons.wikimedia.org/wiki/Help:Search) when the ordinary search is weak. Treat metadata as a lead. Keep the current license, attribution, person, place, vision and caption checks. A source article’s photograph can guide a search without conveying permission to reuse it.
3. **Keep the cost fixed.** Deduplicate before fetching thumbnails. Cache permissible search metadata briefly by entity, place, provider and query, expire failures quickly, revalidate eligibility and reuse on every story, and preserve provider backoff. Allocate the new query within the existing time and candidate budget. Compare thumbnail availability and the subject visible in the actual square, wide and phone crops.

Preserve the search order. Start with the people who are the news, then the precise place, the subject shown by the sources, the writer’s searches and the subject in its country. If all fail, try a neutral frame, then run as text. Preserve `PLACE_RULE`, `placedAbroad()`, repeat windows in `photo-key.mjs` and the neutral «صورة تعبيرية» caption without a place. Keep the learning hub photo-free and the separate period-document exception confined to ideas. No generated art, bulk repicks, relaxed rights or new paid services.

**Trial** — Use 20 text-only cases, ten marked illustrations and ten successful specific photographs. Include the two refusals above. Replay available metadata or fixtures first, then try fresh queries only for unresolved cases. Classify independently as wrong, acceptable neutral, country-relevant, specific subject or exact event. Report retrieval failures separately. A proposed win is five clear upgrades among the first 30, no regression among the ten controls, zero wrong-country or unsupported-rights selections and no increase in routine vision calls. If the experiment fails, keep the diagnostic data and drop the costly query.

Primary files are `pipeline/lib/images.mjs`, `commons.mjs`, `photolibs.mjs`, `photo-key.mjs`, `pipeline/run.mjs`, `src/components/Photo.astro` and `scripts/images-selftest.mjs`.

## 8. Expand Arab coverage with evidence

### Pilot the Tunisian calendar first

[Tunisia’s Institut National de la Statistique](https://ins.tn/en/calendar) publishes the reference period beside the scheduled date. A read-only probe using Khazendar’s `readSource()` and a temporary parser returned four dated consumer-price entries from the page. That was **one successful fetch**. No dates were added. The project’s November notes document earlier trouble with Egypt’s central bank and Saudi Arabia’s script-rendered schedule. Recheck them only through permitted public schedules.

- Add an isolated source reader in `pipeline/lib/calendar.mjs` and fixtures in `scripts/calendar-selftest.mjs`. Parse the consumer-price row only. Distinguish the period in parentheses from the release day and skip the unlabeled historical cell. Exercise day/month order, year rollover, rescheduling, missing hour, malformed markup, duplicates and a failed fetch. Do not invent a time.
- Use the existing ingestion job, last-good-data rules, per-source freshness dates and attribution. Let `pipeline/calendar.mjs` generate the data. Check the home agenda, calendar and weekly input. Add no dates from memory. Confirm the page remains readable on separate scheduled checks before relying on it.
- Then prototype a connection between an event and the most recent comparable report. Match institution, geography, measure, reference period and statistical basis. A calendar date passing does not prove a release occurred. Link a result only when Khazendar actually covered it. When a matching report is missing, keep the normal calendar entry.
- For a later **«ما الذي تغيّر؟»** line on the inflation topic page, start with one series such as annual urban CPI in Egypt. Show the previous and current periods, the comparable rates and links to the two underlying reports. If one is nationwide, monthly, a forecast or a different index, omit the comparison. Use the existing chart/table family. Do not calculate from rounded headlines, invent a consensus or add another live feed.

### Decide which categories deserve space

| Candidate | Decision | Evidence needed before expansion |
|---|---|---|
| **تكلفة المعيشة** | First editorial pilot inside الاقتصاد. Start with a link from التضخم والأسعار to a filtered view of existing reporting. | Include dated changes to food, rent, wages, transport fares, household energy and relevant benefits. Exclude generic central-bank speeches and commodity moves without a documented household effect. |
| **الشحن البحري والموانئ** | Test a separate fixed subtopic only if «الطيران والنقل» makes relevant stories hard to find. | 14 news items carried the exact tag «الشحن البحري». The site already maps it to transport. Check each story’s main event, avoid mirrored pages and keep one canonical URL. |
| **المغرب العربي** | Improve the supply for its existing regional page. | For each country, compare material releases available, readable, sent to selection, selected, rejected and published. Start with Tunisia and Morocco. Verify the impact of the late-November source changes over a fresh window. |
| **الذكاء الاصطناعي، العقارات، البنوك، سوق العمل** | Keep the current subtopics. | First test whether Arabic search aliases and menus lead readers to the right destination. |
| **Sports, defence, personal investing and opinion** | No standalone expansion. | Keep sports business and defence economics in their existing economic desks. Keep analysis labels and avoid advice and invented outside voices. |

For the cost-of-living pilot, replay eight weeks without changing assignments, then observe fresh intake for four weeks when the newsroom is active. As a proposed editorial test, look for at least two distinct useful events in six of eight weeks, across at least two Arab markets overall. Check 20 matches for relevance and record overlap with the existing inflation page. If the view repeats the same stories or cannot refresh, keep a search shortcut. These tests inform the owner’s decision. Leave `MENU_MIN`, `MENU_DAYS`, section weights, quotas and publication rules untouched.

Start with `src/data/topics.json`, `src/lib/topics.ts`, `src/pages/topics/[section]/[topic].astro`, `src/lib/regions.ts`, `scripts/coverage.mjs` and `pipeline/lib/select.mjs`. Do not buy volume by filling quiet days with marginal stories.

## 9. Websites worth studying

Use these as precise assignments. Read each page on a phone, identify the editorial decision, then recreate the benefit in Khazendar’s own Arabic and design.

| Reference | What to study | Apply it to Khazendar |
|---|---|---|
| [الشرق الأوسط — تباطؤ التضخم ومعيشة الأسر](https://aawsat.com/العالم-العربي/شمال-افريقيا/5294832-لماذا-لا-يلمس-المصريون-نتائج-تباطؤ-مؤشرات-التضخم؟) | The difference between the national conversation and what households experience. | Ask what changed in a bill or purchasing power. Use actual evidence. Never fabricate a family, interview or street scene. |
| [الشرق Bloomberg — صباح الشرق](https://assets.asharqbusiness.com/newsletters/newsletter-daily-2026-10-11-3.html) | The Egypt paragraph contrasts a slowing annual rate with a faster monthly rate. | Put the time basis beside each number, then explain the apparent contradiction in plain Arabic. |
| [EnterpriseAM Egypt — urban inflation](https://enterpriseam.com/egypt/2026/09/13/urban-inflation-unexpectedly-slowed-to-14-5-in-august/) | The report distinguishes the surprise, underlying inflation and offsetting food and electricity changes. | Compare actual, prior and expected only when the sources provide comparable figures and identify whose expectation it was. |
| [CORE Econ — The effect of a tax](https://books.core-econ.org/the-economy/microeconomics/08-supply-demand-12-effect-of-tax.html) | The reader follows who pays, what changes on the graph and a question that tests the mechanism. | Pair one worked example with the diagram and let the reader check one assumption. |
| [Our World in Data — consumer price index](https://ourworldindata.org/grapher/consumer-price-index) | Definition, unit, data origin and processing are easy to inspect. | Put units and periods on charts, distinguish source figures from computed ones and keep the accessible table. |
| [Wikimedia Commons — structured search](https://commons.wikimedia.org/wiki/Help:Search) | Search by depicted entity as well as words in a title. | Test metadata retrieval against the existing search on the same subjects. Verify every image independently. |
| [Institut National de la Statistique — release calendar](https://ins.tn/en/calendar) | A release date and the month being measured occupy different fields. | Carry that distinction from collection to the Arabic agenda and the later report. |

## 10. Verification and handoff

### Five pairs to inspect

Each row is a deployed news page whose main HTML lacked a link to the corresponding explainer at the time checked. Review the match before promoting it. Archive slugs remain useful fixtures if the preview content is cleared.

| News | Candidate lesson |
|---|---|
| [إنفيديا والتحقيق](https://khazendar.pages.dev/articles/nvidia-shares-drop-sec-accounting-probe-22840b/) | [أثر التقارير في سعر السهم](https://khazendar.pages.dev/articles/why-nvidia-stock-fell-on-accounting-probe-reports-cc423b/) |
| [توقعات فائض النفط](https://khazendar.pages.dev/articles/iea-oil-market-surplus-gulf-exports-104e86/) | [الفائض وتعطّل الملاحة](https://khazendar.pages.dev/articles/oil-surplus-despite-hormuz-mines-explained-276601/) |
| [تراجع برنت](https://khazendar.pages.dev/articles/brent-falls-below-95-midterms-iran-bets-098597/) | [تفسير حركة النفط بعد الانتخابات](https://khazendar.pages.dev/articles/why-oil-fell-8-percent-after-democrats-won-congress-f3a65b/) |
| [انكماش الاقتصاد السعودي](https://khazendar.pages.dev/articles/saudi-economy-contraction-slows-third-quarter-aba15b/) | [سعر النفط والناتج الحقيقي](https://khazendar.pages.dev/articles/oil-above-110-why-saudi-economy-shrinks-real-gdp-27e011/) |
| [نمو الاقتصاد الأمريكي](https://khazendar.pages.dev/articles/us-economy-grows-third-quarter-ai-investment-fe5e9f/) | [اختلاف طريقة القياس عن منطقة اليورو](https://khazendar.pages.dev/articles/us-eurozone-gdp-annualized-vs-quarterly-growth-90aa89/) |

### How to reproduce the measurements

Read `content/articles/*.md` at the pinned revision as YAML frontmatter. Exclude drafts. Filter `publishedAt` from `2026-10-25T00:00:00Z` inclusive to `2026-11-24T00:00:00Z` exclusive. Count news by `section`, missing `image` and `image.alt` containing «تعبيرية». These counts describe metadata. Visual accuracy and image availability require separate checks.

For prose, exclude `format: short` and split `whyItMatters` on `/[.!؟؛]\s+/u`. Count glossary labels literally over the whole archive. For the 26 link checks, use the first source resolving to internal news for each explainer. Search only `main` in the delivered HTML. Separately, on the rebuilt news pages, check the selected inline destination, duplicates and the actual paragraph-placement condition. Record the build date. Treat a short article with a hidden first choice as a presentation problem even when the link URL works.

### Rules for every implementation session

- Read `AGENTS.md`, `CLAUDE.md`, `README.md`, `PRODUCT.md`, `DESIGN.md`, `STYLE.md` and the relevant dated `.claude/rules/` notes. Prefer the code graph for discovery. Compare against actual files in the chosen revision. Where older documents disagree about the front page, leave the owner’s current behavior intact.
- Keep the rotating six-second cover, its five numbered headlines in a row, requested moving strips and pause behavior. Preserve RTL, Western digits, house fonts and colors, the logo, short-story format, byline خازندار, end disclosure and privacy setting. Keep «لماذا يهمّ» separate at the end where applicable. No public model names, new accounts, fake popularity lists, opinion columns or automatic summaries.
- Keep one event per news article, checked desk notes, independent origins or the official exception, one to five cited items, a fetched source body, publication checks, copy desk, critic, revision rules, thresholds, retry rules, caps and second look. Never bulk-edit the archive, hold published stories, alter generated market/calendar JSON, change providers or enable new paid services. Fix the source for future work.
- Reproduce each issue and add a failing self-test before the fix. For UI work compare 360, 390, 768 and 1366 px, light/dark, keyboard, enlarged text, reduced motion and scripts off. Check signs, percentages, Arabic wrapping, chart labels and added weight. Preserve page speed. Test with a sparse archive as well as the full one.
- Use offline tests first. Keep scratch work in the system temp folder. Before any model-backed preview check allowance, reuse existing evidence and stop on a limit refusal. For authorized editorial tests use `node pipeline/run.mjs --dry-run --limit=3 --text-only --writing-audit --preview=<system-temp-directory>`. Use the separate reader evaluation only when the cost is justified. Never treat a single run as proof. Do not invoke live publishing.
- Run `node scripts/gate.mjs` alone, with no competing gate or build in that checkout. Read the actual exit code. Report exactly what passed, what remains untested and how to undo the small change. No push, launch or schedule change.

### First review with readers

While the site is private, use a small optional pilot with five consenting Arabic readers if available. Include frequent market readers and people who follow only the major economic headlines. Use two comparable stories and alternate which version each reader sees first. Observe whether they can give the correct comparison, identify the decisive condition and find the explainer unaided. Record failed tasks and the wording that confused them, without collecting identities or adding analytics. A five-person test can uncover problems. It cannot establish demand across the region.

**Decision after the first cycle** — Keep the changes that help readers answer three questions accurately. What changed? What does the number mean? Where can I follow it next? If a new section cannot answer one of those questions better than a current page, leave it out.
