# story-clips

One private library of finished video clips for every app (owner, 2026-12-29). People record what they have been through
to connect with others, to help someone facing the same thing, and maybe to earn from it. Snip is the editor; this
service stores and shares the finished clip.

Base: `https://uqhqulrqcygsmmzdzemx.supabase.co/functions/v1/story-clips`

**An app does not build a recorder, an editor, a player or storage.** It shows `https://snip.show/stories` in a frame and
hands it a pass. That page records, edits, captions, asks who can see it, plays, reports and deletes.

## Add it to an app

1. Add the app id to `APPS` in `core.ts` (and `SESSION_APPS` if it uses the shared Supabase sign-in, `CIRCLE_APPS` if it has
   mutual connections), and its colors and opening questions to snip-landing `src/lib/embed.ts`. Deploy both.
2. Get a pass, good for two hours:
   - **Shared sign-in** (Best Life, Kids Need Dads): `POST /pass {"app":"best-life"}` with the person's session as the bearer.
   - **Own sign-in** (Kindred, Aligned Souls): the backend calls `clip_issue_pass(p_app, p_person, p_name, p_circle, p_blocked, p_reviewer)`
     with the service role. `p_circle` is accepted connections only; `p_blocked` is blocks in both directions.
3. Open `https://snip.show/stories#app=<id>&pass=<pass>` in an iframe with
   `allow="camera; microphone; autoplay; fullscreen; web-share; clipboard-write; screen-wake-lock"`. The pass goes after the `#`,
   so it never reaches a server log.
4. When an account closes, call `clip_forget_person(p_app, p_person)`.
5. Say it in the app's privacy page.

Copy from: Kindred `backend/routers/stories.py` and `frontend/src/pages/Stories.js`; Best Life `src/app/stories/page.tsx`.

## Who can see a clip

| Audience | Who | When |
|---|---|---|
| `me` | the person | at once |
| `circle` | accepted connections, Kindred and Aligned Souls only | at once |
| `help` | everyone signed in to that app | after a person approves it at snip.show/library?tab=review |

A clip never shows in another app. A report hides it until someone has looked. A block hides it both ways. Sharing needs the
person's agreement and words in the video.

## What keeps it cheap

- Raw video never leaves the device, and speech becomes words on the device, so there is no transcription bill.
- Only finished clips are stored: 540p from inside an app. 12 clips, 300 MB and 3 minutes each per person in an app; 40 clips and
  1 GB for a Snip creator; 25 GB at most per app; 50 MB a file (`core.ts`).
- AI reads text only, and only when asked or when a recording is over 90 seconds. The Snip brain has a daily limit per person and per app.
- Public videos belong on the creator's own YouTube, Instagram or TikTok, which host for free.

## Routes

`POST /pass`, `GET /me`, `GET /shared?topic=`, `POST /videos`, `POST /videos/:id/done|play|report`, `PATCH|DELETE /videos/:id`,
`POST|PATCH|DELETE /channels[/:id]`, `POST|PATCH|DELETE /collections[/:id]`, `GET /review`, `POST /review/:id`, `GET /health`, and
`POST /tidy` (pg_cron `story-clips-tidy`, daily 13:40 UTC: removes unfinished uploads and old passes). Every route but `/pass`, `/health`
and `/tidy` needs the header `X-Clip-Pass`.

Tests: `node --test shared-edge-functions/story-clips/core.test.ts`. Deploy: `deploy_edge_function` with `verify_jwt: false`
(every route checks its own pass).
