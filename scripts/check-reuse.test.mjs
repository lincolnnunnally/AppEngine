import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isSource, reuseLine, reuseProblems } from './check-reuse.mjs';

const added = (file, ...lines) => ({ file, added: lines, before: null });
const problems = (over) => reuseProblems({ repo: 'plenty', files: [], body: '', ...over });

test('a new direct call to something shared is stopped, with the shared one named', () => {
  for (const [line, instead] of [
    ["await fetch('https://api.resend.com/emails', x)", /shared email/],
    ['create table if not exists plenty_unsubscribes (email text)', /do-not-contact/],
    ["fetch('https://graph.facebook.com/v20.0/me/feed')", /Social Publisher/],
    ['<script src="https://www.googletagmanager.com/gtag/js">', /shared tracker/],
  ]) {
    const [problem] = problems({ files: [added('src/a.ts', line)] });
    assert.match(problem ?? '', instead, line);
  }
});

test('ordinary work passes', () => {
  assert.deepEqual(problems({ files: [added('src/a.ts', 'export const a = 1;')] }), []);
  // The file already called the provider before this change.
  assert.deepEqual(problems({ files: [{ file: 'src/a.ts', before: 'x("https://api.resend.com")', added: ['y("https://api.resend.com")'] }] }), []);
  assert.deepEqual(problems({ files: [added('tests/a.ts', 'https://api.resend.com'), added('docs/a.md', 'https://api.resend.com')] }), []);
  // The capability's own home may call the provider.
  assert.deepEqual(problems({ repo: 'AppEngine', files: [added('shared-edge-functions/x/index.ts', 'https://api.resend.com')] }), []);
});

test('a lot of new code needs a Reuse line; the line also answers for a direct call', () => {
  const big = added('src/big.ts', ...Array(150).fill('x();'), 'https://api.resend.com');
  assert.equal(problems({ files: [big] }).length, 2);
  assert.equal(problems({ files: [added('src/big.ts', ...Array(149).fill('x();'), '', '')] }).length, 0);
  assert.deepEqual(problems({ files: [big], body: '**Reuse:** searched the catalog for a pantry scale; nothing reads one, so this is new.' }), []);
  assert.equal(problems({ files: [big], body: '**Reuse:** yes' }).length, 2);
  assert.equal(problems({ files: [big], body: '<!-- **Reuse:** what you searched and what you found -->' }).length, 2);
});

test('a changed copy fails even with a Reuse line, and a synced copy passes', () => {
  const copy = { file: 'src/lib/telemetry.ts', home: 'AppEngine shared-client/lpl-telemetry/telemetry.ts' };
  const body = '**Reuse:** this app needs its own version of the tracker, so I changed it here.';
  assert.match(problems({ copies: [{ ...copy, same: false }], body })[0], /Change it there/);
  assert.deepEqual(problems({ copies: [{ ...copy, same: true }], files: [added(copy.file, ...Array(400).fill('x();'))] }), []);
});

test('what counts as source, and where the line ends', () => {
  for (const file of ['src/a.tsx', 'backend/routes/x.py', 'db/1.sql']) assert.ok(isSource(file), file);
  for (const file of ['src/a.test.ts', 'backend/tests/x.py', 'test_x.py', 'dist/a.js', 'a.json', 'types.d.ts']) assert.ok(!isSource(file), file);
  assert.equal(reuseLine('Hi\n\n- **Reuse:** the `email`\nservice\n\nMore'), 'the email service');
});
