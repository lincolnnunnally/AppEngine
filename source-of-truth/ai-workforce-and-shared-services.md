# AI workforce and shared AI services (2026-12-17)

**What this is.** The one shared record for the owner's "Shared AI Infrastructure and Workforce
Expansion" initiative. It covers:

- the tool evaluations, with what was actually installed and measured
- the architecture decisions
- how a new AI worker joins
- where each app stands
- the next actions

Claude Code, Codex, OpenCode and any later worker read this before starting work on the initiative,
and add to it when they finish. Update a section in place; do not start a second document.

**What it builds on (read these; this document does not repeat them):**

- `ai-runtime-standard.md`: how every app calls AI (one wrapper per app, direct keys, provider by
  sensitivity, limits, usage logs).
- `creator-content-pipeline.md`: Snip.show, ContentSkills, Blotato, Runway, the paid-generation spend
  gate and the one shared publisher (ChurchConnect `/api/publish`, #876).
- `cost-governance-model-routing.md`: spend rules for agent work.
- `BUILD-LEDGER.md` and LPL `_SOURCE_OF_TRUTH/04_ORCHESTRATION.md`: how agents claim work and avoid
  collisions.
- `module-catalog.md`: one home per capability.

**What it deliberately leaves unchanged.** Those documents still govern. Nothing here adds a provider
to any app, spends money, or changes a live app. Where this document recommends something those
rules reserve for the owner, it is on his to-do list (section 8).

## 1. Inventory: what already exists (each item opened 2026-12-17)

| Capability the owner listed | Where it already lives | State |
|---|---|---|
| Text generation and reasoning | One wrapper per app (`ai-runtime-standard.md` rule 1): ChurchConnect `backend/ai_providers.py`; Kindred/Aligned Souls `backend/core.py`; `src/lib/anthropic.ts` in ideas-app, childfirst, dreamstand; AI Website Design `src/lib/ai-designer.ts` | Live |
| Model choice by task, model id in one place | `ai-runtime-standard.md` rules 2 and 7 | Rule; applied per app |
| Provider fallback | ChurchConnect `ai_providers.py` (OpenAI, Anthropic, xAI); Best Life `localCoachReply` and EasyPeazy `starter_content_plan` written fallbacks (rule 8) | Live in some apps |
| Cost tracking and limits | Usage logs: `cc_ai_usage`, `kindred_ai_call_log`, `snip_brain_usage`, `marketing_ai_usage`; open-route limits: `awd_rate_check()`, Snip `server/auth.py` | Live, per app |
| Spend cap before paid image/video/voice | Designed in `creator-content-pipeline.md` §4 (quote, server-enforced caps, ledger) | Designed, not built (no paid provider approved) |
| Reuse of generated content | ChurchConnect Content Hub (`docs/CONTENT_HUB_ARCHITECTURE.md`) | Live |
| Transcription | ideas-app `src/lib/whisper.ts`, `longAudio.ts` (OpenAI Whisper, long audio split with ffmpeg) | Live |
| Finding the good moments in long video | snip-landing `src/lib/ai.ts`; snip-show-mobile `server/snip_detection.py` | Live |
| Captions, vertical format, hooks, titles, hashtags | snip-landing `captions.ts`, `export-clip.ts`, `writeSharePack`, `platforms.ts`, `reel-guard.ts` | Live |
| Server-side vertical render | ChurchConnect `routes/_sermon_video.py` `render_vertical_clip()` | Live code |
| Social publishing and scheduling | ChurchConnect publisher plus `/api/publish` for every app (#876) | Live; Meta review declined 2026-12-11; YouTube waits on the Google app |
| Image generation | None (Iconium logo generator is a placeholder) | Missing |
| Video generation | None (Runway designed in `creator-content-pipeline.md` §3, not approved) | Missing |
| **Voice generation** | **None in any repo** (searched every repo for TTS and speech-synthesis calls) | Missing: section 3.4 |
| Background jobs | Vercel cron and `after()`; ChurchConnect hourly runner; GitHub Actions schedules | Live, per app |
| Agents that build | Claude Code, Codex, Grok Build; coordinated by `BUILD-LEDGER.md` and the LPL orchestration board; shared rules synced into each repo's `CLAUDE.md` and `AGENTS.md` (`npm run agent-rules:sync`) | Live |

**ContentSkills work "already done by Codex".** No branch, pull request, issue or file from Codex
touches ContentSkills in any of the owner's repos. Searched on 2026-12-17: GitHub PR search for
`contentskills` and `blotato`, branch lists of AppEngine, snip-landing, snip-show-mobile,
ChurchConnect and SnipSpike, and every local clone. The review on record is AppEngine #746 /
snip-landing #9 (2026-12-17, commit `003a60a`). If Codex installed it on the owner's own computer,
that work is not in any repository and cannot be built on; it must be pushed to be counted.
ContentSkills has had one commit since the review (`ad7514c`, an ffmpeg crash fix in review frame
sheets), so that review still stands.

## 2. Where the tests ran

This session could not reach the owner's computers. The connector refused: too many repositories
attached to this session to ask the owner about. So "local hardware" was measured on a cloud machine
standing in for a modest office PC:

- 4 CPU cores (Intel Xeon, 2.1 GHz), 15 GB memory, **no GPU**
- Linux; Ollama 0.40.23; OpenCode 1.19.6; PyTorch 2.16 (CPU)

A Mac with Apple silicon or a PC with an NVIDIA GPU would run the same models several times faster.
That has not been measured on the owner's hardware: **not checked**.

## 3. Tool evaluations

### 3.1 OpenCode (coding agent)

| | |
|---|---|
| Official source | opencode.ai; `github.com/anomalyco/opencode` (the old `sst/opencode` path points to the same repository, same HEAD `baa341e9`). npm package `opencode-ai`. |
| License | MIT. Commercial use allowed. |
| Maturity | Very active: the 50 most recent commits all landed on 2026-12-17. Version 1.19.6. |
| Install | `npm install opencode-ai` (one package, no build). It installs the AI SDK provider package for a model on first use. |
| Hardware | None of its own: it calls a model. The model is the cost. |
| Cost | Free tool. It spends whatever model it is pointed at: a local model (electricity) or a provider API key (per token). It does **not** use the Claude or ChatGPT subscriptions that Claude Code and Codex run on. |
| Security | Runs shell commands and edits files. Keep it in a container or a dedicated working copy. Set `"share": "disabled"` so sessions are not uploaded for sharing. |
| Fit with our workers | It reads `AGENTS.md` (and `CLAUDE.md`) by itself (`packages/core/src/instruction-discovery.ts`). The shared agent rules are already synced into both files in every repo, so OpenCode gets THE ONE RULE and the rest with no extra setup. |

**Measured (2026-12-17), same small edit (add one exported lookup function to snip-landing
`platforms.ts`):**

| Model | Where | Time | Result |
|---|---|---|---|
| `qwen2.5-coder:7b` | Ollama on the CPU machine, default context | 135 s | **Failed.** It printed a tool call as text instead of making one. The file was unchanged. |
| `qwen3:8b` | Ollama on the CPU machine, 32k context | **≈22 min**, then stopped | **Failed.** It made a real edit, but it overwrote the `PLATFORMS` declaration and left invalid TypeScript (`} PlatformSpec[] = [`). |
| `gpt-5.4-mini` | OpenAI API (existing key) | **11 s** | Correct, minimal edit placed beside the existing `platformSpec` helper. Cost: a few cents. |

**Why the CPU runs were slow.** OpenCode's first request carries about 10,200 tokens of
instructions and tool definitions. This CPU reads prompts at 22–40 tokens a second (Ollama's own
timing), so it needs 4 to 8 minutes before the model writes anything. OpenCode's request timeout is
5 minutes. Requests failed with HTTP 500 at exactly 5m0s twice, and succeeded only because Ollama's
prompt cache carried the work into the retry.

**Verdict: adopt OpenCode as a tool; reject local CPU models for coding.**

- OpenCode is a good third worker when it is pointed at a capable model. It is the right home for
  model-agnostic work and for trying open models when hardware allows.
- On CPU-only hardware, 7–8B local models are too slow and too unreliable to trust with repository
  edits. They are not a free substitute for Claude Code or Codex.
- **Defer local coding models** until a machine with a GPU, or an Apple silicon Mac with 32 GB or more,
  is available. Then re-run the same test (`scripts/local-ai/README.md`) on that machine before
  delegating anything.
- **Quality rule for delegation, whatever the model.** OpenCode work goes through the same branch,
  pull request and checks as any agent. It never pushes to `main` without the checks passing, and a
  person or Claude Code reviews any change it makes to code that handles money, sign-in or personal
  data.

### 3.2 Ollama (local model server)

| | |
|---|---|
| Official source | ollama.com; `github.com/ollama/ollama`. Linux build: `ollama.com/download/ollama-linux-amd64.tar.zst` (2.6 GB unpacked; the old `.tgz` name now returns 404). |
| License | MIT. Model weights carry their own licenses (Qwen 2.5/3: Apache 2.0). |
| Maturity | Mature, very active; v0.40.23. |
| Install | Unpack and run `ollama serve`. No root needed. Model pulls took seconds here (1.9–5.2 GB each). |
| API | Native API plus an OpenAI-compatible `/v1` endpoint, so OpenCode, the AI SDK and our wrappers can call it without new code. |

**Measured on the 4-core CPU machine (`/api/generate`, generation capped at 200 tokens):**

| Model | Size | Reading the prompt | Writing |
|---|---|---|---|
| `qwen2.5-coder:3b` | 1.9 GB | 72 tokens/s | 10.5 tokens/s |
| `qwen2.5-coder:7b` | 4.7 GB | 40 tokens/s | 5.1 tokens/s |
| `qwen3:8b` | 5.2 GB | 22–27 tokens/s | 4.5 tokens/s |

All three wrote a correct one-line email check. With three models loaded at once, the machine ran out
of memory. Run with `OLLAMA_MAX_LOADED_MODELS=1`.

**Ollama as a shared local AI service for the apps: defer.**

- **Speed.** At 4–10 tokens a second on CPU, a 300-word answer takes 1–2 minutes. Our apps answer
  people in seconds.
- **Hosting cost.** Serving it to deployed apps needs an always-on machine with a GPU, which is money
  (section 8). It is also a new provider, which `ai-runtime-standard.md` rule 3 reserves for the owner.
- **Where it would fit first:** *public* content only (rule 4), produced in batches where waiting is
  fine. Examples are bulk SEO page drafts, tagging, and summarizing public sermons. No personal text,
  ever.
- **Revisit** when a GPU or Apple silicon machine is available, or when a monthly API bill for
  public batch work passes the cost of one.

### 3.3 Blotato ContentSkills (video polish and publishing skills)

Evaluated in full in `creator-content-pipeline.md` §2. Re-checked 2026-12-17 at HEAD `ad7514c`
(MIT; one fix since the review).

**What runs free vs what needs paid Blotato.**

| Capability the owner listed | ContentSkills, self-hosted (free code, needs a render host) | Needs a paid Blotato plan | Already ours |
|---|---|---|---|
| Long video → short clips, finding the meaningful moments | No (its `cut` only cleans one take) | No | **Snip** (`detectSnips`, `reel-guard.ts`) |
| Captions and subtitles | Word-timed, local faster-whisper | No | Snip `captions.ts` |
| Transitions, visual polish, brand themes | Yes (HTML/GSAP storyboards, about 20 themes, Brand Studio) | No | Partly (Snip hook sting, end card) |
| Vertical formatting | Yes | No | Snip export; ChurchConnect `render_vertical_clip` |
| Titles, descriptions, hashtags | Agent skills | No | Snip `writeSharePack`, `platforms.ts` |
| Thumbnails | Yes | No | Not yet (planned, `creator-content-pipeline.md` §7) |
| Quality gate (captions off the face, loudness, dead air, frozen frames) | Yes (`pipeline/qa.py`) | No | No |
| Paid AI footage | Through kie.ai (quote first; caps are prompts, not code) | No | No; Runway designed with code-enforced caps |
| Cross-posting and scheduling to 9 platforms | Only through Blotato's hosted MCP | **Yes** ($29/month Solo, API included) | Facebook, Instagram and YouTube direct (`/api/publish`) |
| Post analytics | No | **Yes** (8 platforms) | No |

**Licensing.** The ContentSkills code is MIT, so commercial use, self-hosting and white-label use are
allowed. Its gallery media shows the author's likeness and must not ship. Blotato the service is a
paid subscription with no white-label resale in the plans read on 2026-12-17: it sits *behind* our
publisher and is never shown to customers ("No provider/infrastructure names shown to users",
`module-catalog.md`).

**Run here on 2026-12-17: it works with no account and no server.** ContentSkills is a Claude Code
plugin. Its lite setup (`setup` skill) took 48 s and about 1 GB in this container. From a five-line
script, it made a 15.9 s vertical video in 22 s on the 4-core CPU with no GPU (`node pipeline/make.mjs
<project> --section all`). That video has a backdrop for each shot, word-timed captions, the free
Kokoro voice, and sound normalised to -14 LUFS. Two limits came up:

- The lite voice pack has only three English voices, all women's (`af_maple`, `af_sol`, `bf_vale`).
- The final full-size make waits for a person to approve it in its own web page. That is by design;
  do not bypass it.

So "needs a render host" means only that it cannot run inside a Vercel function. Any agent session
or computer can render our own marketing shorts with it today, for nothing. Not yet tried: putting
the owner's chosen voice (Qwen3-TTS `ryan`, §3.4) in place of Kokoro.

**Verdict: adopt as planned; nothing new to install in production.** The build order in
`creator-content-pipeline.md` §7 stands. Both paid pieces are already on the owner's list: Blotato,
and a render host for ContentSkills. That render host is needed only when customers make videos;
our own posts can be rendered in an agent session now.

### 3.4 Qwen3-TTS (voice)

| | |
|---|---|
| Official source | `github.com/QwenLM/Qwen3-TTS` (released 2026-01-22; last commit 2026-03-17); PyPI `qwen-tts` 0.1.1; weights on Hugging Face `Qwen/Qwen3-TTS-12Hz-*`. |
| License | Apache 2.0 (code and the weights' model cards). Commercial use allowed. |
| Models | 0.6B and 1.7B. **CustomVoice**: 9 built-in voices with style instructions. **VoiceDesign** (1.7B): a voice from a written description. **Base**: clone a voice from 3 seconds of audio. |
| Languages | Chinese, English, Japanese, Korean, German, French, Russian, Portuguese, Spanish, Italian. |
| Install | Isolated Python venv, CPU PyTorch, `pip install qwen-tts`. The 0.6B weights are 2.4 GB. FlashAttention is optional and GPU-only. |

**Measured on the 4-core CPU machine (`scripts/local-ai/qwen3_tts_poc.py`, 0.6B CustomVoice):**

| Sample | Audio | Time to make | Seconds of work per second of audio |
|---|---|---|---|
| English, 71 characters | 5.3 s | 21.9 s | 4.15 |
| English, 125 characters | 7.4 s | 25.8 s | 3.51 |
| Spanish, 72 characters | 4.6 s | 15.7 s | 3.45 |

- Model load: 2.1 s. Peak memory: 5.1 GB. Output: 24 kHz mono WAV, peaks at 0.65–0.73 (no clipping).
- **Intelligibility check.** Each file was transcribed back with OpenAI Whisper and came back word for
  word, including the Spanish read by an English-native voice (`aiden`). The 9 built-in voices are
  `aiden, dylan, eric, ono_anna, ryan, serena, sohee, uncle_fu, vivian`.
- **What that means.** On a 4-core CPU, a 5-minute devotional takes about 18–20 minutes to make. That
  is fine for a nightly batch job and too slow for anything live. A GPU makes it faster than real time
  (the project reports 97 ms to the first audio when streaming on GPU; not measured here).
- **Owner's choice (2026-12-17): the built-in voice `ryan`** (0.6B CustomVoice, English native). He
  listened to eight samples of the same devotional line:
  - built-in `ryan`, `serena`, `uncle_fu`, `sohee` (`aiden` heard earlier)
  - two 1.7B VoiceDesign voices made from written descriptions
  - OpenAI `gpt-4o-mini-tts` `coral` and `onyx`, for comparison

  All eight transcribed back word for word. Use `ryan` for ecosystem narration unless an app's owner
  picks otherwise. The 0.6B model with `ryan` took 51 s for 11.4 s of audio here (about 4.5×).
- **Problems met.** `HF_HUB_OFFLINE=1` makes transformers 4.57.3 fail (it asks the Hub about the
  tokenizer). Load from the local snapshot folder instead. The package warns that SoX is missing;
  generation works without it.

**Compared with paid voices (prices read 2026-12-17; check before budgeting):**

| Option | Price | Notes |
|---|---|---|
| Qwen3-TTS on a CPU we already pay for | $0 extra | See speed above. Fine for batch narration, not for live replies. |
| Qwen3-TTS on a rented GPU | Hourly GPU price; a money decision | Worth it only at steady volume. |
| OpenAI `gpt-4o-mini-tts` | $12 per 1M audio output tokens, about $0.015 a minute (third-party estimates) | We already hold the key. It is the paid baseline; adding it to an app is still an owner decision under rule 3. |
| ElevenLabs | About $0.04–$0.08 per 1,000 characters (third-party reads of the API page, Nov 2026; official page not confirmed) | Premium quality; a new provider and a new bill. |

**Voice rules (in addition to `ai-runtime-standard.md` "Images, video and voice"):**

1. **Cloning needs documented permission.** Clone a voice only with a written, dated consent from that
   person, stored with the voice. The consent names what the voice may be used for, and the person
   can withdraw it. Never clone a public figure or someone who has died, even with a family's request,
   without the owner's decision.
2. **Label generated voice.** A generated narration is never presented as a person speaking unless it
   is their own consented clone, and then it is still marked as generated.
3. **Personal text never goes to a voice provider we do not already use for personal text.** Under
   rule 4, voice recordings and counseling text are *personal*.

**Verdict: adopt for batch public narration; defer real-time voice.** See section 4.2 for the home.

### 3.5 OpenBot

"OpenBot" names at least four unrelated projects. Each was checked at its source on 2026-12-17:

| Project | What it is | License | Verdict |
|---|---|---|---|
| `isl-org/OpenBot` (Intel) | Smartphone-controlled robot cars | MIT | **Wrong project.** Not an AI-worker coordinator. |
| `nightly-labs/openbot` (openbot.run) | Desktop app running Codex, Claude Code, Grok, OpenCode and others as a team, with delegation and task queues | **PolyForm Noncommercial 1.0.0** | **Reject.** Commercial use is not allowed, and its agents run with `danger-full-access` and no approval prompts. |
| `CopilotKit/OpenBot` (open.bot) | Self-hosted "AI coworkers" workspace: bots with their own browser and tools, approvals, audit, AG-UI agents, MCP tools, any OpenAI-compatible model; Docker or Kubernetes | MIT | **Defer.** Real and permissive, but brand new (its 50 most recent commits span 2026-12-16 to 12-17) and built for chat-style coworkers, not code. |
| OpenBotX (PyPI) | Small multi-agent orchestration package | Not reviewed | Not pursued: no sign of the maturity or maintenance we need. |

**Why defer CopilotKit's.** Our workers already coordinate through GitHub: the board, one branch and
one pull request per item, checks before merge. OpenBot would add a second place where work lives,
plus a Docker or Kubernetes host (money). Look again if the owner wants non-coding AI coworkers for
support, research or marketing that people chat with. That is a product decision, not a build
decision.

### 3.6 DeepSeek Harness

| | |
|---|---|
| Official source | `github.com/deepseek-ai/deepseek-harness`; npm `@deepseek-ai/dsh`; docs at deepseek-harness.github.io. Confirmed real (HEAD `9e7a0955`, 2026-12-17). |
| License | MIT. |
| Maturity | **Developer preview**, v0.3.0-rc.4. Its README says "there will be compatibility-breaking changes". Its `SAFETY.md` says it "has not undergone a security audit and must not be treated as secure or production-ready". |
| What it offers | A plugin-based agent harness (Cordis): web UI and desktop app, sessions with a stored format, scheduled tasks, computer use, providers by configuration (including a team gateway), a Python SDK, approvals and permission controls. |
| Requirements | Node 24.22 or later; pnpm to build from source. |

**Verdict: defer; do not install anywhere near production or credentials.** It repeats what Claude
Code, Codex and OpenCode already give us, with weaker guarantees. Look again at a 1.0 release with a
security review. If it is ever tried, use a disposable container with no keys beyond a capped test
key, as its own safety notice asks.

## 4. Shared AI service architecture: decisions

### 4.1 No central AI gateway

The owner asked for apps to reach common services with multiple providers, model selection, cost
limits, fallback, reuse, credential safety, background jobs and data isolation. We **extend what
exists**; we do not put a new gateway in front of every app:

- **The rules already exist.** `ai-runtime-standard.md` rule 3 forbids a proxy or aggregator between
  an app and its provider. Rule 4 picks the provider by how personal the text is, and personal text
  has no fallback. A central gateway would hold every app's keys and every person's text in one
  place. That is the opposite of "customer data stays isolated per app" (`module-catalog.md`
  guardrails).
- **Each capability has one home**, and apps call that home:

| Capability | One home | Called how |
|---|---|---|
| Text and reasoning | Each app's own wrapper (rule 1) | In-process |
| Transcription | ideas-app `whisper.ts` / `longAudio.ts` pattern | Copy the pattern into the app's wrapper; same provider key |
| Clip finding, captions, share pack | Snip (snip-landing, snip-show-mobile `/detect-snips`) | Snip's API |
| Video polish render | ContentSkills render worker (after the render-host decision) | Job queue |
| Social publishing | ChurchConnect `/api/publish` today; moving to the Social Publisher (`social-publisher.md`, owner 2026-12-22) | HTTPS, a key per app |
| Voice | Section 4.2 | Batch job |
| Paid image/video/voice spend | `*_spend_ledger` per app, rules in `creator-content-pipeline.md` §4 | In-process, server-enforced |

- **Cost tracking** stays in each app's usage log (rule 6). The owner sees AI spend by day on the
  command deck `/reports`.
- **Fallback** stays inside each wrapper and only for *tenant* and *public* text (rule 4).
- **Local models** join as one more provider behind an app's wrapper, through Ollama's
  OpenAI-compatible endpoint, for *public* batch work only. That waits on hardware and on the owner
  approving the provider (section 8).

### 4.2 Voice: one batch service

- **Home.** A voice job runs Qwen3-TTS on a CPU we already have, starting with a scheduled job (for
  example a GitHub Actions run in the owning app's repository). It writes the audio file and a row
  recording model, voice, text and approval, like the Content Hub pattern.
- **First uses:**
  - United Under God / Spark of Hope: daily encouragement as audio.
  - ChurchConnect: an audio version of a church's published announcement.
  - Snip and AI Website Design: narration for promo videos.
  - Any public page: an accessibility "listen" button.
- **Not built in this pass.** This pass proves the model runs and records what it costs. The first
  real use is an app decision that goes through that app's own pull request. Its *text* is public
  content, so no personal data is involved.

### 4.3 What stays free and what costs money

| Piece | Cost now | Changes when |
|---|---|---|
| OpenCode | $0 | Pointed at an API key: per-token cost, logged like any key |
| Ollama on existing machines | $0 | A GPU host is rented (owner decision) |
| Qwen3-TTS batch narration on CPU | $0 (runner minutes within existing plans) | Volume needs a GPU |
| ContentSkills | $0 code | A render host is approved (owner task exists) |
| Blotato | $29/month if approved | Owner task exists |
| Runway | Per second, capped | Owner task exists |

"Open source" was never free here: every row above needs hardware or minutes, and the honest
comparison is per accepted result, failures included (`ai-runtime-standard.md`).

### 4.4 Reels: automatic, in the approved format (2026-12-18)

The owner saw two samples ("Stuck or Sent?", "Teaching the Teacher") and said: "make the reels automatic".
That approves this format: the ContentSkills editorial look, drawn pictures, narration in the `ryan` voice,
about 40 seconds, 1080x1920. It replaces the still-card reel he stopped on 2026-12-15 (ideas-app `src/lib/reel.ts`).

| Step | Where | What it does |
|---|---|---|
| Pick and plan | ideas-app `GET /api/reels/next` (`src/lib/reelQueue.ts`, `src/lib/reelPlan.ts`) | Next piece for a site with a company channel, live in the last 40 h or going live in the next 18 h. Claude writes 6 to 8 shots from a fixed menu. `checkReelPlan` refuses a plan that invents a number, speaks as "I", or has too few pictures; one retry with the broken rule. |
| Render | AppEngine `.github/workflows/ideas-reels.yml` + `scripts/reels/` | Hourly at :41. ContentSkills pinned at `ad7514c`, with `contentskills-editorial.patch` (bigger drawings, captions from the plan, an island drawing, captions above the app buttons). Qwen3-TTS `ryan` reads each line; `voice.mjs` times the shots; `make.mjs` renders full size and runs its quality check. |
| Store | ideas-app `POST /api/reels/<id>` | The MP4 goes to `ideas-reels/v2/<id>.mp4` through a one-time upload address; the route checks the stored file before it sets `lpl_articles.reel_url`. |
| Post | ChurchConnect `backend/utils/library_share.py` (unchanged) | Already posts `reel_url` as the Instagram Reel, the YouTube Short and the United Under God family Reel. |

- **No secret anywhere.** AppEngine is public, so the workflow proves itself with GitHub's OIDC token for that
  file on `main` (ideas-app `src/lib/githubOidc.ts`). A fork, a pull request or another workflow is refused.
- **Stop switch:** set `IDEAS_REELS=off` on the Ideas Vercel project. Pieces then go out as picture cards.
- **Failures** stop the piece from posting a broken reel: a failed run or quality check records a try under
  `ideas-reels/failed/`, and a piece gets two.
- **Runner trap (first live run, 2026-12-18):** Ubuntu 24.04 runners block unprivileged user namespaces, so Chrome's
  sandbox dies at start. ContentSkills then waits for an exit event it already missed, and Node quits with code 13
  ("unsettled top-level await") and no Chrome error. The workflow turns that block off for the run
  (`kernel.apparmor_restrict_unprivileged_userns=0`) and opens a blank page first, so a browser problem shows its own message.
- **More first-day lessons (2026-12-18):**
  - The reels bucket took only `video/mp4`, so every JSON failure marker was refused silently. It now takes `application/json`, and a refused marker is an error.
  - Claude's plans broke the rules on the first try: too many words, too few pictures, a stray `"` inside a value. A retry now hands Claude its own plan and the broken rule to correct, and the parser mends quotes and trailing commas.
  - ContentSkills' master is nearly lossless (21 MB for 40 s), over the bucket's 20 MB. The posted copy is re-encoded (CRF 20, 8 Mbit/s cap): the same picture to the eye, about a quarter the size.
- **Measured here:** about 3 min of narration on 4 CPUs, 14 s to time it, about 60 s to render 43 s at full
  size; about 10 MB a reel. Cost: one Claude call a reel plus free public-runner minutes.
- **Voice rule 2:** the narration never says "I". Ryan is a stock voice, so it does not speak as the author.

## 5. Coordinated AI workforce

**The system already exists; OpenCode joins it.**

- **Work queue.** GitHub: the LPL orchestration board (`04_ORCHESTRATION.md`, items claimed by
  assigning yourself) and AppEngine `BUILD-LEDGER.md` (claim by commit before starting, stale after
  about 24 hours).
- **Shared rules.** AppEngine `source-of-truth/shared-agent-rules.md`, synced into every repo's
  `CLAUDE.md` and `AGENTS.md` by `npm run agent-rules:sync -- <repo dir>`. Claude Code reads
  `CLAUDE.md`. Codex, Cursor, Copilot, Gemini **and OpenCode** read `AGENTS.md`.
- **One branch and one pull request per item.** Checks pass before merge. Finished means live
  (shared rule 7).
- **The owner's asks** go on the to-do list (`owner-task-queue.md`), never only in chat.

**Adding a worker (OpenCode now, others later):**

1. It must read `AGENTS.md` or `CLAUDE.md` automatically. If it cannot, it is not added.
2. It works only in its own branch named `<worker>/<topic>` (for example `opencode/...`), from a
   board item it claimed.
3. Its pull request says which worker and model made it, so a reviewer knows how much to trust it.
4. Until a worker has had five merged pull requests pass review without rework, Claude Code reviews
   its pull requests before merge. That review is a check, not a rewrite.
5. It never holds production secrets beyond what its task needs. A local-model worker needs none.

**What each worker is for (as measured):**

| Worker | Strong at | Runs on |
|---|---|---|
| Claude Code | Cross-repo work, architecture, verification, merging and deploying | Claude subscription |
| Codex | Scoped implementation, parallel tasks | ChatGPT subscription |
| OpenCode | Model-agnostic work; trying open models; a backup when a subscription is rate-limited | An API key per token, or a local model once the hardware allows |
| Local 7–8B models (CPU) | Short public batch text only; **not** code edits | Existing machines |

## 6. Application integration status

| App | Content repurposing and publishing | Voice | Local models | Next step |
|---|---|---|---|---|
| Snip.show | Live: clip finding, faithfulness guard, captions, share pack | Narration for promos (later) | No | Snip "Post" button calling `/api/publish` (`creator-content-pipeline.md` §7.3) |
| ChurchConnect | Publisher home; Content Hub; sermon clips | Audio announcements (candidate) | No | Meta review resubmission (owner task exists) |
| United Under God / Spark of Hope | Posts through `/api/publish` once listed | Daily encouragement audio (first voice candidate) | No | Pick the first voice job |
| Live On Mission | Testimonies could become reels through Snip | Later | No | None now |
| Best Life | Coach text only | Later | No | None now |
| EasyPeazy / AI Website Design | Site promo videos are a candidate for Snip + voice | Narrated promos | No | After the voice job proves out |
| Helping You Succeed (uug-succeed) | Not checked for content features | Later | No | None now |
| ideas-app | Already transcribes and prepares; its publish route records copy-ready packages; narrated reels for every shared piece (§4.4) | `ryan` narrates the reels | No | Could post through `/api/publish` |

## 7. Measured costs from this pass

- OpenCode with `gpt-5.4-mini`: one run, a few cents on the existing OpenAI key.
- Everything else ran on the session's own machine at no added cost.
- No new account, key or paid resource was created.

## 8. Owner decisions

Already on the list, unchanged:

- Blotato
- A render host for ContentSkills
- Runway
- Meta review resubmission
- The Google app for YouTube

Added by this pass: see the owner task below, on the to-do list with its id.

- **A computer for local models** (decision, optional): `ecosystem-optional-tell-us-if-one-of-your-computers-could-run-free-ai-models-mac`.

## 9. Next actions, in order

1. **Voice, first real use (voice `ryan`).** Use public text that already exists rather than writing
   new text. Candidates in ChurchConnect `backend/routes/`:
   - `ecosystem_verse.py` `GET /api/public/homescreen-verse`, the verse shown across the ecosystem
   - `devotional_public.py`, public devotionals
   - `daily_motivation.py`, daily motivation

   Build the batch job in the repository that owns the text, with `scripts/local-ai/qwen3_tts_poc.py`
   as the starting point. Store the audio plus a row recording model, voice and text. Listen to the
   output before it goes on a page (the two-second test applies to audio too).
2. **Snip "Post" button** through `/api/publish` (`creator-content-pipeline.md` §7.3).
3. **Free Snip steps**: thumbnails and MP4 export (`creator-content-pipeline.md` §7.2).
4. **OpenCode on a real board item.** Use a small, well-specified task, with the API model, on an
   `opencode/...` branch. Claude Code reviews it. Record the result here.
5. **When the owner answers the local-model task:** re-run the section 3.1 and 3.2 tests on that
   machine (`scripts/local-ai/README.md`). Delegate only what passes.
6. **When Blotato or a render host is approved:** follow `creator-content-pipeline.md` §7.4–7.5.
7. **Re-check CopilotKit OpenBot and DeepSeek Harness** at their next major release, or in March 2027,
   whichever comes first.

## Sources checked on 2026-12-17

- Repositories at their HEAD that day: `anomalyco/opencode` (`baa341e9`), `QwenLM/Qwen3-TTS`
  (`022e286`), `blotato/contentskills` (`ad7514c`), `deepseek-ai/deepseek-harness` (`9e7a0955`),
  `isl-org/OpenBot` (`16e3d34`), `CopilotKit/OpenBot` (`ee21ae2`), `nightly-labs/openbot` (`eab1974f`).
- Ollama Linux download (v0.40.23); npm `opencode-ai` 1.19.6; PyPI `qwen-tts` 0.1.1.
- OpenAI `gpt-4o-mini-tts` model page (token prices); third-party reads of ElevenLabs API prices.
