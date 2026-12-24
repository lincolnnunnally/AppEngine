#!/usr/bin/env node
// Put the shared agent rules at the top of a repo's CLAUDE.md and AGENTS.md.
//
// Why: THE ONE RULE and the anti-drift rules lived in docs (CURRENT_SCOPE, the
// module catalog, the playbook) that an agent only sees if it chooses to open
// them. A cold session never did. The files agents load automatically are
// CLAUDE.md (Claude Code) and AGENTS.md (Codex, Cursor, Copilot, Gemini CLI and
// most others), so the rules go in both, between markers, from one source.
//
// Two blocks, each with one source file:
//   rules       source-of-truth/shared-agent-rules.md       (top of the file)
//   owner-asks  source-of-truth/shared-owner-ask-rules.md   (after the rules)
//
// Both are the short form, because every session reads them before any work, once per repo it has open: on 2026-12-24
// a session with 66 repos read 68,000 words. Keep them short (test: sync-agent-rules.test.mjs). The full wording is
// shared-agent-rules-full.md and owner-task-queue.md.
//
// Why the second block (2026-12-19): the "Asks of Lincoln" section was pasted by
// hand into all 67 repos. The 2026-11-06 accuracy gate (--verified-how) and the
// 2026-12-14 blocker ruling reached one copy, so 66 repos told agents to run a
// command the CLI refuses. A hand-pasted copy found at its old heading is
// replaced in place, so a repo keeps its layout.
//
//   node scripts/sync-agent-rules.mjs [repoDir...]           # write/refresh both blocks
//   node scripts/sync-agent-rules.mjs [repoDir...] --check   # exit 1 if missing or stale
//   node scripts/sync-agent-rules.mjs --fleet [--repos a,b] [--skip a,b] [--owner o] [--report file.md]
//       Check every repo's default branch on GitHub through `gh api`, without a clone.
//       With no --repos it lists the owner's repos (needs a token that can list them;
//       a repo-scoped token sees public repos only, and the report says so).
//
// repoDir defaults to this repo. AGENTS.md is created if missing; CLAUDE.md too.
// Everything outside the markers is left exactly as it was.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const sot = join(here, '..', 'source-of-truth');
const FILES = ['CLAUDE.md', 'AGENTS.md'];

const RULES = {
  start: '<!-- LPL-SHARED-AGENT-RULES:START -->',
  end: '<!-- LPL-SHARED-AGENT-RULES:END -->',
  body: readFileSync(join(sot, 'shared-agent-rules.md'), 'utf8').trim(),
};
const OWNER_ASKS = {
  start: '<!-- LPL-OWNER-ASKS:START -->',
  end: '<!-- LPL-OWNER-ASKS:END -->',
  body: readFileSync(join(sot, 'shared-owner-ask-rules.md'), 'utf8').trim(),
  // Headings of the hand-pasted copies this block replaces.
  legacyHeadings: [
    /^## Asks of Lincoln go on his to-do list\b.*$/m,
    /^## Asking Lincoln for something \(owner request, 2026-11-01\)\s*$/m,
  ],
};

const block = (b) => `${b.start}\n${b.body}\n${b.end}`;

function replaceMarked(text, b) {
  const s = text.indexOf(b.start);
  const e = text.indexOf(b.end);
  if (s === -1 || e <= s) return null;
  return text.slice(0, s) + block(b) + text.slice(e + b.end.length);
}

function withRules(text) {
  const marked = replaceMarked(text, RULES);
  if (marked !== null) return marked;
  // Insert right after the first H1 if the file opens with one, else at the very top.
  const lines = text.split('\n');
  if (lines[0]?.startsWith('# ')) {
    const rest = lines.slice(1).join('\n').replace(/^\n+/, '');
    return `${lines[0]}\n\n${block(RULES)}\n\n${rest}`;
  }
  return text.trim() ? `${block(RULES)}\n\n${text}` : `${block(RULES)}\n`;
}

function withOwnerAsks(text) {
  const marked = replaceMarked(text, OWNER_ASKS);
  if (marked !== null) return marked;

  // A hand-pasted copy: replace it where it stands, up to the next "## " heading.
  for (const heading of OWNER_ASKS.legacyHeadings) {
    const m = heading.exec(text);
    if (!m) continue;
    const from = m.index;
    const after = text.slice(from + m[0].length);
    const next = after.search(/^## /m);
    const to = next === -1 ? text.length : from + m[0].length + next;
    const tail = text.slice(to);
    return `${text.slice(0, from)}${block(OWNER_ASKS)}\n${tail ? `\n${tail}` : ''}`;
  }

  // None yet: put it right after the rules block.
  const e = text.indexOf(RULES.end);
  if (e === -1) return `${text.replace(/\n*$/, '\n\n')}${block(OWNER_ASKS)}\n`;
  const cut = e + RULES.end.length;
  const rest = text.slice(cut).replace(/^\n+/, '');
  return `${text.slice(0, cut)}\n\n${block(OWNER_ASKS)}\n${rest ? `\n${rest}` : ''}`;
}

function synced(text) {
  return withOwnerAsks(withRules(text));
}

// ---------------------------------------------------------------------------

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const opt = (name) => {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args[i + 1];
};
const CHECK = flag('--check');
const FLEET = flag('--fleet');
const optValues = new Set(['--repos', '--skip', '--owner', '--report'].map(opt).filter(Boolean));
const dirs = args.filter((a) => !a.startsWith('--') && !optValues.has(a));

if (FLEET) {
  fleet();
} else {
  local(dirs.length ? dirs : [join(here, '..')]);
}

function local(repoDirs) {
  let failed = 0;
  for (const dir of repoDirs.map((d) => resolve(d))) {
    const stale = [];
    for (const name of FILES) {
      const path = join(dir, name);
      const before = existsSync(path) ? readFileSync(path, 'utf8') : '';
      const after = synced(before);
      if (after === before) continue;
      if (CHECK) {
        stale.push(name);
      } else {
        writeFileSync(path, after);
        console.log(`${before ? 'updated' : 'created'} ${path}`);
      }
    }
    if (CHECK) {
      if (stale.length) {
        failed += 1;
        console.error(`Shared agent rules missing or out of date in: ${stale.join(', ')} (${dir})`);
      } else {
        console.log(`Shared agent rules present and current in ${dir}`);
      }
    }
  }
  if (CHECK && failed) {
    console.error('Fix: npm run agent-rules:sync -- <repo dir>');
    process.exit(1);
  }
}

function gh(path) {
  return JSON.parse(execFileSync('gh', ['api', path], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
}

function fileAt(repo, name, ref) {
  try {
    const res = gh(`repos/${repo}/contents/${name}?ref=${encodeURIComponent(ref)}`);
    return Buffer.from(res.content, 'base64').toString('utf8');
  } catch (error) {
    if (/HTTP 404/.test(String(error.stderr ?? error.message))) return '';
    throw error;
  }
}

function ignoresAgentsMd(repo, ref) {
  return fileAt(repo, '.gitignore', ref)
    .split('\n')
    .some((line) => ['AGENTS.md', '/AGENTS.md'].includes(line.trim()));
}

function listRepos(owner) {
  const all = [];
  let source = 'user/repos (every repo the token owns)';
  for (let page = 1; page < 20; page += 1) {
    let batch;
    try {
      batch = gh(`user/repos?affiliation=owner&per_page=100&page=${page}`);
    } catch {
      source = `users/${owner}/repos (public repos only: this token cannot list private repos)`;
      all.length = 0;
      for (let p = 1; p < 20; p += 1) {
        const pub = gh(`users/${owner}/repos?type=owner&per_page=100&page=${p}`);
        all.push(...pub);
        if (pub.length < 100) break;
      }
      break;
    }
    all.push(...batch);
    if (batch.length < 100) break;
  }
  const repos = all
    .filter((r) => r.owner?.login?.toLowerCase() === owner.toLowerCase() && !r.archived && !r.fork)
    .map((r) => ({ full: r.full_name, branch: r.default_branch }));
  return { repos, source };
}

function fleet() {
  const owner = opt('--owner') ?? 'lincolnnunnally';
  let repos;
  let source;
  if (opt('--repos')) {
    source = '--repos list';
    repos = opt('--repos').split(',').filter(Boolean).map((name) => {
      const full = name.includes('/') ? name : `${owner}/${name}`;
      return { full, branch: gh(`repos/${full}`).default_branch };
    });
  } else {
    ({ repos, source } = listRepos(owner));
  }

  const skip = new Set((opt('--skip') ?? '').split(',').filter(Boolean).map((n) => (n.includes('/') ? n : `${owner}/${n}`).toLowerCase()));
  repos = repos.filter((r) => !skip.has(r.full.toLowerCase()));

  const stale = [];
  const unreadable = [];
  for (const { full, branch } of repos) {
    try {
      const bad = FILES.filter((name) => {
        const text = fileAt(full, name, branch);
        // A repo that deliberately ignores AGENTS.md (united-under-god, uug-website) is not stale.
        if (!text && name === 'AGENTS.md' && ignoresAgentsMd(full, branch)) return false;
        return synced(text) !== text;
      });
      if (bad.length) stale.push(`${full} (${branch}): ${bad.join(', ')}`);
    } catch (error) {
      unreadable.push(`${full}: ${String(error.stderr ?? error.message).split('\n')[0]}`);
    }
  }

  const lines = [
    `Checked ${repos.length} repos from ${source}${skip.size ? `, skipping ${skip.size}` : ''}.`,
    '',
    stale.length ? `**${stale.length} out of date**:` : 'All checked repos carry the current shared rules and owner-ask rules.',
    ...stale.map((s) => `- ${s}`),
  ];
  if (unreadable.length) lines.push('', `**${unreadable.length} could not be read**:`, ...unreadable.map((s) => `- ${s}`));
  if (stale.length) {
    lines.push('', 'Fix: in each repo, `node <AppEngine>/scripts/sync-agent-rules.mjs .`, then open and merge a PR.');
  }
  const report = lines.join('\n');
  console.log(report);
  if (opt('--report')) writeFileSync(opt('--report'), `${report}\n`);
  if (stale.length || unreadable.length) process.exit(1);
}
