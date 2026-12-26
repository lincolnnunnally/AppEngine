# AI Runtime Standard

How every app in the ecosystem calls AI for its users. It covers the deployed apps, not the agents that
build them (`cost-governance-model-routing.md` covers agent spend).

Written 2026-12-11 after a review of every repo and the production database. The review is the reason
for each rule; the evidence is at the bottom.

## Rules

1. **One wrapper per app, and every AI call goes through it.** The wrappers that exist are the homes;
   extend them, do not add another:
   - Python: ChurchConnect `backend/ai_providers.py`; Kindred and Aligned Souls `backend/core.py` (`LlmChat`).
   - TypeScript: `src/lib/anthropic.ts` (ideas-app, childfirst-solutions, dreamstand); AI Website Design
     `src/lib/ai-designer.ts`; Commons `src/lib/commons/ai.server.ts`.
   - A route that calls a provider directly (FurFriend pet bio, Best Life coach, EasyPeazy wizard) moves
     behind a wrapper the next time it is touched.
2. **The model id lives in one place per app and an env var can replace it.** Use the provider's
   current alias (`claude-sonnet-5-5`), never a dated snapshot (`claude-sonnet-4-5-20250929`), and never
   repeat the id at call sites. A retired id returns 404 on every call.
3. **Direct provider keys only.** OpenAI, Anthropic and xAI, each with the owner's own key. No proxy,
   gateway or aggregator between the app and the provider (ChurchConnect
   `docs/NO_THIRD_PARTY_LLM_MIDDLEMEN.md`, now ecosystem-wide). Adding a provider is an owner decision.
4. **Pick the provider by sensitivity before cost.**
   - *Personal*: counseling, journals, forgiveness and relationship text, custody and co-parenting,
     anything a child wrote, voice recordings. Paid Anthropic or OpenAI API only. No fallback to any
     other provider, no free tier, and the output is never stored where another person can read it.
     **Exception (owner, 2026-12-26):** the Ideas app writes the owner's voice recordings down with Cloudflare
     Workers AI first, on its free allowance, and OpenAI as the backup. Cloudflare states it does not keep the
     audio or train on it. This covers Ideas transcription only; any other use needs its own decision.
   - *Tenant*: a church's or organization's own drafts and data. Paid API of an approved provider.
   - *Public*: scripture helps, marketing copy, public page content. Any approved provider; a free tier
     is allowed only here, and only where the provider's terms allow commercial use.
5. **Any route that spends a key for someone who is not signed in has a limit.** A ceiling per address,
   and a cap on input length. Prefer a database-backed limit (AI Website Design `awd_rate_check()`,
   Snip.Show `server/auth.py`) over an in-memory one.
6. **Log every call with what really happened**: app, feature, provider, model, input and output tokens
   as the provider reported them, success or the error. Not a character-count estimate. Kindred's
   `kindred_ai_call_log` caught a month-long outage that nothing else showed; an app with no log has no
   way to notice one.
7. **Pick the model by the job.** A one-sentence or classify-and-route job uses the small model. A
   larger model needs a reason in the code comment.
8. **Fail soft.** When the model is unavailable the person gets a written fallback or a plain message,
   never a stack trace (Best Life `localCoachReply`, EasyPeazy `starter_content_plan`).

## Storing and reusing what AI wrote

ChurchConnect's Content Hub is the pattern (`docs/CONTENT_HUB_ARCHITECTURE.md`): one library row per
piece, a status (`auto_saved` to `published`), the owner's corrections applied when it is read, derived
formats made from the library row, and a queue that publishes to each channel. Reuse that shape when
another app needs a library.

- Store and reuse only *public* content, and content a tenant made for itself, inside that tenant.
- Never put *personal* output in a shared store. A Kindred letter or a co-parent message belongs to
  the person it was written for.
- A stored row records which model and prompt version produced it, so a prompt change can retire old rows.
- The search cache in ChurchConnect is keyed on exact text and shared by everyone. That is right for
  scripture lookups and wrong for anything else; do not point other features at it.

## Images, video and voice

Nothing generates images, video or voice for users today. Iconium's logo generator is a placeholder;
Laser Engraving and Remembered have a hand-run product photo script. Voice was tested on 2026-12-17
(Qwen3-TTS on CPU, batch only, with a consent rule for cloning). See `ai-workforce-and-shared-services.md`
§3.4 and §4.2 before building it. Before building any of it:

- A generated image is marketing, never "your piece" (Laser Engraving `CLAUDE.md`). What the customer
  approves is what the machine makes.
- Judge a design by its rendered page or its cut file, not by its source.
- Count cost per accepted result, with the failed attempts included.
- A new paid provider (image, video, voice) is money: it goes on the owner's to-do list first.

## Free tiers, as checked on 2026-12-11

| Provider | Free allowance | What happens to the content | When it runs out |
|---|---|---|---|
| Claude plan credit | $100 a month on Max, no rollover; must be linked to one Console organization | Paid API terms | Requests stop; nothing is billed |
| Groq | Free plan with rate limits | Not retained by default; zero retention can be turned on | Rate-limit errors |
| Cloudflare Workers AI | 10,000 neurons a day | Not kept and not used for training (data usage page, checked 2026-12-26) | Requests fail on the free plan |
| Google Gemini | Free on Flash models | **Used to improve Google's products** | Rate-limit errors |
| OpenRouter free models | 50 requests a day | Not stated | 429 |

Rule 3 rules out OpenRouter and gateways. Rule 4 rules out Gemini's free tier for anything but public content.

## Evidence (2026-12-11)

- Kindred: every logged AI call in December 2026 failed with `404 model: claude-sonnet-4-5-20250929`. The id was
  written at 13 call sites. Fixed in the wrapper (Kindred-Connection #18, aligned-souls #11).
- ChurchConnect `cc_ai_usage`: about 460 calls since July, cost guessed from character counts, no
  provider or model recorded.
- Best Life `/api/coach`: open to anyone, no limit (best-life #11).
- FurFriend: a one-sentence bio on the most expensive model (furfriend #83).
- Ten apps call AI; three log usage.
