// Regression tests for the growth loop's finding -> issue handoff (AppEngine #683).
// A fake database runs the edge function's real planning code (queue.ts); a fake
// GitHub records every write. Run: node --test scripts/growth-loop-dispatch.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, writeFileSync, chmodSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { dispatch, hasMarker, outcome, findingMarker, subjectMarker } from './growth-loop-dispatch.mjs';
import { planDispatch, byPriority, measuresSignups } from '../shared-edge-functions/growth-loop/queue.ts';

function finding(n, overrides = {}) {
  return {
    app_slug: `app${n}`,
    repo: `repo${n}`,
    is_commercial: true,
    kind: 'funnel_dropoff',
    severity: 'high',
    title: `App ${n}: 0.0% of visitors sign up`,
    fingerprint: `signup_rate:app${n}:2026-12-14`,
    evidence: { visitors_7d: 100 + n },
    body: `body ${n}`,
    labels: ['ai:growth', 'ai:plan'],
    ...overrides,
  };
}

// The database side of the edge function: rows keyed by fingerprint, and the
// same upsert / plan / mark_filed / mark_failed behaviour as index.ts.
function fakeDb() {
  const rows = new Map();
  let nextId = 1;
  return {
    rows,
    run(current, measured = current.map((f) => f.app_slug)) {
      for (const f of current) {
        if (!rows.has(f.fingerprint)) rows.set(f.fingerprint, { id: nextId++, fingerprint: f.fingerprint, status: 'open', github_issue_url: null, attempts: 0, last_error: null });
        else if (rows.get(f.fingerprint).status === 'cleared') rows.get(f.fingerprint).status = 'open';
      }
      const open = [...rows.values()].filter((r) => r.status === 'open' && !r.github_issue_url);
      const plan = planDispatch(open, current, measured);
      for (const s of plan.superseded) [...rows.values()].find((r) => r.id === s.id).status = 'superseded';
      for (const id of plan.cleared) [...rows.values()].find((r) => r.id === id).status = 'cleared';
      const byFp = new Map(current.map((f) => [f.fingerprint, f]));
      return plan.queue.map((q) => ({ ...byFp.get(q.fingerprint), id: q.id }));
    },
    endpoint: {
      failNextAck: 0,
      async markFiled(id, url) {
        if (this.failNextAck > 0) {
          this.failNextAck -= 1;
          throw new Error('growth-loop 500: timeout');
        }
        const row = [...rows.values()].find((r) => r.id === id);
        row.status = 'filed';
        row.github_issue_url = url;
      },
      async markFailed(id, error) {
        const row = [...rows.values()].find((r) => r.id === id);
        row.attempts += 1;
        row.last_error = error;
      },
    },
  };
}

function fakeGithub({ invisible = [], failCreateFor = [], labels = ['ai:growth', 'ai:plan'] } = {}) {
  const issues = [];
  const writes = [];
  return {
    issues,
    writes,
    failCreateFor: new Set(failCreateFor),
    async canSeeRepo(repo) {
      return !invisible.includes(repo.split('/')[1]);
    },
    async labels() {
      return labels;
    },
    async findIssue(repo, marker, { open }) {
      return issues.find((i) => i.repo === repo && (!open || i.open) && (hasMarker(i.body, marker) || i.comments.some((c) => hasMarker(c, marker)))) ?? null;
    },
    async createIssue(repo, { title, body, labels: l }) {
      if (this.failCreateFor.has(repo.split('/')[1])) throw new Error('HTTP 502: Bad Gateway');
      const issue = { repo, number: issues.length + 1, url: `https://github.com/${repo}/issues/${issues.length + 1}`, title, body, labels: l, comments: [], open: true };
      issues.push(issue);
      writes.push(['issue', repo, title]);
      return issue;
    },
    async comment(repo, number, body) {
      const issue = issues.find((i) => i.repo === repo && i.number === number);
      issue.comments.push(body);
      writes.push(['comment', repo, number]);
    },
  };
}

test('10 findings, cap 5, one failure: the rest stay queued and each is filed exactly once', async () => {
  const db = fakeDb();
  const github = fakeGithub({ failCreateFor: ['repo3'] });
  const current = Array.from({ length: 10 }, (_, i) => finding(i + 1));

  const first = await dispatch({ queue: db.run(current), github, endpoint: db.endpoint, cap: 5 });
  assert.equal(first.filed.length, 4, 'the failed attempt counts toward the cap: GitHub may have taken it');
  assert.equal(first.failed.length, 1);
  assert.equal(first.deferred.length, 5);
  assert.equal(outcome(first).exitCode, 1, 'a run with a failed filing is not green');
  assert.equal(db.rows.get('signup_rate:app3:2026-12-14').attempts, 1);
  assert.match(db.rows.get('signup_rate:app3:2026-12-14').last_error, /502/);

  // Same week, nothing new detected beyond what is already recorded: the old
  // code returned an empty list here and the 5 others were never filed.
  github.failCreateFor.clear();
  const second = await dispatch({ queue: db.run(current), github, endpoint: db.endpoint, cap: 5 });
  assert.equal(second.filed.length, 5);
  assert.equal(second.deferred.length, 1);
  assert.equal(outcome(second).exitCode, 0, 'held by the cap is not a failure');

  const third = await dispatch({ queue: db.run(current), github, endpoint: db.endpoint, cap: 5 });
  assert.equal(third.filed.length, 1);
  const fourth = await dispatch({ queue: db.run(current), github, endpoint: db.endpoint, cap: 5 });
  assert.equal(fourth.filed.length + fourth.failed.length + fourth.deferred.length, 0, 'nothing left to do');

  assert.equal(github.issues.length, 10, 'one issue per finding, no duplicates');
  for (const row of db.rows.values()) assert.equal(row.status, 'filed');
  assert.equal(new Set([...db.rows.values()].map((r) => r.github_issue_url)).size, 10);
});

test('issue created but acknowledgement failed: the next run links it instead of filing again', async () => {
  const db = fakeDb();
  const github = fakeGithub();
  const current = [finding(1)];
  db.endpoint.failNextAck = 1;

  const first = await dispatch({ queue: db.run(current), github, endpoint: db.endpoint });
  assert.equal(first.ackFailed.length, 1);
  assert.equal(outcome(first).exitCode, 1);
  assert.equal(db.rows.get(current[0].fingerprint).status, 'open');

  const second = await dispatch({ queue: db.run(current), github, endpoint: db.endpoint });
  assert.equal(second.linked.length, 1);
  assert.equal(github.issues.length, 1, 'still one issue');
  assert.equal(db.rows.get(current[0].fingerprint).github_issue_url, github.issues[0].url);
});

test('a repo the token cannot see is a recorded failure, and the finding is retried later', async () => {
  const db = fakeDb();
  const github = fakeGithub({ invisible: ['repo1'] });
  const run = await dispatch({ queue: db.run([finding(1), finding(2)]), github, endpoint: db.endpoint });
  assert.equal(run.failed.length, 1);
  assert.match(run.failed[0].reason, /not visible to this token/);
  assert.equal(run.filed.length, 1);
  assert.equal(github.writes.length, 1);
  assert.deepEqual(db.run([finding(1), finding(2)]).map((q) => q.fingerprint), ['signup_rate:app1:2026-12-14']);
});

test('every filing failing ends the run red with each reason', async () => {
  const db = fakeDb();
  const github = fakeGithub({ invisible: ['repo1', 'repo2', 'repo3'] });
  const run = await dispatch({ queue: db.run([finding(1), finding(2), finding(3)]), github, endpoint: db.endpoint });
  const { exitCode, lines } = outcome(run);
  assert.equal(exitCode, 1);
  assert.equal(lines.filter((l) => l.includes('FAILED')).length, 3);
  assert.equal(github.writes.length, 0);
});

test('no repo recorded for an app is a failure, not a silent skip', async () => {
  const db = fakeDb();
  const run = await dispatch({ queue: db.run([finding(1, { repo: null })]), github: fakeGithub(), endpoint: db.endpoint });
  assert.equal(run.failed.length, 1);
  assert.match(run.failed[0].reason, /no repo recorded/);
});

test('a later week of the same problem goes on the open issue, and the old row is retired', async () => {
  const db = fakeDb();
  const github = fakeGithub();
  await dispatch({ queue: db.run([finding(1)]), github, endpoint: db.endpoint });

  const nextWeek = finding(1, { fingerprint: 'signup_rate:app1:2026-12-21', evidence: { visitors_7d: 140 } });
  const run = await dispatch({ queue: db.run([nextWeek]), github, endpoint: db.endpoint });
  assert.equal(run.commented.length, 1);
  assert.equal(github.issues.length, 1);
  assert.equal(github.issues[0].comments.length, 1);
  assert.ok(github.issues[0].comments[0].includes(findingMarker(nextWeek.fingerprint)));
});

test('existing work claims a subject by carrying its marker in a comment', async () => {
  const db = fakeDb();
  const github = fakeGithub();
  github.issues.push({ repo: 'lincolnnunnally/repo1', number: 833, url: 'https://github.com/lincolnnunnally/repo1/issues/833', title: 'Funnel audit', body: 'existing work', labels: [], comments: [`Growth loop findings route here: ${subjectMarker(finding(1).fingerprint)}`], open: true });
  const run = await dispatch({ queue: db.run([finding(1)]), github, endpoint: db.endpoint });
  assert.equal(run.commented.length, 1);
  assert.equal(github.issues.length, 1, 'no new issue beside the existing work');
  assert.equal(db.rows.get(finding(1).fingerprint).github_issue_url, 'https://github.com/lincolnnunnally/repo1/issues/833');
});

test('a label the repo lacks is left off and named, instead of failing the issue', async () => {
  const db = fakeDb();
  const github = fakeGithub({ labels: ['ai:growth'] });
  const run = await dispatch({ queue: db.run([finding(1)]), github, endpoint: db.endpoint });
  assert.equal(run.filed.length, 1);
  assert.deepEqual(github.issues[0].labels, ['ai:growth']);
  assert.match(github.issues[0].body, /does not have yet: ai:plan/);
});

test('backlog planning: superseded by a newer week, cleared when no longer detected, kept when nothing was measured', () => {
  const open = [
    { id: 1, fingerprint: 'zero_traffic:a:2026-08-10', status: 'open', github_issue_url: null },
    { id: 2, fingerprint: 'zero_traffic:a:2026-12-14', status: 'open', github_issue_url: null },
    { id: 3, fingerprint: 'zero_traffic:b:2026-11-02', status: 'open', github_issue_url: null },
    { id: 4, fingerprint: 'no_activation_event:c', status: 'open', github_issue_url: null },
  ];
  const current = [{ fingerprint: 'no_activation_event:c', app_slug: 'c' }, { fingerprint: 'zero_traffic:a:2026-12-14', app_slug: 'a' }];
  const plan = planDispatch(open, current, ['a', 'b', 'c']);
  assert.deepEqual(plan.queue.map((q) => q.id), [4, 2], 'queue keeps the priority order of current');
  assert.deepEqual(plan.superseded, [{ id: 1, by: 'zero_traffic:a:2026-12-14' }]);
  assert.deepEqual(plan.cleared, [3]);
  assert.deepEqual(planDispatch(open, [], []).cleared, [], 'no app measured: nothing is called cleared');
  assert.deepEqual(planDispatch(open, [], ['b']).cleared, [3], 'only the measured app is cleared');
});

test('sign-up rate is judged only for apps that report sign-ups', () => {
  // Shapes as lpl_app_health returns them (bigint may arrive as a string).
  assert.equal(measuresSignups({ signups_ever: 6 }), true, 'ChurchConnect records signup_completed');
  assert.equal(measuresSignups({ signups_ever: '1' }), true);
  assert.equal(measuresSignups({ signups_ever: 0 }), false, 'FurFriend sends no signup_completed: its 0% is not a finding');
  assert.equal(measuresSignups({ signups_ever: null }), false);
  assert.equal(measuresSignups({}), false);
  // A false sign-up finding already queued is cleared once the rule stops firing for that app.
  const open = [{ id: 219, fingerprint: 'signup_rate:childfirst:2026-12-21', status: 'open', github_issue_url: null }];
  assert.deepEqual(planDispatch(open, [], ['childfirst']).cleared, [219]);
});

test('rows the loop did not write (ideas-app owner notes share the table) are never touched', () => {
  const open = [{ id: 9, fingerprint: 'owner_note:idea-1:abc123', status: 'open', github_issue_url: null }];
  const plan = planDispatch(open, [], ['idea-1']);
  assert.deepEqual(plan, { queue: [], superseded: [], cleared: [] });
});

test('a dateless finding cleared one week and detected again is reopened and filed', async () => {
  const db = fakeDb();
  const github = fakeGithub();
  const f = finding(1, { fingerprint: 'no_activation_event:app1', kind: 'opportunity' });
  db.run([], ['app1']);
  db.rows.set(f.fingerprint, { id: 99, fingerprint: f.fingerprint, status: 'open', github_issue_url: null, attempts: 0, last_error: null });
  db.run([], ['app1']);
  assert.equal(db.rows.get(f.fingerprint).status, 'cleared');
  const run = await dispatch({ queue: db.run([f]), github, endpoint: db.endpoint });
  assert.equal(run.filed.length, 1);
  assert.equal(db.rows.get(f.fingerprint).status, 'filed');
});

test('markers match exactly: one app is never linked to another app\'s issue', async () => {
  assert.equal(hasMarker('`growth-subject:no_activation_event:churchconnect`', 'growth-subject:no_activation_event:church'), false);
  assert.equal(hasMarker('Findings route here: growth-subject:signup_rate:churchconnect.', 'growth-subject:signup_rate:churchconnect'), true);
  const db = fakeDb();
  const github = fakeGithub();
  const longer = finding(1, { app_slug: 'churchconnect', fingerprint: 'no_activation_event:churchconnect' });
  const shorter = finding(1, { app_slug: 'church', fingerprint: 'no_activation_event:church' });
  await dispatch({ queue: db.run([longer]), github, endpoint: db.endpoint });
  const run = await dispatch({ queue: db.run([shorter]), github, endpoint: db.endpoint });
  assert.equal(run.filed.length, 1, 'filed its own issue, not linked to churchconnect\'s');
  assert.equal(github.issues.length, 2);
});

test('priority: ChurchConnect, then FurFriend, then commercial, then severity', () => {
  const list = [
    { app_slug: 'x', is_commercial: false, severity: 'high' },
    { app_slug: 'y', is_commercial: true, severity: 'medium' },
    { app_slug: 'furfriend', is_commercial: true, severity: 'high' },
    { app_slug: 'churchconnect', is_commercial: true, severity: 'high' },
    { app_slug: 'z', is_commercial: true, severity: 'high' },
  ];
  assert.deepEqual([...list].sort(byPriority).map((f) => f.app_slug), ['churchconnect', 'furfriend', 'z', 'y', 'x']);
});

// The CLI against a local fake endpoint and a fake `gh` on PATH: the modes
// that must never write to GitHub, and the exit code of a run that cannot.
async function runCli(args, { response, env = {}, ghScript, failFirst = 0 }) {
  const calls = [];
  let transientFailures = failFirst;
  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      const body = JSON.parse(raw);
      calls.push(body);
      if (transientFailures > 0) {
        transientFailures -= 1;
        res.statusCode = 522;
        res.end('error code: 522');
        return;
      }
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(body.mode === 'mark_filed' || body.mode === 'mark_failed' ? { ok: true } : response));
    });
  });
  await new Promise((r) => server.listen(0, r));
  const dir = mkdtempSync(path.join(tmpdir(), 'growth-gh-'));
  const ghLog = path.join(dir, 'gh.log');
  // Fake gh: every repo is invisible (404), and every call is logged.
  writeFileSync(path.join(dir, 'gh'), ghScript ? ghScript(ghLog) : `#!/bin/sh\necho "$@" >> "${ghLog}"\necho "gh: Not Found (HTTP 404)" >&2\nexit 1\n`);
  chmodSync(path.join(dir, 'gh'), 0o755);
  const { promisify } = await import('node:util');
  const { execFile } = await import('node:child_process');
  let code = 0;
  let stdout = '';
  try {
    ({ stdout } = await promisify(execFile)(process.execPath, ['scripts/growth-loop.mjs', ...args], {
      env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, GROWTH_LOOP_URL: `http://127.0.0.1:${server.address().port}`, GROWTH_LOOP_SECRET: 'test', GITHUB_STEP_SUMMARY: '', GROWTH_LOOP_RETRY_DELAY_MS: '5', ...env },
    }));
  } catch (error) {
    code = error.code;
    stdout = error.stdout;
  }
  server.close();
  return { code, stdout, calls, ghCalls: existsSync(ghLog) ? readFileSync(ghLog, 'utf8').trim().split('\n') : [] };
}

const summary = { apps: 2, measured: 2, with_traffic: 1 };
const queued = [{ ...finding(1), id: 7 }];

test('CLI: a transient 522 from the endpoint is retried and the run goes on', async () => {
  const r = await runCli([], { response: { summary, findings: [], queue: [], counts: {} }, failFirst: 2 });
  assert.equal(r.code, 0, 'two 522s, then an answer: the run completes');
  assert.equal(r.calls.length, 3);
});

test('CLI: an endpoint that stays down still fails the run, after the retries', async () => {
  const r = await runCli([], { response: { summary, findings: [], queue: [], counts: {} }, failFirst: 10 });
  assert.notEqual(r.code, 0);
  assert.equal(r.calls.length, 4, 'one try and three retries, then it gives up loudly');
});

test('CLI: analyse-only mode writes nothing', async () => {
  const r = await runCli([], { response: { summary, findings: [finding(1)], counts: {}, would: { queue: [1], superseded: [], cleared: [] } } });
  assert.equal(r.code, 0);
  assert.deepEqual(r.calls.map((c) => c.mode), ['analyze']);
  assert.equal(r.ghCalls.length, 0);
});

test('CLI: cost-governance pause records findings and calls GitHub never', async () => {
  const r = await runCli(['--apply'], { response: { summary, findings: queued, queue: queued, counts: {} }, env: { APPENGINE_COST_GOVERNANCE_PAUSED: 'true' } });
  assert.equal(r.code, 0);
  assert.deepEqual(r.calls.map((c) => c.mode), ['run']);
  assert.equal(r.ghCalls.length, 0);
});

test('CLI: an endpoint too old to return a queue fails the run instead of filing nothing green', async () => {
  const r = await runCli(['--apply'], { response: { summary, findings: queued } });
  assert.equal(r.code, 1);
  assert.equal(r.ghCalls.length, 0);
});

test('CLI: a run whose filing fails exits 1 and records the failure', async () => {
  const r = await runCli(['--apply'], { response: { summary, findings: [], queue: queued, counts: {} } });
  assert.equal(r.code, 1);
  assert.deepEqual(r.calls.map((c) => c.mode), ['run', 'mark_failed']);
  assert.match(r.calls[1].error, /not visible to this token/);
  assert.match(r.stdout, /failed 1/);
});

// Codex review of #778: the search fallback read only an issue's first 100
// comments, so a marker in comment 101 of an older issue was missed and the
// finding filed a second time.
test('CLI: a marker in comment 101 of an older issue links that issue instead of filing again', async () => {
  const marker = findingMarker(queued[0].fingerprint);
  const fakeGh = (log) => `#!${process.execPath}
const fs = require('node:fs');
const args = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(log)}, args.join(' ') + '\\n');
// The runner adds the owner to a bare repo name; routes below leave it out.
const route = (args.find((a) => a.startsWith('repos/') || a.startsWith('search/')) || '').replace('repos/lincolnnunnally/repo1', 'repos/repo1');
const out = (v) => { process.stdout.write(JSON.stringify(v)); process.exit(0); };
if (route === 'repos/repo1') out(1);
if (route.endsWith('/labels?per_page=100')) out(['ai:growth', 'ai:plan']);
if (route.startsWith('repos/repo1/issues?state=all')) out([]);
if (route.startsWith('repos/repo1/issues/comments?')) out([]);
if (route === 'search/issues') out([{ number: 7, url: 'https://github.com/o/repo1/issues/7', body: 'older work' }]);
if (route.startsWith('repos/repo1/issues/7/comments?')) {
  if (route.endsWith('page=1')) out(Array.from({ length: 100 }, (_, i) => 'note ' + i));
  if (route.endsWith('page=2')) out(['claimed here: \`' + ${JSON.stringify(marker)} + '\`']);
  out([]);
}
process.stderr.write('unexpected gh call: ' + args.join(' '));
process.exit(1);
`;
  const r = await runCli(['--apply'], { response: { summary, findings: [], queue: queued, counts: {} }, ghScript: fakeGh });
  assert.equal(r.code, 0, r.stdout);
  assert.deepEqual(r.calls.map((c) => c.mode), ['run', 'mark_filed']);
  assert.equal(r.calls[1].url, 'https://github.com/o/repo1/issues/7');
  assert.ok(r.ghCalls.some((c) => c.includes('issues/7/comments?per_page=100&page=2')));
  assert.ok(!r.ghCalls.some((c) => c.includes('-X POST')), 'no issue or comment is created');
});
