import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (name) => readFileSync(new URL(`../source-of-truth/${name}`, import.meta.url), 'utf8');
const numbers = (text) => [...text.matchAll(/^(\d+)\. \*\*/gm)].map((m) => Number(m[1]));

test('the block every session reads stays short', () => {
  const words = `${read('shared-agent-rules.md')} ${read('shared-owner-ask-rules.md')}`.trim().split(/\s+/).length;
  assert.ok(words <= 450, `${words} words. Put the detail in shared-agent-rules-full.md or owner-task-queue.md.`);
});

test('the short form has every rule of the full one, under the same number', () => {
  assert.deepEqual(numbers(read('shared-agent-rules.md')), numbers(read('shared-agent-rules-full.md')));
});
