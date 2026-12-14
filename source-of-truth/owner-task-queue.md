# Owner Task Queue — asks of Lincoln go on the dashboard, not only in chat

**Owner request, 2026-11-01:** agents kept burying the things only Lincoln can
do inside long chat replies. He scrolled back to find them, and some were
missed. From now on, **every ask of Lincoln goes on his to-do list** at
`https://dashboard.unitedundergod.org/tasks`. The chat reply still mentions it,
in one line, with the task id.

## What belongs on the list

Only what the authority model (2026-07-09) reserves for Lincoln:

| kind | examples |
|---|---|
| `money` | approve a paid plan, buy a domain, pay an invoice |
| `credential` | create an API key at a provider, make an OAuth app, log in to a registrar |
| `decision` | mission / doctrine / product direction: what an app IS |
| `account` | an account only he can open (Stripe, Google, Apple, bank) |
| `other` | any hand step an agent truly cannot do itself |

Technical work (code, deploys, env vars from the vault, DNS with a token, DB
changes) is **not** an ask. Do it yourself.

A key that already has a slot in `src/lib/engine/ecosystem-credential-registry.ts`
with an `attention` block shows up on `/tasks` automatically under "Keys only you
can create". Don't add a duplicate task for it.

## How to add one (pick whichever works from where you are)

1. **The file (always works, any repo, any session).** Add an entry to
   `source-of-truth/owner-tasks.json` in the AppEngine repo and merge it to
   `main`. The dashboard picks it up on the next deploy.

   ```bash
   node scripts/owner-task.mjs add --app churchconnect \
     --title "Create a Stripe restricted key for ChurchConnect giving" \
     --why "Online giving stays off until it exists." \
     --step "Stripe → Developers → API keys → Create restricted key" \
     --step "Paste it on the dashboard Keys page under ChurchConnect" \
     --kind credential --priority blocker \
     --link https://dashboard.stripe.com/apikeys \
     --by "Claude (ChurchConnect session)" --source "ChurchConnect PR #123"
   npm run tasks:check
   ```

   From another repo without AppEngine checked out, edit the same file with the
   GitHub tools (one entry, same shape as the ones already in it).

2. **The API (instant).** If you hold `APP_ENGINE_TASKS_TOKEN`:

   ```bash
   APP_ENGINE_TASKS_TOKEN=... node scripts/owner-task.mjs post --app operate --title "..." ...
   # or: POST https://dashboard.unitedundergod.org/api/engine/owner-tasks
   #     Authorization: Bearer $APP_ENGINE_TASKS_TOKEN
   #     { "app": "...", "title": "...", "why": "...", "steps": [...], "kind": "...", "priority": "...", "link": "..." }
   ```

   A brand-new `blocker` posted this way also emails `APP_ENGINE_OWNER_EMAIL`.

## What blocker means: his work adds to ours, it never holds it up (owner, 2026-12-14)

Lincoln, 2026-12-14: "The work you asked me to do should not stop or block the other work. My work of
calling needs to be supplemental to your work. I can provide some extra benefit but the apps need to do
most of the work."

How agents apply it:

1. **No app waits on a hand step.** A call, a visit, a post, a photo or a test piece from him is extra. Keep
   building and running the app without it, and never report an app as "blocked on Lincoln" for one.
2. **Ask the app first.** Before adding a hand step, check whether the app can do the job itself: a form the
   customer fills in, a message the app sends, a page that answers the question. Build that if it can.
3. **`blocker` is rare.** Use it only when a real person is waiting on him or is being told something untrue
   right now, or a live product cannot take money or run without a key or account only he can create.
   Every other ask is `recommended` or `optional`. The CLI refuses `--priority blocker` with `--kind other`.
4. **`why` says what his step adds**, not what stops without it. If something truly stops, say what the
   agent already did to go around it.

On 2026-12-14 thirteen open blockers that were calls, posts, test pieces and slow decisions were moved to
`recommended`. Three stayed: the neighbor waiting on Plenty, the Plenty food promise, and the Commons Stripe key.

## Accuracy gate: check it against the real thing first (owner request, 2026-11-06)

Lincoln, 2026-11-06: several asks on his list were wrong, and one "would've actually been very problematic,
but I just happen to catch." He acts on these. An ask that is wrong is worse than no ask.

Before an ask goes on the list, the agent confirms each of these **live, today**, not from memory, an old
doc or another agent's handoff:

1. **It is still needed.** The key, setting, record or page really is missing or wrong right now (read the
   Vercel env names, the database row, the live page, the provider's API). A doc saying "open" is not proof.
2. **No agent can do it.** You tried the vault, the token, the API, the MCP connector. Only money, a
   credential only he can create, an account only he can open, or a decision belongs here.
3. **Every step is possible exactly as written.** Click through it in your head against the real UI.
   Known traps:
   - Vercel **Sensitive** env vars can't be revealed or copied, not even by Lincoln. Ask him to *create a
     new* key at the provider instead (the WP Easy Peazy ask, #488).
   - Never tell him to copy secrets between places agents can reach. Agents push from the vault.
   - DNS: check what the records point at before asking him to touch them (toner-management.com, #486).
4. **No step can break something live.** Revoking a key, deleting, DNS and payment changes come in the safe
   order: new thing first, verify, *then* remove the old. Say so in the steps.
5. **The link opens the exact page step 1 needs**, not a home page. Open it to confirm.

Record what you checked with `--verified-how "<what you looked at>"` (the CLI refuses an ask without it).
The card shows Lincoln "✓ Double-checked <date>: <how>". Asks with no check, or older than 14 days, show
him a warning. Re-check open asks you touch with `node scripts/owner-task.mjs verify <id> --how "..."`.

**When he marks one "This is wrong"** it leaves his list at once, with his reason in the note
(`GET /api/engine/owner-tasks?all=1`, status `wrong`). Fix the ask (or close it), re-check it, run
`verify`, and merge. It returns to his list only after that re-check lands.

## Writing a good ask

- **title**: the action, in plain words. "Create the X key", not "X key status".
- **why**: what stays blocked until it's done. One sentence.
- **steps**: the exact clicks. He should not have to look anything up.
- **link**: where to do it: the provider page, or a dashboard path like
  `/integrations`. Prefer a page where doing it here sends it to the right place.
- **app**: a slug from `src/lib/engine/app-ops-catalog.ts`, or `ecosystem`.
- **id**: optional. Without one it's derived from app + title. Re-posting the
  same id updates the wording; it never creates a duplicate.

## Before you ask: check he hasn't already answered

Lincoln has had to repeat decisions because answers given in chat were never
written down, so the next agent asked again. Before adding a `decision` or
`money` ask:

1. Search the source of truth: LPL `_SOURCE_OF_TRUTH/` (especially `03_APP_ENGINE`
   §7 and §9a, `01_ECOSYSTEM_MAP`, `CURRENT_FOCUS`), AppEngine
   `source-of-truth/ecosystem-owner-rulings.md`, and the app's own docs.
2. Check closed tasks and their notes: `GET /api/engine/owner-tasks?all=1`.
3. Ask only the part that is genuinely open. Name what is already decided in
   `why` so he can see you looked, e.g. "Build price is set ($25 core…); only
   the hosting fee is open."

**When he answers anything, in chat or in a note, write it down the same day**,
with the date and his words, in the source-of-truth file that owns that topic.
Then close the task. An answer that lives only in a chat is lost.

## Closing the loop

- Lincoln clicks **Done**, **Started, waiting on someone**, or **Not doing this**,
  and can leave a note. His answer to a `decision` lives in that note. Read it
  (`GET /api/engine/owner-tasks?all=1` as the owner, or ask him) before you
  re-ask anything.
- His clicks live in the `owner_tasks` table. Re-syncing the file **never
  reopens** a task he closed.
- When you verify he finished something (the key now exists, the plan is paid),
  close it: `node scripts/owner-task.mjs done <id>` in the file, or
  `PATCH /api/engine/owner-tasks {"id":"...","status":"done"}` with the token.
  A token can only mark tasks done; it can't edit or reopen them.
- When an ask is no longer needed, delete it from the file **and** say so in
  your PR. If he already saw it, close it with `done` instead, so it doesn't
  silently vanish.

## Where it shows

- `/tasks`: the full list. Filter by app, see what was cleared in the last 30 days, add his own.
- Desk home (`/`): "Your to-do" panel at the very top, top five, blockers first.
- App dossier (`/apps/<slug>`): "Only you can do these" for that app, plus a To do button.
- The business table's attention count includes open tasks.

## Cloudflare DNS from a Claude cloud session (2026-11-10)

Lincoln saved a Cloudflare API token on his Default cloud environment, for the host `api.cloudflare.com`. Every
cloud session on that environment can call the Cloudflare API directly; the network proxy adds the token, so send
`Authorization: Bearer proxy-injected` and never ask him for a token or a DNS record again. Checked on
2026-11-10: the token lists 19 zones, including we-succeed.org, vidalia.pro, backoffice.works, unitedundergod.org
and churchconnect.cloud, and it created a CNAME on we-succeed.org. Look at where a record points before changing
it, and add the new record before removing an old one.

## Links Lincoln can open (2026-11-10)

Lincoln: "It gives me instructions but no way to read or find what it tells me to read. I pressed the open GitHub
button and it took me to a 404." He reads the list on his phone and is not signed in to GitHub there.

- The link must open with no GitHub sign-in: a live page, a preview deployment, or the outside service's own page.
  Never a pull request, a file, a folder or a repository. `owner-task.mjs add` refuses those.
- If he has to read something, make it a page he can open (deploy a preview, or publish the document), or write
  what he needs into the steps. "Read X in the linked pull request" is not a step he can do.
- Put the address in the step text as well as on the button, so it is still there if the button fails.
- A decision should be answerable in one line. Say what you recommend, and that "you decide" is an answer.

## Reading material opens on the card (2026-11-10)

Lincoln: "I'm not sure how to complete tasks you give me in my dashboard." If an ask needs him to read something,
send the words with the task. The card then shows **Read it here**, which opens on the to-do page itself, behind
the dashboard's owner sign-in.

```bash
# with a new ask
node scripts/owner-task.mjs add ... --doc-file ./findings.md --doc-title "Tithe.ly and Stripe findings" \
  --doc-from "ChurchConnect docs/giving/TITHELY_AND_STRIPE.md"
# on an ask already in the file
node scripts/owner-task.mjs doc <id> --file ./findings.md --title "..." --from "<repo and path>"
```

- The text is **copied into the task** when you run the command. The dashboard server holds no GitHub credential
  (checked 2026-11-10: Vercel project app-engine has none), so it cannot fetch a file from a repository. If the
  source changes, run `doc` again.
- Plain text or simple markdown: headings, lists, tables, bold, `code`, links. 30,000 characters at most. Copy only
  the part he needs, and put it in plain words; he is not technical.
- Private repository content stays private: it is shown only on `/tasks` and the app page, which need his sign-in.
  Never publish it as a public page to make it linkable.
- End the document with what you recommend. In the steps say that "you decide" is an answer, and what it means.
- Each card also prints the button's address in words under it, and says when a page needs a GitHub sign-in.
- `npm test` fails if an open ask's button or steps point at a GitHub pull request, file, folder or repository.
