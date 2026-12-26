# Operations, Cost, and Provider Strategy Standard

Every generated app must include an operations, cost, and provider review before services are provisioned or release is approved.

The goal is to avoid creating paid or duplicated Vercel, Render, database, storage, email, AI, analytics, or monitoring services for every idea before the app has earned that cost.

## Required Decisions

Each generated app must define:

- Frontend provider strategy
- API/backend provider strategy
- Database provider strategy
- Storage provider strategy when files are used
- Email or notification provider strategy when messages are used
- Payment provider strategy when billing is used
- AI/model provider strategy when model calls are used
- Logs, health, and monitoring strategy
- Preview cost posture
- Production cost posture
- Upgrade trigger
- Reuse/shared-resource options
- Estimated cost tier without secret values or live billing details

## Default Strategy

Default to:

- Reuse existing approved providers when practical.
- Use preview/free/low-cost environments for early validation.
- Avoid creating always-on paid backends until the app needs them.
- Avoid creating a new database project when a safe branch or app-scoped database is enough.
- Avoid adding paid storage, email, AI, analytics, or monitoring providers until the feature requires them.
- Keep production activation behind owner approval.

## Free first, when it is just as good (owner, 2026-12-26)

Lincoln: "if there is a way to do things for free, just as good as the way we have been paying for them to be done then
we should consider using the free method."

Before paying for a service, renewing one or asking him to add money, look for a free way and compare the two:

- **Just as good** means tested on our own work, not read off a pricing page: same quality, enough room for our busiest
  day, commercial use allowed, and it does not pause or shut off an app people use.
- **What happens at the free limit** is part of the comparison. Name the backup before switching.
- **Privacy still comes first.** `ai-runtime-standard.md` rule 4 decides what may go to a free AI service, and a new
  provider for personal content is his decision.
- **If the free way is not as good, say why** and keep paying. A close call goes to him with both sides.

## Guardrails

Agents must stop or create follow-up work when:

- A task would create a new paid provider resource without an approved cost review.
- A task duplicates an existing provider service without explaining why reuse is unsafe.
- A generated app needs file uploads, payments, email, AI calls, or always-on backend services but no cost owner or upgrade trigger is defined.
- Preview cost and production cost are not separated.
- Provider choices are based on convenience instead of app needs, cost, safety, and maintenance.
- A release gate is marked ready without provider/cost review.
- Any artifact includes secret values, provider tokens, private billing data, or payment credentials.

## Vercel builds (2026-12-26)

Every push to every connected repo starts a Vercel build, and builds are billed by machine size and minute. One edit
synced to every repo is one build per app.

- **Build machine:** use Elastic. Do not pick Turbo for a new project. Only a Vercel team owner or project admin can
  change it; an agent connection was refused on 2026-12-26.
- **Skip instruction-only edits:** all projects have this Ignored Build Step (project setting
  `commandForIgnoringBuildStep`). It skips a build when only the root `CLAUDE.md`, the root `AGENTS.md` or `.github`
  changed. Set it on every new project:

  ```sh
  B=$VERCEL_GIT_PREVIOUS_SHA;[ "$VERCEL_ENV" = production ]||B=${B:-HEAD^};d="git diff --quiet $B HEAD --";[ "$B" ]&&! $d&&$d :/ ':(top,exclude)CLAUDE.md' ':(top,exclude)AGENTS.md' ':(top,exclude).github'||exit 1
  ```

- **A deployment marked Canceled after such an edit is expected**, not a failure. An app that reads one of those files
  while building needs its own rule.
- **Previews:** on a new branch's first push only the last commit is compared, so put the code change last. Production
  compares against the last successful deployment.
- Do not add an `ignoreCommand` to `vercel.json`; it would override the project setting.

## Machine Shape

Agents should produce provider/cost artifacts with this shape:

```json
{
  "kind": "provider_cost_review",
  "schemaVersion": 1,
  "app": {
    "name": "App name",
    "slug": "app-slug"
  },
  "costPosture": {
    "preview": "free_or_low_cost",
    "production": "approval_required",
    "monthlyCeiling": "owner-defined",
    "upgradeTrigger": "usage, reliability, or revenue justifies paid resources"
  },
  "providers": [
    {
      "area": "frontend",
      "preferred": "Vercel",
      "strategy": "reuse existing account/project where practical",
      "newPaidResourceAllowed": false
    }
  ],
  "checks": [
    {
      "id": "reuse_before_create",
      "status": "required"
    }
  ],
  "guardrails": {
    "blocksProvisioning": true,
    "blocksReleaseGateApproval": true,
    "noPaidResourcesWithoutApproval": true,
    "noSecretsInOutput": true
  }
}
```
