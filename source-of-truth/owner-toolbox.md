# The owner's toolbox

**Page:** https://dashboard.unitedundergod.org/tools · **List:** `source-of-truth/owner-toolbox.json`

## Why it exists (owner, 2026-12-03)

Lincoln needed to grade a business owner's website during a conversation. The tool existed, was
live, and worked (Groundwork). He could not find it, because nothing on his dashboard pointed to
it and it was not even in the app registry. A tool he cannot find in ten seconds is a tool we do
not have.

The dashboard now has three places, each with one job:

| Place | Holds | Question it answers |
|---|---|---|
| **Businesses** (`/`) | every app, its live link, its admin door, its numbers | "How is each business doing, and where is it?" |
| **To do** (`/tasks`) | what only Lincoln can do | "What is waiting on me?" |
| **Tools** (`/tools`) | what Lincoln opens and uses himself | "I'm talking to someone. What do I open?" |

## The rule for every agent

**When you build or ship something Lincoln can open and use himself, add it to
`owner-toolbox.json` in the same piece of work.** That covers a grader or scan, a report page for a
client or town, a prospect list or finder, a preview or demo he can show someone, an outreach
console, or a calculator. Owner-only admin pages count when he would use them on purpose.

Whole apps go in `ecosystem-portfolio-registry.json`, not here. A tool lives inside an app, so set
`app` to that app's slug. If the app itself is missing from the registry, add it there too.

## A row

```json
{
  "id": "groundwork-business-scan",
  "name": "Groundwork website scan",
  "job": "grade-a-website",
  "does": "Grades a small business website in about 20 seconds and lists the three fixes that matter most.",
  "useIt": "Type their address with them watching. Read the grade and the top three fixes out loud, then send them the report link.",
  "url": "https://groundwork.unitedundergod.org",
  "audience": "public",
  "state": "live",
  "app": "groundwork",
  "pinned": true,
  "sameJobAs": "",
  "verifiedOn": "2026-12-03"
}
```

- `job` must be one of the `jobs` ids in the file. Add a job only when no existing one fits.
- `does` is one plain sentence about what it does for the person. `useIt` is how Lincoln uses it with
  someone in front of him.
- `audience`: `public` means he can send the link to anyone. `owner` means only he can open it.
- `state`: `live`, `partial` (works, but missing a page or a piece), or `parked`.
- `pinned`: shows as a one-tap button on the desk home. Keep it to the few he uses most (8 or fewer).
- `sameJobAs`: when two tools do the same job for different people (the church checkup and the
  business scan), point one at the other so the page says so instead of looking like a duplicate.
- `verifiedOn`: the day you opened the link and it worked. Don't add a link you have not opened.

`npm test` checks the file (`src/lib/engine/owner-toolbox-core.test.ts`). Rows with problems are
skipped and listed at the bottom of `/tools`, never dropped silently.
