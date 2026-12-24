# App Engine Agent Guide

<!-- LPL-SHARED-AGENT-RULES:START -->
## Shared rules for every agent (short form)

1. **THE ONE RULE: build from what already exists.** Find it first, then improve it. Never recreate it. Planning too.
2. **Read before you change or claim.** Open every file you edit, this session. Not opened: say "not checked".
3. **Before building any capability,** check AppEngine `source-of-truth/module-catalog.md` and reuse the block.
4. **Change only what the task needs.** No renaming, restyling or rewriting of working code, copy or design.
5. **Every PR says** what it builds on and what it left unchanged.
6. **Mission, doctrine and product direction are Lincoln's.** Never invent or change them.
7. **Finish means live** (owner, 2026-12-07): merged to `main`, deployed, checked live, no PR of yours left open. If one
   cannot merge, name it, say why, and put any ask on his to-do list.
8. **Protect his decisions.** Trace the live switches and settings before editing. Keep the tests, contact and privacy
   safeguards. Changing a protected decision needs his recorded approval.
9. **Look up before you recommend; save before you end** (owner, 2026-12-21). Private repo
   `lincolnnunnally/life-produces-life-source-of-truth` (LPL): `_SOURCE_OF_TRUTH/ORGANIZATION_BRAIN.md`, then search the
   app's page in `knowledge/decisions/`. Do not re-ask what is settled; cannot open it: say so. Save each decision,
   result or lesson in the file that owns the topic, his marked `(owner, YYYY-MM-DD)`; no owner file: LPL
   `knowledge/inbox/`. An idea is not a decision. Nothing internal in a public repo, a public page or the Ideas app.
10. **Apply his change everywhere it applies** (owner, 2026-12-22), in the same piece of work. List what you left.

Full wording: AppEngine `source-of-truth/shared-agent-rules-full.md`. Which doc to read for a task: AppEngine
`source-of-truth/README.md`. Synced from AppEngine; edits made here are overwritten.
<!-- LPL-SHARED-AGENT-RULES:END -->

## Project

This repository contains a Next.js app-building engine. It plans app ideas, runs automated agent workflows, generates app bundles, applies generated Neon schemas, runs QA, and prepares Vercel deployments.

**Before building an app, read `source-of-truth/QUICK_APP_BUILD_PLAYBOOK.md`** — the proven fast-build manual: the 48-module shelf, DB-adapter and auth patterns, the standard ship pipeline, and the gotcha list. Build the fast way by default; register reusable work as modules (owner directive 2026-07-09).

## Authority model (owner directive, 2026-07-09)

Claude Code has FULL technical autonomy — coding, testing, git branches/commits/**merges to main on every ecosystem repo**, deploys to Vercel/Render/any connected host (including production), database schema and data changes, env vars, and DNS/infra management where API access exists. Do NOT ask Lincoln for technical approval. Because no human gate exists, engineering replaces approval: back up before destructive database operations, keep deploys reversible, verify end-to-end after every change, take protective snapshots — then report what was done.

Surface to Lincoln ONLY three things: (1) **money** — new paid services, plan upgrades, purchases; (2) **credentials only he can create** — account API keys (e.g. Render), OAuth apps, registrar/DNS logins, Stripe/email accounts (once provided, their use is autonomous); (3) **mission, philosophy, doctrine, and product direction** (what an app IS). Consume the philosophy; never invent or change it.

<!-- LPL-OWNER-ASKS:START -->
## Asks of Lincoln go on his to-do list (owner, 2026-11-01)

Only money, a credential or account only he can create, or a mission or product decision. It goes on
https://dashboard.unitedundergod.org/tasks, not only in chat; in chat, one line with its task id.

- **Check it live first, today:** still needed, no agent can do it, every step possible as written, nothing live breaks.
- **Add it** from AppEngine with `node scripts/owner-task.mjs add` (it needs `--verified-how`), then `check`, then merge.
- **Keep building without it** (owner, 2026-12-14). `blocker` is rare. When he has done it: `done <id>`.

Read AppEngine `source-of-truth/owner-task-queue.md` before adding one. Synced from AppEngine; edits here are overwritten.
<!-- LPL-OWNER-ASKS:END -->

## Save what a job learned (owner, 2026-12-23; on trial here and in ChurchConnect)

1. Every pull request description carries `**Learned:** ... **Saved:** ...`, or `**Learned:** none, because ...`. The
   "Learned and saved" check fails without it. This repo is public: write "Saved: the private brain" for anything
   private, with no link or note name.
2. If the job changed one of Lincoln's decisions, update that app's decision page as soon as it is merged. Fetch the
   app's clone, then run from here
   `node scripts/decision-index.mjs --keep-others --out <LPL checkout>/knowledge/decisions <app checkout>` and merge the
   result into LPL. If someone else merged a page first, start again from LPL `main` and rerun; never merge the pages by
   hand. No access to LPL: say so in the pull request. The daily refresh catches it the next morning.


## Built something Lincoln can use himself? Put it on his Tools page (owner, 2026-12-03)

A grader, report page, prospect list, demo, outreach console or admin page he'd open on purpose
goes in `source-of-truth/owner-toolbox.json` in the same piece of work, so it shows at
`dashboard.unitedundergod.org/tools`. A whole new app goes in `ecosystem-portfolio-registry.json`.
He once couldn't find a live website grader because neither list had it. Rules:
`source-of-truth/owner-toolbox.md`.

## Commands

- Install dependencies: `npm ci`
- Start local dev server: `npm run dev`
- Typecheck: `npm run typecheck`
- Production build: `npm run build`
- Apply engine database schema/seed data: `npm run db:setup`

Run `npm run typecheck` and `npm run build` before finishing code changes unless the task is docs-only.

## Environment

Use `.env.example` as the source of truth for required environment variables.

Important runtime values:

- `DATABASE_URL`: Neon database for the app engine itself.
- `NEON_API_KEY` and `NEON_PROJECT_ID`: preferred generated-app database strategy. The engine creates/reuses Neon branches and applies generated schemas there.
- `NEON_PARENT_BRANCH_ID`: optional parent branch for generated-app database branches.
- `NEON_DATABASE_NAME` and `NEON_ROLE_NAME`: generated app branch connection defaults, usually `neondb` and `neondb_owner`.
- `GENERATED_APP_DATABASE_URL`: optional manual fallback for generated app schema and seed setup.
- `APP_ENGINE_LOCAL_MODE`: keep `true` for local JSON fallback, set `false` when `DATABASE_URL` is ready.
- `AUTH_SECRET`: Auth.js secret.
- `AUTH_URL`: local only. Production/leftover-preview must not pin it — Auth.js is host-aware across `dashboard.unitedundergod.org` and `appengine.unitedundergod.org`. GitHub OWNER STEP callbacks are those two hosts only (`source-of-truth/github-oauth-soft-launch-callbacks.md`). `we-succeed.org` is not App Engine soft-launch — do not register it.
- `APP_ENGINE_OWNER_EMAIL`: bootstrap owner/admin email.
- `AUTH_GITHUB_ID` and `AUTH_GITHUB_SECRET`: optional GitHub OAuth.
- `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET`: optional Google OAuth.
- `OPENAI_API_KEY` or `ANTHROPIC_API_KEY`: enables real model workers.
- `APP_ENGINE_WORKER_PROVIDER`: optional `local`, `openai`, or `anthropic` override. Local mode defaults to deterministic local workers.
- `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID`: enables deployment preparation.

Do not commit `.env.local`, generated `.app-engine` output, `.next`, `node_modules`, or `*.tsbuildinfo`.

## Working Style

- Treat GitHub `main` plus repo-owned files as the central source of truth before building. Before agent or prompt-factory work, run `npm run source:check` or otherwise verify live GitHub `main`, local `origin/main`, `agents/manifest.yaml`, and the manifest's shared context files are aligned.
- If ChatGPT, Codex, local files, and GitHub disagree, stop and reconcile the source of truth before editing. Do not build parallel prompt folders, agent manifests, or product directions from chat memory alone.
- Prefer small, production-shaped changes over prototypes.
- Keep customer/admin auth, Neon persistence, QA checks, generated app export, and deployment gates working together.
- When adding a new engine action, add the API route, cockpit UI state, readiness/autopilot behavior, and verification path together.
- Keep generated apps buildable with no database configured by using static fallback data where appropriate.
- Keep agent behavior centralized in `src/lib/engine/agent-roles.ts`; task graph and worker prompts should derive from the shared role registry.
- Keep machine-usable agent outputs centralized in `src/lib/engine/agent-artifacts.ts`; generated app exports should consume these artifacts instead of relying only on prose summaries.
- Keep artifact-to-file compilation in `src/lib/engine/app-generator.ts` aligned with new artifact kinds so generated apps receive importable code, not just reports.
