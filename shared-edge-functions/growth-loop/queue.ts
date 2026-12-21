// Which recorded findings the growth loop should hand to CI for filing, and
// which old ones are now history. Pure functions, no database: the edge
// function (index.ts) and the Node tests both import this file.
//
// Why this exists (2026-12-20, AppEngine #683): `run` mode used to return only
// rows inserted by that run. A finding that failed to file, or was held back by
// the per-run cap, was never handed back, so "it stays open and files next run"
// was not true. By December there were 184 open rows and 2 filed.
//
// A finding's fingerprint is `<rule>:<app>:<run date>` (or `<rule>:<app>` for
// rules with no date). The part without the date is its SUBJECT: the same
// problem seen in a different week.

export type OpenRow = {
  id: number;
  fingerprint: string;
  status: string;
  github_issue_url: string | null;
  attempts?: number | null;
  last_error?: string | null;
};

export type CurrentFinding = { fingerprint: string; app_slug: string };

export const subjectOf = (fingerprint: string) => fingerprint.replace(/:\d{4}-\d{2}-\d{2}$/, '');

// The rules in index.ts. lpl_growth_findings is shared: ideas-app writes its
// own rows there (kind 'owner_note'). Rows that are not this loop's are never
// queued, superseded or cleared.
export const RULE_PREFIXES = ['zero_traffic:', 'signup_rate:', 'activation_rate:', 'traffic_regression:', 'no_activation_event:'];
export const isLoopFinding = (fingerprint: string) => RULE_PREFIXES.some((p) => fingerprint.startsWith(p));
export const appOf = (fingerprint: string) => fingerprint.split(':')[1] ?? '';

export type Plan = {
  // Rows to hand to CI this run, in the order of `current` (already prioritised).
  queue: { id: number; fingerprint: string; attempts: number; last_error: string | null }[];
  // Older open rows whose subject has a newer row this run: one issue per subject.
  superseded: { id: number; by: string }[];
  // Open rows whose subject the rules no longer detect.
  cleared: number[];
};

// openRows: rows with status 'open' and no issue link (the dispatch backlog).
// current: everything the rules detect right now, in priority order, already
// persisted (so each has a row). measuredApps: the apps the rules could judge
// this run. A row is cleared only when its own app was measured and the rule
// did not fire; an app that was not measured says nothing either way.
export function planDispatch(openRows: OpenRow[], current: CurrentFinding[], measuredApps: Iterable<string>): Plan {
  const measured = new Set(measuredApps);
  const currentByFingerprint = new Map(current.map((f, index) => [f.fingerprint, index]));
  const currentBySubject = new Map(current.map((f) => [subjectOf(f.fingerprint), f.fingerprint]));

  const queue: Plan['queue'] = [];
  const superseded: Plan['superseded'] = [];
  const cleared: number[] = [];

  for (const row of openRows) {
    if (row.status !== 'open' || row.github_issue_url || !isLoopFinding(row.fingerprint)) continue;

    if (currentByFingerprint.has(row.fingerprint)) {
      queue.push({
        id: row.id,
        fingerprint: row.fingerprint,
        attempts: row.attempts ?? 0,
        last_error: row.last_error ?? null,
      });
      continue;
    }

    const newer = currentBySubject.get(subjectOf(row.fingerprint));
    if (newer) {
      superseded.push({ id: row.id, by: newer });
    } else if (measured.has(appOf(row.fingerprint))) {
      cleared.push(row.id);
    }
  }

  queue.sort((a, b) => currentByFingerprint.get(a.fingerprint)! - currentByFingerprint.get(b.fingerprint)!);
  return { queue, superseded, cleared };
}

// The current focus (owner, 2026-12-18 to 2027-01-17: ChurchConnect first; the
// FurFriend paid-sales experiment, AppEngine #765) is filed before anything else.
export const FOCUS_APPS = ['churchconnect', 'furfriend'];

export function priority(f: { app_slug: string; is_commercial: boolean; severity: string }) {
  const sev: Record<string, number> = { high: 0, medium: 1, low: 2 };
  const focus = FOCUS_APPS.indexOf(f.app_slug);
  return [focus === -1 ? FOCUS_APPS.length : focus, f.is_commercial ? 0 : 1, sev[f.severity] ?? 3];
}

export function byPriority(
  a: { app_slug: string; is_commercial: boolean; severity: string },
  b: { app_slug: string; is_commercial: boolean; severity: string },
) {
  const pa = priority(a);
  const pb = priority(b);
  for (let i = 0; i < pa.length; i += 1) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
}

// A sign-up rate only means something for an app that reports sign-ups. Most apps
// never send `signup_completed`, so their rate reads 0% whatever people do, and the
// rule filed false "0.0% of visitors sign up" issues (furfriend#88,
// TotalTonerManagement#20, LaserEngraving#318; AppEngine #683, 2026-12-21).
// `signups_ever` comes from lpl_app_health; an app with none is not judged.
export function measuresSignups(app: { signups_ever?: number | string | null }) {
  return Number(app.signups_ever ?? 0) > 0;
}
