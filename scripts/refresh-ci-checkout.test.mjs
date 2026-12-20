// The stale-checkout repair for the strict source check (AppEngine #683).
// Builds a real "origin" and a CI-style checkout in temp dirs, the way
// actions/checkout leaves them for an `issues` event, then moves origin on.
// Run: node --test scripts/refresh-ci-checkout.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const refresh = path.join(here, 'refresh-ci-checkout.mjs');
const sourceCheck = path.join(here, 'check-source-of-truth.js');

const git = (cwd, ...args) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

function commit(cwd, name) {
  writeFileSync(path.join(cwd, name), name);
  git(cwd, 'add', name);
  git(cwd, 'commit', '-q', '-m', name);
  return git(cwd, 'rev-parse', 'HEAD');
}

// origin with one commit, a CI checkout pinned to it (as actions/checkout does:
// origin/main forced to the event SHA, local main created from it), then
// `ahead` more commits merged to origin.
function setup({ ahead = 0 } = {}) {
  const root = mkdtempSync(path.join(tmpdir(), 'refresh-ci-'));
  const origin = path.join(root, 'origin.git');
  const work = path.join(root, 'work');
  const ci = path.join(root, 'ci');
  git(root, 'init', '-q', '--bare', '-b', 'main', origin);
  git(root, 'clone', '-q', origin, work);
  git(work, 'checkout', '-q', '-b', 'main');
  const eventSha = commit(work, 'a');
  git(work, 'push', '-q', 'origin', 'main');
  git(root, 'clone', '-q', origin, ci);
  git(ci, 'checkout', '-q', '-B', 'main', 'refs/remotes/origin/main');
  let live = eventSha;
  for (let i = 0; i < ahead; i += 1) live = commit(work, `b${i}`);
  if (ahead) git(work, 'push', '-q', 'origin', 'main');
  return { ci, work, origin, eventSha, live };
}

const run = (script, cwd, env = {}) =>
  spawnSync(process.execPath, [script], { cwd, encoding: 'utf8', env: { ...process.env, GITHUB_ACTIONS: 'true', SOURCE_CHECK_STRICT: 'true', ...env } });

const shaFailures = (stderr) => stderr.split('\n').filter((l) => /origin\/main is stale|not at live GitHub main/.test(l));

test('the failure it fixes: a checkout of an older main fails the strict check', () => {
  const { ci } = setup({ ahead: 7 });
  assert.equal(shaFailures(run(sourceCheck, ci).stderr).length, 2);
});

test('moving main: the checkout is moved to live main and the commit checks pass', () => {
  const { ci, live } = setup({ ahead: 7 });
  const r = run(refresh, ci);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /moved from .* to live main/);
  assert.equal(git(ci, 'rev-parse', 'HEAD'), live);
  assert.equal(git(ci, 'rev-parse', 'refs/remotes/origin/main'), live);
  assert.equal(git(ci, 'branch', '--show-current'), 'main');
  assert.deepEqual(shaFailures(run(sourceCheck, ci).stderr), [], 'no stale-main failure left');
});

test('genuine mismatch: a commit live main does not contain is left alone and still fails', () => {
  const { ci, work } = setup({ ahead: 0 });
  const local = commit(ci, 'not-on-main');
  // Rewrite origin's main so it no longer contains the CI commit's parent line.
  git(work, 'checkout', '-q', '--orphan', 'other');
  commit(work, 'rewritten');
  git(work, 'push', '-q', '-f', 'origin', 'other:main');
  const r = run(refresh, ci);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /not part of live main/);
  assert.equal(git(ci, 'rev-parse', 'HEAD'), local);
  assert.ok(shaFailures(run(sourceCheck, ci).stderr).length > 0, 'strict check still refuses');
});

test('outside GitHub Actions nothing is touched', () => {
  const { ci, eventSha } = setup({ ahead: 2 });
  const r = run(refresh, ci, { GITHUB_ACTIONS: '' });
  assert.match(r.stdout, /not running in GitHub Actions/);
  assert.equal(git(ci, 'rev-parse', 'HEAD'), eventSha);
});

test('uncommitted changes are never discarded', () => {
  const { ci, eventSha } = setup({ ahead: 2 });
  writeFileSync(path.join(ci, 'a'), 'edited');
  const r = run(refresh, ci);
  assert.match(r.stdout, /local changes; nothing changed/);
  assert.equal(git(ci, 'rev-parse', 'HEAD'), eventSha);
});

test('a checkout not on main is left alone', () => {
  const { ci, eventSha } = setup({ ahead: 2 });
  git(ci, 'checkout', '-q', '-b', 'feature');
  const r = run(refresh, ci);
  assert.match(r.stdout, /not main; nothing changed/);
  assert.equal(git(ci, 'rev-parse', 'HEAD'), eventSha);
});

test('already current: no change', () => {
  const { ci, eventSha } = setup({ ahead: 0 });
  const r = run(refresh, ci);
  assert.match(r.stdout, /already at live main/);
  assert.equal(git(ci, 'rev-parse', 'HEAD'), eventSha);
});
