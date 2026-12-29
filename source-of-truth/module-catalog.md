# Module Catalog (the Lego system)

The Module Catalog is AppEngine's set of reusable **build blocks** — the capabilities apps are composed from. It is the factory's "Lego store": a new app is built by snapping existing blocks together, never by rebuilding a block that already exists.

Artifact kind:

```text
module_catalog
```

## Before you build a feature: five steps (owner, 2026-12-23)

"Build once. Improve once. Benefit everywhere." He is asking for solutions, not more apps.

1. **Search.** The table below, then the repos (`gh api -X GET search/code -f q='<words> user:lincolnnunnally'`).
2. **Reuse it.** If something covers the need, call it or copy it with the tool. Never write a second one.
3. **Improve it at its home.** A better version goes where the capability lives, not into one app.
4. **Give it to every app that uses it.** A service: deploy once. A copied file: `npm run shared-code -- sync <repo dir>`,
   one small pull request per app. Finish the review at the home first, and read comments that arrive after a merge: on
   2026-12-24 one flaw in the tracker went to every app before its review was read.
5. **Test the apps it touches and write down the result,** as planned, tested, or verified live.

Checked by machine: `reuse-check.yml` on pull requests (a changed copy, a new direct call to something shared, or a lot of
new code with no `**Reuse:**` line fails), and the weekly fleet check, which lists every old copy.

What stays separate on purpose: each app's customer data, permissions and sign-ins, and each Stripe account.

<!-- SHARED-CAPABILITIES:START (generated: npm run shared-code -- build) -->
Checked 2026-12-24. Source: `shared-capabilities.json` (interfaces, tests and consumers are there).

| Capability | How it is shared | Home, or the strongest code to reuse | How to update it, and its limits |
|---|---|---|---|
| Analytics and customer acquisition | Shared service; copied files in 25 repos | AppEngine shared-edge-functions/ecosystem-telemetry (service), shared-client/lpl-telemetry (tracker) | A counting or privacy rule: change the service, deploy once. A tracker change: npm run shared-code -- sync <repo dir> No name, email, IP or user agent. Private links are masked on arrival. |
| Email and do-not-contact | Shared service | AppEngine shared-edge-functions/shared-email | Change the service, deploy once. One key per app; the do-not-contact list is shared, message content is not. Some apps still send through their own provider call; move one when you work on its email. |
| Social publishing | Shared service | AppEngine shared-edge-functions/social-publisher | Change the service, deploy once. Company channels only, with the owner's approval rules. Churches' own pages stay in ChurchConnect. |
| Video recording, editing, clips and libraries | Shared service | AppEngine shared-edge-functions/story-clips; editor in snip-landing (snip.show/stories) | Change snip-landing or the service, deploy once. A clip stays in the app it was made in. Raw video never leaves the device. The owner approves anything shown to a whole app. Service is live. Kindred, Aligned Souls, Best Life and Kids Need Dads show the Snip page in a frame. |
| Events, registration and waiting lists | Shared rules; copied files in 1 repos | commons contracts/event-places.v1.json | Change the rule and its cases in Commons, then npm run shared-code -- sync <repo dir> Rules only. Sign-ups stay in each app's own tables. |
| Group purchasing | Shared service | AppEngine src/lib/group-buy and src/app/api/group-buy | Change the service, deploy once. Offers are shared; orders belong to the app that took them. |
| Password reset | Shared service | AppEngine shared-edge-functions/ecosystem-auth-reset | Change the service, deploy once. Shared sign-in accounts only. |
| Growth checks and follow-up issues | Shared service | AppEngine shared-edge-functions/growth-loop | Change the service, deploy once. Counts, never people. |
| Websites and branding | Shared service | ai-website-design (builds and publishes the site), easypeazy (sells it) | Change ai-website-design, deploy once. Each customer's site is its own row and address. |
| Written content and per-platform captions | Shared service | ideas-app (writes), lpl_articles (stores) | Change ideas-app, deploy once. Published pieces only. |
| Sign-in, profiles and permissions | Not shared yet | None yet. Rules: identity-auth-standard.md | A person's access in one app never grants access in another. The shared sign-in question is open (auth-unification-decision__DRAFT.md). Reuse the app's own sign-in; do not add a new one. |
| CRM and follow-up | Not shared yet | AppEngine src/lib/engine/lpl-crm.ts (our own sales), ChurchConnect (a church's people) | A customer's people never enter our CRM. |
| Text messages | Not shared yet | Strongest code: ChurchConnect backend/routes/church_sms.py and sms_service.py | Consent and opt-out belong to the sender the person agreed to. |
| Payments, subscriptions and invoicing | Not shared yet | Strongest code: ChurchConnect (subscriptions, giving), operate (invoices) | Separate Stripe accounts on purpose. Never share a key, price or webhook between them. Share the pattern, never the account. |
| Domains | Not shared yet | Strongest code: AppEngine src/lib/engine/domains.ts and domain-purchase.ts, easypeazy |  |
| Address lookup | Shared service; copied files in 9 repos | AppEngine src/lib/geo/place-lookup.ts and /api/places, app client shared-client/place-lookup | Change AppEngine, deploy once. A home address is never stored, and nothing records who asked. |
| Directories, maps and distance | Not shared yet | Strongest code: ChurchConnect church directory; near-me with privacy tiers: location-proximity-module.md | The shared near-me tables are applied and empty: the first app to need them starts there. |
| Catalogs, orders and inventory | Not shared yet | Strongest code: LaserEngraving (orders, proofs), TotalTonerManagement (supplies) |  |
| Design tools, files and QR codes | Not shared yet | Strongest code: LaserEngraving design studio, commons event QR poster | QR codes are made separately in about 13 apps, all with small libraries: copy the Commons pattern. |
| Workflows, tasks and approvals | Shared service | AppEngine source-of-truth/owner-tasks.json and /api/engine/owner-tasks | Change AppEngine, deploy once. The owner's list only. Customers' tasks stay in their app. |
| AI calls | Not shared yet | Rules: ai-runtime-standard.md. One wrapper per app, no central gateway (settled) | The provider is chosen by how personal the text is. |
<!-- SHARED-CAPABILITIES:END -->

## Why it exists

The drift this ends: seven agents rebuilt the same connection engine seven times; the toner platform became eleven repos of one product. A block with **one home** that every app reuses is the cure. Before building any capability, check the catalog — reuse the block, don't recreate it (THE ONE RULE).

## What it is — and is not

- **It is** the reusable code/capability blocks (Identity & Auth, Connection Engine, Needs↔Helper Matching, Communication, Events & Scheduling, Intake, Recommendation/Navigator, Testimony Engine, Mentorship/Coaching, Growth Tracking, CRM/Follow-up, Payments/Billing, Website Builder, Analytics/Hope Index).
- **It is not** the `app_portfolio_registry` (that catalogs whole **apps**) or `life_core` (that describes ecosystem **data contracts** — journey stage, unified feed). Distinct layers; the catalog `usedByApps` slugs reference the app registry.

## Seeded from real code

The catalog is not abstract — it is mined from the completed repos, **verified against the GitHub repos** (not just local clones, which can be stale or missing). Sources span repos:

- **Shared email** (owner, 2026-12-23): one send service and one do-not-contact list for every app, `shared-edge-functions/shared-email/` (`shared-email.md`). Before sending news or offers, check the list with `mail_stopped`; on an unsubscribe, call `mail_stop`. Do not build another opt-out list.
- **ChurchConnect** (richest, completed): Communication (`broadcasting`/`church_sms`/`email_service`), Payments & Giving (`stripe_payments`/`universal_giving`/`OnlineGiving`), Scripture & Sermon Tools, Live Service (`streaming`/`LiveStreamManager`), Volunteer & Safety (`volunteer_force`/`background_checks`), CRM, Events, Testimony, Identity (phone OTP), Analytics.
- **Kindred-Connection / Kindred Connections** — the **canonical Connection Engine** and strongest rebrandable human-growth app source: `backend/routers/soul_match.py`, `relational_posture.py`, `loneliness_prescription.py`, `pods.py`, `knowing.py`, `identity.py`, `forgiveness.py`, `coaching.py`, `events.py`, `event_curation.py`, `webhooks.py`, `public_profile.py`, `admin.py`, and frontend pages for onboarding, becoming, discover, match detail, invites, public profiles, events, coaching, forgiveness, mediation, and admin. Mine these before rebuilding any belonging, matching, referral, profile-sharing, coaching, event-service, repair, or admin/moderation flow.
- **easypeazy / Easy Peasy** — Website Builder + Domains (`WebsitesAndDomains.tsx`, `DomainSearchModal.tsx`, `Web3Domains.tsx`).
- **ideas** — Idea Capture & Content Forge (voice/photo/OCR/transcribe → forge/polish).
- **LaserEngraving** — Marketplace & Orders + Design Studio (canvas, upload, mockups).
- **childfirst-solutions** — Case Management & Documentation + Mediated Communication.
- **Association** — Finance & Accounting + Multi-Org / Association.
- **JeepFix** — Knowledge Base & Troubleshooting + Ratings & Reviews.
- **RebuildingDads / honestly** — Mutual Aid & Benevolence + Achievements; **honestly** — Media Recording.
- Iconium is an early ~11KB stub (not a source yet); remaining repos fold in as reviewed.

Each block's `primarySource` names the actual files to mine first.

## Ad Attribution - 2026-12-15

`ad-attribution`: campaign tags (`utm_*`) and ad click references (OpenAI `oppref`) kept from the landing page
to sign-up and payment, a per-campaign report, and consent-gated conversion reporting to an ad platform that
never carries person or customer data. Primary sources: `shared-client/lpl-telemetry/telemetry.ts`
(`getAttribution`), `shared-client/lpl-telemetry/landing.js`, `shared-client/ad-attribution/ad-conversions.mjs`,
ChurchConnect `backend/utils/ad_attribution.py` and `backend/routes/owner_insights.py` (`/api/insights/acquisition`).
Rules and wiring steps: `source-of-truth/ad-attribution.md`. Reuse this before adding any pixel, tag or
campaign tracking to an app.

## Kindred Mining Update - 2026-06-27

Kindred now contributes more than the original `connection-engine` entry. The repo has been mined into catalog-visible reusable blocks and a separate template layer:

- `purpose-onboarding` for deep user/app setup before value delivery.
- `becoming-growth-dashboard` for journals, goals, check-ins, readiness, rituals, and progress scoring.
- `public-invite-loop` for trusted user-owned referrals and invite-attributed signup.
- `public-profile-og-sharing` for public pages, rich share previews, and generated profile cards.
- `event-curation-service-loop` for event CRUD, RSVP, attendance, imported events, and service recommendations.
- `relationship-repair` for forgiveness, reflection, letter drafting, mediation, and conflict repair.
- `admin-ops-moderation` for owner dashboards, reports, operations, settings, AI usage, and audit logs.

The rebrandable app-template layer lives in `source-of-truth/rebrandable-template-catalog.md`. New apps should choose a source-backed template, replace brand/copy/taxonomy, plug credentials, map database placement, and only then build the app-specific difference.


## Full Repo Mining Update - 2026-06-27

The wider repo-mining pass added deployment-aware module evidence for the rest of the portfolio:

- Toner contributes `fleet-monitoring-agent` and `supplier-order-automation`.
- Laser Engraving contributes `proof-approval-artifact` for immutable customer approval proof.
- Snip.Show/emergent contributes `content-publishing-scheduler` and `creator-analytics-coaching`.
- Easy Peasy contributes `business-formation-provisioning` in addition to website/domain launch work.
- Iconium contributes `brand-kit-generator`.

The deployable-app view now lives in `source-of-truth/ecosystem-deployment-queue.md`. That document is the gate between "code builds" and "safe to deploy." It records build proof, launch blockers, canonical-source blockers, and production approval status.

## Domain Review Step - 2026-06-30 (AppEngine, flagged for Codex review)

AppEngine now ships a consumer-facing **domain review-step** in the build flow
(`src/components/build/domain-step.tsx`): after a built app goes live, the customer
can optionally search for a custom domain and buy it (paid, two-step confirm, from
their credits + margin). It reuses the existing AppEngine domain APIs
(`src/lib/engine/domains.ts` availability/attach + `domain-purchase.ts` Spaceship
quote/buy), which were themselves mined from Easy Peasy's domain capability
(`DomainSearchModal.tsx` / `WebsitesAndDomains.tsx`).

**For Codex:** this is the consumer review-step UI on top of our domain backend — it
is NOT a second Spaceship module. As the Easy Peasy / EasyPeazy Spaceship search +
buy + manage component is finished, reconcile the two so there is **one canonical
domain block** (capability mined once, reused here), not divergent implementations.
Candidate slug: `domain-search-buy-manage` (source: Easy Peasy; consumed by AppEngine
build flow).

## Event Sign-ups (Commons, 2026-12-04)

`event-signups` is the block for any app that runs events, distributions, meetings or fundraisers that
need people: going / interested, volunteer shifts (capacity, waiting list), vendor and sponsor
applications (approve / decline), confirmation and day-before reminder emails, a private cancel link,
CSV, and a QR poster. No account for the person signing up. Home: Commons
(`src/lib/commons/events.ts`, `events.server.ts`, `migrations/0015_event_signups.sql`); the plan for
ChurchConnect, Operate (charity), Live on Mission, Kindred and Rally is Commons `docs/EVENTS.md`.
Neighborly reads every verified town's events from Commons `GET /api/public/events`. Reuse this shape;
do not build another sign-up sheet.
Who gets a place, who waits and who moves up (a party counts as every person; a full event keeps a
waiting list, oldest first; one sign-up at a time per event) are shared **place rules**, version 1:
`placesUsed`, `initialStatus`, `promoteFromWaitlist` in Commons `events.ts`, pinned by
`contracts/event-places.v1.json`. An app runs them in its own code and its own tables, copies the file
with `npm run shared-code -- sync <repo dir>`, and runs every case in CI. Runs them now: Commons, and
ChurchConnect public RSVP (`backend/utils/event_places.py`, since ChurchConnect #886). Add a new app
under `consumers` there and in `shared-capabilities.json`.

## AI calls (2026-12-11)

Any feature that calls a model follows `source-of-truth/ai-runtime-standard.md`: one wrapper per app,
the model id in one place, direct provider keys, the provider chosen by how personal the text is, a
limit on open routes, and a real usage log. For storing and reusing what AI wrote, the block is
ChurchConnect's Content Hub (`docs/CONTENT_HUB_ARCHITECTURE.md`). Do not build a second library or a
shared response cache.

## Creator content and social publishing (2026-12-17)

Read `source-of-truth/creator-content-pipeline.md` before building anything that cuts, renders, captions,
publishes or measures video or social posts.

- Snip.show is the editorial brain: it finds complete thoughts in long recordings and keeps each reel
  faithful to what was said (snip-landing `src/lib/ai.ts`, `src/lib/reel-guard.ts`, `src/lib/platforms.ts`).
- **Posting is one shared service, the Social Publisher, that no app controls** (owner, 2026-12-22; `social-publisher.md`).
  The library share moved on 2026-12-23. On 2026-12-24 ChurchConnect's `/api/publish` was removed (no app had a key for
  it) and its Super Admin was limited to Church Connect's own channels. An app calls the service with its own key; the
  owner connects channels at the dashboard's `/social`. New platforms are added in the service.
- ChurchConnect keeps its own copy of the Facebook, Instagram and YouTube code only for churches' own channels, which
  are part of its product (`social-publisher.md` §6 step 6).
- **Every app already has its own channels** (`APPS` in the Social Publisher's `library.ts`, from ChurchConnect #880/#881). To post for
  an app, add a `/guides` page, an Ideas lane and one `APPS` line; do not build posting into the app
  (`creator-content-pipeline.md` §5).
- **Per-platform copy is `lpl_articles.social_versions`**. The Ideas app writes it for eight platforms (ideas-app
  `src/lib/socialVersions.ts`), and the Social Publisher posts it. Reuse it; do not write a second caption writer.
- `content-publishing-scheduler` and `creator-analytics-coaching` are template generators. They make no
  platform calls, so do not mistake them for the publisher.
- ContentSkills (Blotato, MIT) is a candidate render worker for polished reels. It does not pick moments.
- Narrated reels for Ideas pieces are made with ContentSkills on AppEngine's public runners
  (`.github/workflows/ideas-reels.yml`, `scripts/reels/`; `ai-workforce-and-shared-services.md` §4.4). Reuse that
  workflow's pattern (OIDC, no stored secret) before building another renderer.

## AI workforce, local models and voice (2026-12-17)

Read `source-of-truth/ai-workforce-and-shared-services.md` before adding a coding agent, a local model,
voice generation or any "shared AI service".

- There is no central AI gateway. Each capability keeps one home and apps call it.
- Voice is Qwen3-TTS as a batch job: tested on CPU, Apache 2.0, nothing live yet. Script:
  `scripts/local-ai/qwen3_tts_poc.py`.
- OpenCode joins the agents through `AGENTS.md`. Local CPU models failed the coding test and are not
  used for code.
- OpenBot and DeepSeek Harness were reviewed and deferred.

## Each block records

- `slug`, `name`, `category`, `purpose`
- `capabilities` — what it does (used to match a need to a block)
- `usedByApps` — the registered apps already using it
- `primarySource` — where the strongest existing implementation lives, to **mine first** instead of rebuilding
- `status` — `in_use`, `extractable` (mine from an existing repo), or `planned`

## How it's used

- `loadModuleCatalog()` returns the full set; the owner sees it at `/module-catalog`.
- `findModulesForNeed(need)` matches a described need to the blocks that already cover it, so planning/building reuses them.

## Testimony Engine Continuity (EXIST, 2026-09-20)

`testimony-engine` is a factory brick. AppEngine does not host the public wall.

- Live composition: Live On Mission `https://liveonmission.unitedundergod.org/testimonies` (share + read; review requires sign-in).
- Spark find door is `https://spark.unitedundergod.org/hope-stories` (Hope Stories — not this module).
- ChurchConnect public `/testimonies` is the generic homepage, not TestimonyHub.
- Apps share philosophy, not purpose. Do not bake sibling URLs into generated files.
- Map: `source-of-truth/testimony-continuity.md`.

## Guardrails

- Reuse, never rebuild. One home per block.
- Customer data stays isolated per app; blocks share **capability and styling**, never personal data.
- No provider/infrastructure names shown to users.
