#!/usr/bin/env node
// Fleet health: does every app in the portfolio actually WORK right now?
//
// This exists because of 2026-07-29. Render suspended all 7 free web services
// at the same minute (the account's free instance hours ran out), which killed
// the APIs behind ChurchConnect, Kindred, Aligned Souls, Laser and EasyPeazy.
// Every one of those frontends kept returning HTTP 200. Nothing alarmed. The
// fleet sat half-dead for a day and the portfolio registry still said "live".
//
// So the rule this script is built on:
//
//   A 200 from the app root proves the CDN served a file. It proves nothing
//   about whether the app works.
//
// Two failures are therefore treated as DOWN even though both return 200:
//   * `x-render-routing: suspend` anywhere in the chain
//   * an /api/* path answering with text/html — that is the SPA catch-all
//     swallowing the API route, i.e. the API rewrite is not wired at all
//
// And an app whose API layer we cannot verify is reported as UNVERIFIED, never
// as healthy. False assurance is the thing that cost us the day.
//
//   node scripts/fleet-health.mjs             # probe and print, change nothing
//   node scripts/fleet-health.mjs --apply     # also open/update/close the tracking issue
//   node scripts/fleet-health.mjs --json      # machine-readable, for other tooling
//
// Governor (this runs unattended every 30 minutes, so the limits are the design):
//   * it opens exactly ONE rolling issue, edits it in place, and closes it on
//     recovery — a week-long outage cannot produce 336 issues
//   * it never edits code, merges, deploys, or touches any app
//   * probes are unauthenticated GETs against public URLs, so this needs no
//     secrets and is safe to run from a public repo

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const APPLY = process.argv.includes('--apply');
const AS_JSON = process.argv.includes('--json');

// Derived from the environment in CI so this cannot drift: the GitHub repo is
// `lincolnnunnally/AppEngine` while the local checkout directory is `app-engine`,
// and hardcoding the directory name here is exactly the mistake that made the
// first two runs fail with "Could not resolve to a Repository".
const SLUG = process.env.GITHUB_REPOSITORY ?? 'lincolnnunnally/AppEngine';
const ISSUE_TITLE = 'Fleet health: apps are down';
const ISSUE_LABEL = 'fleet-health';

const TIMEOUT_MS = 15_000;
const SLOW_MS = 8_000; // above this an app is degraded, not healthy — cold starts are a real UX failure

const REGISTRY = 'source-of-truth/ecosystem-portfolio-registry.json';

// How to prove each app's DATA layer answers, not just its shell.
//
//   apiPath   — a path that must return non-HTML. Probed in addition to the root.
//   dataless  — true for apps that talk to Supabase directly from the browser and
//               genuinely have no server API of their own. For these the root
//               probe is the whole story, and we say so rather than implying more.
//
// An app missing from this map is reported UNVERIFIED: we check its root and
// state plainly that its data layer was not proven. Add entries as apps land —
// an unverified app is a gap in this monitor, not a passing grade.
// Slugs are the registry's own (source-of-truth/ecosystem-portfolio-registry.json), not guesses.
const API_PROBES = {
  churchconnect: { apiPath: '/api/health' },
  'kindred-connections': { apiPath: '/api/health' },
  'aligned-souls': { apiPath: '/api/health' },
  'laser-engrave-market': { apiPath: '/api/health' },
  'easy-peasy-website': { apiPath: '/api/health' },
  'ai-website-design': { apiPath: '/api/health' },
  'toner-management': { apiPath: '/api/health' },
  appengine: { apiPath: '/api/health' },
  // we-succeed.org is the static uug-succeed site; its form posts to the shared
  // Supabase from the browser, so it has no /api to probe.
  'we-succeed': { dataless: true },
  'live-on-mission': { dataless: true },
  'kids-need-dads': { dataless: true },
  'childfirst-solutions': { dataless: true },
  'spark-of-hope': { dataless: true },
  'united-under-god': { dataless: true },
  'snip-show': { dataless: true },
  dreamstand: { dataless: true },
  sandlot: { dataless: true },
  ideas: { dataless: true },
  // Added 2026-12-24: each already had a health address that nothing was reading.
  'toner-connect': { apiPath: '/api/health' },
  pulse: { apiPath: '/api/health' },
  neighborly: { apiPath: '/api/health' },
  presence: { apiPath: '/api/health' },
  'barefoot-coalition': { apiPath: '/api/health' },
  furfriend: { apiPath: '/api/health' },
  operate: { apiPath: '/api/health' },
  plenty: { apiPath: '/api/health' },
  'wp-easy-peazy': { apiPath: '/api/health' },
  commons: { apiPath: '/api/health' },
  groundwork: { apiPath: '/api/health' },
  'jeep-meetup': { apiPath: '/api/health' },
  'solution-desk': { apiPath: '/api/health' },
};

// Credentials that are SET but no longer WORK.
//
// The same false assurance as a 200 from a CDN, one layer down. AWD_VERCEL_TOKEN
// was configured for four days while every customer web address quietly failed to
// get a certificate: a Vercel CLI token expires in about 12 hours, and every
// is-it-configured check said yes the whole time. Easy Peazy sent its email from
// an unverified domain for months — valid Resend key, every message rejected,
// nobody told.
//
// So each app exposes a read-only self-check that CALLS its providers and reports
// status only, never a value. That is what makes these safe to run from a public
// repo with no secrets, the same rule the rest of this script follows.
//
// A failure here is DEGRADED, not DOWN: the app is up and serving, one capability
// behind it is not. Saying "down" for these would train everyone to ignore both.
const CREDENTIAL_PROBES = [
  {
    name: 'Easy Peazy — build & billing credentials',
    url: 'https://easypeazy-api.vercel.app/api/health?deep=1',
    read: (j) => ({
      ok: j?.credentials?.ok !== false,
      detail: j?.credentials?.detail
        ?? Object.entries(j?.credentials ?? {})
             .filter(([k, v]) => k !== 'ok' && v !== 'ok' && v !== 'missing')
             .map(([k, v]) => `${k}: ${v}`).join(', '),
    }),
  },
  {
    name: 'AI Website Design — customer address credentials',
    url: 'https://ai-website.design/api/health?deep=1',
    read: (j) => ({
      ok: j?.hostingCredentials?.ok !== false,
      detail: j?.hostingCredentials?.detail
        ?? `cloudflare: ${j?.hostingCredentials?.cloudflare}, vercel: ${j?.hostingCredentials?.vercel}`,
    }),
  },
  {
    name: 'Ecosystem password reset — sending domain',
    url: 'https://uqhqulrqcygsmmzdzemx.supabase.co/functions/v1/ecosystem-auth-reset?selfcheck=1',
    read: (j) => ({
      ok: j?.ok !== false && j?.domainVerified !== false,
      // One function is the reset path for the whole fleet, so a bad sender here
      // breaks every app's password reset at once.
      detail: `sender ${j?.sender ?? 'unknown'} · verified ${j?.domainVerified}`,
    }),
  },
];

async function probeCredentials() {
  const out = [];
  for (const check of CREDENTIAL_PROBES) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetch(check.url, {
        signal: controller.signal,
        headers: { 'user-agent': 'appengine-fleet-health' },
      });
      const text = await response.text();
      let json = null;
      try { json = JSON.parse(text); } catch { /* not JSON — handled below */ }
      if (!json) {
        // Unreachable or not answering JSON is UNKNOWN, not a credential failure.
        // The app probes above already judge whether the app itself is down.
        out.push({ name: check.name, state: 'unknown', detail: `no JSON from ${check.url} (HTTP ${response.status})` });
        continue;
      }
      const { ok, detail } = check.read(json);
      out.push({ name: check.name, state: ok ? 'ok' : 'broken', detail });
    } catch (error) {
      out.push({ name: check.name, state: 'unknown', detail: error.name === 'AbortError' ? `no response in ${TIMEOUT_MS}ms` : error.message });
    } finally {
      clearTimeout(timer);
    }
  }
  return out;
}

function loadApps() {
  const registry = JSON.parse(readFileSync(REGISTRY, 'utf8'));
  return (registry.apps ?? [])
    // `productionUrl` doubles as a status field: unbuilt apps carry a marker such
    // as "approval-gated" rather than a URL. Those are not down, they do not exist
    // yet — probing them would report 12 false outages every 30 minutes.
    .filter((app) => /^https?:\/\/\S+$/.test(app.productionUrl ?? ''))
    .map((app) => ({
      name: app.name,
      slug: app.slug,
      url: app.productionUrl.replace(/\/$/, ''),
    }));
}

async function probe(url, extraHeaders = {}) {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'user-agent': 'appengine-fleet-health', ...extraHeaders },
    });
    const body = await response.text();
    let json = null;
    if ((response.headers.get('content-type') ?? '').includes('json')) {
      try { json = JSON.parse(body); } catch { /* not JSON after all */ }
    }
    return {
      json,
      status: response.status,
      ms: Date.now() - started,
      contentType: response.headers.get('content-type') ?? '',
      renderRouting: response.headers.get('x-render-routing') ?? '',
      // Where we actually ended up. A request for /api/health that redirects to /
      // returns a perfectly healthy 200 HTML homepage; without comparing the final
      // URL the probe would call that a pass.
      finalUrl: response.url,
      body: body.slice(0, 200),
    };
  } catch (error) {
    return {
      status: 0,
      ms: Date.now() - started,
      contentType: '',
      renderRouting: '',
      error: error.name === 'AbortError' ? `no response in ${TIMEOUT_MS}ms` : error.message,
    };
  } finally {
    clearTimeout(timer);
  }
}

// Apps marked `dataless` have no server of their own — the browser calls the shared
// LPL Supabase directly. Their data layer is therefore one shared dependency, and one
// probe settles it for all of them — and it is behind most of the other apps too.
//
// The probe must make POSTGRES answer, not just the gateway. Until 2026-12-21 it sent
// GET /rest/v1/ with no key; Supabase's gateway answers that 401 itself, in 0.2 s,
// without touching the database. So on 2026-12-20 Postgres stopped answering at 23:05
// UTC, every real query returned 522 for 12 hours, and this probe said "up" the whole
// time: the issue listed six separately broken apps and never named the one cause.
//
// Now it reads one row through PostgREST with the publishable key. That key ships in
// every frontend bundle and is already committed (src/lib/engine/app-backend-deploy.ts),
// so this still needs no secret. Any answer FROM Postgres proves it is up: rows, an
// empty list (RLS), or a permission error carrying a Postgres/PostgREST code. A 5xx,
// a 522 or no answer means it is not.
const SUPABASE_REST = 'https://uqhqulrqcygsmmzdzemx.supabase.co/rest/v1/';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_7XktmGTAP0Ka52rhchT5mQ_xYXPs7e-';
const SUPABASE_PROJECT = 'https://supabase.com/dashboard/project/uqhqulrqcygsmmzdzemx';
const SHARED_DATA_PROBE = `${SUPABASE_REST}lpl_app_registry?select=app_slug&limit=1`;

async function probeSharedData() {
  const result = await probe(SHARED_DATA_PROBE, { apikey: SUPABASE_PUBLISHABLE_KEY });
  const fromPostgres = Array.isArray(result.json)
    || (result.json && typeof result.json.code === 'string'); // e.g. 42501, PGRST116
  if (result.status >= 200 && result.status < 300 && fromPostgres) return { up: true, result };
  if (result.status >= 400 && result.status < 500 && fromPostgres) return { up: true, result };
  if (result.status >= 400 && result.status < 500) {
    // The gateway refused the request itself (a rotated key, say). That proves
    // nothing about Postgres either way: say so, do not call it up or down.
    return { up: null, result };
  }
  return { up: false, result };
}

// An app can answer 200 and still say, in its own words, that its database is
// gone: ChurchConnect's /api/health returns 200 with "database": "error: ...".
// Read what the health body says, not just its status code.
function healthBodyProblem(json) {
  if (!json || typeof json !== 'object') return null;
  const database = typeof json.database === 'string' ? json.database : '';
  if (/^error|unreachable|failed/i.test(database)) return `API reports its database: ${database}`;
  if (json.database && typeof json.database === 'object' && json.database.ok === false) {
    return `API reports its database is not ok${json.database.detail ? `: ${json.database.detail}` : ''}`;
  }
  const status = typeof json.status === 'string' ? json.status.toLowerCase() : '';
  if (['unhealthy', 'down', 'error'].includes(status)) return `API reports status "${json.status}"`;
  return null;
}

function judge(root, api, shared, apiPath) {
  const problems = [];

  // Render suspension — the 2026-07-29 signature. Fast 503 with this header, NOT a slow cold start.
  for (const [layer, result] of [['app', root], ['API', api]]) {
    if (result?.renderRouting === 'suspend') {
      problems.push(`${layer} is served by a SUSPENDED Render service (x-render-routing: suspend). Free-plan services cannot be resumed — this needs the Vercel Python migration.`);
    }
  }

  if (root.status === 0) problems.push(`app did not respond: ${root.error}`);
  else if (root.status >= 500) problems.push(`app root returned ${root.status}`);
  else if (root.status >= 400) problems.push(`app root returned ${root.status}`);

  if (api) {
    const landedElsewhere = api.finalUrl && !api.finalUrl.includes(apiPath);
    if (api.status === 0) {
      problems.push(`API did not respond: ${api.error}`);
    } else if (api.renderRouting === 'suspend') {
      // Already reported above as a suspension; the HTML body is Render's own
      // "Service Suspended" page, so do not also blame the SPA catch-all for it.
    } else if (landedElsewhere) {
      problems.push(`API path redirected to ${api.finalUrl} — the request never reached an API route, it silently became a page`);
    } else if (api.contentType.includes('text/html')) {
      // The trap: 200 OK, but it is the SPA shell. The /api rewrite is not wired
      // and the catch-all is eating API routes. Looks alive, is not.
      problems.push(`API path returned HTML (${api.status}), not data — the /api rewrite is not wired and the SPA catch-all is swallowing it`);
    } else if (api.status >= 400) {
      problems.push(`API returned ${api.status}`);
    } else {
      const said = healthBodyProblem(api.json);
      if (said) problems.push(said);
    }
  }

  // Shared-Supabase apps: their data layer is that one dependency.
  if (shared && shared.up === false) {
    problems.push(`the shared LPL Supabase is not answering (${shared.result.status || shared.result.error}) — every browser-direct app is down with it`);
  }

  const slow = [root, api].filter(Boolean).some((r) => r.ms > SLOW_MS && r.status > 0);

  if (problems.length) return { state: 'down', problems, slow };
  if (!api && !shared) return { state: 'unverified', problems: [], slow };
  if (slow) return { state: 'degraded', problems: [`slowest layer took ${Math.max(root.ms, api?.ms ?? 0)}ms — the first visitor each morning waits this long`], slow };
  return { state: 'healthy', problems: [], slow: false };
}

const apps = loadApps();
const shared = await probeSharedData();
const sharedDown = shared.up === false;
const sharedWhy = shared.result.status ? `HTTP ${shared.result.status} after ${shared.result.ms}ms` : shared.result.error;
const credentials = await probeCredentials();
const brokenCredentials = credentials.filter((c) => c.state === 'broken');
const results = [];

for (const app of apps) {
  const config = API_PROBES[app.slug];
  const root = await probe(app.url);
  const api = config && !config.dataless ? await probe(app.url + config.apiPath) : null;
  const verdict = judge(root, api, config?.dataless ? shared : null, config?.apiPath);
  results.push({
    ...app,
    dataless: Boolean(config?.dataless),
    root,
    api,
    ...verdict,
  });
}

const down = results.filter((r) => r.state === 'down');
const degraded = results.filter((r) => r.state === 'degraded');
const unverified = results.filter((r) => r.state === 'unverified');
const healthy = results.filter((r) => r.state === 'healthy');

if (AS_JSON) {
  console.log(JSON.stringify({ checkedAt: new Date().toISOString(), shared: { up: shared.up, why: sharedWhy }, results, credentials }, null, 2));
} else {
  console.log(`\nFleet health — ${results.length} apps\n`);
  for (const r of results) {
    const mark = { down: 'DOWN', degraded: 'SLOW', unverified: '  ? ', healthy: ' ok ' }[r.state];
    const layer = r.dataless ? 'root only (browser talks to Supabase directly)'
      : r.api ? `root ${r.root.status} / api ${r.api.status}`
      : 'root only — DATA LAYER NOT VERIFIED';
    console.log(`  [${mark}] ${r.name.padEnd(28)} ${layer}`);
    for (const p of r.problems) console.log(`         ${p}`);
  }
  console.log(`\n  ${healthy.length} healthy · ${degraded.length} degraded · ${down.length} down · ${unverified.length} unverified`);
  console.log(`\nShared LPL database (a real query through PostgREST): ${
    shared.up === true ? 'answering' : shared.up === false ? `NOT ANSWERING (${sharedWhy})` : `not proven (${sharedWhy})`}`);
  console.log(`\nCredentials — set is not the same as works\n`);
  for (const c of credentials) {
    const mark = { ok: ' ok ', broken: 'FAIL', unknown: '  ? ' }[c.state];
    console.log(`  [${mark}] ${c.name}`);
    if (c.state !== 'ok' && c.detail) console.log(`         ${c.detail}`);
  }
  if (unverified.length) {
    console.log(`\n  Unverified means this monitor could not prove the data layer answers.`);
    console.log(`  That is a gap in scripts/fleet-health.mjs (API_PROBES), not a pass:`);
    for (const r of unverified) console.log(`    - ${r.name} (${r.slug})`);
  }
}

function body() {
  const lines = [
    `Automated by \`scripts/fleet-health.mjs\`. Last checked **${new Date().toISOString()}**.`,
    '',
    `**${down.length} down** · ${degraded.length} degraded · ${healthy.length} healthy · ${unverified.length} unverified`,
    '',
  ];
  if (sharedDown) {
    // One cause first. On 2026-12-20 this issue listed six broken apps for 12 hours
    // and never said they were all the same database.
    lines.push('## Likely one cause: the shared LPL database is not answering');
    lines.push(`A real query to the shared Supabase (\`lpl_app_registry\`, one row) failed: ${sharedWhy}.`);
    lines.push('Every app that keeps its data there is affected, so the apps below are probably one problem, not several.');
    lines.push('');
    lines.push(`- Check it: ${SUPABASE_PROJECT} — project status, Postgres logs, Database → Reports (memory, CPU, disk I/O).`);
    lines.push('- If Postgres logs have stopped and queries time out, a **Restart** (Project Settings → General) is the usual fix. Restarting is the project owner\'s step.');
    lines.push('- Fix the database before changing any app: app-side changes will not bring it back.');
    lines.push('');
  }
  for (const r of [...down, ...degraded]) {
    lines.push(`### ${r.name}`);
    lines.push(`${r.url} — root \`${r.root.status}\`${r.api ? `, API \`${r.api.status}\` (${r.api.contentType.split(';')[0] || 'no content-type'})` : ''}`);
    for (const p of r.problems) lines.push(`- ${p}`);
    lines.push('');
  }
  if (brokenCredentials.length) {
    lines.push('---');
    lines.push('### Credentials that are set but rejected');
    lines.push('These apps are UP. A capability behind them is not — and every "is it configured?" check says yes.');
    for (const c of brokenCredentials) lines.push(`- **${c.name}** — ${c.detail}`);
    lines.push('');
  }
  if (unverified.length) {
    lines.push('---');
    lines.push(`Not proven either way (no API probe configured — add to \`API_PROBES\`): ${unverified.map((r) => r.name).join(', ')}.`);
  }
  lines.push('');
  lines.push('This issue is opened, edited and closed automatically. It does not need triage comments — fix the apps and it closes itself on the next run.');
  return lines.join('\n');
}

function issueTitle() {
  return sharedDown
    ? `${ISSUE_TITLE} (${down.length}) — shared database not answering`
    : `${ISSUE_TITLE} (${down.length})`;
}

function gh(args, input, stderr = 'inherit') {
  return execFileSync('gh', args, {
    encoding: 'utf8',
    input,
    stdio: ['pipe', 'pipe', stderr],
    env: { ...process.env, GH_TOKEN: process.env.GH_TOKEN ?? process.env.GITHUB_TOKEN },
  }).trim();
}

if (APPLY) {
  // `gh issue create --label` fails outright if the label does not exist, which
  // would make the very first run on a fresh repo a no-op failure.
  try {
    gh(['label', 'create', ISSUE_LABEL, '--repo', SLUG,
        '--color', 'B60205', '--description', 'Opened automatically by scripts/fleet-health.mjs'],
       undefined, 'ignore');
  } catch {
    // Already exists — the only expected failure. gh writes that notice to
    // stderr, which would otherwise print on all 48 runs a day, so it is
    // suppressed at the call rather than caught after the fact.
  }

  const existing = JSON.parse(
    gh(['issue', 'list', '--repo', SLUG, '--state', 'open',
        '--label', ISSUE_LABEL, '--limit', '1', '--json', 'number']) || '[]',
  );
  const openIssue = existing[0]?.number;

  if (down.length || degraded.length || brokenCredentials.length || sharedDown) {
    if (openIssue) {
      gh(['issue', 'edit', String(openIssue), '--repo', SLUG, '--title', issueTitle(), '--body-file', '-'], body());
      console.log(`\nUpdated issue #${openIssue}`);
    } else {
      const url = gh(['issue', 'create', '--repo', SLUG,
                      '--title', issueTitle(),
                      '--label', ISSUE_LABEL, '--body-file', '-'], body());
      console.log(`\nOpened ${url}`);
    }
  } else if (openIssue) {
    gh(['issue', 'close', String(openIssue), '--repo', SLUG,
        '--comment', `Recovered — all ${healthy.length} probed apps are answering as of ${new Date().toISOString()}.`]);
    console.log(`\nClosed issue #${openIssue} — fleet recovered`);
  } else {
    console.log('\nNothing down, nothing open. No action.');
  }
}

// Exit 0 whenever the PROBE itself succeeded, even with apps down.
//
// The tempting alternative — exit 1 while anything is down — turns 48 scheduled
// runs a day red and emails a workflow failure every 30 minutes for as long as
// the outage lasts. That is how a monitor teaches you to ignore it. The rolling
// issue is the signal; the run status answers a different question, "did the
// monitor work", and a genuinely broken monitor throws and exits non-zero on its
// own without any help from here.
//
// Local runs can still branch on fleet state with --json.
process.exit(0);
