#!/usr/bin/env node
// The growth loop's issue-filing half: ask the detection engine what is wrong,
// then turn each new finding into a GitHub issue the agent council can pick up.
//
// This is the arrow that was missing. The council (agents/manifest.yaml) could
// already plan, build, review, fix and monitor — but its only input was Lincoln
// typing an issue. Now the input is measurement.
//
// The RULES are not here. They live in the growth-loop edge function, because
// evaluating them needs the service-role key and this repo is public. This side
// holds only GROWTH_LOOP_SECRET, which opens that one endpoint and nothing else.
//
//   node scripts/growth-loop.mjs              # analyse and print, change nothing
//   node scripts/growth-loop.mjs --apply      # persist findings + file issues
//   node scripts/growth-loop.mjs --apply --no-issues
//
// Governor (this runs unattended, so the limits are part of the design):
//   * a finding is filed at most once: a unique fingerprint in the database,
//     and a marker in the issue that a later run finds before filing again
//   * one open issue per problem: a later week's finding is added to it
//   * at most MAX_WRITES_PER_RUN issues or comments per run, so a bad week
//     cannot spam; the rest stay queued and come back next run
//   * APPENGINE_COST_GOVERNANCE_PAUSED=true records findings but files nothing
//   * it files ISSUES. It never edits code, merges, or deploys by itself.
//
// Exit code: 0 when every finding it tried reached GitHub and was recorded.
// 1 when any failed (the run goes red with the reason). Until 2026-12-20 a run
// that filed nothing still finished green (AppEngine #683).

import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { dispatch, outcome, MAX_WRITES_PER_RUN } from './growth-loop-dispatch.mjs';

const APPLY = process.argv.includes('--apply');
const NO_ISSUES = process.argv.includes('--no-issues');
const PAUSED = String(process.env.APPENGINE_COST_GOVERNANCE_PAUSED ?? '').toLowerCase() === 'true';

const ENDPOINT =
  process.env.GROWTH_LOOP_URL ??
  'https://uqhqulrqcygsmmzdzemx.supabase.co/functions/v1/growth-loop';
const SECRET = process.env.GROWTH_LOOP_SECRET;

if (!SECRET) {
  console.error('GROWTH_LOOP_SECRET is required.');
  process.exit(1);
}

async function call(payload) {
  const response = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'x-growth-secret': SECRET, 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`growth-loop ${response.status}: ${text}`);
  return JSON.parse(text);
}

function summarize(lines) {
  for (const line of lines) console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, ['## Growth loop', '', ...lines.map((l) => `    ${l}`), ''].join('\n'));
  }
}

const response = await call({ mode: APPLY && !NO_ISSUES ? 'run' : 'analyze' });
const { summary, findings, counts = {} } = response;
const queue = response.queue ?? [];

console.log(`\nFleet: ${summary.apps} active apps`);
console.log(`  measured for a full week: ${summary.measured}`);
console.log(`  with traffic this week:   ${summary.with_traffic}`);
console.log(`\n${APPLY ? 'New findings' : 'Findings'}: ${findings.length}\n`);
for (const f of findings) {
  console.log(`  [${f.severity.padEnd(6)}] ${f.kind.padEnd(15)} ${f.title}`);
}

if (summary.measured === 0) {
  console.log(
    '\n  Nothing is judged yet: no app has 7 full days of telemetry. ' +
      'The loop stays quiet until it has a week to compare.\n',
  );
}

const backlog = [
  `detected now ${counts.detected ?? findings.length}; open and unfiled before this run ${counts.backlog_before ?? '?'}`,
  `${APPLY ? '' : 'a run would '}queue ${APPLY ? queue.length : (response.would?.queue?.length ?? '?')} to file, ` +
    `retire ${APPLY ? counts.superseded : (response.would?.superseded?.length ?? '?')} as seen again later, ` +
    `close ${APPLY ? counts.cleared : (response.would?.cleared?.length ?? '?')} the rules no longer detect`,
];

if (!APPLY) {
  summarize([...backlog, '(dry run: pass --apply to persist findings and file issues)']);
  process.exit(0);
}
if (NO_ISSUES) process.exit(0);
if (PAUSED) {
  summarize([...backlog, 'cost governance paused: findings recorded, no issues filed']);
  process.exit(0);
}

// gh talks to GitHub as GH_TOKEN. The REST API only: the same calls work for
// any token, and a 404 means "this token cannot see that repo".
function gh(args, input) {
  return execFileSync('gh', args, { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'] });
}
const ghJson = (args, input) => JSON.parse(gh(args, input) || 'null');

const github = {
  canSeeRepo(repo) {
    try {
      gh(['api', `repos/${repo}`, '--jq', '.id']);
      return true;
    } catch (error) {
      if (/HTTP 404|Not Found/.test(String(error.stderr ?? error.message))) return false;
      throw error;
    }
  },
  labels(repo) {
    return ghJson(['api', `repos/${repo}/labels?per_page=100`, '--jq', '[.[].name]']);
  },
  // Search finds candidates; the marker text itself decides. A subject marker
  // may sit in the body or a comment (that is how existing work claims it).
  findIssue(repo, marker, { open }) {
    const q = `repo:${repo} is:issue "${marker}"${open ? ' is:open' : ''}`;
    const hits = ghJson(['api', '-X', 'GET', 'search/issues', '-f', `q=${q}`, '-f', 'per_page=10', '--jq', '[.items[] | {number, url: .html_url, body}]']);
    for (const hit of hits ?? []) {
      if (String(hit.body ?? '').includes(marker)) return hit;
      const comments = ghJson(['api', `repos/${repo}/issues/${hit.number}/comments?per_page=100`, '--jq', '[.[].body]']);
      if ((comments ?? []).some((c) => String(c).includes(marker))) return hit;
    }
    return null;
  },
  createIssue(repo, { title, body, labels }) {
    const created = ghJson(['api', '-X', 'POST', `repos/${repo}/issues`, '--input', '-', '--jq', '{number, url: .html_url}'], JSON.stringify({ title, body, labels }));
    return created;
  },
  comment(repo, number, body) {
    return ghJson(['api', '-X', 'POST', `repos/${repo}/issues/${number}/comments`, '--input', '-', '--jq', '{url: .html_url}'], JSON.stringify({ body }));
  },
};

const endpoint = {
  markFiled: (id, url) => call({ mode: 'mark_filed', id, url }),
  markFailed: (id, error) => call({ mode: 'mark_failed', id, error }),
};

console.log(`\nQueue: ${queue.length} finding(s) to file (new or carried over), at most ${MAX_WRITES_PER_RUN} GitHub writes\n`);
const result = await dispatch({ queue, github, endpoint, log: (line) => console.log(line) });
const { lines, exitCode } = outcome(result);
summarize([...backlog, ...lines]);
process.exit(exitCode);
