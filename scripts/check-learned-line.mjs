#!/usr/bin/env node
// Every finished job says, in its pull request, what was learned and where that was saved (LPL #104, owner 2026-12-23).
//
//   **Learned:** <what>. **Saved:** <file, issue or link; or "the private brain">
//   **Learned:** none, because <why there was nothing to keep>
//
// Reads the pull request from GITHUB_EVENT_PATH. It can only see that the line is there and names a place; whether the
// place holds the lesson is for whoever reads it. Used by .github/workflows/learned-line.yml, here and in ChurchConnect.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const HOW = `Add one line to the pull request description (editing it runs this check again; the newest
"learned" run counts, an older red one stays in the list):

  **Learned:** <the decision, result or lesson>. **Saved:** <file, issue or link>
  **Learned:** none, because <why there was nothing to keep>

In a public repo keep private details out: write "**Saved:** the private brain", with no private link or note name.
If the job changed one of Lincoln's decisions, update that app's page once this is merged:
  node scripts/decision-index.mjs --keep-others --out <LPL checkout>/knowledge/decisions <this repo's checkout>   (from AppEngine)`;

const PLACE = /https?:\/\/\S+|#\d+|[\w.-]+\/[\w./-]+|\b[\w-]+\.(?:md|mdx|json|ts|tsx|js|mjs|py|sql|yml|css)\b|\b(?:private brain|this (?:pr|pull request|file)|CLAUDE|AGENTS)\b/i;
const PRIVATE = /life-produces-life-source-of-truth\/(?:blob|tree|raw|issues|pull)|knowledge\/(?:inbox|decisions)\/[\w-]+/i;

/** What is wrong with a pull request description, or null. */
export function learnedProblem(body, { isPublic = false } = {}) {
  const text = (body ?? '').replace(/<!--[\s\S]*?-->/g, '');
  const start = /^[ \t>*_-]*learned\b[*_ \t]*:[*_ \t]*/im.exec(text);
  if (!start) return 'The description has no "Learned:" line.';
  // The line may wrap; it ends at a blank line, a heading or a checklist.
  const said = text.slice(start.index + start[0].length).split(/\n\s*(?:\n|#|- \[)/)[0].replace(/[*_]/g, '').replace(/\s+/g, ' ').trim();
  if (isPublic && PRIVATE.test(said)) return 'This repo is public and the "Learned:" line points into the private one.';
  // Only a plain "none" counts: "No retries happen when..." and "None of the scans..." are lessons and need a place.
  const none = /^(?:none|nothing(?: new)?|n\/a)(?:\s*$|\s*[,.:;(\u2013\u2014-]+\s*(?:because|since|as)?\s*|\s+(?:because|since|as)\s+)(.*)$/i.exec(said);
  const split = /\bsaved(?: in| to)?\s*:\s*/i.exec(said);
  if (none && !split) return none[1].length >= 10 ? null : 'The "Learned:" line says none but not why.';
  if (!split) return 'The "Learned:" line does not say where it was saved ("Saved: ...").';
  if (said.slice(0, split.index).trim().length < 10) return 'The "Learned:" line does not say what was learned.';
  return PLACE.test(said.slice(split.index + split[0].length)) ? null : '"Saved:" does not name a file, issue, link or the private brain.';
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { pull_request: pr, repository } = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
  const problem = learnedProblem(pr.body, { isPublic: repository.private === false });
  console.log(problem ? `${problem}\n\n${HOW}` : 'The description says what was learned and where it was saved.');
  process.exit(problem ? 1 : 0);
}
