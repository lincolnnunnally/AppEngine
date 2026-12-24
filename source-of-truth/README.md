# Source of truth: the map

**Read this instead of reading everything.** The folder has about 140 documents. Most of them matter for one
kind of task. An agent that loads all of them mixes old status with current rules and loses the detail that
matters for its task. So:

1. **Always:** the shared rules and the owner-ask rules (already at the top of every repo's `CLAUDE.md` and
   `AGENTS.md`), then this map.
2. **Then only the rows for your task** in "Where to look" below. Open more only when a row sends you there.
3. **Status is never taken from a doc.** Check the live thing: the page, the API, the database row, the
   GitHub branch. Docs marked *snapshot* below record what was true on their date.
4. **One home per fact.** If you are about to write a fact that already has a home below, link to the home
   instead of copying it. When a home is wrong, fix the home.

Mission and doctrine live in `lincolnnunnally/life-produces-life-source-of-truth` (`_SOURCE_OF_TRUTH/`, "LPL"
below). They are Lincoln's (shared rule 6). This folder holds how AppEngine and the agents work.

## Where to look

| Your task | Read | Only if |
|---|---|---|
| Any change in any repo | Shared rules (top of `CLAUDE.md`), then that repo's own `CLAUDE.md` below them | |
| Deciding new app vs. improving an existing one | `app-selection-standard.md`, `github-first-for-agents.md`, `prior-work-check-gate.md` | |
| Moving an app onto a shared service | `jobs/move-to-shared-service.md`: what to read, the steps and the check | |
| Building or reusing a capability | `module-catalog.md` (blocks), `rebrandable-template-catalog.md` (whole-app templates) | Kindred, ChurchConnect or Easy Peazy source: `kindred-connection-mining-audit.md`, `ecosystem-repo-mining-audit.md` |
| Building a new app fast | `QUICK_APP_BUILD_PLAYBOOK.md`, `app-build-packet.md`, `charters/template.md` | |
| Improving an existing app | `app-improvement-vnext-packet.md`, the app's own repo `CLAUDE.md` | Moving an app between hosts: `app-transfer-ledger-standard.md` |
| What an app is for (purpose, boundaries) | LPL `00_LIFE_PRODUCES_LIFE__MASTER.md`, LPL `01_ECOSYSTEM_MAP.md`, the app's LPL owner definition (`05_`–`14_`) | Family/connection apps: LPL `15_FAMILY_CONNECTION_BOUNDARIES.md` |
| Is it done? | LPL `DEFINITION_OF_DONE.md`, LPL `13_GATCA__WIRED_IS_NOT_WORKING.md` | |
| Asking Lincoln for something | `owner-task-queue.md` (rules), `owner-tasks.json` (the list) | |
| Something Lincoln can use himself | `owner-toolbox.md`, `owner-toolbox.json` | |
| What we already know before recommending anything | LPL `ORGANIZATION_BRAIN.md` | |
| A decision Lincoln already made | LPL `knowledge/decisions/` (every dated decision in every repo, one page per app; newest wins), then the file it links to | Rulings that cross apps: `ecosystem-owner-rulings.md` |
| A decision, idea or lesson with no home yet | A note in LPL `knowledge/inbox/` (its README has the form) | |
| Keys, env vars, credentials | `ecosystem-credential-registry.md` (which key goes where), `user-env-vault.md`, `shared-environment-source-standard.md` | Generated apps: `template-credential-contract.md` |
| Sign-in and identity | `identity-auth-standard.md` | The open shared-auth question: `auth-unification-decision__DRAFT.md` (draft, not ruled) |
| Database placement | `ecosystem-owner-rulings.md` (2026-07-04 ruling), LPL `DB_REALITY_RECONCILIATION.md`, `ecosystem-database-foundation.md` | |
| AI features inside an app | `ai-runtime-standard.md`, `cost-governance-model-routing.md` | Shared AI services and agent workers: `ai-workforce-and-shared-services.md` |
| Public pages, copy, SEO, ads | LPL `16_PUBLIC_PAGES_ARE_SALES_PAGES.md`, LPL `16_PUBLIC_PAGE_VOICE.md`, LPL `17_DISCOVERABILITY_PLAYBOOK.md` | Ads and campaign tags: `ad-attribution.md` |
| Content and publishing | LPL `18_ECOSYSTEM_PUBLISHING.md`, `creator-content-pipeline.md` | |
| A growth or sales experiment (did it work?) | LPL `17_DISCOVERABILITY_PLAYBOOK.md` §5A (how to judge it), then the experiment's own GitHub issue: the one record (FurFriend: AppEngine #765) | Weekly numbers: that playbook's §6 results log |
| What the team is on now | LPL `CURRENT_FOCUS.md`, its "Now" section, and the homes it links | |
| UI and design review | `design-quality-gate.md`, `ux-review-standard.md`, `design-intent-engine.md` | |
| Release and deployment | `release-gate-standard.md`, `deployment-environment-standard.md`, `app-url-lifecycle-standard.md` | Subdomains: LPL `UUG_SUBDOMAIN_STANDARD.md`, `unitedundergod-subdomain-dns-plan.md` |
| Reporting app health to Lincoln | `app-ops-reporting-standard.md`, `owner-status-report-standard.md` | |
| Coordinating with other agents | `BUILD-LEDGER.md` (repo root: claims), LPL `04_ORCHESTRATION.md` (board) | Adding a new worker: `ai-workforce-and-shared-services.md` §"Adding a worker" |
| AppEngine's own pipeline (intake → packet → phases) | `context-checklist.md`, `agent-enforcement.md`, `agents/manifest.yaml` | Each stage has its own doc named after it (`problem-intake-gate.md`, `opportunity-*.md`, `orchestrator-*.md`, `phase-*.md`, `persistence-*.md`) |

## One home per fact

| Fact | Its home | Not here |
|---|---|---|
| Rules every agent follows | `shared-agent-rules-full.md` (full wording), `shared-agent-rules.md` (the short form every session reads) and `shared-owner-ask-rules.md`, synced into each repo by `npm run agent-rules:sync -- <repo dir>` | A hand-edited copy in a repo's `CLAUDE.md` (the sync overwrites it) |
| Mission and doctrine | LPL `00_LIFE_PRODUCES_LIFE__MASTER.md` | `lincoln-master-source-of-truth.md` here is the 2026-06-18 version; where they differ, LPL wins |
| Lincoln's rulings that cross apps | `ecosystem-owner-rulings.md` | Chat, PR comments |
| Lincoln's decisions about one app | The doc or code comment in that app's repo that owns the topic, marked `(owner, YYYY-MM-DD)` | LPL `knowledge/decisions/`: generated by `npm run decisions:index`, so an edit there is overwritten |
| Lincoln's open asks | `owner-tasks.json` → dashboard `/tasks` | Chat replies |
| Reusable blocks | `module-catalog.md` | Per-app notes |
| App roster in code | `src/lib/engine/app-portfolio-registry.ts`, `ecosystem-portfolio-registry.json` (read by fleet health and URL status) | `ecosystem-portfolio-registry.md` (generated 2026-06-27) |
| Is an app up right now | The Fleet Health workflow and the live URL | Any status table in a doc |
| What AppEngine is working on | `CURRENT_SCOPE.md` and `BUILD-LEDGER.md` (repo root) | |
| A growth or sales experiment's baseline, results and decision | Its GitHub issue (LPL §5A, "One record, one place") | A new doc, folder or table per experiment |

## Snapshots and history

These record what was true on their date. Read them for background; check the live thing before acting on
anything in them.

- `drift-audit-2026-07-04.md`, `ecosystem-github-audit-summary.md` (2026-06-27), `ecosystem-repo-mining-audit.md`
  (2026-06-27), `kindred-connection-mining-audit.md` (2026-06-27)
- `ecosystem-deployment-queue.md` (2026-06-27), `ecosystem-portfolio-registry.md` (2026-06-27),
  `ecosystem-build-ledger.md`, `ecosystem-completion-prep.md`
- `lincoln-master-source-of-truth.md` (2026-06-18), `uug-vision-verbatim-2026-07-10.md` and its two addenda
  (Lincoln's words, kept verbatim)
- `production-readiness-snapshot.md`, `production-launch-blocker-report.md`, `controlled-use-readiness-summary.md`
- LPL `ECOSYSTEM_APP_COMPLETION_BOARD.md`: its per-app snapshot was last verified 2026-07-23. LPL `CURRENT_FOCUS.md` is
  current only in its "Now" section; its July sections were not re-verified
- `global-principles.md` and `life-produces-life.md` are pointers to `02-` and `03-`

## Docs that say what is true now

A doc that makes "now" claims carries a `Last verified: YYYY-MM-DD` line, set only after checking its claims against
the live thing. It is listed in `living-docs.json`, and the weekly check below reports any whose date is older than
its allowance (`npm run docs:freshness`). Moving the date without checking defeats it. A dated snapshot does not get
the line; list it under "Snapshots and history" instead.

## Keeping this map right

Add a row when you add a document someone must find; remove the row when you retire one. If a task had you
open a document this map did not point to, add it. The weekly Agent Rules Fleet Check
(`.github/workflows/agent-rules-fleet.yml`) checks that every repo carries the current shared rules and that the
docs in `living-docs.json` were verified recently and no LPL inbox note has waited over a week, and keeps one issue open (label `agent-rules-drift`) until both are.
