#!/usr/bin/env node
// Status docs that say what is true "now" must say when someone last checked that against the live thing.
//
// On 2026-12-19 the focus log and the completion board both still read "Last updated: 2026-07" while the
// focus log had new decisions appended in December. An agent reading them could not tell current from old.
// Each doc in source-of-truth/living-docs.json must carry a line like
//   **Last verified:** 2026-12-19
// (the first "Last verified" date in the file counts). This reports every doc whose date is older than its
// allowance, or that has no such date, or that could not be read.
//
//   node scripts/check-doc-freshness.mjs [--details] [--today YYYY-MM-DD] [--report file.md]
//
// It also reads each folder under "inboxes" (LPL knowledge/inbox). A note there is captured, not finished: it
// must say "Status: open" or "Status: filed", and an open one older than maxOpenDays is counted. The weekly
// check posts this report in a public issue and the notes are private, so names appear only with --details.
//
// And it looks for Lincoln's rulings stuck in open pull requests: the decision lookup reads main, so on 2026-12-24
// three rulings had been unfindable for six to fourteen weeks. A dated ruling added to a document in a pull request
// open longer than openPulls.maxOpenDays counts, unless that document on main has a ruling with that date by now.
// Saved somewhere else, or not a ruling: list the pull request in openPulls.settled, with why.
//
// Docs in this repo are read from the working tree; docs in other repos from GitHub (`gh api`, main
// branch), so a token that can read them is needed. Exit 1 when anything needs attention.

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { decisionsIn } from './decision-index.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const THIS_REPO = 'lincolnnunnally/AppEngine';
const DAY = 24 * 60 * 60 * 1000;

/** The first "Last verified" date in the text, as YYYY-MM-DD, or null. */
export function findLastVerified(text) {
  const match = /last verified\W{0,6}(\d{4}-\d{2}-\d{2})/i.exec(text);
  return match ? match[1] : null;
}

/** One doc's state: { ok, verified, ageDays, problem }. */
export function assess(entry, text, today) {
  if (text == null) return { ok: false, verified: null, ageDays: null, problem: 'could not be read' };
  const verified = findLastVerified(text);
  if (!verified) return { ok: false, verified: null, ageDays: null, problem: 'has no "Last verified" date' };
  const ageDays = Math.floor((Date.parse(today) - Date.parse(verified)) / DAY);
  if (Number.isNaN(ageDays)) return { ok: false, verified, ageDays: null, problem: 'has an unreadable date' };
  if (ageDays > entry.maxAgeDays) {
    return { ok: false, verified, ageDays, problem: `last verified ${ageDays} days ago (allowed ${entry.maxAgeDays})` };
  }
  return { ok: true, verified, ageDays, problem: null };
}

export function report(results, today) {
  const late = results.filter((r) => !r.state.ok);
  const lines = [
    `## Status docs: ${results.length - late.length} of ${results.length} verified recently (${today})`,
    '',
  ];
  if (late.length) {
    lines.push(
      'Each of these says what is true now. Check it against the live thing (the page, the database, the',
      'branch), fix what is wrong, then set its "Last verified" date. Do not just move the date.',
      '',
      '| Doc | Problem | What it is for |',
      '|---|---|---|',
      ...late.map((r) => `| ${r.entry.repo} \`${r.entry.path}\` | ${r.state.problem} | ${r.entry.why} |`),
      '',
    );
  }
  if (late.some((r) => r.state.problem === 'could not be read')) {
    lines.push(
      '"Could not be read" is this run\'s token, not the doc: the default workflow token reads only this',
      'repo. Set `FLEET_READ_TOKEN` to a read-only token for the private repos; until then, run',
      '`npm run docs:freshness` where `gh` is signed in.',
      '',
    );
  }
  lines.push('List of docs: `source-of-truth/living-docs.json`.');
  return lines.join('\n');
}

// "Filed in: [name](link)"; notes from before 2026-12-23 say "Curated:" or "Curated destination:".
const RECEIPT = /^\W*(?:filed in|curated(?: destination)?)\W*:\W*[^\n]*\[[^\]\n]+\]\([^)\s]+\)/im;

/** One inbox note's problem, or null. Its date is the one its file name starts with. */
export function assessNote(inbox, name, text, today) {
  if (text == null) return 'could not be read';
  const status = /^\W*status\W{1,6}(open|filed)\b/im.exec(text)?.[1].toLowerCase();
  if (!status) return 'has no "Status: open" or "Status: filed" line';
  if (status === 'filed') return RECEIPT.test(text) ? null : 'is marked filed but has no "Filed in:" line linking to where it went';
  const date = /^\d{4}-\d{2}-\d{2}/.exec(name)?.[0];
  if (!date) return 'is open and its name does not start with a date';
  const days = Math.floor((Date.parse(today) - Date.parse(date)) / DAY);
  return days > inbox.maxOpenDays ? `open for ${days} days (allowed ${inbox.maxOpenDays})` : null;
}

/** notes: [{ inbox, name, problem }]; name null when the folder itself could not be read. */
export function inboxReport(notes, { details = false } = {}) {
  const late = notes.filter((n) => n.problem);
  const lines = [`## Knowledge inbox: ${late.length ? `${late.length} to look at` : 'nothing waiting too long'}`];
  if (late.length) {
    lines.push(
      '',
      'File each note: put it in the document or issue that owns the topic, link that from the note, and set',
      '"Status: filed". An idea stays an idea; filing it does not approve it.',
      '',
      ...(!details
        ? ['Which ones: run `npm run docs:freshness -- --details` where `gh` can read the private repo. Do not paste that here.']
        : late.map((n) => `- ${n.inbox.repo} \`${n.inbox.path}${n.name ? `/${n.name}` : ''}\`: ${n.problem}`)),
    );
  }
  return lines.join('\n');
}

function readInbox(inbox, today) {
  let files;
  try {
    files = JSON.parse(
      execFileSync('gh', ['api', `repos/${inbox.repo}/contents/${inbox.path}?ref=main`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }),
    );
  } catch {
    return [{ inbox, name: null, problem: 'could not be read' }];
  }
  return files
    .map((f) => f.name)
    .filter((name) => name.endsWith('.md') && name !== 'README.md')
    .map((name) => ({ inbox, name, problem: assessNote(inbox, name, readDoc({ repo: inbox.repo, path: `${inbox.path}/${name}` }), today) }));
}

/**
 * Dates of rulings a pull request would add that main does not have. files: [{ path, added: text, main: text or null }].
 * Only documents: a dated code comment ships with its code.
 */
export function strandedRulings(files) {
  const dates = new Set();
  for (const { path: file, added, main } of files) {
    if (!/\.mdx?$/.test(file)) continue;
    const saved = new Set(decisionsIn(main ?? '').map((d) => d.date));
    for (const { date } of decisionsIn(added)) if (!saved.has(date)) dates.add(date);
  }
  return [...dates].sort();
}

/** pulls: [{ name: "repo#1", dates, problem }]. Which ones stays private, like the inbox notes. */
export function pullsReport(pulls, { details = false } = {}) {
  const late = pulls.filter((p) => p.problem || p.dates.length);
  const lines = [`## Rulings stuck in open pull requests: ${late.length ? `${late.length} to look at` : 'none found'}`];
  if (late.length) {
    lines.push(
      '',
      'The decision lookup reads main, so nobody can find these. Merge the ruling on its own, or save it in the file',
      'that owns the topic. Leave the unfinished work in its draft.',
      '',
      ...(!details
        ? ['Which ones: run `npm run docs:freshness -- --details` where `gh` can read the private repos. Do not paste that here.']
        : late.map((p) => `- ${p.name}: ${p.problem ?? `ruling dated ${p.dates.join(', ')}`}`)),
    );
  }
  return lines.join('\n');
}

const ghJson = (...args) =>
  JSON.parse(execFileSync('gh', ['api', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28 }));

function readPulls({ owner, maxOpenDays, settled = {} }, today) {
  const before = new Date(Date.parse(today) - maxOpenDays * DAY).toISOString().slice(0, 10);
  const found = [];
  try {
    for (let page = 1; page <= 10; page += 1) {
      const q = `is:pr is:open archived:false user:${owner} created:<${before}`;
      const { items } = ghJson('-X', 'GET', 'search/issues', '-f', `q=${q}`, '-f', 'per_page=100', '-f', `page=${page}`);
      found.push(...items);
      if (items.length < 100) break;
    }
  } catch {
    return [{ name: 'open pull requests', dates: [], problem: 'could not be read' }];
  }
  return found.flatMap((item) => {
    const repo = item.repository_url.split('/repos/')[1];
    const name = `${repo.split('/')[1]}#${item.number}`;
    if (settled[name]) return [];
    try {
      const files = ghJson(`repos/${repo}/pulls/${item.number}/files?per_page=100`)
        .filter((f) => /\.mdx?$/.test(f.filename) && f.patch)
        .map((f) => ({ path: f.filename, added: f.patch.split('\n').filter((l) => l.startsWith('+')).map((l) => l.slice(1)).join('\n') }))
        .filter((f) => decisionsIn(f.added).length)
        .map((f) => ({ ...f, main: readDoc({ repo, path: f.path }) }));
      return [{ name, dates: strandedRulings(files), problem: null }];
    } catch {
      return [{ name, dates: [], problem: 'could not be read' }];
    }
  });
}

function readDoc(entry) {
  if (entry.repo === THIS_REPO) {
    try {
      return readFileSync(path.join(ROOT, entry.path), 'utf8');
    } catch {
      return null;
    }
  }
  try {
    const res = JSON.parse(
      execFileSync('gh', ['api', `repos/${entry.repo}/contents/${entry.path}?ref=main`], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      }),
    );
    return Buffer.from(res.content, 'base64').toString('utf8');
  } catch {
    return null;
  }
}

function main(argv) {
  const opt = (name) => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const today = opt('--today') ?? new Date().toISOString().slice(0, 10);
  const { docs, inboxes = [], openPulls } = JSON.parse(readFileSync(path.join(ROOT, 'source-of-truth', 'living-docs.json'), 'utf8'));
  const results = docs.map((entry) => ({ entry, state: assess(entry, readDoc(entry), today) }));
  const notes = inboxes.flatMap((inbox) => readInbox(inbox, today));
  const pulls = openPulls ? readPulls(openPulls, today) : [];
  const details = argv.includes('--details');
  const text = [report(results, today), inboxReport(notes, { details }), pullsReport(pulls, { details })].join('\n\n');
  console.log(text);
  if (opt('--report')) writeFileSync(opt('--report'), `${text}\n`);
  return results.every((r) => r.state.ok) && notes.every((n) => !n.problem) && pulls.every((p) => !p.problem && !p.dates.length) ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main(process.argv.slice(2)));
}
