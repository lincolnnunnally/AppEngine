# App Engine Agent Guide

<!-- LPL-SHARED-AGENT-RULES:START -->
## Shared rules for every agent — read before anything else

Claude Code, Codex, Cursor, Copilot, Grok, Gemini and any other agent working in this repo.
These load automatically at the start of every session, so they apply before any other doc is read.

1. **THE ONE RULE: build from what already exists.** First find what's already built and move forward
   from it. Improve what's there; never recreate it. Build new only when nothing covers the need. This
   binds planning as much as building: no one proposes a fresh path before checking the existing one.
2. **Read before you change or claim.** Open and read every file you are about to edit, in this session.
   Never describe a file, repo, setting or doc you have not opened; say "not checked" instead. A guess
   with a disclaimer is still a guess.
3. **Check the Module Catalog before building any capability.** `lincolnnunnally/AppEngine` →
   `source-of-truth/module-catalog.md`. If a block covers it, reuse that block.
4. **Fit the task into the whole; never reshape the whole around the task.** Change only what the task
   needs. Do not rename, restructure, restyle or rewrite working code, copy or design outside it. If the
   task seems to need that, stop and say why in the PR instead of doing it.
5. **Say how it fits.** Every PR description names what existing code or module it builds on and what it
   deliberately left unchanged.
6. **Mission, doctrine and product direction are Lincoln's.** Take them from
   `lincolnnunnally/life-produces-life-source-of-truth`; never invent or change them.
7. **Finish means live; leave nothing open** (owner, 2026-12-07). Work is not done at a draft, a branch or
   an open PR. Before you end: merge your PR to `main`, see it deployed, and check the live result. Merge
   or close every PR you opened. If one truly cannot merge (a check you cannot fix, or it waits on money,
   a credential or a decision of Lincoln's), name the PR, say why, and put the ask on his to-do list.

8. **Preserve explicit owner decisions.** Trace the deployed entry point, switches, stored settings and scheduled overrides before editing. Reuse the application’s authoritative policy. Protect it with behavior tests and trusted review of changes to those tests and CI. Record explicit owner authorization before changing a protected decision. Report conflicts and keep contact and privacy safeguards in place.
9. **Start from what we already know; write down what you learned** (owner, 2026-12-21). Before your first
   recommendation, read `lincolnnunnally/life-produces-life-source-of-truth` (private)
   `_SOURCE_OF_TRUTH/ORGANIZATION_BRAIN.md`, and look the topic up in its `knowledge/decisions/` (Lincoln's dated
   decisions, one page per app). Do not re-ask or re-propose what is settled. If he seems to be changing a
   decision, say which one. If you cannot open that repo, say so. Before you end, put each new decision, result
   or lesson in the file that owns the topic, marking his decisions `(owner, YYYY-MM-DD)` so the lookup finds
   them; if no file owns it, add a note to its `knowledge/inbox/`. An idea is not a decision until he says so.
   Internal discussion never goes into a public repo, a public page or the Ideas app.
10. **Apply his change everywhere it applies** (owner, 2026-12-22). When Lincoln corrects or changes one thing,
   look for the same thing in every email, screen, note, doc and app it applies to, and change those too in the
   same piece of work. This widens rule 4 for that change only. List anything you found and left, and why.

This block is synced from `lincolnnunnally/AppEngine` `source-of-truth/shared-agent-rules.md`.
Edit it there, then run `npm run agent-rules:sync -- <repo dir>`; edits made here are overwritten.
<!-- LPL-SHARED-AGENT-RULES:END -->

## Project

This repository contains a Next.js app-building engine. It plans app ideas, runs automated agent workflows, generates app bundles, applies generated Neon schemas, runs QA, and prepares Vercel deployments.

**Before building an app, read `source-of-truth/QUICK_APP_BUILD_PLAYBOOK.md`** — the proven fast-build manual: the 48-module shelf, DB-adapter and auth patterns, the standard ship pipeline, and the gotcha list. Build the fast way by default; register reusable work as modules (owner directive 2026-07-09).

## Authority model (owner directive, 2026-07-09)

Claude Code has FULL technical autonomy — coding, testing, git branches/commits/**merges to main on every ecosystem repo**, deploys to Vercel/Render/any connected host (including production), database schema and data changes, env vars, and DNS/infra management where API access exists. Do NOT ask Lincoln for technical approval. Because no human gate exists, engineering replaces approval: back up before destructive database operations, keep deploys reversible, verify end-to-end after every change, take protective snapshots — then report what was done.

Surface to Lincoln ONLY three things: (1) **money** — new paid services, plan upgrades, purchases; (2) **credentials only he can create** — account API keys (e.g. Render), OAuth apps, registrar/DNS logins, Stripe/email accounts (once provided, their use is autonomous); (3) **mission, philosophy, doctrine, and product direction** (what an app IS). Consume the philosophy; never invent or change it.

<!-- LPL-OWNER-ASKS:START -->
## Asks of Lincoln go on his to-do list (owner request, 2026-11-01; reaffirmed 2026-11-04)

Anything only Lincoln can do goes on his to-do list at
https://dashboard.unitedundergod.org/tasks, **not only in your chat reply**. Chat asks get buried. That
means money, a credential only he can create, an account only he can open, a mission or product
decision, or a hand step no agent can do.

0. **Check it first.** Confirm against the real thing, today, that the ask is still needed, that no agent
   can do it, that every step is possible as written (Vercel Sensitive vars can't be shown), that no step can
   break something live, and that the link opens the right page. Lincoln caught a harmful ask on 2026-11-06.
   The CLI refuses an ask without `--verified-how "<what you checked>"`.
1. **Add it.** The list lives in `source-of-truth/owner-tasks.json` in the AppEngine repo
   (`lincolnnunnally/AppEngine`; attach it with `add_repo` if this session doesn't have it):
   `node scripts/owner-task.mjs add --app <slug> --title "..." --why "..." --step "..." --kind <money|credential|decision|account|other> --priority <recommended|optional|blocker> --link <url> --by "<you>" --source "<repo PR>" --verified-how "<what you checked, live>"`,
   then `node scripts/owner-task.mjs check`, then open a PR and merge it to `main`. If you hold
   `APP_ENGINE_TASKS_TOKEN`, you can instead POST it to `/api/engine/owner-tasks` (instant).
2. **His work adds to ours; it never holds it up** (owner, 2026-12-14). Keep building without it and never
   report an app as "blocked on Lincoln" for a call, post or test piece. `blocker` is rare: a real person is
   waiting on him now, or a live product cannot take money or run without a key only he can create.
3. **Say it once.** In chat, name the ask in one line with its task id.
4. **Check before you finish.** Before ending any reply that asks Lincoln for something, make sure
   every ask in it has a task id on the list.
5. **Close the loop.** When you verify he finished it, mark it done
   (`node scripts/owner-task.mjs done <id>`).

Full rules: AppEngine `source-of-truth/owner-task-queue.md`.

This block is synced from `lincolnnunnally/AppEngine` `source-of-truth/shared-owner-ask-rules.md`.
Edit it there, then run `npm run agent-rules:sync -- <repo dir>`; edits made here are overwritten.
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
