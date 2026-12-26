# Shared email: one service, one do-not-contact list (2026-12-23)

**Owner direction (owner, 2026-12-23):** "Start shared email", choosing this: one shared email service with a single
do-not-contact list, so a person who tells one app to stop isn't contacted by another, built alongside what each app
has now, with the apps moved over one at a time, as with the Social Publisher.

## 1. What it is

`shared-edge-functions/shared-email/`, a function on the shared Supabase project beside `social-publisher` and
`ecosystem-auth-reset`. No app owns it. Calls and keys: its `README.md`.

## 2. The one list

`public.outreach_suppressions`, which ChurchConnect and the CRM already read and write. **Never make a second one.**
Everything here writes through `outreach_suppress()`, the function the other writers use. An app's own subscriber
table still says who asked for its emails; the shared list says who must not get them.

## 3. Rules (do not loosen)

- **A stop covers news and offers from every app.** Service email (receipts, sign-in links, answers, a visitor's
  introduction) still goes: they asked us to stop soliciting, not to stop answering (owner, 2026-12-05).
- **No cold email.** Marketing needs the date the person said yes (`opted_in_at`).
- **A later yes counts for that app only.** If someone stops, then signs up again with one app, that app may write to
  them; the others may not. A later yes never lifts a spam complaint, a bounce, a domain stop or an owner-desk stop.
- **If the list can't be read, nothing goes out.**
- Every marketing email carries an unsubscribe link, one-click unsubscribe and a mailing address. Opening the link
  stops nothing (mail scanners open links); the button does.
- PDFs and pictures can go with an email (receipts, flyers). One that breaks the rules is refused, so a receipt never
  goes without its PDF.
- Replies go to the key's own address. A service email may name one other person (`reply_to`), for a message the reader
  should answer directly, like a website visitor's note to a shop.
- One person per email. A list in one "To" line shows everyone who else is on it.
- `external_ref` makes a retry send once. An email that may have gone out is never sent again.
- Each key has its own from address and a daily limit. The key is stored only as a hash.
- Bounced addresses stay with Resend, which already refuses them for every app on the account. A bounce is not a
  person asking us to stop, so this service does not add it to the list.

## 4. Status

| Step | State |
|---|---|
| 1. List functions, send service, stop page, hourly spam-complaint check | Built 2026-12-23 |
| 2. Engrave Market's note list and FurFriend's newsletter use the one list, keeping their own senders | 2026-12-23, see each repo |
| 3. Move app senders to `/v1/send`, small ones first, one at a time | Started. All of FurFriend's email moved 2026-12-23 (owner: "Move FurFriend first", "Move partner emails", "Move order emails", "Move resets and links", "Move tag alerts"). Its own sender is the backup: it sends only when the service answers 401, 429 or 503, which it returns before anything goes out. (400, a refused message, is the same for service email; found 2026-12-24.) Copy that rule for the next app, so nobody gets two copies. The exception is an email where a missed one is worse than a second copy, like FurFriend's tag alerts: there the app's own sender steps in on any failure, after 8 seconds. Engrave Market moved 2026-12-23 too (owner: "Move Engrave Market"), at its one `send_email` function (`backend/app/emailer.py`). Its Partnerly and Presence emails stay on their own sender, because one key signs as one brand, and so do its batched list notes, which already check the one list. Plenty moved 2026-12-23 (owner: "Move Plenty next"): its flyers and place news go as `marketing` with no fallback, because its own sender has no unsubscribe link, and whoever sends a flyer confirms the people asked for it. Operate moved 2026-12-23 (owner: "Do Operate next"), at its one `sendEmail` (`src/lib/operate/email.ts`), with one key for "Operate" and one for "Vidalia Pro". A lead alert whose reply goes to the customer stays on its own sender, because a key has one reply address. EasyPeazy moved 2026-12-23 (owner: "Do EasyPeazy next"), at its one `send_email` (`backend/server.py`, `backend/shared_mail.py`), with one key for Easy Peazy, which keeps its own easypeazy.site address, and one for ChurchConnect, which churches see. Its WordPress build job, on hold, still sends its one email itself. Commons and Jeep Meetup moved 2026-12-23 (owner: "Ok" to doing both next), each at its one `sendEmail` (`shared-mail.ts` beside it). An email to one person whose reply comes to the owner uses the service. Group mail, and mail whose reply goes to a town, stays on their own batch sender; news in it checks the one list with the date each person said yes. Town alerts, and reminders or cancellations of a meetup someone said yes to, always go. An unsubscribe in either app goes on the list, by a button, never by opening the link. Local Beef Club and Best Life moved 2026-12-23 (owner: "Do Local Beef Club and Best Life next"), each at its one `sendEmail` (`src/lib/mail.ts`, `src/lib/notify.ts`). Neither sends news. Alerts whose reply goes to the buyer or farmer stay on Local Beef Club's own sender. Spark of Hope and AI Website Design moved 2026-12-23 (owner: "Do both next"). Spark of Hope's code is `life-produces-life` `apps/spark-of-hope`; its unsubscribe is per coin, so it stops that coin's emails and does not go on the list. AI Website Design's visitor messages name the visitor as `reply_to`, which the service has taken since that day. United Under God, Kid Safe and Total Toner moved 2026-12-23 (owner: "Move the last three"), each at its one sender: `src/lib/desk-mail.ts` (one key for United Under God, one for Sanctuary AVL), `src/lib/email.ts`, and `TotalTonerManagement` `src/server/mailer.ts`. Kid Safe's tag alerts, and United Under God's desk notices and gift receipts, use the 8-second rule above. United Under God's "NOT SAVED" alarm stays on its own sender for good: it reports that the database is down, and the shared service needs that database. Total Toner gives each saved email one `external_ref`, so its retries are not second copies. Solution Desk moved 2026-12-24 at its one `sendEmail` (`src/lib/notify.ts`), the first by the job page `jobs/move-to-shared-service.md`. Neighborly moved 2026-12-24 (owner: "Move Neighborly's email to the shared service next"): its password reset, the only email it sends (`src/lib/mail.ts`), still from "United Under God". Rally moved 2026-12-24 (owner: "Move Rally's email to the shared service next"): password resets and lesson notices (`src/lib/mail.ts`), same sender. Dreamstand moved 2026-12-24: the grown-up password reset (`src/lib/email.ts`), still from "Dreamstand". The last three moved 2026-12-25 (owner: "Move all three"). Sandlot: password resets and venue invites (`src/lib/email.ts`). Aligned Souls: the welcome and the "something is waiting" notices (`backend/email_resend.py`). Kindred Connection: turned on 2026-12-26 (owner: "Turn on Kindred email"), after it had emailed nobody. A daily cron sends the weekly check-in and Soul Letter; each carries one `external_ref` per person per week, so two copies of the app can't both send. Both check the do-not-contact list first. Leave `RESEND_API_KEY` unset there: only the service stops a repeat |
| 4. Operate's prospect list joins the one list | 2026-12-23. Chamber invites are cold email, so they stay on Operate's own sender, but it checks the list before a send and sends nothing if it can't. An unsubscribe there, or a row marked do-not-contact by hand, goes on the list (`src/lib/operate/stop-list.ts`). Its database role may call only `mail_stopped` and `mail_stop` |
| 5. Keys and sends on the owner dashboard, as `/social` does for posting | Not started |

ChurchConnect's own sending, its pauses and its letters are unchanged. It already uses the same list.
