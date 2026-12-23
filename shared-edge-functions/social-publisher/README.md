# social-publisher

One posting service for every app (owner, 2026-12-22). Design and status: `source-of-truth/social-publisher.md`.

Base: `https://uqhqulrqcygsmmzdzemx.supabase.co/functions/v1/social-publisher`

## For an app

The owner issues your app a key on `dashboard.unitedundergod.org/social` and picks the brands it may post for.
Keep it server-side as `SOCIAL_PUBLISHER_KEY`. Same calls and fields as ChurchConnect's `/api/publish`, so an app
already using that moves by changing the address and the key.

| Call | What it does |
|---|---|
| `GET /v1/channels` | The channels your key may post to (never a token). |
| `POST /v1/preview` | The post exactly as it will go out, its `approval_hash`, and whether that Eastern day is taken. Saves nothing. |
| `POST /v1/posts` | Posts now, or at `scheduled_at`. Needs `approved_by` and the matching `approved_hash`. `external_ref` makes a retry post once. |
| `GET /v1/posts`, `GET /v1/posts/{id}` | Your posts and what happened to each. |

Body: `connection_id`, `text`, optional `title`, `media_url` (https, .jpg .png .gif .webp .mp4 .mov), `hashtags`,
`format` (`reel`), `scheduled_at`, `provider` (`direct`), `approved_by`, `approved_hash`, `external_ref`.

Refusals: 401 unknown key; 404 a channel your key was not given; 400 every reason the post cannot go out; 409 the
post changed after approval, or the channel already has a post that Eastern day.

## Who else calls it

- `/owner/*`: the owner dashboard's server, with the owner secret from Vault (`social_get_config`).
- `/run`: pg_cron job `social-publisher-run`, hourly at :07, with the cron secret from Vault.
- `/meta/callback`, `/youtube/callback`: Facebook and Google, with a state this service signed.

## Files

- `core.ts`: rules (shape, approval hash, one a day, keys, signed state). `core.test.ts`.
- `providers.ts`: Facebook, Instagram, YouTube. `providers.test.ts`.
- `index.ts`: routes, database, Vault.
- `migrations/`: tables, Vault functions, brands, settings, schedule. Applied 2026-12-22.

Deploy: `deploy_edge_function` with `verify_jwt: false` (every route checks its own credential).
