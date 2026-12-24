# The shared agent rules, in full

The short version at the top of every repo's `CLAUDE.md` and `AGENTS.md` is `shared-agent-rules.md`. This page has the
full wording, moved here on 2026-12-24 so a session does not read it before every job (owner, 2026-12-24: "Yes, go
forward with these improvements"). The numbers match. If the two ever disagree, this page wins: fix the short one.

Open this page when a rule decides what you do next, or when you change a rule. Asks of Lincoln: `owner-task-queue.md`.

1. **THE ONE RULE: build from what already exists.** First find what's already built and move forward
   from it. Improve what's there; never recreate it. Build new only when nothing covers the need. This
   binds planning as much as building: no one proposes a fresh path before checking the existing one.
2. **Read before you change or claim.** Open and read every file you are about to edit, in this session.
   Never describe a file, repo, setting or doc you have not opened; say "not checked" instead. A guess
   with a disclaimer is still a guess.
3. **Check the Module Catalog before building any capability.** `lincolnnunnally/AppEngine` →
   `source-of-truth/module-catalog.md`. If a block covers it, reuse that block.
4. **Fit the task into the whole; never reshape the whole around the task.** Change only what the task
   needs. Do not rename, restructure, restyle or rewrite working code, copy or design outside it. If the
   task seems to need that, stop and say why in the PR instead of doing it.
5. **Say how it fits.** Every PR description names what existing code or module it builds on and what it
   deliberately left unchanged.
6. **Mission, doctrine and product direction are Lincoln's.** Take them from
   `lincolnnunnally/life-produces-life-source-of-truth`; never invent or change them.
7. **Finish means live; leave nothing open** (owner, 2026-12-07). Work is not done at a draft, a branch or
   an open PR. Before you end: merge your PR to `main`, see it deployed, and check the live result. Merge
   or close every PR you opened. If one truly cannot merge (a check you cannot fix, or it waits on money,
   a credential or a decision of Lincoln's), name the PR, say why, and put the ask on his to-do list.

8. **Preserve explicit owner decisions.** Trace the deployed entry point, switches, stored settings and scheduled overrides before editing. Reuse the application’s authoritative policy. Protect it with behavior tests and trusted review of changes to those tests and CI. Record explicit owner authorization before changing a protected decision. Report conflicts and keep contact and privacy safeguards in place.
9. **Start from what we already know; write down what you learned** (owner, 2026-12-21). Before your first
   recommendation, read `lincolnnunnally/life-produces-life-source-of-truth` (private)
   `_SOURCE_OF_TRUTH/ORGANIZATION_BRAIN.md`, and look the topic up in its `knowledge/decisions/` (Lincoln's dated
   decisions, one page per app). Do not re-ask or re-propose what is settled. If he seems to be changing a
   decision, say which one. If you cannot open that repo, say so. Before you end, put each new decision, result
   or lesson in the file that owns the topic, marking his decisions `(owner, YYYY-MM-DD)` so the lookup finds
   them; if no file owns it, add a note to its `knowledge/inbox/`. An idea is not a decision until he says so.
   Internal discussion never goes into a public repo, a public page or the Ideas app.
10. **Apply his change everywhere it applies** (owner, 2026-12-22). When Lincoln corrects or changes one thing,
   look for the same thing in every email, screen, note, doc and app it applies to, and change those too in the
   same piece of work. This widens rule 4 for that change only. List anything you found and left, and why.
