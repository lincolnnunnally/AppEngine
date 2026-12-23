# Creator content pipeline: long recording to published reels (2026-12-17)

**The goal (owner):** people become successful content creators by recording authentic long-form
video. The system does the production and distribution: it finds the valuable moments, makes
standalone reels that do not misrepresent the message, adds captions, hooks, titles, descriptions,
branding and thumbnails, formats and publishes per platform, and tracks engagement, growth and
earnings. Paid generation is estimated and capped before it runs. Publishing is **one shared service**
that every app uses.

This document records what exists (each item opened and read on 2026-12-17), how ContentSkills,
Runway and Blotato fit, and the order to build in. Product direction stays the owner's. Snip.show's
locked plan (2026-07-05, LPL `CURRENT_FOCUS.md`) is "phone cuts, server thinks". The raw recording
stays on the device; only finished clips go up. Everything below keeps that.

## 1. What already exists (reuse, do not rebuild)

| Need | Home | State |
|---|---|---|
| Find complete thoughts in a long recording, stitch tangents, judge completeness, coach | snip-landing `src/lib/ai.ts` (`detectSnips`, Grok); snip-show-mobile `server/snip_detection.py` (`/detect-snips`, Claude, live at snip-show-mobile.vercel.app) | Live. Two copies of one prompt in two languages. Leave both until the iPhone app is rebuilt, then make the web studio call the brain. |
| Keep each reel faithful to what was said | snip-landing `src/lib/reel-guard.ts` | **New, snip-landing #9.** Never cuts inside a word. Finishes a cut-off sentence (up to 6 s). Starts at the sentence (up to 3 s). Plays stitched parts in spoken order. Flags stitched clips and summary hooks for the creator to check. |
| Hooks, titles, descriptions, hashtags | snip-landing `writeSharePack` | Live |
| Word-timed animated captions, hook sting, end card, progress bar | snip-landing `src/lib/captions.ts`, `export-clip.ts` | Live. Exports 720x1280 **webm** in the browser, in real time. |
| Per-platform length/title/text/hashtag fit | snip-landing `src/lib/platforms.ts` | **New, snip-landing #9.** Copy-out only. |
| Server-side 9:16 render with burned captions (ffmpeg) | ChurchConnect `backend/routes/_sermon_video.py` `render_vertical_clip()`; sermon highlight clips `routes/sermon_audio.py` | Live code, writes to local/tmp disk |
| Long-audio transcription (Whisper, split with ffmpeg) | ideas-app `src/lib/whisper.ts`, `longAudio.ts` | Live |
| **Publishing: Facebook Pages, Instagram (image, Reel), YouTube Shorts; scheduled runner; multi-tenant** | ChurchConnect `backend/routes/meta_connect.py`, `youtube_connect.py`, `run_due_scheduled_posts()`, tables `cc_social_media_connections` / `cc_social_media_posts` | Facebook/Instagram verified live 2026-11-11 for app testers. **Meta declined 3 of 6 permissions on 2026-12-11** (owner task `churchconnect-send-meta-s-reasons-...`), so other people cannot connect yet. YouTube code is deployed and waits on the Google app (`ideas-direct-posting-credentials`). |
| Distribution planning rules (one post per Page per day, share window, retries) | Social Publisher `shared-edge-functions/social-publisher/library.ts` (moved from ChurchConnect `library_share.py` 2026-12-23) | Live |
| Inbox and replies (Facebook/Instagram/Threads comments and DMs) | ChurchConnect `routes/social_engagement.py` | Live. Its "analytics" count conversations only. |
| Published clips, earnings entered by hand, Snip's 20% | LPL Supabase `snip_published_clips`, `snip_clip_earnings`; snip.show `/earnings`, `/manager` | Live. Nothing is pulled from platforms. |
| Usage limits and logs for AI calls | `ai-runtime-standard.md`; `snip_brain_usage`; `cc_ai_usage`; `kindred_ai_call_log`; `marketing_ai_usage` | Live, per app |
| AppEngine `content-publishing-scheduler`, `creator-analytics-coaching` | `src/lib/engine/modules/*.ts` | **Scaffolding generators only.** They emit app templates and make no platform calls. Not a publisher. |

Nothing anywhere: TikTok, LinkedIn, X, Pinterest or Bluesky posting; pulling views, followers or
earnings from any platform; thumbnails; any paid image, video or voice generation; a spend gate
before paid generation.

## 2. ContentSkills (github.com/blotato/contentskills, reviewed at commit 003a60a, 2026-12-13)

**What it is.** It is MIT licensed, so commercial use, self-hosting and rebranding are allowed. Its
gallery media shows the author's likeness and must not ship. It is a monorepo of services:

- `api`: Fastify, Supabase, BullMQ
- `mcp-server`: about 70 `contentskills_*` tools
- `web`: Next.js review and Brand Studio
- `preview`
- `worker-render`

Renders are headless-Chrome frame capture of HTML/GSAP "storyboards", plus ffmpeg and Python/OpenCV
effects. Captions are word-timed, from local faster-whisper. There are about 20 brand themes and a
QA pass (`pipeline/qa.py`) that checks:

- captions on the face or outside the safe zone
- loudness
- dead air
- black or frozen frames

**What it is not.** It does not find the best moments in a long recording or split it into several
reels. Its `cut` only cleans one take (fillers, stutters, repeated takes, long silences). That is the
part Snip already does, so the two fit together: **Snip decides what the reel is; ContentSkills can
polish how it looks.**

**Where it fits:**

- As an optional "polish render" step for a snip the creator has already chosen.
- Only that snip's segments are uploaded, consistent with "only finished snips go up".
- Its QA checks are worth reusing as a final gate before publishing.
- Its brand themes and Brand Studio can cover branding.

**What it costs to run.** The render worker needs a long-running CPU container (Chrome, ffmpeg, Mesa,
Python; one job per container; up to 45 minutes) plus Redis. It does not fit Vercel serverless. A
container host is money, so it is an owner decision (task below). Until then, the in-browser export
stays the renderer.

**Paid generation inside it.** The `generate` skill calls kie.ai, not Runway. It quotes first, checks
the balance, and keeps a ledger (submitted at the quote, settled at the billed amount). But its caps
($10 a session, $50 a month) are instructions to an agent, not code. Ours must be enforced in code
(section 4).

**Publishing inside it.** It publishes only through Blotato's hosted MCP (`mcp.blotato.com`). It
has no publisher of its own.

## 3. Runway (optional supplemental footage)

- **Pricing.** API at $0.01 a credit. `gen4_turbo` is 5 credits a second ($0.05/s); `gen4.5` is 12/s;
  `aleph2` is 28/s with a 56-credit minimum (docs.dev.runwayml.com/guides/pricing, checked
  2026-12-17).
- **Rule.** Runway adds **B-roll and visual polish only**. It never replaces the creator's face,
  voice or words, and nothing generated is presented as something that happened. A generated shot
  is labelled in the project. The faithfulness rule in section 1 applies to the whole reel.
- **Costs.** A typical use is three 5-second `gen4_turbo` shots per reel: 75 credits, $0.75.
  Count cost per *accepted* shot, failed attempts included (`ai-runtime-standard.md`).
- **Status.** Not built. It needs the owner's money decision and a Runway key in his name.

## 4. Spend controls before any paid generation (one rule for every app)

This extends `ai-runtime-standard.md` (rule 5 limits, rule 6 logs) to image, video and voice:

1. **Quote first.** Every paid call is priced before it runs: model rate × seconds or images, plus the
   minimum. The person sees the number and says yes to that number.
2. **The server enforces the caps, not the prompt.** It enforces a per-account daily and monthly cap
   and a per-request ceiling. Over the cap, it refuses, with the reason.
3. **Ledger rows.** A ledger row is written at the quote as `submitted` and settled as `done` at the
   provider's billed amount, or `failed` at 0. Unsettled rows count against the cap. This is
   ContentSkills' `ledger.py` design, but in Postgres. Where it lives is decided when the first paid
   provider is approved. The default is a `*_spend_ledger` table per app, like the per-app usage logs.
4. **Off until the owner turns it on.** There is no provider key until he does, and a key on its own
   spends nothing without a quote that was approved.

## 5. Publishing as one shared service

**Moving (owner, 2026-12-22): social posting becomes its own shared service, the Social Publisher, that no app controls** (`social-publisher.md`). **The company library share moved on 2026-12-23**: the service sends it (`shared-edge-functions/social-publisher/library.ts`) to each channel whose Library share switch is on (dashboard `/social`), and ChurchConnect's own share is off (`LIBRARY_SHARE=off`). Posts made by hand in Super Admin and calls to ChurchConnect's `/api/publish` still go through ChurchConnect's publisher below until they are forwarded.

**Home today: ChurchConnect's publisher.** It is already multi-tenant: by church, or by
`platform:<owner>` for company channels. It already has OAuth, tokens, a post table and an hourly
runner. Other apps call it; they do not get their own copy. The shape:

- **One API for every app. Built and live (ChurchConnect #876, 2026-12-17).** It is `/api/publish` on
  www.churchconnect.cloud and is documented in ChurchConnect `docs/SHARED_PUBLISHING.md`.
  - Each app has its own token (`PUBLISH_API_TOKEN_<APP>`) and can post only to the company channels
    listed for it (`PUBLISH_API_CHANNELS_<APP>`). It is off until both are set.
  - `POST /preview` returns the post as it will go out, with an approval hash.
  - `POST /posts` posts only when `approved_by` is named and that hash matches.
  - `GET /posts` reads back status from the same `social_media_posts` table.
  - The existing `publish_to_connection`, `publish_youtube_post` and `run_due_scheduled_posts` do
    the work.
- **Providers behind it.**
  - `direct`: today's Meta and YouTube code.
  - `blotato`: TikTok, LinkedIn, X, Threads, Pinterest, Bluesky, and Facebook/Instagram while Meta's
    review is declined.
  - A post records which provider sent it, so a platform can move from Blotato to direct later
    without changing any app.
- **Safety rules carried over.**
  - Nothing is posted without a person approving that exact post.
  - New accounts post private or draft first where the platform allows it.
  - One post per account per day unless the owner says otherwise (`library.ts`).
  - Failures land in the row, not only in a log.
- **Snip's path.** Snip publishes a chosen reel through it. The returned URL is written to
  `snip_published_clips`, so the earnings ledger starts from a real post.

**Copy for each platform and its readers (owner, 2026-12-18): built and live.**

- **What it is.** Each library piece gets one version per platform in `lpl_articles.social_versions`:
  Instagram, YouTube (with a search-phrase title), TikTok, LinkedIn, X, Threads, Bluesky and Pinterest.
  Each is written for that platform's readers and the lane's audience, using only what the piece says.
- **Where it lives.**
  - The Ideas app writes, checks and proofreads them a few per hourly sweep: ideas-app #61,
    `src/lib/socialVersions.ts` and `fillSocialVersions`. The limits follow Snip's `platforms.ts`.
  - A version that breaks a rule is dropped for that platform alone.
- **What posts them.**
  - ChurchConnect's share posts the Instagram and YouTube versions (ChurchConnect #878).
  - Facebook keeps the short line on the picture card with the link (the owner's format, 2026-12-14).
  - The other six are ready for the `blotato` provider and wait on that decision.
- **Reuse this.** Any app posting a library piece takes its copy from here, not from a second writer.

**Every app has its own channels (owner, 2026-12-18: "I can't think of a single app that we would not need
to post for"). Built and live.**

- **One writer, one poster, a page per app.** Nothing about posting is built into each app.
  - The Ideas app writes for every app (a lane each in ideas-app `src/lib/lanes.ts`).
  - Each app's own site shows its pieces at `/guides/<slug>` (or `/articles/<slug>`).
  - ChurchConnect's share posts them. Groundwork and Snip.show are not posters; they are apps like the rest.
- **Where each app posts.** `APPS` in the Social Publisher `library.ts` (from ChurchConnect #880, #881) lists every
  app's page and the brand whose channels carry it.
  - A channel is matched by the brand the owner assigns it to on the dashboard (`/social`), and shares only when its
    Library share switch is on. A YouTube channel takes only its own brand's reels; United Under God's takes the
    family sites'.
  - An app posts nowhere until its own Page is connected (owner task
    `churchconnect-connect-a-facebook-page-for-each-business-so-its-guides-post-to-it`).
  - No app falls back to another app's Page. Sanctuary AVL did post on the Church Connect Page until the owner
    stopped it (owner, 2026-12-23: "This AVL post doesn't make sense without some other context ... let's just stop
    posting Sanctuary AVL on Church Connect"). A post must make sense to someone who sees only that Page.
  - The Church Connect Page and Instagram share only Church Connect's stories of a church need and the feature
    built to meet it (owner, 2026-12-23: "let's focus our posts on needs and solutions that Church Connect helps
    solve ... we built these features to solve problems they're solving problems so that people can have a better
    experience"). The Ideas app writes one a day (lane `churchconnect-stories`, section `church-office`, only
    ChurchConnect's verified features); the Social Publisher's `APPS` names that section for `churchconnect`. Its
    devotionals, verses and pastoral articles stay on churchconnect.cloud and are not posted.
  - `GET /api/admin/social/channels-by-app` (super admin) shows which app has which channel.
- **Adding an app.** Do these in order:
  1. Give its site a `/guides` page that reads its published `lpl_articles` rows (FurFriend, Groundwork and
     Snip.show are the patterns).
  2. Add a lane in the Ideas app.
  3. Add one line to `APPS`.
  Never add an app whose page does not show its pieces. Spark of Hope is left out because its site 404s.
- **Reels stay limited.** Ideas `REEL_APPS` is unchanged, because each reel costs money. Add an app to it once
  that app's channel is connected.

**Blotato: the recommended first provider for the platforms we have no code for.**

- **For it:**
  - One key covers nine platforms: Instagram, TikTok, LinkedIn, Facebook, X, Threads, Bluesky,
    Pinterest and YouTube.
  - It is already approved by those platforms, which matters while our Meta review is declined and
    TikTok's audit would take weeks.
  - It has a REST API and MCP, and post analytics on eight platforms (not LinkedIn).
  - ContentSkills already speaks to it.
- **Against it:**
  - It costs money. There is no free plan; the plans are Solo $29/month (5 accounts), Team $97
    (50) and Agency $197 (100). All include the REST API (`https://backend.blotato.com/v2`, header
    `blotato-api-key`) and MCP, with no per-post fee (blotato.com/pricing.md, effective 2026-11-24,
    read 2026-12-17).
  - Its caps are stricter than the platforms' (about 25 posts per account a day).
  - It is a middleman holding account tokens.
  - TikTok posts still start private until TikTok audits.
- **Direct platform APIs stay for what already works.** That is Meta, once review passes, and
  YouTube, once the Google app exists: they are free per post and already built.

## 6. Engagement, growth and monetization

- **Engagement.** Pull post metrics (views, likes, comments, shares) through the provider that
  posted. That means Blotato `get_post_analytics` / `list_top_posts`, or YouTube Analytics and Meta
  Insights for direct posts. Write them to one metrics table keyed by the publish row, plus a daily
  follower-count snapshot per account for growth.
- **Earnings.** They stay entered by hand from payout reports (`snip_clip_earnings`, 20% share)
  until a platform API exposes per-video revenue to us. YouTube Analytics does, with the
  monetary scope, once the channel is in the Partner Program. Never estimate earnings from views.
- **Coaching.** The coaching template in AppEngine `creator-analytics-coaching` becomes real only
  when it reads these tables.

## 7. Build order

1. **Done (snip-landing #9):** faithfulness guard and per-platform formatting in the Snip studio.
2. **Free next steps:**
   - Thumbnail from a chosen frame plus the hook (in-browser canvas, same caption styles).
   - MP4 export: Instagram does not take webm. Use the browser's MP4 MediaRecorder where supported,
     otherwise ChurchConnect's ffmpeg `render_vertical_clip` on the finished clip.
3. **Done (ChurchConnect #876):** shared publish API over the existing tables, `direct` provider
   only (no new spend). Next: a Snip "Post" button that calls it, once a channel is connected and
   listed for Snip.
4. **After the owner approves Blotato:** the `blotato` provider, the metrics pull and the growth
   snapshot.
5. **After the owner approves a render host:** a ContentSkills render worker for polish renders,
   plus its QA gate.
6. **After the owner approves Runway:** B-roll behind the spend gate in section 4.

## 8. Owner decisions (on the to-do list)

- **Blotato for publishing** (money): owner task
  `snip-show-decide-pay-for-blotato-29-month-so-snip-and-the-other-apps-can-post-to`.
- **Render server for ContentSkills** (decision): owner task
  `snip-show-decide-pay-for-a-render-server-so-snip-can-make-polished-branded-reels`.
- **Runway** (money): owner task `snip-show-decide-allow-runway-ai-footage-in-snip-reels-with-a-spending-cap`.
- Already on the list: Meta review resubmission
  (`churchconnect-send-meta-s-reasons-for-declining-facebook-and-instagram-posting-t`) and the Google app
  for YouTube (`ideas-direct-posting-credentials`).

None of these block steps 1 to 3.
