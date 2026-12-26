# Job: move one app onto a shared service

One app, one service, one pull request. Pilot of the one-page job guide (owner, 2026-12-24); results at the bottom.

## Read only these

1. The app: its `CLAUDE.md`, the file that calls the outside provider, and every place that uses that file.
2. AppEngine `source-of-truth/shared-capabilities.json`, the service's row, then the page named under `interface`.
   For email that is `shared-email.md` sections 3 and 4, and `shared-edge-functions/shared-email/README.md`.
3. One app that already moved, for the pattern. Email: `local-beef-club` `src/lib/shared-mail.ts` and `src/lib/mail.ts`.

The decision to share is made, so skip the module catalog. Look the app up in the private brain's `knowledge/decisions/`
(one page). Not the ledger, other apps or past pull requests.

## Do

1. Run the check below first. It must fail. If it passes, the app already moved: stop and say so.
2. Decide which calls stay. Address lookup: finding parks or cafes near a point stays in the app. Email: group mail in
   one "To" line, cold email, and an alarm that the shared database is down stay.
3. Add the client. Keep the app's own sender as the backup, used only when the service says nothing went out: 401, 429,
   503 or `failed`, and 400 for service email. No answer or a 500 means it may have gone out: never send it twice, and
   do not record it as plainly "not sent", or tell the person so: ask them to check their inbox first. (Mail worse to miss than to get twice: the 8-second rule in section 4.)
4. Keep what people see: same words, sender name, from address and reply address. A key signs as one brand from one
   verified address (`emails.unitedundergod.org`, unless the app has its own). One service email may name another reply
   address (`reply_to`). To see what people get today, send one through the live app to our own inbox before you change
   anything: settings on Vercel can override the code. If the app has no email key in production, it sends nothing
   today: move the code, add no key, and ask the owner. A key can start timers that email real members.
   Before turning on a repeating email: one `external_ref` per person per week, a cron (timers inside a Vercel app only
   run while someone uses it), and `mail_stopped` first.
5. Update what follows from it: the app's "is email set up" checks, `.env.example` and README. Nothing else.
6. The key: `mail_issue_key` (README), saved on the app's Vercel project as the sensitive variable `SHARED_EMAIL_KEY`,
   for production. Never in code, a pull request or chat.

## Check

From the AppEngine folder:

    node scripts/check-shared-move.mjs <app checkout> <email|places>

`fail` stops the job: do not open the pull request. A direct call that stays on purpose needs
`--own "<file>=<why>"`; copy that line into the pull request. Then the app's own typecheck, tests and build,
after `npm ci`: old packages in a checkout look like errors in files you did not touch. If tests fail, run them on
untouched `main` too, and run each part of an `a && b` test command on its own: a failing first part hides the second.

After the deploy, send one real message to our own inbox and see `status = 'sent'` for the app in `mail_sends`. The check
reads code; only this shows the key works.

## Leave behind

The pull request (what it builds on, what stayed), the app's line in the service's status table, and a row here.

| Date | App | Service | Fresh session, this page only | What the page got wrong |
|---|---|---|---|---|
| 2026-12-24 | Solution Desk | email | Yes: under 2 minutes, check went from fail to pass, typecheck and build passed | Nine things, corrected above: the 400 case, `reply_to`, the from address, the 8-second rule, setup checks, where to run the check, what stays, the brain lookup, and unsure mail recorded as not sent |
| 2026-12-24 | Neighborly | email | No: the session that wrote the page | Two things, added above: send one through the live app first, and `npm ci` before the build |
| 2026-12-24 | Rally | email | No: the session that wrote the page | The check missed imports ending in `.ts` (fixed), and old failing tests hid the app's own (added above) |
| 2026-12-24 | Dreamstand | email | No: the session that wrote the page | What the screen says when nobody can confirm the email (added above). The pattern app's client treats 400 as unsure; the page is right |
| 2026-12-25 | Sandlot | email | No: the session that wrote the page | Nothing |
| 2026-12-25 | Aligned Souls | email | No: the session that wrote the page | Nothing. For Python, copy its `backend/shared_mail.py` |
| 2026-12-25 | Kindred Connection | email, code only | No: the session that wrote the page | An app whose email is off: adding the key would have turned it on (added above) |
