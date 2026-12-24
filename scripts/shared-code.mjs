#!/usr/bin/env node
// Shared files that are copied into apps, kept the same everywhere from one source.
//
// 2026-12-24: the visitor tracker had been fixed three times in its home, and 18 of 22 apps still ran a copy from
// before one of the fixes, because nothing noticed. The list of files and apps is
// source-of-truth/shared-capabilities.json ("copies").
//
//   node scripts/shared-code.mjs sync <repo dir>...    write the current files into an app's checkout
//   node scripts/shared-code.mjs check <repo dir>...   exit 1 if a copy there differs from its home
//   node scripts/shared-code.mjs fleet [--report f.md] every app's default branch on GitHub (needs a token that can read them)
//   node scripts/shared-code.mjs build                 rebuild the plain-JavaScript tracker and the table in module-catalog.md
//
// A file whose home is another repo is read from a checkout beside this one, or from GitHub.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OWNER = 'lincolnnunnally';
const CLIENT = 'shared-client/lpl-telemetry';
const CATALOG = 'source-of-truth/module-catalog.md';
const START = '<!-- SHARED-CAPABILITIES:START (generated: npm run shared-code -- build) -->';
const END = '<!-- SHARED-CAPABILITIES:END -->';

export const registry = JSON.parse(readFileSync(path.join(ROOT, 'source-of-truth/shared-capabilities.json'), 'utf8'));

const readOrNull = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : null);

/** A file on a repo's default branch, or null when it is not there. Any other failure throws. */
function onGitHub(repo, file) {
  try {
    return execFileSync('gh', ['api', '-H', 'Accept: application/vnd.github.raw', `repos/${OWNER}/${repo}/contents/${file}`],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 24 });
  } catch (error) {
    const said = String(error.stderr ?? error.message);
    // A repo the token cannot see also answers 404, so ask for the repo itself before calling a file missing.
    if (/HTTP 404/.test(said)) {
      execFileSync('gh', ['api', `repos/${OWNER}/${repo}`, '--jq', '.name'], { stdio: ['ignore', 'pipe', 'pipe'] });
      return null;
    }
    throw error;
  }
}

/** The current text of a shared file. Throws when its home cannot be read. */
export function sourceText({ repo, source }) {
  const local = path.join(repo === 'AppEngine' ? ROOT : path.join(ROOT, '..', repo), source);
  const text = readOrNull(local) ?? (repo === 'AppEngine' ? null : onGitHub(repo, source));
  if (text == null) throw new Error(`${repo} ${source} is missing`);
  return text;
}

/** The shared files one repo carries: [{ capability, repo, source, file }]. */
export function copiesIn(repo, copies = registry.copies) {
  return copies.flatMap((copy) => {
    const name = Object.keys(copy.to).find((key) => key.toLowerCase() === repo.toLowerCase());
    return name ? [{ capability: copy.capability, repo: copy.repo, source: copy.source, file: copy.to[name] }] : [];
  });
}

export function repoName(dir) {
  try {
    const url = execFileSync('git', ['-C', dir, 'remote', 'get-url', 'origin'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return url.trim().replace(/\.git$/, '').split(/[/:]/).at(-1);
  } catch {
    return path.basename(path.resolve(dir));
  }
}

/** The plain-JavaScript file for apps without TypeScript, made from the TypeScript one. */
export function toJs(text, name) {
  const ts = createRequire(import.meta.url)('typescript');
  const { outputText } = ts.transpileModule(text, {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext, removeComments: false },
  });
  return `// Made from AppEngine ${CLIENT}/${name} by scripts/shared-code.mjs. Do not edit.\n${outputText}`;
}

const WORDS = { service: 'Shared service', copied: 'Shared file', rules: 'Shared rules', per_app: 'Not shared yet' };

export function capabilityTable(reg = registry) {
  const uses = (slug) => new Set(reg.copies.filter((c) => c.capability === slug).flatMap((c) => Object.keys(c.to))).size;
  const rows = reg.capabilities.map((c) => {
    const how = WORDS[c.mode] + (uses(c.slug) ? `; copied files in ${uses(c.slug)} repos` : '');
    const notes = [c.update, c.boundary, c.note].filter(Boolean).join(' ');
    return `| ${c.area} | ${how} | ${c.home} | ${notes} |`;
  });
  return [START, `Checked ${reg.verified}. Source: \`shared-capabilities.json\` (interfaces, tests and consumers are there).`, '',
    '| Capability | How it is shared | Home, or the strongest code to reuse | How to update it, and its limits |', '|---|---|---|---|', ...rows, END].join('\n');
}

export function withTable(catalog, table = capabilityTable()) {
  const s = catalog.indexOf(START);
  const e = catalog.indexOf(END);
  if (s === -1 || e < s) throw new Error(`${CATALOG} has no generated table markers`);
  return catalog.slice(0, s) + table + catalog.slice(e + END.length);
}

function build() {
  for (const name of ['telemetry.ts', 'telemetry-spa.ts']) {
    const out = path.join(ROOT, CLIENT, 'js', name.replace(/ts$/, 'js'));
    mkdirSync(path.dirname(out), { recursive: true });
    writeFileSync(out, toJs(readFileSync(path.join(ROOT, CLIENT, name), 'utf8'), name));
  }
  const catalog = path.join(ROOT, CATALOG);
  writeFileSync(catalog, withTable(readFileSync(catalog, 'utf8')));
}

function local(dirs, write) {
  let wrong = 0;
  for (const dir of dirs) {
    const repo = repoName(dir);
    const files = copiesIn(repo);
    if (!files.length) console.log(`${repo}: carries no shared files`);
    for (const copy of files) {
      const to = path.join(dir, copy.file);
      const text = sourceText(copy);
      if (readOrNull(to) === text) continue;
      if (!write) { wrong += 1; console.error(`${repo}: ${copy.file} differs from ${copy.repo} ${copy.source}`); continue; }
      mkdirSync(path.dirname(to), { recursive: true });
      writeFileSync(to, text);
      console.log(`${repo}: updated ${copy.file}`);
    }
  }
  return wrong;
}

export function fleet(read = onGitHub, reg = registry) {
  const stale = [];
  const unread = [];
  const repos = [...new Set(reg.copies.flatMap((c) => Object.keys(c.to)))].sort();
  for (const repo of repos) {
    for (const copy of copiesIn(repo, reg.copies)) {
      try {
        const now = read(repo, copy.file);
        if (now !== sourceText(copy)) stale.push(`- ${repo}: \`${copy.file}\` ${now == null ? 'is missing' : 'is an old copy'} (home: ${copy.repo} \`${copy.source}\`)`);
      } catch {
        unread.push(`- ${repo}: \`${copy.file}\` could not be checked`);
      }
    }
  }
  const lines = [`## Shared code: ${stale.length ? `${stale.length} old copies` : 'no old copies found'} in ${repos.length} repos`, '', ...stale];
  if (unread.length) lines.push('', `**${unread.length} not checked** (the token cannot read them):`, ...unread);
  if (stale.length) lines.push('', 'Fix: `npm run shared-code -- sync <repo dir>`, run that app\'s checks, then open and merge a PR there.');
  return { ok: !stale.length && !unread.length, text: lines.join('\n') };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, ...rest] = process.argv.slice(2);
  if (command === 'build') build();
  else if (command === 'fleet') {
    const { ok, text } = fleet();
    console.log(text);
    if (rest[0] === '--report' && rest[1]) writeFileSync(rest[1], `${text}\n`);
    process.exitCode = ok ? 0 : 1;
  } else if ((command === 'sync' || command === 'check') && rest.length) {
    process.exitCode = local(rest, command === 'sync') ? 1 : 0;
  } else {
    console.error('Usage: shared-code.mjs sync|check <repo dir>... | fleet [--report file.md] | build');
    process.exitCode = 2;
  }
}
