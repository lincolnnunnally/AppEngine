# Job: move one app onto a shared service

One app, one service, one pull request. Pilot of the one-page job guide (owner, 2026-12-24); results at the bottom.

## Read only these

1. The app: its `CLAUDE.md`, the file that calls the outside provider, and every place that uses that file.
2. AppEngine `source-of-truth/shared-capabilities.json`, the service's row, then the page named under `interface`.
   For email that is `shared-email.md` sections 2 and 3, and `shared-edge-functions/shared-email/README.md`.
3. One app that already moved, for the pattern. Email: `local-beef-club` `src/lib/shared-mail.ts` and `src/lib/mail.ts`.

Not the ledger, the catalog, other apps or past pull requests.

## Do

1. Run the check below first. It must fail. If it passes, the app already moved: stop and say so.
2. Read what the service's page says is **not** part of it. A call it leaves with the app stays (finding parks near a
   point is not address lookup). Do not move it.
3. Add the client. Keep the app's own sender as the backup, used only when the service says nothing went out (401, 429,
   503, or `failed`). No answer means it may have gone out: never send it twice.
4. Keep what people see: same words, sender name and reply address. A key signs as one brand with one reply address, so
   mail that needs another stays on the app's own sender.
5. Change nothing else in the app.
6. The key: `mail_issue_key` (README), saved on the app's Vercel project as the sensitive variable `SHARED_EMAIL_KEY`,
   for production. Never in code, a pull request or chat.

## Check

    npm run shared-move:check -- <app checkout> <email|places>

`fail` stops the job: do not open the pull request. A direct call that stays on purpose needs
`--own "<file>=<why>"`; copy that line into the pull request. Then the app's own typecheck, tests and build.

After the deploy, send one real message to our own inbox and see `status = 'sent'` for the app in `mail_sends`. The check
reads code; only this shows the key works.

## Leave behind

The pull request (what it builds on, what stayed), the app's line in the service's status table, and a row here.

| Date | App | Service | Fresh session, this page only | What the page got wrong |
|---|---|---|---|---|
