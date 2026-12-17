#!/usr/bin/env node
/**
 * Tells the owner the model refuses the newsroom's account, within minutes of the run it refused: an issue on the
 * repository, which GitHub mails to him (newsroom.yml, job `tell-owner`). Once per refusal: while the issue stands open
 * a later refused run adds nothing. The morning round keeps its text current and closes it once the model answers again
 * (scripts/editor-precheck.mjs). pipeline/lib/refusals.mjs has the case it was built on. `--dry-run` prints it.
 */
import { execFileSync } from "node:child_process";
import { ISSUE_MARK, accountRefused, lastAsked, refusalText, refusalTitle, refusingProvider } from "../pipeline/lib/refusals.mjs";
import { readReports } from "./news-clock.mjs";

const gh = (args) => execFileSync("gh", args, { encoding: "utf8" });
const report = lastAsked(readReports());
if (!accountRefused(report)) {
  console.log("the newest run that asked the model was answered; nothing to tell");
} else {
  const provider = refusingProvider();
  const title = refusalTitle(provider);
  const body = `${refusalText(provider, report)}\n\n${ISSUE_MARK} Close this issue once it is mended.`;
  if (process.argv.includes("--dry-run")) console.log(`${title}\n\n${body}`);
  else if (JSON.parse(gh(["issue", "list", "--state", "open", "--limit", "200", "--json", "title"])).some((i) => i.title === title)) console.log("the owner's issue is open already");
  else console.log(gh(["issue", "create", "--title", title, "--body", body]).trim());
}
