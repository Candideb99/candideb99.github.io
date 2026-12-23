# AGENTS.md — read this before touching anything

This project's rules and its owner's decisions are in `CLAUDE.md` (the rules), `PRODUCT.md`
(what the paper promises), `DESIGN.md` (the visual system) and `STYLE.md` (how the Arabic is
written and how the pages are organised, from the practice of the Arabic economics desks). Read all
four first. They bind every agent, Codex included.

## Decisions the owner made in person. Do not reverse them.

- **The cover rotates.** The owner saw the carousel research (fifteen of sixteen major sites use a
  still lead; NN/g and Baymard data) and chose rotation anyway, twice. It turns every six seconds,
  the pointer is the pause, and it turns even for readers with reduced motion (the fade alone is
  dropped). Do not make it static. **Its tabs are the five headlines, numbered, in a row under the
  stage** (the owner's yes, 2026-09-27, to the first-screen change: they replaced the small round
  dots inside the photograph, his earlier choice, which showed one headline of the day's five). Do
  not put the dots back. On 2026-10-23, when the cover headline moved across the stage, he was shown
  the five as a list beside the photograph and kept the row ("Keep the five numbered headlines in a
  row under the stage"). Do not move them into a list.
- **The news bar moves.** The owner asked for a moving strip. It scrolls by whole pixels so the
  text stays sharp and holds under the pointer, keyboard focus and a finger. Do not make it static.
  **Since 2026-09-28 it is «آخر الأخبار» on every page, the front included**: the eight newest news
  stories, each with its age. The front had run its own strip, «أيضاً على خازندار» (the stories not
  already on its first screen, each with its section); the owner saw the two side by side, asked "is
  this a bug?" and chose one strip everywhere, knowing some of its headlines also stand in the cover
  below. Do not bring the front's own strip back.
- **An online news website, not an online newspaper** (the owner, 2026-09-23: "avoid using wordings
  that hint that my website is a paper newspaper like العدد/issue"). The look keeps its printed
  register; the words never make it a paper: no issue number, no العدد، الطبعة، صحيفة/جريدة about
  itself, no "in this issue". The site names itself خازندار (or الموقع). The date line carries the
  Gregorian and the Hijri date instead of an issue number. `style.mjs` refuses صحيفتنا/هذا العدد in copy.
- **The AI disclosure stays at the end of the article**, after the sources, and the byline reads
  خازندار. On 2026-09-22 the owner declined a «تحرير آلي» label beside the date. Do not move it up
  without his yes. **The model names are not printed** (2026-09-23: «remove such things from the
  news»); they stay in the article's data.
- **Photographs match the story's geography** whenever the file says where it was taken (2026-09-23,
  a Finnish filling station on a US diesel story). The rule is `PLACE_RULE` and the code check
  `placedAbroad()` in `pipeline/lib/images.mjs`; do not relax either to fill a story with a picture.
  "If possible" is a tier, not a ban: when nothing from the story's country passes, a neutral frame
  (no signs, flags, landmarks or skyline) runs captioned «صورة تعبيرية» with no place in its caption;
  a story with neither runs as text. Never a photo that visibly shows another country.
  The desk's order is a cascade (2026-09-28, the owner: "same location of the news is priority"): the
  story's people when they are the news, then its own place at its most specific (the New
  Administrative Capital for Egypt's developers), then the subject of the sources' own photographs,
  then the writer's searches, then the subject in its country, then a neutral frame. Every step reads
  the whole story, not the headline, and the planner reads the sources' reports too.
- **The digest's headline stands on its own line** with its sentence beneath (2026-09-23: the
  sentence run on after the bold headline read as one confused line).
- **The publication gate** is: programmatic checks, the Arabic copy desk, the critic; one revision
  round; a second critic pass; publish when the verdict is not "reject" and the score is 6 or more.
  A first pass goes straight out only with a "publish" verdict, a score of 6 or more and no
  programmatic issue; anything else takes the revision round. A rejected story may be reselected
  once after 12 hours; a second rejection holds it for three weeks. A story is one event and cites
  at most five source items; it needs at least one fetched source body, not feed blurbs alone.
  A story is written from desk notes (checked facts, one event) and the critic scores real errors,
  not paraphrase; do not remove either stage, and do not let a menu, a story or a headline be
  assembled from a roundup of separate events.
  With the free models the critic returns "revise" with a list on nearly every first pass; a gate
  that demands a "publish" verdict with zero issues publishes nothing, which defeats the owner's
  purpose (a fully automated paper). Raising the bar is the owner's call, not an agent's.
- **Published articles are not retroactively "held".** A story that passed the gate of its day
  stays published. Retiring a story is an editorial act taken one story at a time with a reason
  (duplicates and stitched roundups were retired that way on 2026-09-12).
- **Explainers** are written from standard definitions with illustrative numbers labelled as such;
  they carry no external sources by design. **Analyses** draw on the paper's own recent stories.
  **Paper readings** cite the open-access paper. Do not require external sources for explainers.
- **Analyses are labelled by desk** (economic, markets, energy, companies, technology, defence and
  geopolitics) from the stories they cite; keep the labels so readers never mistake a geopolitical
  reading for an economic one. There are still no outside authors.
- **The daily budget** is at most four stories a run and twenty news stories a day (ten until the owner raised it on
  2026-09-24); the editor scores candidates on
  the news values in STYLE.md §2; one story is one event.
- **No literal translations, ever.** The copy desk and the banned list in `pipeline/lib/style.mjs`
  enforce it; fix the rule, never the article by hand.
- **The calendar** (`/calendar/`, the front's الأجندة module) is read from the institutions' own
  schedule pages by `pipeline/calendar.mjs`; never add a date from memory. The weekly review
  (`--mode=weekly`, Fridays) is written only from the paper's own stories and that calendar.
- **The market data** (strip, box beside the cover, glance band on الأسواق, the board at /markets/data/) comes only from
  `pipeline/markets.mjs`; the JSON is generated, never edited. Quotes are delayed and say so. Do not
  add a paid or keyed data source without the owner's yes.

## What you may do without asking

Run the pipeline in dry-run mode, fix a broken run, tighten a check that is demonstrably letting a
false fact through (show the case), improve the Arabic rules, add tests.

Before you hand work over, `node scripts/gate.mjs` must pass: it runs every self-test, `astro check`,
the build and the built site's checks (`npm run check` and `npm run build` are only two of its parts).
Read its own exit code, never a piped one, and never start it while another gate or build runs in the
same checkout. A fix for a fault comes with a test that runs the code and fails on the version before;
a test that only searches the source for a line proves nothing about what the code does.

## What needs the owner's explicit yes

Changing the publication threshold, holding or unpublishing groups of articles, removing motion
the owner asked for, adding readership counts or opinion columns (there are no readership data and
no outside authors; the paper's own voice is قراءات خازندار), pushing to the live repository.

## How the site publishes

A push to `main` of the `pages` remote publishes: Cloudflare Pages builds the live site
(khazendar.pages.dev) and GitHub Pages its mirror. The cloud newsroom commits to `main` on its own
schedule, so sync first (`scripts/sync.mjs`). Never force-push. Never
commit `.env` or any key. Scratch files go in the system temp folder, not the project.
