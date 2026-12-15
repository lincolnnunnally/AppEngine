# Ad attribution (campaign tags, ad click references, conversion reporting)

Owner request, 2026-12-15: prepare ChurchConnect for ChatGPT advertising and make it reusable for Operate,
Commons, Remembered and the other apps. First live in ChurchConnect (its `docs/ads/CHATGPT_ADS.md` has the
policy reading and the production test results). No advertising is running.

## The block

| Piece | File | What it does |
|---|---|---|
| Browser, app bundle | `shared-client/lpl-telemetry/telemetry.ts` | Keeps `utm_*` for 90 days and an ad click reference (`oppref`) for 30, on the device (`lpl_attr`). `getAttribution()` returns them for the sign-up request. `adConsent()` / `setAdConsent()` hold the visitor's answer. |
| Browser, plain HTML pages | `shared-client/lpl-telemetry/landing.js` | The same for pages that never load the bundle, plus the page view, the one-time notice for ad arrivals, and the OpenAI pixel after a yes. |
| Server, Node | `shared-client/ad-attribution/ad-conversions.mjs` | `cleanAttribution`, `campaignOf`, `reportConversion` (OpenAI Conversions API). |
| Server, Python | ChurchConnect `backend/utils/ad_attribution.py` | The same rules; the reference implementation. |
| Check | `npm run smoke:ad-attribution` | Proves the helper sends nothing by default and refuses person or customer fields. |

## Adding it to an app

1. Copy `telemetry.ts` in (`npm run growth:retrofit`) and call `startTelemetry('<slug>')`. Copy `landing.js`
   to `public/lpl-landing.js` and add it to each plain HTML landing page:
   `<script src="/lpl-landing.js" data-app="<slug>" data-ads-config="/api/ads/config" defer></script>`
   (in the app shell, add `data-pageview="off"`).
2. In the sign-up form, send `attribution: getAttribution()`. On the server, store
   `cleanAttribution(body.attribution, country)` on the new account.
3. At each step (registration, organization created, checkout started, paid subscription), write one row
   for the app's own campaign report and call `reportConversion(step, …)`. Use the amount the payment
   provider reported.
4. Serve `GET /api/ads/config`: `{enabled:false}` unless switched on, otherwise
   `{enabled, pixel_id, pages: {"/": "landing", …}, notice, privacy_url}`. `pages` lists marketing pages
   only.
5. Add the "Advertising Measurement" paragraph to the app's privacy policy (ChurchConnect's is the model).
6. Environment, set by the owner when an ad account exists: `OPENAI_ADS_ENABLED`, `OPENAI_ADS_PIXEL_ID`,
   `OPENAI_ADS_CONVERSIONS_API_KEY`, optional `OPENAI_ADS_CONSENT_MODE` (`opt_in` default, `notice_us`).

## Rules that do not bend

- **Nothing about a person or a customer goes to an ad platform.** An event has a fixed field list (event
  name, random id, time, the click reference the platform issued, the bare site address, and for a payment
  the plan and price). No `user` block: no email (hashed or not), phone, name, address, IP or browser string.
  `assertSafe` / `assert_safe` refuses any other field. Do not add a pass-through.
- **The pixel runs on marketing pages only**, never on a signed-in screen, a member or customer page, a
  directory, or anything showing what a person wrote, gave or asked for.
- **Ask first.** A visitor who arrived from an ad sees one notice. Nothing is sent before OK (default), and
  never after No thanks, Global Privacy Control or Do Not Track. Test accounts are never reported.
- **The click reference's value stays out of analytics.** `lpl_events` records only that a click reference
  was present (`utm.click_id = "oppref"`).
- **OpenAI's terms** (read 2026-12-15): Ad Tools Terms forbid "Prohibited Data" (children's services,
  health, religious or philosophical beliefs, financial distress, and other sensitive categories) and event
  names or parameters that reveal or imply it. Event names here are OpenAI's standard ones or neutral.
  An app whose audience is itself a sensitive category (Remembered: grief; a recovery app: health) needs the
  owner's decision before it is switched on at all.
- **Mission and money are Lincoln's**: launching ads, budgets, and which apps advertise are his decisions.

## What is not built

- Operate, Commons and Remembered are not wired. Commons carries a copy of `telemetry.ts`; Operate and
  Remembered had no telemetry client on 2026-12-15. Their sign-up and payment code was not read for this
  work. Wire them with the steps above when an ad is planned for one of them.
- Other platforms (Google `gclid`, Meta `fbclid`): add the key to `CLICK_ID_KEYS` in both browser files and
  a sender beside `sendOpenai`; the consent and field rules stay the same.
