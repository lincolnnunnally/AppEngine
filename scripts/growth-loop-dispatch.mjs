// The filing half of the growth loop, without the CLI: given the queue the
// growth-loop edge function returns, turn findings into GitHub issues at most
// once each. scripts/growth-loop.mjs wires it to `gh` and the endpoint; the
// tests (growth-loop-dispatch.test.mjs) wire it to fakes.
//
// Rules (AppEngine #683, 2026-12-20):
//   * Never two issues for one finding. Before creating, look for the
//     finding's marker in the target repo: an issue created by a run whose
//     acknowledgement then failed is found and linked, not filed again.
//   * One open issue per subject (the same problem in a later week). If an
//     open issue already carries the subject marker, add the new week's
//     evidence to it as a comment. Commenting the marker on existing work
//     (for example ChurchConnect #833) routes that subject there.
//   * A repo the token cannot see, or a failed call, is recorded against the
//     finding (mark_failed) and the finding stays queued for the next run.
//   * The cap counts GitHub writes (issues and comments), not findings looked at.
//   * Labels the repo does not have are left off and named in the body, so
//     a missing label cannot stop an issue from being filed.

export const OWNER = 'lincolnnunnally';
export const MAX_WRITES_PER_RUN = 5;

export const subjectOf = (fingerprint) => fingerprint.replace(/:\d{4}-\d{2}-\d{2}$/, '');
export const findingMarker = (fingerprint) => `growth-finding:${fingerprint}`;
export const subjectMarker = (fingerprint) => `growth-subject:${subjectOf(fingerprint)}`;

// Exact match: `growth-subject:no_activation_event:church` must not match text
// about `...:churchconnect`. The marker may not be followed by a name character.
export function hasMarker(text, marker) {
  const escaped = marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`${escaped}(?![\\w:-]|\\.\\w)`).test(String(text ?? ''));
}

function issueBody(finding, missingLabels) {
  return [
    finding.body,
    '',
    '---',
    '_Filed automatically by the AppEngine growth loop from live telemetry._',
    `_Evidence: \`${JSON.stringify(finding.evidence)}\`_`,
    missingLabels.length ? `_Labels this repo does not have yet: ${missingLabels.join(', ')}_` : '',
    `_\`${findingMarker(finding.fingerprint)}\` · \`${subjectMarker(finding.fingerprint)}\`_`,
  ]
    .filter((line, i, all) => line !== '' || all[i - 1] !== '')
    .join('\n');
}

function commentBody(finding) {
  return [
    `**Seen again by the growth loop:** ${finding.title}`,
    '',
    `Evidence: \`${JSON.stringify(finding.evidence)}\``,
    '',
    `_\`${findingMarker(finding.fingerprint)}\`_`,
  ].join('\n');
}

const firstLine = (error) => String(error?.message ?? error).split('\n')[0].slice(0, 300);

// github: { canSeeRepo(repo), labels(repo), findIssue(repo, marker, {open}), createIssue(repo, {title, body, labels}), comment(repo, number, body) }
// endpoint: { markFiled(id, url), markFailed(id, error) }
export async function dispatch({ queue, github, endpoint, cap = MAX_WRITES_PER_RUN, log = () => {} }) {
  const result = { filed: [], linked: [], commented: [], failed: [], deferred: [], ackFailed: [] };
  const repoVisible = new Map();
  const repoLabels = new Map();
  let writes = 0;

  for (const finding of queue) {
    if (writes >= cap) {
      result.deferred.push(finding);
      continue;
    }

    const fail = async (reason) => {
      result.failed.push({ finding, reason });
      log(`  could not file "${finding.title}": ${reason}`);
      try {
        await endpoint.markFailed(finding.id, reason);
      } catch (error) {
        log(`  and could not record that failure: ${firstLine(error)}`);
      }
    };

    // The link is what keeps a finding from being filed twice, so a failed
    // acknowledgement is reported as a failure even though GitHub has the issue.
    const acknowledge = async (url, bucket) => {
      try {
        await endpoint.markFiled(finding.id, url);
        result[bucket].push({ finding, url });
        log(`  ${bucket} ${url}`);
      } catch (error) {
        result.ackFailed.push({ finding, url, reason: firstLine(error) });
        log(`  ${url} exists but the finding could not be marked: ${firstLine(error)} (next run finds and links it)`);
      }
    };

    if (!finding.repo) {
      await fail(`no repo recorded for ${finding.app_slug} in lpl_app_registry`);
      continue;
    }
    const repo = `${OWNER}/${finding.repo}`;

    try {
      if (!repoVisible.has(repo)) repoVisible.set(repo, await github.canSeeRepo(repo));
      if (!repoVisible.get(repo)) {
        await fail(`${repo} is not visible to this token (a private repo needs GROWTH_LOOP_GH_TOKEN with issue access)`);
        continue;
      }

      // 1. Already filed for exactly this finding (an earlier run filed it and
      //    then failed to record the link)?
      const same = await github.findIssue(repo, findingMarker(finding.fingerprint), { open: false });
      if (same) {
        await acknowledge(same.url, 'linked');
        continue;
      }

      // 2. Open work for the same problem? Add this week's evidence to it.
      const existing = await github.findIssue(repo, subjectMarker(finding.fingerprint), { open: true });
      if (existing) {
        // Counted before the call: a write GitHub accepted but answered badly still counts.
        writes += 1;
        await github.comment(repo, existing.number, commentBody(finding));
        await acknowledge(existing.url, 'commented');
        continue;
      }

      // 3. Nothing yet: open an issue.
      if (!repoLabels.has(repo)) repoLabels.set(repo, new Set(await github.labels(repo)));
      const have = repoLabels.get(repo);
      const labels = (finding.labels ?? []).filter((l) => have.has(l));
      const missing = (finding.labels ?? []).filter((l) => !have.has(l));
      writes += 1;
      const created = await github.createIssue(repo, { title: finding.title, body: issueBody(finding, missing), labels });
      await acknowledge(created.url, 'filed');
    } catch (error) {
      await fail(firstLine(error));
    }
  }

  return result;
}

// What the run did, in words and as an exit code. A green run means every
// finding it tried reached GitHub and was recorded, not just that the
// detection step answered.
export function outcome(result) {
  const lines = [
    `filed ${result.filed.length}, added to existing issues ${result.commented.length}, ` +
      `linked to issues found already filed ${result.linked.length}`,
    `failed ${result.failed.length}, filed but not recorded ${result.ackFailed.length}, ` +
      `held for next run by the cap ${result.deferred.length}`,
  ];
  for (const { finding, reason } of result.failed) lines.push(`  FAILED ${finding.fingerprint}: ${reason}`);
  for (const { finding, reason } of result.ackFailed) lines.push(`  NOT RECORDED ${finding.fingerprint}: ${reason}`);
  const exitCode = result.failed.length || result.ackFailed.length ? 1 : 0;
  return { lines, exitCode };
}
