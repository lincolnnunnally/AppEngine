#!/usr/bin/env node
// Lincoln's dated decisions, found where they were written down, listed in one place.
//
// Why (LPL #104, 2026-12-22): his decisions were recorded, but in docs and code comments spread over every
// repo. ecosystem-owner-rulings.md holds eleven of them. An agent, or ChatGPT, asked "did Lincoln already decide
// this?" had nowhere to look, so he was asked again. This does not copy or restate a decision: it finds lines
// that already say "owner"/"Lincoln" beside a date and links to them. The linked file stays the home.
//
//   node scripts/decision-index.mjs --out <LPL checkout>/knowledge/decisions <repoDir...>
//       Write one page per repo plus README.md. Reads origin/<default branch> of each clone (fetch first).
//       Add --keep-others to update one app right after its decision changed: other pages, and the date of the
//       last full read, stay as they are.
//   node scripts/decision-index.mjs --find "word word" <repoDir...>
//       Print the matching decisions, newest first. Writes nothing.
//
// The pages quote private repos. AppEngine is public, so --out refuses to write inside it.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATE = '20\\d\\d-[01]\\d-[0-3]\\d';
const WHO = "(?:\\bowner\\b(?![-_]|'s to-do)|\\bLincoln\\b)";
const VERB = '(?:rul|deci|direct|clarif|said|says|ask|request|approv|confirm|chose|want|reaffirm|instruct)';
// "(owner, 2026-12-07)", "owner ruling 2026-11-13", "Lincoln approved this on 2026-12-15" ...
const WHO_THEN_DATE = new RegExp(`${WHO}(?:,| on|:)?\\s*(${DATE})|${WHO}[^|.;]{0,12}${VERB}(?:[^|;.]|\\.["”']){0,40}?(${DATE})`, 'i');
// "2026-12-21 — owner clarification", "2026-07-04 ... Lincoln decided"
const DATE_THEN_WHO = new RegExp(`(${DATE})[^|.;]{0,12}?${WHO}[^|.;]{0,12}${VERB}`, 'i');
// Something still waiting for him is not a decision, even with his name and a date on the line.
const UNSETTLED = /\bstatus:?\W*draft\b|decision (?:is )?(?:required|needed|pending)|(?:awaiting|pending|waiting (?:on|for)) (?:the )?(?:owner|Lincoln)|needs (?:the )?(?:owner|Lincoln)(?:'s)? (?:decision|approval|ok)\b|(?:proposed|drafts?) for (?:the )?(?:owner|Lincoln)/i;
const MAX = 260;

/** The date of the owner decision a line records, or null. */
export function decisionDate(line) {
  const m = WHO_THEN_DATE.exec(line) ?? DATE_THEN_WHO.exec(line);
  return m ? (m[1] ?? m[2]) : null;
}

const COMMENT = /^\s*(?:\/\/+|#(?!#| [A-Z][a-z]+$)|\*(?!\*)|\/\*+|<!--|--|\{\/\*)\s?/;
const TRAILING_COMMENT = /^.*?\s(?:\/\/|#|\/\*)\s(?=.*20\d\d-)/;
const clean = (line, code) =>
  (code ? line.replace(COMMENT, '').replace(/^\s*[rf]?["'`]+/, '').replace(/["'`]{3}.*$|["'`][,)]*\s*$/, '') : line)
    .replace(/^\s*(?:#{1,6}|[-*>]|\d+[a-z]?\.)\s+/, '')
    .replace(/\*\/\}?\s*$|-->\s*$/, '')
    .replace(/\*\*|`/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** For code: which lines are prose (a comment, or inside a docstring or block comment). */
function proseLines(lines) {
  let inDoc = false;
  let inBlock = false;
  return lines.map((line) => {
    const quotes = (line.match(/"""|\x27{3}/g) ?? []).length;
    const opens = /\/\*/.test(line) && !/\*\//.test(line.slice(line.indexOf('/*')));
    const prose = COMMENT.test(line) || inDoc || inBlock || quotes > 0;
    if (quotes % 2 === 1) inDoc = !inDoc;
    if (inBlock && /\*\//.test(line)) inBlock = false;
    else if (!inBlock && opens) inBlock = true;
    return prose;
  });
}

/** Every dated owner decision in one file: [{ date, line, text }]. */
export function decisionsIn(text, { code = false, rulings = false } = {}) {
  const lines = text.split('\n');
  const prose = code ? proseLines(lines) : [];
  const found = [];
  let synced = false;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    // The shared blocks are the same in every repo; their home is AppEngine's shared-*.md.
    if (/<!-- LPL-[A-Z-]+:START -->/.test(line)) synced = true;
    if (/<!-- LPL-[A-Z-]+:END -->/.test(line)) synced = false;
    if (synced) continue;
    const heading = rulings ? new RegExp(`^## (${DATE})`).exec(line) : null;
    const date = heading ? heading[1] : decisionDate(line);
    if (!date) continue;
    let out = clean(code && !prose[i] ? line.replace(TRAILING_COMMENT, '') : line, code);
    const isHeading = !code && /^#{1,6} /.test(line);
    const joinable = !code || prose[i];
    // A sentence usually starts a line above the date and ends below it.
    if (!isHeading && joinable && i > 0) {
      const prev = lines[i - 1];
      const startsHere = /^\s*(?:"""|\x27{3}|\/\*)/.test(line);
      const joins = code ? prose[i - 1] && !startsHere : prev.trim() && !/^\s*(?:#|[-*>|] |\d+\.)/.test(line);
      if (joins && !/[.:!?]["')*]*\s*$/.test(prev) && !/^#{1,6} /.test(prev)) out = `${clean(prev, code)} ${out}`;
    }
    const closed = code && /(?:"""|\x27{3}).*(?:"""|\x27{3})\s*$|\*\//.test(line);
    for (let j = i + 1; joinable && !closed && j < lines.length && j < i + 4 && out.length < MAX; j += 1) {
      const next = lines[j];
      if (isHeading && !next.trim()) continue;
      if (!next.trim() || /^#{1,6} /.test(next) || (code ? !prose[j] : /^\s*(?:[-*>|]|\d+[a-z]?\.)\s/.test(next))) break;
      out += `${isHeading && j <= i + 2 && !out.includes(': ') ? ': ' : ' '}${clean(next, code)}`;
      if (code && /"""|\x27{3}|\*\//.test(next)) break;
    }
    out = out.trim();
    if (!heading && UNSETTLED.test(out.slice(0, out.indexOf(date) + date.length + 20))) continue;
    if (out.length > MAX) out = `${out.slice(0, MAX).replace(/\s+\S*$/, '')} …`;
    if (out.length < 25) continue;
    found.push({ date, line: i + 1, text: out });
  }
  return found;
}

/** Drop the same words recorded twice in one repo (CLAUDE.md and AGENTS.md often match). Docs win over code. */
export function dedupe(items) {
  const seen = new Set();
  return items.filter((item) => {
    const key = `${item.date}|${item.text.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 70)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const byNewest = (a, b) => b.date.localeCompare(a.date) || a.file.localeCompare(b.file) || a.line - b.line;
const escape = (s) => s.replace(/</g, '&lt;').replace(/\[/g, '\\[').replace(/\]/g, '\\]');

const GENERATED = 'Generated by AppEngine `scripts/decision-index.mjs`.';

export function page(repo, items) {
  const row = (d) => `- **${d.date}** ${escape(d.text)} [${path.basename(d.file)}](https://github.com/${repo.full}/blob/${repo.branch}/${encodeURI(d.file)}#L${d.line})`;
  const docs = items.filter((d) => !d.code);
  const code = items.filter((d) => d.code);
  const lines = [
    `# Lincoln's decisions recorded in ${repo.name}`,
    '',
    `${GENERATED} Do not edit: fix the linked file. The newest decision on a`,
    'topic wins. Open the link before relying on a line; this shows only its first words.',
  ];
  if (docs.length) lines.push('', `## In documents (${docs.length})`, '', ...docs.map(row));
  if (code.length) lines.push('', `## In code comments (${code.length})`, '', ...code.map(row));
  return `${lines.join('\n')}\n`;
}

function git(dir, args) {
  return execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
}

function describeRepo(dir) {
  const full = git(dir, ['remote', 'get-url', 'origin']).trim().replace(/\.git$/, '').split(/[/:]/).slice(-2).join('/');
  const branches = git(dir, ['for-each-ref', '--format=%(refname:lstrip=3)', 'refs/remotes/origin']).split('\n').filter(Boolean);
  let branch;
  try {
    branch = git(dir, ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD']).trim().replace(/^origin\//, '');
  } catch {
    branch = branches.includes('main') ? 'main' : branches.find((b) => b !== 'HEAD');
  }
  return { dir, full, name: full.split('/')[1], branch };
}

const DOC = /\.mdx?$/i;
const RULINGS = /owner-rulings\.md$/;
// The last entry is this script: its comments show how a decision is written, and are not decisions.
const SKIP = /(?:^|\/)(?:node_modules|dist|build|vendor|archive|knowledge\/decisions)\/|(?:^|\/)(?:tests?|__tests__)\/|\.(?:test|spec)\.|(?:^|\/)test_|\.min\.|scripts\/decision-index\./i;

function readRepo(repo) {
  const ref = `origin/${repo.branch}`;
  // A rulings page counts by its headings, so it is read whether or not a line in it says "owner".
  let files = git(repo.dir, ['ls-tree', '-r', '--name-only', ref])
    .split('\n')
    .filter((f) => RULINGS.test(f))
    .map((f) => `${ref}:${f}`)
    .join('\n');
  try {
    files += `\n${git(repo.dir, ['grep', '-lIiE', "(owner|lincoln).*20[0-9]{2}-[0-9]{2}-[0-9]{2}|20[0-9]{2}-[0-9]{2}-[0-9]{2}.*(owner|lincoln)", ref, '--', '*.md', '*.mdx', '*.py', '*.ts', '*.tsx', '*.js', '*.jsx', '*.mjs', '*.sql', '*.yml', '*.css'])}`;
  } catch {
    // git grep exits 1 when nothing matches
  }
  const items = [];
  for (const file of new Set(files.split('\n').filter(Boolean).map((f) => f.slice(ref.length + 1)))) {
    if (SKIP.test(file)) continue;
    const code = !DOC.test(file);
    const rulings = RULINGS.test(file);
    for (const d of decisionsIn(git(repo.dir, ['show', `${ref}:${file}`]), { code, rulings })) items.push({ ...d, file, code });
  }
  items.sort((a, b) => Number(a.code) - Number(b.code) || byNewest(a, b));
  return dedupe(items);
}

function main(argv) {
  const opt = (name) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined);
  const out = opt('--out');
  const find = opt('--find');
  const dirs = argv.filter((a) => !a.startsWith('--') && a !== out && a !== find);
  if (!dirs.length || !(out || find)) {
    console.error('Usage: decision-index.mjs (--out <dir> [--keep-others] | --find "words") <repoDir...>');
    return 2;
  }
  if (out && !path.relative(ROOT, path.resolve(out)).startsWith('..')) {
    console.error('Refusing to write in AppEngine: it is a public repo and these pages quote private ones.');
    return 2;
  }
  const repos = dirs.map(describeRepo).map((repo) => ({ repo, items: readRepo(repo) })).filter((r) => r.items.length);

  if (find) {
    const words = find.toLowerCase().split(/\s+/).filter(Boolean);
    const hits = repos
      .flatMap(({ repo, items }) => items.map((d) => ({ ...d, repo: repo.name })))
      .filter((d) => words.every((w) => `${d.text} ${d.repo} ${d.file}`.toLowerCase().includes(w)))
      .sort(byNewest);
    for (const d of hits) console.log(`${d.date}  ${d.repo}/${d.file}:${d.line}\n    ${d.text}`);
    console.log(`${hits.length} found.`);
    return 0;
  }

  mkdirSync(out, { recursive: true });
  // A page left from an earlier run would keep showing decisions that are gone.
  const repoNames = dirs.map((dir) => describeRepo(dir).name);
  const scanned = new Set(repoNames.map((name) => `${name}.md`));
  const oldReadme = existsSync(path.join(out, 'README.md')) ? readFileSync(path.join(out, 'README.md'), 'utf8') : '';
  const old = readdirSync(out).filter((f) => f.endsWith('.md') && f !== 'README.md' && readFileSync(path.join(out, f), 'utf8').includes(GENERATED));
  const unscanned = old.filter((f) => !scanned.has(f));
  // --keep-others updates only the repos passed; every other page stays as it is.
  const keep = argv.includes('--keep-others');
  if (unscanned.length && !keep) {
    console.error(`Not run: ${unscanned.join(', ')} came from repos missing from this run. Clone them and pass them too, add --keep-others to update only the repos passed, or delete the page if the repo is gone.`);
    return 1;
  }
  const rows = unscanned.map((f) => {
    const dates = [...readFileSync(path.join(out, f), 'utf8').matchAll(/^- \*\*(\d{4}-\d{2}-\d{2})\*\*/gm)].map((m) => m[1]);
    return { name: f.slice(0, -3), count: dates.length, newest: dates.sort().at(-1) };
  });
  for (const f of old) if (scanned.has(f)) rmSync(path.join(out, f));
  for (const { repo, items } of repos) writeFileSync(path.join(out, `${repo.name}.md`), page(repo, items));
  rows.push(...repos.map(({ repo, items }) => ({ name: repo.name, count: items.length, newest: items.map((d) => d.date).sort().at(-1) })));
  rows.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  const total = rows.reduce((n, r) => n + r.count, 0);
  const today = new Date().toISOString().slice(0, 10);
  // A one-app update must not renew the date: the weekly check uses it to notice that the daily refresh stopped.
  const last = keep && unscanned.length && /^Last verified: (\d{4}-\d{2}-\d{2}) \((generated from \d+ repos)/m.exec(oldReadme);
  const again = `${dirs.length === 1 ? repoNames[0] : `${dirs.length} repos`} read again ${today}`;
  const read = last ? `${last[2]}; ${again}` : keep ? `${again}, the other pages kept` : `generated from ${dirs.length} repos`;
  writeFileSync(
    path.join(out, 'README.md'),
    [
      '# What Lincoln has already decided',
      '',
      `${total} dated decisions, found in the files where they were written down. Look here before asking him or proposing`,
      'a direction: open the page for the app and search it for the topic. The newest decision on a topic wins.',
      '',
      `Last verified: ${last ? last[1] : today} (${read}) by AppEngine \`scripts/decision-index.mjs\`. Do not edit these pages. A`,
      'line can also be a note about a decision, so read the linked file before calling something settled. A',
      'decision shows up here only when the line that records it says "owner" or "Lincoln" beside its date, for example',
      '`(owner, 2026-12-22)`. Something missing here may still have been decided; search the app\'s repo too.',
      '',
      '| App or repo | Decisions | Newest |',
      '|---|---|---|',
      ...rows.map((r) => `| [${r.name}](${r.name}.md) | ${r.count} | ${r.newest} |`),
      '',
    ].join('\n'),
  );
  console.log(`${total} decisions on ${rows.length} pages (${read}) in ${out}`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
