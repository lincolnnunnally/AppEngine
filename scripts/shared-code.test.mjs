import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { copiesIn, fleet, registry, sourceText, toJs, withTable } from './shared-code.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(path.join(ROOT, file), 'utf8');
const mine = registry.copies.filter((c) => c.repo === 'AppEngine');

test('every capability has one home and an honest status', () => {
  const slugs = registry.capabilities.map((c) => c.slug);
  assert.equal(new Set(slugs).size, slugs.length);
  for (const c of registry.capabilities) {
    assert.ok(['service', 'copied', 'rules', 'per_app'].includes(c.mode), c.slug);
    assert.ok(c.home && c.area, c.slug);
    if (c.mode === 'per_app') assert.equal(c.status, 'per_app', `${c.slug} is not shared, so it is not live as shared`);
    else for (const field of ['interface', 'tests', 'boundary', 'update']) assert.ok(c[field], `${c.slug} needs ${field}`);
  }
  for (const item of [...registry.copies, ...registry.guards]) assert.ok(slugs.includes(item.capability), item.capability);
  for (const copy of mine) assert.ok(existsSync(path.join(ROOT, copy.source)), copy.source);
});

test('the JavaScript tracker and the catalog table are built from their sources', () => {
  for (const name of ['telemetry', 'telemetry-spa']) {
    assert.equal(read(`shared-client/lpl-telemetry/js/${name}.js`), toJs(read(`shared-client/lpl-telemetry/${name}.ts`), `${name}.ts`), 'run: npm run shared-code -- build');
  }
  const catalog = read('source-of-truth/module-catalog.md');
  assert.equal(withTable(catalog), catalog, 'run: npm run shared-code -- build');
});

test("this repo's own copies are current", () => {
  for (const copy of copiesIn('appengine').filter((c) => c.repo === 'AppEngine')) assert.equal(read(copy.file), sourceText(copy), copy.file);
});

test('sync writes the shared files, and check fails until it has', () => {
  const dir = path.join(mkdtempSync(path.join(tmpdir(), 'shared-code-')), 'plenty');
  try {
    mkdirSync(path.join(dir, 'src/lib'), { recursive: true });
    execFileSync('git', ['init', '-q', dir]);
    execFileSync('git', ['-C', dir, 'remote', 'add', 'origin', 'https://github.com/x/plenty.git']);
    writeFileSync(path.join(dir, 'src/lib/telemetry.ts'), 'old');
    const run = (command) => spawnSync(process.execPath, [path.join(ROOT, 'scripts/shared-code.mjs'), command, dir]).status;
    assert.deepEqual([run('check'), run('sync'), run('check')], [1, 0, 0]);
  } finally {
    rmSync(path.dirname(dir), { recursive: true, force: true });
  }
});

test('the weekly check tells an old copy from one it could not read', () => {
  const reg = { ...registry, copies: [{ ...mine[0], to: { current: 'a.ts', old: 'b.ts', gone: 'c.ts', locked: 'd.ts' } }] };
  const { ok, text } = fleet((repo) => {
    if (repo === 'locked') throw new Error('HTTP 404');
    return { current: sourceText(mine[0]), old: 'old', gone: null }[repo];
  }, reg);
  assert.equal(ok, false);
  assert.match(text, /old: `b\.ts` is an old copy/);
  assert.match(text, /gone: `c\.ts` is missing/);
  assert.match(text, /1 not checked[\s\S]*locked/);
  assert.doesNotMatch(text, /- current/);
});
