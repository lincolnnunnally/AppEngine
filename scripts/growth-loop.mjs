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
import { dispatch, hasMarker, outcome, MAX_WRITES_PER_RUN } from './growth-loop-dispatch.mjs';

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

// A transient answer from the endpoint (the shared database restarting, a 522
// from the edge) is retried a few times before the run fails. On 2026-12-21 the
// scheduled run died on one 522 while the database was briefly down. Every mode
// is safe to repeat: `run` inserts by unique fingerprint, and mark_* sets a row.
const RETRY_DELAY_MS = Number(process.env.GROWTH_LOOP_RETRY_DELAY_MS ?? 30_000);
const RETRIES = 3;
const transient = (status) => status === 429 || status >= 500;

async function call(payload) {
  for (let attempt = 0; ; attempt += 1) {
    let status = 0;
    let text = '';
    try {
      const response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'x-growth-secret': SECRET, 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      status = response.status;
      text = await response.text();
      if (response.ok) return JSON.parse(text);
    } catch (error) {
      text = error.message; // network failure: status stays 0, counted as transient
    }
    if ((status !== 0 && !transient(status)) || attempt >= RETRIES) {
      throw new Error(`growth-loop ${status}: ${text}`);
    }
    const wait = RETRY_DELAY_MS * 2 ** attempt;
    console.error(`growth-loop ${status || 'network error'} (${payload.mode}); retrying in ${wait / 1000}s`);
    await new Promise((resolve) => setTimeout(resolve, wait));
  }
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
if (APPLY && !NO_ISSUES && !Array.isArray(response.queue)) {
  // An endpoint older than this script answers `run` without a queue. Filing
  // nothing and finishing green is exactly what this script must not do.
  console.error('growth-loop endpoint returned no queue: it is older than scripts/growth-loop.mjs. Deploy shared-edge-functions/growth-loop.');
  process.exit(1);
}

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

// Every comment on one issue, oldest first, 100 a page and at most 1,000: a
// marker in comment 101 of a long-running issue still counts.
const issueComments = (repo, number) => {
  const bodies = [];
  for (let page = 1; page <= 10; page += 1) {
    const batch = ghJson(['api', `repos/${repo}/issues/${number}/comments?per_page=100&page=${page}`, '--jq', '[.[].body]']) ?? [];
    bodies.push(...batch);
    if (batch.length < 100) break;
  }
  return bodies;
};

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
  // Recent issues and comments are read directly first: the search index can
  // lag minutes behind an issue a failed run just created. Search then covers
  // older issues, and a marker someone commented on existing work. The marker
  // text itself decides, matched exactly.
  findIssue(repo, marker, { open }) {
    const since = new Date(Date.now() - 14 * 24 * 3600 * 1000).toISOString();
    const recent = ghJson(['api', `repos/${repo}/issues?state=all&since=${since}&per_page=100`, '--jq', '[.[] | select(.pull_request == null) | {number, url: .html_url, body, state}]']) ?? [];
    const hit = recent.find((i) => (!open || i.state === 'open') && hasMarker(i.body, marker));
    if (hit) return hit;
    const comments = ghJson(['api', `repos/${repo}/issues/comments?since=${since}&sort=created&direction=desc&per_page=100`, '--jq', '[.[] | {issue_url, body}]']) ?? [];
    for (const c of comments) {
      if (!hasMarker(c.body, marker)) continue;
      const number = Number(String(c.issue_url).split('/').pop());
      const issue = ghJson(['api', `repos/${repo}/issues/${number}`, '--jq', '{number, url: .html_url, state, pr: (.pull_request != null)}']);
      if (issue && !issue.pr && (!open || issue.state === 'open')) return issue;
    }

    const q = `repo:${repo} is:issue "${marker}"${open ? ' is:open' : ''}`;
    const hits = ghJson(['api', '-X', 'GET', 'search/issues', '-f', `q=${q}`, '-f', 'per_page=10', '--jq', '[.items[] | {number, url: .html_url, body}]']);
    for (const h of hits ?? []) {
      if (hasMarker(h.body, marker)) return h;
      if (issueComments(repo, h.number).some((c) => hasMarker(c, marker))) return h;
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
