// Bring a CI checkout of main up to live main before the strict source check,
// when (and only when) it is simply behind.
//
// Why (AppEngine #683, run 50487871012, 2026-12-19): an `issues` event pins
// GITHUB_SHA to main as it was when the issue was opened. actions/checkout then
// force-sets origin/main to that commit. A re-run of the run (the orchestration
// monitor re-runs failed prompt-factory runs) reuses the old commit, so once
// anything merged to main the strict source check refused it every time:
// "Local origin/main is stale ... live=a91b175 local=d0925bf". The check was
// right; the checkout was old. This moves the checkout forward so the agent
// works on current main.
//
// What it will not do:
//   * run outside GitHub Actions (a developer's tree is never touched)
//   * touch a checkout that is not on `main`, or has uncommitted changes
//   * move to a main that does not contain the checked-out commit (a force-push
//     or a genuine mismatch stays a mismatch, and the strict check fails it)
//   * change or skip the source check itself. It always exits 0; the check
//     that runs next is the gate.
import { execFileSync } from 'node:child_process';

const cwd = process.cwd();
const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const short = (sha) => sha.slice(0, 7);
const say = (line) => console.log(`refresh-ci-checkout: ${line}`);

function retry(fn, attempts = 3) {
  for (let i = 1; ; i += 1) {
    try {
      return fn();
    } catch (error) {
      if (i >= attempts) throw error;
      execFileSync('sleep', [String(2 * i)]);
    }
  }
}

function main() {
  if (process.env.GITHUB_ACTIONS !== 'true') return say('not running in GitHub Actions; nothing changed');

  let branch;
  try {
    branch = git('branch', '--show-current');
  } catch {
    return say('not a git checkout; nothing changed');
  }
  if (branch !== 'main') return say(`checkout is on "${branch || 'a detached HEAD'}", not main; nothing changed`);
  if (git('status', '--porcelain')) return say('checkout has local changes; nothing changed');

  const head = git('rev-parse', 'HEAD');
  let live;
  try {
    live = retry(() => git('ls-remote', 'origin', 'refs/heads/main').split(/\s+/)[0]);
  } catch {
    return say('could not read live main; nothing changed (the source check will say so)');
  }
  if (!live) return say('origin has no main; nothing changed');
  if (live === head) return say(`already at live main ${short(live)}`);

  try {
    retry(() => git('fetch', '--no-tags', 'origin', '+refs/heads/main:refs/remotes/origin/main'));
  } catch {
    return say('could not fetch live main; nothing changed');
  }
  const fetched = git('rev-parse', 'refs/remotes/origin/main');

  let behind = false;
  try {
    git('merge-base', '--is-ancestor', head, fetched);
    behind = true;
  } catch {
    behind = false;
  }
  if (!behind) {
    return say(`checkout ${short(head)} is not part of live main ${short(fetched)}; left as is for the source check to judge`);
  }

  git('checkout', '--quiet', '-B', 'main', fetched);
  say(`moved from ${short(head)} (the commit this run was started for) to live main ${short(fetched)}`);
}

try {
  main();
} catch (error) {
  // Leave the checkout as it is; the strict check that runs next decides.
  say(`stopped on an unexpected git error, nothing more changed: ${String(error.message).split('\n')[0]}`);
}
