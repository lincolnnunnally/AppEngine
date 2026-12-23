# shared-email

One sending service and one do-not-contact list for every app (owner, 2026-12-23). Design and status:
`source-of-truth/shared-email.md`.

Base: `https://uqhqulrqcygsmmzdzemx.supabase.co/functions/v1/shared-email`

| Call | Who | What it does |
|---|---|---|
| `POST /v1/send` | an app, with its key | Sends one email. `kind` (`service` or `marketing`), `to`, `subject`, `html`, optional `text`, `external_ref` (a retry sends once), optional `attachments` (up to 3 `{filename, content}`, base64 PDF/PNG/JPG, 5 MB in all), optional `reply_to` (service only: one address, when the answer should go to someone other than the key's reply address, like a website visitor). Marketing also needs `opted_in_at`. |
| `POST /v1/stop` | an app, with its key | `{ "email": "..." }`: this person asked that app to stop. |
| `/u/<token>` | the reader | GET shows the page; POST (the button, or the mail app's one-click) stops. |
| `POST /sync` | pg_cron `shared-email-sync`, hourly at :23 | People who marked our email as spam go on the list. |
| `GET /health` | anyone | Whether it is set up. |

`send.status` is `sent`, `stopped` (on the list, nothing went out), `failed` (refused, may be retried) or `unknown`
(it may have gone out, so it is not sent again).

**Give an app a key:** `select public.mail_issue_key('<app>', '<from address>', '<From name>', '<reply-to>', '<mailing address>', 200)`.
It is returned once. Keep it server-side as `SHARED_EMAIL_KEY`. The from address must be on a verified Resend domain.

**An app on the shared database that keeps its own sender** calls the same rules directly with the service role:
`mail_stopped(p_people)` before a marketing send, and `mail_stop(p_email, 'opt_out', '<app>')` when someone unsubscribes.

Deploy: `deploy_edge_function` with `verify_jwt: false` (every route checks its own credential). Uses the project's
existing `RESEND_API_KEY`.
