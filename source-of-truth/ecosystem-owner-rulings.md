# Ecosystem Owner Rulings

> Durable record of decisions Lincoln has made so agents stop re-asking them.
> When one of these is questioned, point here and move on. Newest ruling wins;
> supersede in place with a date.

## 2026-07-04 — Database placement: one shared Supabase for the whole ecosystem

**Every ecosystem app uses the shared Life Produces Life Supabase** (project ref
`uqhqulrqcygsmmzdzemx`). Rationale (Lincoln): the apps' components are deeply
intertwined and people use multiple apps under one identity, so a single shared
identity/database is what makes the ecosystem work — this was Claude's
recommendation and is the owner's ruling.

**The only exception** is a **customer's own app built through AppEngine**: those
get an isolated, auto-provisioned **free Neon** database. We don't need or see that
customer's data and it isn't wired into our ecosystem — but we still benefit from
the modules/improvements their build produces by adding them to the shared catalog.

Decision rule: *mission/ecosystem app → shared Supabase; end-customer generated app
→ its own Neon.* (Consistent with `CURRENT_SCOPE.md`'s locked line; now explicit.)

## 2026-07-04 — Toner is a product family, not one canonical app

There will be **multiple Toner apps** sharing one core, presented to different
audiences and business models:

- **Our-suppliers model:** the customer pays for printer monitoring, then pays for
  toner that we auto-order from **our** suppliers.
- **Their-suppliers model:** we monitor the printers and order toner from the
  customer's **own** suppliers, charging a small automated-ordering fee.
- **Individual/small** (one or two printers) vs **enterprise** (their own IT staff,
  who want control).

The old repo intended as the **admin hub** for all the toner apps is being
**absorbed into the universal ops dashboard** (AppEngine), so that piece should be
adjusted/folded rather than launched standalone.

Implication for the portfolio: Toner canonicalization is **not** "pick one repo and
archive the rest." It is "recognize the family, share the core, and route the admin
role into the dashboard." Keep the audience variants as distinct front-ends over the
shared core + shared Supabase.

## 2026-07-04 — Bring these apps onto our own services (off Emergent)

Make functional on Lincoln-owned infra (Vercel + Render + shared Supabase), not
Emergent:

- **Public Pulse** — civic-engagement app (help citizens steer politicians; advocate
  a **consumption tax** replacing the current complicated/excessive tax system).
  Introduced ~2026-07-01; reportedly already running on Emergent. Bring it over.
- **Kindred** — off Emergent onto our infra (friendship-first; the dating variant is
  the separate **Aligned Souls** app).
- **Kids Need Dads / RebuildingDads** — make functional on our services; canonical
  base is **RebuildingDads** (it has full history), KND-google-ai is merge-source,
  dads-recovery is a backup only.

## 2026-07-04 — The shared LPL database is the permanent home for everything Lincoln builds

Extends the database-placement ruling above to be explicit: **every app Lincoln
creates** — journey apps, business apps, and shared modules — lives on the shared
Life Produces Life Supabase (`uqhqulrqcygsmmzdzemx`) as its permanent home. One
shared identity + database is what lets a person move across his apps as one user.
Unchanged exception: an **end-customer's** app generated *through* AppEngine gets its
own isolated free Neon (we don't see or wire that data). Decision rule stays:
*anything Lincoln builds → shared Supabase; a customer's generated app → its own Neon.*

## 2026-07-04 — Opportunity is its OWN app (resolves D2 / ECO-007)

The Opportunity Engine becomes a **standalone app that leverages AppEngine** as its
builder/runtime — not merely a door inside We Succeed. Its distinguishing component,
beyond intake/routing: it **connects people around an opportunity to solve a problem
together** (matching a problem-owner with people who can help). Path B (extraction via
a transfer ledger + its own domain), not the docs-only closure. It is a DIFFERENT app
from Ideas (below).

## 2026-07-04 — Ideas is a distinct app: capture → content engine

Ideas ≠ Opportunity. Opportunity connects people to solve problems; **Ideas turns
Lincoln's scattered notes into content and larger works.** Today his ideas are strewn
across ClickUp, Evernote, Apple Notes, GoodNotes, journals — and collect dust. The
Ideas app captures them in one place (including a one-press iPhone voice capture that
transcribes), catalogs them as a content library, turns each into content (social
post, blog, book chapter, sermon, app idea, app improvement, message to send…), runs a
**daily automation** that picks an idea and drafts a post, and **compiles** the library
into larger works (a book, a preaching series, a speaking tour). Its own app on shared
LPL infra. Full spec: `source-of-truth/design/ideas-app.md`.

## 2026-07-04 — We Succeed URL may move to Pulse (DIRECTION — do NOT act yet)

Lincoln is leaning toward **we-succeed.org becoming the home of the Pulse** civic app
(petition-gathering / "a Kickstarter for legislation" — e.g. the consumption-tax
campaign to connect citizens with politicians), rather than AppEngine's public URL.
AppEngine (the factory) would then take a NEW public identity/URL. **This is not final
and must not be executed** — we-succeed.org is live production. Do not repoint the
domain, rebrand the factory, or change `APP_ENGINE_PUBLIC_ACCESS` targeting until
Lincoln confirms. Recorded so the direction isn't lost and nobody hard-codes "We
Succeed = AppEngine" as permanent.

## 2026-11-05 — Remembered wood coasters are $5 each

Lincoln, 2026-11-05: Remembered wood coasters are **$5 each**, and that includes
printing/engraving on the front and the back. This replaces the proposed
$14 / $12 / $10 tiers. Owner task `remembered-coaster-pricing-confirm` is done.
The price hold on those tiers is lifted. This ruling does not by itself create
Stripe products.

## 2026-12-14 — Lincoln's hand work is supplemental; the apps do most of the work

Lincoln, 2026-12-14: "The work you asked me to do should not stop or block the other work. My work of
calling needs to be supplemental to your work. I can provide some extra benefit but the apps need to do
most of the work."

No app or agent waits on a call, visit, post or test piece from him. Agents build the path that works
without it and say what his step would add. How this changes his to-do list is in
`source-of-truth/owner-task-queue.md`, "What blocker means".

## 2026-12-15 — One town, several deciders; nothing sold twice in one town

Lincoln, 2026-12-15: "The same government may be in charge of multiple different things. There are
different people who make the decisions on those things so someone deciding on a website or improved
marketing and event scheduling for a government is going to be different than the person who runs the
tourism center who is making the decision on the laser designs. The two may be linked, but they're also
separate. So make it easy for me to navigate and get to the things I need to so that the person I'm
talking to only receives the information they are concerned with."

"We are not trying to oversaturate cities with multiple places, trying to resell our same products or
the same designs, but we would like to have designs grayed out once someone has chosen that."

"We have already sold products to the Vidalia tourist center and one store in Vidalia is offering our
products and one pet facility is offering our tags so for the time being downtown Vidalia is capped for
laser engraved products, but we could always offer kids safe products to the school or churches, and we
still have several different visitor gifts that we can offer churches although first Baptist Church
Vidalia has given us a tentative order for the square Acacia wood coasters."

What this means for agents:

- Work in a town is prepared together, and shown apart. The town pages (`/towns` on the dashboard) split
  each town by who decides: city or county office, visitor center, churches, schools, businesses. A link
  made for one of them is never put in front of another.
- Once a place in a town has chosen a design or a product, it is greyed out for everyone else in that
  town. Do not offer it to a second place there.
- Downtown Vidalia is capped for laser engraved products for now (tourist center, one store, one pet
  facility). Do not send laser offers to more Vidalia shops or the visitor center until he lifts it on the
  town page. Kid Safe for schools and churches, and church visitor gifts, are still open there.
- He did not name the store or the pet facility. Do not guess; the names are typed in on the town page.

## 2026-12-18 — The agent team's 30-day focus is ChurchConnect; clear the to-do list

Lincoln, 2026-12-18, after a review of how the agents work together: "yes start the cleanup, focus the team on
ChurchConnect".

What this means for agents:

- From 2026-12-18 to 2027-01-17, new growth work goes to ChurchConnect first. Its charter, goal numbers and roles
  are in ChurchConnect `docs/GOAL_TEAM.md`. Other apps keep running and get fixes, not new growth projects, unless he
  says otherwise.
- His to-do list was cleaned the same day: asks proven done or no longer needed were closed with the evidence, and
  duplicate asks were merged. Each remaining decision carries a recommended answer, so he can clear them in one
  sitting at `dashboard.unitedundergod.org/tasks?kind=decision` ("you decide" means go with the recommendation).
- Before adding an ask, check the list for one that already covers it, and update that one instead.

## 2026-12-23 — Build once, improve once, benefit everywhere

Lincoln, 2026-12-23: "Our applications should increasingly become specialized interfaces to common capabilities rather
than independently maintained software systems." "We are not trying to make more apps. We are trying to make solutions."

What this means for agents:

- Before any feature: search the catalog and the repos, reuse or improve what exists at its home, give the improvement
  to every app that uses it, test those apps, and write down the result (owner, 2026-12-23). The five steps and the list
  of homes are at the top of `module-catalog.md`.
- It is enforced by checks "not merely through another policy document" (owner, 2026-12-23): `reuse-check.yml` on pull
  requests and the weekly fleet check for old copies.
- No wholesale rewrite and no destructive migration. Each app keeps its own customer data, permissions, Stripe account
  and owner approvals (owner, 2026-12-23).
- ChurchConnect stays first, and the $10,000 a month stays one goal across everything (owner, 2026-12-23, repeating).
