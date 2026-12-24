#!/usr/bin/env node
// Is an app really moved onto a shared service? The check that ends the job in source-of-truth/jobs/move-to-shared-service.md.
//
//   node scripts/check-shared-move.mjs <app checkout> <capability> [--own "<file>=<why it stays on its own sender>"]...
//
// Fails (exit 1) when the app never calls the service, or when a file still calls the outside provider directly without
// also using the app's client for the service. A direct call beside the client is the allowed backup. One that stays
// on purpose needs --own with a reason; put the same line in the pull request. It reads code: it cannot see whether the
// key is set or an email arrived, so the job page also asks for a live check.

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isSource } from './check-reuse.mjs';
import { registry } from './shared-code.mjs';

/** files: [{ file, text }]; own: { file: reason }. Returns the problems, [] when the move is complete. */
export function moveProblems({ capability, files, own = {}, reg = registry }) {
  const service = reg.capabilities.find((c) => c.slug === capability);
  if (!service?.client) return [`"${capability}" has no client pattern in shared-capabilities.json. Ready: ${reg.capabilities.filter((c) => c.client).map((c) => c.slug).join(', ')}.`];
  const source = files.filter((f) => isSource(f.file));
  const calls = new RegExp(service.client);
  const clients = source.filter((f) => calls.test(f.text));
  const problems = [];
  if (!clients.length) problems.push(`Nothing in this app calls the shared service (${service.home}).`);
  const names = clients.map((f) => path.basename(f.file).replace(/\.\w+$/, '')).filter((n) => n !== 'index');
  const uses = (f) => clients.includes(f) || names.some((n) => new RegExp(`(?:/|\\b)${n}(?:\\.[cm]?[jt]sx?)?["']|\\bimport ${n}\\b|\\b${n} import\\b`).test(f.text));
  for (const guard of reg.guards.filter((g) => g.capability === capability)) {
    const direct = new RegExp(guard.adds, guard.flags ?? '');
    for (const f of source) {
      if (!f.text.split('\n').some((line) => direct.test(line)) || uses(f)) continue;
      if ((own[f.file] ?? '').trim().length >= 15) continue;
      problems.push(`${f.file} still goes around it. ${guard.instead}`);
    }
  }
  for (const file of Object.keys(own)) if (!files.some((f) => f.file === file)) problems.push(`--own names ${file}, which is not in this app.`);
  return problems;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const own = {};
  for (let i = args.indexOf('--own'); i !== -1; i = args.indexOf('--own')) {
    const [, value = ''] = args.splice(i, 2);
    const cut = value.indexOf('=');
    own[value.slice(0, cut)] = value.slice(cut + 1);
  }
  const [dir, capability] = args;
  if (!dir || !capability) {
    console.error('Usage: check-shared-move.mjs <app checkout> <capability> [--own "<file>=<reason>"]...');
    process.exit(2);
  }
  const names = execFileSync('git', ['-C', dir, 'ls-files', '-z', '-co', '--exclude-standard'], { encoding: 'utf8', maxBuffer: 1 << 28 }).split('\0').filter(isSource);
  const files = names.flatMap((file) => {
    try {
      return [{ file, text: readFileSync(path.join(dir, file), 'utf8') }];
    } catch {
      return []; // deleted but not committed
    }
  });
  const problems = moveProblems({ capability, files, own });
  console.log(problems.length ? `fail: not moved yet\n${problems.map((p) => `- ${p}`).join('\n')}` : `pass: ${capability} goes through the shared service`);
  process.exitCode = problems.length ? 1 : 0;
}
