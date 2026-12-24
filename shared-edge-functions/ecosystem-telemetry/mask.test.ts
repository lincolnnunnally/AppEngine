import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APP_WORDS, SECRET_WORDS, maskPath, maskReferrer } from './mask.ts';

test('a private link is never stored, whatever copy of the tracker the app runs', () => {
  for (const [app, path, kept] of [
    ['childfirst', '/invite/8fKq2LmZ9xTr4Vb1', '/invite/:token'],
    ['childfirst', '/mediate/8fKq2LmZ9xTr4Vb1', '/mediate/:token'],
    ['childfirst', '/agree/8fKq2LmZ9xTr4Vb1/', '/agree/:token/'],
    ['appengine', '/solve/c/example-token', '/solve/c/:token'],
    ['plenty', '/pass/AB12CD', '/pass/:token'],
    ['sandlot', '/join/fam-example', '/join/:token'],
    ['kidsafe', '/kids/t/example', '/kids/t/:token'],
    ['anything', '/Reset-Password/abc.def', '/Reset-Password/:token'],
    ['anything', '/x/3b1f0a52-6a5e-4b7c-9d2e-0f1a2b3c4d5e/edit', '/x/:id/edit'],
    ['anything', '/signup?token=abc#x', '/signup'],
  ]) {
    assert.equal(maskPath(app, path), kept, `${app} ${path}`);
    assert.equal(maskPath(app, kept), kept, 'masking twice changes nothing');
  }
});

test('public pages keep their address, so results by page still work', () => {
  for (const [app, path] of [
    ['laser', '/s/church'], ['aiwebsite', '/s/redemptive-life/about'], ['furfriend', '/t/demo'],
    ['churchconnect', '/guides/how-to-count'], ['churchconnect', '/signup/member'], ['childfirst', '/invite'],
    ['liveonmission', '/'], ['constructor', '/about'],
  ]) assert.equal(maskPath(app, path), path);
  assert.equal(maskPath('uug', null), null);
});

test('only the referring site is kept', () => {
  assert.equal(maskReferrer('https://mail.example.com/inbox?token=abc'), 'https://mail.example.com');
  assert.equal(maskReferrer('https://www.facebook.com'), 'https://www.facebook.com');
  for (const bad of [null, '', 'not a url', 'about:blank']) assert.equal(maskReferrer(bad), null);
});

test('the shared words are the same ones the tracker masks in the browser', () => {
  const client = readFileSync(new URL('../../shared-client/lpl-telemetry/telemetry.ts', import.meta.url), 'utf8');
  const list = /const SECRET_WORDS = \[([^\]]*)\]/.exec(client);
  assert.ok(list, 'the tracker still has SECRET_WORDS');
  assert.deepEqual([...list[1].matchAll(/'([^']+)'/g)].map((m) => m[1]).sort(), [...SECRET_WORDS].sort());
  for (const words of Object.values(APP_WORDS)) for (const w of words) assert.match(w, /^[a-z0-9-]+$/);
});
