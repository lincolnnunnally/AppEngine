#!/usr/bin/env node
// Before a feature is written, look for the one that exists (owner, 2026-12-23: build once, improve once, benefit everywhere).
// This is the part of that rule a machine can check on a pull request:
//
//   1. A shared file may only change at its home. A copy must equal it.
//   2. A new direct call to something a shared service already does needs a reason.
//   3. A lot of new source code needs one line saying what was looked for and what is reused:
//        **Reuse:** <what you searched, what you found, and what this builds on or why nothing fit>
//
// The line also answers 2, when the direct call is right. It never answers 1. The list of shared code is
// source-of-truth/shared-capabilities.json. Run by .github/workflows/reuse-check.yml, here and in the repos that call it.
//
//   node scripts/check-reuse.mjs <checkout of the pull request's merge commit>

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { copiesIn, registry, sourceText } from './shared-code.mjs';

export const NEW_LINES = 150;
const SOURCE = /\.(ts|tsx|js|jsx|mjs|cjs|py|sql|html)$/;
const NOT_SOURCE = /(^|\/)(node_modules|dist|build|vendor|generated|__tests__|tests?|e2e|fixtures)\/|\.(test|spec|min|d)\.|(^|\/)(test_[^/]*|conftest\.py)$/;

export const isSource = (file) => SOURCE.test(file) && !NOT_SOURCE.test(file);

/** The text after "Reuse:" in a description, or ''. */
export function reuseLine(body) {
  const text = (body ?? '').replace(/<!--[\s\S]*?-->/g, '');
  const at = /^[ \t>*_-]*reuse\b[*_ \t]*:[*_ \t]*/im.exec(text);
  return at ? text.slice(at.index + at[0].length).split(/\n\s*(?:\n|#|\*\*)/)[0].replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim() : '';
}

/**
 * files: [{ file, added: [lines], before: text or null when new }]
 * copies: [{ file, home, same }] for shared files the pull request touches
 */
export function reuseProblems({ repo, files, copies = [], body, reg = registry }) {
  const problems = copies.filter((c) => !c.same)
    .map((c) => `${c.file} is a copy of ${c.home}. Change it there, then run "npm run shared-code -- sync <this repo's checkout>" from AppEngine.`);
  if (reuseLine(body).length >= 20) return problems;

  const homes = Object.entries(reg.guardHomes).find(([name]) => name.toLowerCase() === repo.toLowerCase())?.[1] ?? [];
  const carried = new Set(copiesIn(repo, reg.copies).map((c) => c.file));
  const own = files.filter((f) => isSource(f.file) && !carried.has(f.file) && !homes.some((h) => f.file.startsWith(h)));
  for (const guard of reg.guards) {
    const pattern = new RegExp(guard.adds, guard.flags ?? '');
    for (const { file, added, before } of own) {
      if (before?.split('\n').some((line) => pattern.test(line))) continue; // it already did this; not a new copy
      const line = added.find((text) => pattern.test(text));
      if (line) problems.push(`${file} adds "${line.trim().slice(0, 100)}". ${guard.instead}`);
    }
  }
  const fresh = own.filter((f) => f.before == null).reduce((sum, f) => sum + f.added.filter((l) => l.trim()).length, 0);
  if (fresh >= NEW_LINES) problems.push(`This adds ${fresh} lines in new source files. Say what you looked for and what you reused.`);
  return problems;
}

export const HOW = `Look in AppEngine source-of-truth/module-catalog.md and in the repos for what already does this. Reuse it, or
improve it where it lives so every app gets the improvement. If this really is new, or the direct call is right, add one line
to the pull request description (editing it runs this check again):

  **Reuse:** <what you searched, what you found, and what this builds on or why nothing fit>`;

function changes(dir) {
  const git = (...args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
  const names = git('diff', '--name-status', '--no-renames', '-z', 'HEAD^1', 'HEAD').split('\0').filter(Boolean);
  const files = [];
  for (let i = 0; i < names.length; i += 2) {
    const [status, file] = [names[i], names[i + 1]];
    if (status === 'D') { files.push({ file, added: [], before: '', deleted: true }); continue; }
    if (!isSource(file)) { files.push({ file, added: [], before: '' }); continue; }
    const added = git('diff', '--no-renames', '--unified=0', 'HEAD^1', 'HEAD', '--', file).split('\n')
      .filter((l) => l.startsWith('+') && !l.startsWith('+++ ')).map((l) => l.slice(1));
    files.push({ file, added, before: status === 'A' ? null : git('show', `HEAD^1:${file}`) });
  }
  return files;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = path.resolve(process.argv[2] ?? '.');
  const { pull_request: pr, repository } = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
  const files = changes(dir);
  const touched = new Set(files.map((f) => f.file));
  const copies = [];
  for (const copy of copiesIn(repository.name).filter((c) => touched.has(c.file))) {
    let home;
    try {
      home = sourceText(copy);
    } catch {
      console.log(`Not checked: ${copy.file}. Its home (${copy.repo}) is private and this run cannot read it.`);
      continue;
    }
    const here = path.join(dir, copy.file);
    copies.push({ file: copy.file, home: `${copy.repo} ${copy.source}`, same: existsSync(here) && readFileSync(here, 'utf8') === home });
  }
  const problems = reuseProblems({ repo: repository.name, files, copies, body: pr.body });
  console.log(problems.length ? `${problems.map((p) => `- ${p}`).join('\n')}\n\n${HOW}` : 'Nothing here repeats shared code.');
  process.exitCode = problems.length ? 1 : 0;
}
