import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { learnedProblem } from './check-learned-line.mjs';

test('accepts a lesson with a place, or none with a reason', () => {
  assert.equal(learnedProblem('Text\n\n**Learned:** posts need context to make sense. **Saved:** docs/OUTREACH.md\n\nMore'), null);
  assert.equal(learnedProblem('- Learned: the scan and the grading clash.\n  Saved: #766'), null);
  assert.equal(learnedProblem('**Learned:** he chose weekly emails. **Saved:** the private brain', { isPublic: true }), null);
  assert.equal(learnedProblem('**Learned:** none, because this only fixes a typo\r\n\r\n🤖'), null);
  assert.equal(learnedProblem('**Learned:** none. This only refreshes a generated list.'), null);
  assert.equal(learnedProblem('**Learned:** nothing new because it repeats an earlier fix'), null);
});

test('rejects a missing, empty or vague line', () => {
  assert.match(learnedProblem(null), /no "Learned:" line/);
  assert.match(learnedProblem('We learned a lot'), /no "Learned:" line/);
  assert.match(learnedProblem('**Learned:** none'), /not why/);
  assert.match(learnedProblem('**Learned:** none, because'), /not why/);
  assert.match(learnedProblem('**Learned:** No retries are performed when the API times out.'), /where it was saved/);
  assert.match(learnedProblem('**Learned:** None of the scans may run at the same time.'), /where it was saved/);
  assert.match(learnedProblem('**Learned:** Nothing new loads until the cache clears.'), /where it was saved/);
  assert.match(learnedProblem('**Learned:** posts need context to make sense'), /where it was saved/);
  assert.match(learnedProblem('**Learned:** posts need context to make sense. **Saved:** yes'), /does not name/);
  assert.match(learnedProblem('**Learned:** **Saved:** docs/A.md'), /what was learned/);
  assert.match(learnedProblem('**Learned:** x <!-- posts need context. Saved: docs/A.md -->'), /where it was saved/);
});

test('a public repo may not point into the private one', () => {
  const body = '**Learned:** he chose weekly emails. **Saved:** knowledge/inbox/2026-12-22-topic.md';
  assert.match(learnedProblem(body, { isPublic: true }), /public/);
  assert.equal(learnedProblem(body), null);
});

test('the untouched template does not pass', () => {
  const template = readFileSync(new URL('../.github/pull_request_template.md', import.meta.url), 'utf8');
  assert.ok(learnedProblem(template));
});
