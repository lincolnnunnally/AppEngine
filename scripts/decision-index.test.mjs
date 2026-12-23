import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { decisionDate, decisionsIn, dedupe, page } from './decision-index.mjs';

test('knows the ways a decision is dated in our files', () => {
  assert.equal(decisionDate('7. **Finish means live** (owner, 2026-12-07).'), '2026-12-07');
  assert.equal(decisionDate('**Price (owner decision, 2026-11-17): $9/month**'), '2026-11-17');
  assert.equal(decisionDate('focus the team (Lincoln-approved 2026-12-13)'), '2026-12-13');
  assert.equal(decisionDate('- **2026-12-21 — owner clarification:** one goal'), '2026-12-21');
});

test('a date near the word owner is not a decision by itself', () => {
  assert.equal(decisionDate('| owner-task queue | 2026-12-07 |'), null);
  assert.equal(decisionDate('Last verified 2026-12-19'), null);
  assert.equal(decisionDate('the site owner page changed. Checked 2026-12-19'), null);
});

test('the shared rules copied into every repo are not listed again', () => {
  const text = [
    '<!-- LPL-SHARED-AGENT-RULES:START -->',
    '7. Finish means live; leave nothing open (owner, 2026-12-07). Work is not done at a draft.',
    '<!-- LPL-SHARED-AGENT-RULES:END -->',
    'Judge every customer screen by the job the person is doing (owner, 2026-11-06)',
  ].join('\n');
  assert.deepEqual(decisionsIn(text).map((d) => [d.date, d.line]), [['2026-11-06', 4]]);
});

test('reads the whole sentence from comments and docstrings, and stops at the code', () => {
  const ts = '// The seal keeps the\n// old wording (owner, 2026-10-24: "leave it").\nconst secret = 1;';
  assert.equal(decisionsIn(ts, { code: true })[0].text, 'The seal keeps the old wording (owner, 2026-10-24: "leave it").');
  const py = 'def send():\n    """Greet the person by first name\n    (owner, 2026-12-16: make it personal)."""\n    return token';
  assert.equal(decisionsIn(py, { code: true })[0].text, 'Greet the person by first name (owner, 2026-12-16: make it personal).');
});

test('a rulings heading counts without the word owner; elsewhere it does not', () => {
  const text = '## 2026-11-05 — Remembered wood coasters are $5 each\n\nNot $7.';
  assert.equal(decisionsIn(text, { rulings: true }).length, 1);
  assert.equal(decisionsIn(text).length, 0);
});

test('the same decision twice in one repo is listed once', () => {
  const a = { date: '2026-12-07', text: 'Finish means **live**' };
  assert.equal(dedupe([a, { ...a, text: 'Finish means live' }, { ...a, date: '2026-12-08' }]).length, 2);
});

test('a page links each line to its home', () => {
  const text = page({ full: 'o/r', name: 'r', branch: 'main' }, [{ date: '2026-12-07', text: 'x', file: 'docs/a b.md', line: 3, code: false }]);
  assert.match(text, /https:\/\/github\.com\/o\/r\/blob\/main\/docs\/a%20b\.md#L3/);
});

test('refuses to write private decisions into this public repo', () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  assert.throws(
    () => execFileSync('node', [path.join(root, 'scripts/decision-index.mjs'), '--out', path.join(root, 'x'), root], { stdio: 'pipe' }),
    /public repo/,
  );
});

test('something still waiting for his decision is not listed', () => {
  assert.equal(decisionsIn('Status: DRAFT — owner decision required. Written 2026-07-03 after the audit.').length, 0);
  assert.equal(decisionsIn('Terms page (drafts for Lincoln\'s approval), Lincoln, 2026-11-11').length, 0);
  assert.equal(decisionsIn('A separate product (owner decision 2026-07-03). *(Details proposed for owner approval.)*').length, 1);
  assert.equal(decisionsIn("What needs the owner's attention on orders (owner, 2026-12-11).").length, 1);
});

test('end to end: finds a rulings page, drops withdrawn pages, and refuses a run that would lose repos', () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const dir = mkdtempSync(path.join(tmpdir(), 'decision-index-'));
  const repo = (name, file, text) => {
    const at = path.join(dir, name);
    if (!existsSync(at)) {
      mkdirSync(at);
      execFileSync('git', ['-C', at, 'init', '-q', '-b', 'main']);
      execFileSync('git', ['-C', at, 'remote', 'add', 'origin', `https://github.com/o/${name}.git`]);
    }
    writeFileSync(path.join(at, file), text);
    execFileSync('git', ['-C', at, 'add', '-A']);
    execFileSync('git', ['-C', at, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'x']);
    execFileSync('git', ['-C', at, 'update-ref', 'refs/remotes/origin/main', 'HEAD']);
    return at;
  };
  const out = path.join(dir, 'out');
  const run = (...repos) => execFileSync('node', [path.join(root, 'scripts/decision-index.mjs'), '--out', out, ...repos], { stdio: 'pipe', encoding: 'utf8' });

  const a = repo('a', 'owner-rulings.md', '## 2026-11-05 — Remembered wood coasters are $5 each\n\nNot $7.\n');
  const b = repo('b', 'x.md', 'Pro is $49 a month (owner, 2026-12-04).\n');
  run(a, b);
  assert.match(readFileSync(path.join(out, 'a.md'), 'utf8'), /coasters are \$5 each/);
  assert.throws(() => run(a), /b\.md came from repos missing/);

  repo('a', 'owner-rulings.md', '## 2026-11-05 — Remembered wood coasters are $5 each\n\n## 2026-11-06 — Free shipping\n\nYes.\n');
  run('--keep-others', a);
  assert.match(readFileSync(path.join(out, 'b.md'), 'utf8'), /\$49 a month/);
  assert.match(readFileSync(path.join(out, 'README.md'), 'utf8'), /^3 dated decisions[^]*\[a\]\(a\.md\) \| 2 \| 2026-11-06[^]*\[b\]\(b\.md\) \| 1 \| 2026-12-04/m);

  // Updating one app keeps the date of the last full read, so a stopped daily refresh still shows.
  const readme = path.join(out, 'README.md');
  writeFileSync(readme, 'Last verified: 2026-01-02 (generated from 2 repos) by x\n');
  run('--keep-others', a);
  run('--keep-others', a);
  assert.match(readFileSync(readme, 'utf8'), /^Last verified: 2026-01-02 \(generated from 2 repos; a read again \d{4}-\d{2}-\d{2}\)/m);

  repo('b', 'x.md', 'Withdrawn.\n');
  run(a, b);
  assert.equal(existsSync(path.join(out, 'b.md')), false);
  assert.equal(existsSync(path.join(out, 'a.md')), true);
});
