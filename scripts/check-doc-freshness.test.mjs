import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assess, findLastVerified, report, assessNote, inboxReport, strandedRulings, pullsReport } from './check-doc-freshness.mjs';

const entry = { repo: 'o/r', path: 'X.md', maxAgeDays: 30, why: 'test' };

test('finds the first Last verified date in the usual forms', () => {
  assert.equal(findLastVerified('- **Last verified:** 2026-12-19, for "Now" only'), '2026-12-19');
  assert.equal(findLastVerified('## Now (last verified 2026-11-02)'), '2026-11-02');
  assert.equal(findLastVerified('Last verified: 2026-01-01\nLast verified: 2026-12-01'), '2026-01-01');
  assert.equal(findLastVerified('- **Last updated:** 2026-07-23'), null);
});

test('a doc inside its allowance is fine', () => {
  const state = assess(entry, '**Last verified:** 2026-12-01', '2026-12-19');
  assert.deepEqual(state, { ok: true, verified: '2026-12-01', ageDays: 18, problem: null });
});

test('an old, undated or unreadable doc is reported', () => {
  assert.equal(assess(entry, '**Last verified:** 2026-07-23', '2026-12-19').problem, 'last verified 149 days ago (allowed 30)');
  assert.equal(assess(entry, 'Last updated: 2026-12-19', '2026-12-19').problem, 'has no "Last verified" date');
  assert.equal(assess(entry, null, '2026-12-19').problem, 'could not be read');
});

test('the report lists only the docs that need attention', () => {
  const text = report(
    [
      { entry, state: { ok: true } },
      { entry: { ...entry, path: 'Y.md' }, state: { ok: false, problem: 'has no "Last verified" date' } },
    ],
    '2026-12-19',
  );
  assert.match(text, /1 of 2 verified recently/);
  assert.match(text, /`Y\.md` \| has no "Last verified" date/);
  assert.doesNotMatch(text, /`X\.md`/);
});

test('an unreadable doc says the token is the cause, and only then', () => {
  const unreadable = report([{ entry, state: { ok: false, problem: 'could not be read' } }], '2026-12-19');
  assert.match(unreadable, /this run's token, not the doc/);
  assert.match(unreadable, /FLEET_READ_TOKEN/);
  const stale = report([{ entry, state: { ok: false, problem: 'has no "Last verified" date' } }], '2026-12-19');
  assert.doesNotMatch(stale, /FLEET_READ_TOKEN/);
});

test('an inbox note is reported when it has no status or has been open too long', () => {
  const inbox = { repo: 'o/r', path: 'knowledge/inbox', maxOpenDays: 7 };
  const check = (text) => assessNote(inbox, '2026-12-10-topic.md', text, '2026-12-22');
  assert.match(check('**Status:** filed'), /no "Filed in:"/);
  assert.match(check('Status: filed\nFiled in: the brain'), /no "Filed in:"/);
  assert.equal(check('Status: filed\nFiled in: [Brain](../../BRAIN.md) (step 4)'), null);
  assert.equal(check('Status: filed\n**Curated:** [Brain](../../BRAIN.md)'), null);
  assert.equal(check('Status: filed\n**Curated destination:** [Brain](../../BRAIN.md)'), null);
  assert.equal(check('Status: open'), 'open for 12 days (allowed 7)');
  assert.equal(assessNote(inbox, '2026-12-20-topic.md', 'Status: open', '2026-12-22'), null);
  assert.match(check('We talked about the status of things'), /has no "Status/);
  const late = [{ inbox, name: 'a.md', problem: 'open for 12 days (allowed 7)' }];
  assert.match(inboxReport(late), /1 to look at/);
  assert.doesNotMatch(inboxReport(late), /a\.md/, 'note names are private and this report is posted publicly');
  assert.match(inboxReport(late, { details: true }), /knowledge\/inbox\/a\.md`: open for 12 days/);
  assert.match(inboxReport([{ inbox, name: 'a.md', problem: null }]), /nothing waiting too long/);
});

test('a ruling in an open pull request is reported until main has one with that date', () => {
  const added = '## Donor door (owner, 2026-09-13)\n\nUnited Under God is the charity. Plenty is the pantry workbench.';
  assert.deepEqual(strandedRulings([{ path: 'docs/X.md', added, main: null }]), ['2026-09-13']);
  assert.deepEqual(strandedRulings([{ path: 'docs/X.md', added, main: '# X\n\nNothing decided yet.' }]), ['2026-09-13']);
  assert.deepEqual(strandedRulings([{ path: 'docs/X.md', added, main: '## One charity, one front door (owner, 2026-09-13)\n\nOther words.' }]), []);
  assert.deepEqual(strandedRulings([{ path: 'src/x.ts', added: `// ${added}`, main: null }]), [], 'code ships with its comment');
  assert.deepEqual(strandedRulings([{ path: 'docs/X.md', added: 'Checked on 2026-09-13.', main: null }]), []);
  const pulls = [{ name: 'plenty#9', dates: ['2026-09-13'], problem: null }, { name: 'plenty#8', dates: [], problem: null }];
  assert.match(pullsReport(pulls), /1 to look at/);
  assert.doesNotMatch(pullsReport(pulls), /plenty#9|2026-09-13/, 'the weekly report is public');
  assert.match(pullsReport(pulls, { details: true }), /plenty#9: ruling dated 2026-09-13/);
  assert.match(pullsReport([pulls[1]]), /none found/);
});
