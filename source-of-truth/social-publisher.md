# Social Publisher: one posting service for every app (2026-12-22)

**Owner direction (owner, 2026-12-22):** "we want every app to have access to this service so it doesnt need to be
controlled by churchconnect. lets do this the right way. set us up for long term and wide range success." Earlier
the same day: "i thought we were correcting the structure so churchconnect didnt manage the other pages. maybe we
need to finalize the social posting component" (AppEngine #683).

This replaced "the one publisher is ChurchConnect's". Company channels post through the service since 2026-12-23.
ChurchConnect keeps hand posting for Church Connect's own channels, and its churches' channels (§6 step 6).

## 1. What it is

A shared service that posts to social channels for any app in the ecosystem. It lives with the other shared
services (`ecosystem-telemetry`, `ecosystem-auth-reset`, `growth-loop`) as a Supabase function on the shared
project: `shared-edge-functions/social-publisher/`, served at
`https://uqhqulrqcygsmmzdzemx.supabase.co/functions/v1/social-publisher`.

- **No app owns it.** ChurchConnect, Ideas, Snip.show and every other app are callers, each with its own key.
- **The owner manages it** from his dashboard, `dashboard.unitedundergod.org/social`: connect a Page, say which brand
  it belongs to, give an app a key, see every post and its receipt.
- **It is moved, not rewritten.** The Meta and YouTube code, the approval hash, the one-post-a-day rule, the Reel
  settling and the claim-before-send scheduler are carried over from ChurchConnect (`meta_connect.py`,
  `youtube_connect.py`, `publish_api.py`) with the same behavior, and the same tests rewritten against it.

## 2. What it keeps (do not loosen any of these)

- A person approves the exact post: `preview` returns an approval hash; `posts` refuses without `approved_by` and
  a matching hash. One changed character is a 409.
- One post per channel per Eastern day, counting every source.
- `external_ref` makes a retry post once.
- Every outcome lands on the post row: `published` with the post's URL, `failed` with the reason, `scheduled`.
- A Reel Facebook is still processing stays `publishing` and is settled by a later run (six-hour give-up).
- A scheduled post is claimed (`scheduled` to `publishing`) before it is sent, so two runs never send it twice.
- No token is ever returned, logged or shown. Error text is scrubbed of tokens.
- Provider `direct` only until the owner decides on Blotato (`creator-content-pipeline.md` §5).
- Brand identity is never inferred: a channel posts for a brand only after the owner assigns it. Commercial and
  nonprofit brands stay separate; an app key names the brands it may post for.

## 3. Data (shared Supabase, all RLS on with no policies: only the service role reads them)

| Table | Holds |
|---|---|
| `social_brands` | One row per public brand: slug, name, legal entity, kind (`commercial` or `nonprofit` as the app registry's `is_commercial` says, or `tenant`), the app that may manage it (null: the owner), its guide URL pattern, status. |
| `social_channels` | One row per connected account: platform, the platform's own id (Page id, Instagram user id, YouTube channel id), name, the Page an Instagram account belongs to, the brand it is assigned to, status and history. The token is **not** in this table: it is a Supabase Vault secret, referenced by id, encrypted at rest. |
| `social_app_grants` | One row per app key: the app, a SHA-256 of the key (the key is shown once), the brands it may post for, whether it may manage channels, revoked or not, last used. |
| `social_posts` | Every post: brand, channel, the app that asked, source, `external_ref`, the words, media, hashtags, format, provider, approval, status, times, the platform's post id and URL, the error, attempts. |

Token access goes through three functions only the service role may call: `social_store_token`,
`social_read_token`, `social_drop_token`.

Why not keep `cc_social_media_*`: those tables belong to ChurchConnect's own product (its customers' church Pages
live there too), keep Page tokens as plain text in a JSON column, and name ChurchConnect as the owner of every other
brand's Page (`platform:churchconnect`).

## 4. Who may call what

- **An app** sends `Authorization: Bearer <its key>`. The key opens only its own grant: the channels of the brands
  it was given. The calls and fields are the ones ChurchConnect's `/api/publish` had before it was
  removed on 2026-12-24:
  `GET /v1/channels`, `POST /v1/preview`, `POST /v1/posts`, `GET /v1/posts`, `GET /v1/posts/{id}`.
- **The owner's dashboard** calls `/owner/...` from its server with the owner secret, which never reaches a
  browser: overview, start a Facebook or YouTube connection, assign a channel to a brand, disconnect, issue or revoke
  an app key, post as the owner.
- **The scheduler** (pg_cron `social-publisher-run`, hourly at :07) calls `POST /run` with the cron secret: settle
  Reels, mark sends that never finished, send what is due.
- The owner, cron and connect-state secrets were generated into Vault (`social_get_config`, service role only). Nobody
  copies them. The Meta app and Google client credentials are entered once on the owner page and stored the same way.
- **Keys and brands:** a key never mixes commercial and nonprofit brands, and a tenant brand is reachable only by the
  app that manages it.
- **The connect callbacks** (`/meta/callback`, `/youtube/callback`) are opened by Facebook and Google. They accept
  only a state the service signed in the last 15 minutes, then send the browser back to the dashboard.

## 5. One of everything

- One scheduler sends a given post. The service's `/run` only reads `social_posts`; ChurchConnect's hourly run only
  reads `cc_social_media_posts`. A company channel shares from one side only: the service's switch is turned on only
  after ChurchConnect's share is off (§6 step 4).
- One provider adapter per platform, in the service. When ChurchConnect's customer churches move (§6 step 6),
  ChurchConnect's copy is deleted.
- One writer: per-platform copy stays `lpl_articles.social_versions` from the Ideas app.

## 6. Moving over (each step live and reversible before the next)

1. **Foundation.** Tables, Vault functions, the service, its tests. No live posts yet.
2. **Owner page** at `dashboard.unitedundergod.org/social`.
3. **Connect from the dashboard.** Needs the Meta app to accept the service's callback address (owner task).
   Existing Page tokens keep working without it: posting with a Page token does not use the app secret.
4. **Company channels move.** The Church Connect and United Under God Pages and `@churchconnect.cloud` are copied in
   (tokens into Vault) and assigned to their brands. The library share (which piece goes to which brand's Page,
   ChurchConnect `utils/library_share.py`) moves into the service. ChurchConnect stops company posting in the same
   change that turns on the service's hourly run. `/api/publish` on ChurchConnect was removed
   instead of forwarded: no app ever had a key for it.
   - The share is `library.ts`, a line-for-line port with ChurchConnect's rules unchanged. Checked against the Python
     hour by hour over four days of real pieces, with failures and retries: identical plans. One change: a channel is
     found by the brand it is assigned to, not by its Page name, and shares only when its **Library share** switch is
     on (`social_channels.auto_share`, owner page). The family share and the YouTube Short are extra daily slots
     (`social_posts.slot`); every other post counts toward one a day.
   - While ChurchConnect's Super Admin can still post to the company Pages by hand, the share also reads those posts
     (`cc_social_media_posts`, church `platform:churchconnect`) so a Page's day is not used twice. Kept after step 5: Church Connect's own
     channels can still be posted to by hand there.
   - ChurchConnect's own share is off with `LIBRARY_SHARE=off` on its Vercel project. Turning it back on and the
     channels' switches off reverses the move.
   - What the share would post now: `GET /owner/library` (`?at=<time>`, `&all=1` as if every channel shared).
   - Two changes since the port (owner, 2026-12-23): no app falls back to another brand's Page (Sanctuary AVL no
     longer posts on Church Connect's), and an app may name the only sections its channels share (`APPS[..].sections`;
     Church Connect shares only its need-and-feature stories, section `church-office`).
5. **ChurchConnect's Super Admin** shows only Church Connect's own channels. The plain-text company tokens are
   removed from `cc_social_media_connections`.
6. **Later:** ChurchConnect's customer churches become `tenant` brands managed by the ChurchConnect app key, so
   there is one adapter. Until then their Pages stay in ChurchConnect's product.

## 7. Owner steps (on his to-do list when they are next)

- Add the service's Facebook callback address to the Meta app's valid OAuth redirect URIs (step 3).
- The Meta App Review that was declined on 2026-12-11 still limits posting to accounts that are testers of the app.
  That does not change by moving the service.
- YouTube needs a Google OAuth client; its redirect address is the service's `/youtube/callback`
  (task `ideas-direct-posting-credentials`).
- Later, optional: a Meta app named for the company instead of "Church Connect". That needs a new App Review.

## 8. Status

| Step | State |
|---|---|
| 1 Foundation | Live 2026-12-22: tables, Vault, 29 brands from the registry, service deployed, hourly run at :07. Checked live: refusals, approval hash, one a day, duplicates, cross-brand 404, mixed-kind key refused, a due post claimed and sent to Facebook and the refusal recorded without the token (fake token, nothing posted). Review fixes 2026-12-23 (#806): one a day held by a unique index (two posts at the same moment: 200 and 409), a key reads only its own brands' posts, a post never goes out after its channel moves to another brand. |
| 2 Owner page | Built 2026-12-23: connect, brand checklist, channels and brand assignment, app keys (shown once), posts and cancel, provider settings. Listed on the Tools page. |
| 3 Connect from the dashboard | Built; waits on the owner (task `churchconnect-connect-a-facebook-page-for-each-business-so-its-guides-post-to-it`): the Meta app must allow the callback address and its ID and secret go on the owner page. Checked 2026-12-23: neither the Meta nor the Google client is in Vault, no app key is issued. Do not connect a new Page in ChurchConnect: its share is off. |
| 4 Company channels move | Done 2026-12-23. First real post on the Church Connect Page through the service at 13:07 UTC (owner approved the move, "Yes move it over"); ChurchConnect `LIBRARY_SHARE=off`. Church Connect channels share only section `church-office` stories (#811, owner 2026-12-23), no Sanctuary AVL fallback. Function v5 deployed from main and checked byte-equal; dry run plans only allowed pieces. `auto_share` on for Church Connect Facebook, @churchconnect.cloud Instagram and United Under God Facebook. ChurchConnect's old Page tokens are kept until step 5. |
| 5 ChurchConnect Super Admin | Live 2026-12-24 (ChurchConnect #908): Super Admin lists, connects and posts to Church Connect's own channels only; `/api/publish` answers 404. ChurchConnect's copy of the United Under God token was removed after checking that the service holds the same one. Church Connect's own token stays there for hand posting. |
| 6 Customer churches | Later |
