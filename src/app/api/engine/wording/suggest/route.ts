import { readVaultValue } from "@/lib/engine/env-vault";
import { extractUsage, recordLlmUsage } from "@/lib/engine/llm-usage";
import { normalizeText } from "@/lib/engine/wording-core";
import { WordingError } from "@/lib/engine/wording-github";
import { denied, editorEmail, failure, json, siteOr400 } from "@/lib/engine/wording-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Three rewordings of one sentence for the owner to pick from or ignore. Nothing
// is saved: a suggestion only fills the edit box. Uses whichever AI key the
// engine already has (Claude first, then OpenAI), the same way worker-adapters does.

const RULES = [
  "You help a small-business owner reword one sentence on their own website.",
  "Keep every fact, number, price, name, place and promise exactly as given. Never add a claim, price, guarantee, statistic or feature that is not in the original.",
  "Write for the people the page is for: plain words a busy person understands in one reading, short sentences, warm and direct. No hype, no buzzwords, no exclamation marks. Do not mention AI unless the original does.",
  "Keep about the same length or shorter, unless the owner asks otherwise.",
  "Give three different options (for example: clearer, warmer, shorter), each with a one-line reason.",
  'Answer with JSON only: {"options":[{"text":"...","why":"..."}]}'
].join("\n");

type Option = { text: string; why: string };

function parseOptions(text: string): Option[] {
  const found = /\{[\s\S]*\}/.exec(text);
  if (!found) return [];
  try {
    const parsed = JSON.parse(found[0]) as { options?: Option[] };
    return (parsed.options || [])
      .filter((option) => option && typeof option.text === "string" && option.text.trim())
      .slice(0, 3)
      .map((option) => ({ text: normalizeText(option.text), why: String(option.why || "").trim() }));
  } catch {
    return [];
  }
}

async function key(name: string, email: string): Promise<string> {
  return process.env[name]?.trim() || (email ? ((await readVaultValue(email, name).catch(() => null)) || "").trim() : "");
}

// POST { site, path, text, paragraph?, title?, ask? }
export async function POST(request: Request) {
  const email = await editorEmail();
  if (email === null) return denied();
  try {
    const body = (await request.json().catch(() => ({}))) as { site?: string; path?: string; text?: string; paragraph?: string; title?: string; ask?: string };
    const site = siteOr400(body.site);
    const text = normalizeText(body.text || "").slice(0, 1500);
    if (!text) throw new WordingError("Tap a sentence first.");
    const input = [
      `Website: ${site.label} (${site.origin}${body.path || "/"})`,
      body.title ? `Page title: ${normalizeText(body.title).slice(0, 200)}` : "",
      body.paragraph && normalizeText(body.paragraph) !== text ? `The paragraph it sits in: ${normalizeText(body.paragraph).slice(0, 2000)}` : "",
      `The words to reword: ${text}`,
      body.ask ? `What the owner wants: ${normalizeText(body.ask).slice(0, 400)}` : ""
    ]
      .filter(Boolean)
      .join("\n");

    const anthropicKey = await key("ANTHROPIC_API_KEY", email);
    const openaiKey = anthropicKey ? "" : await key("OPENAI_API_KEY", email);
    if (!anthropicKey && !openaiKey) {
      return json({ ok: false, error: "No AI key is saved (Claude or OpenAI), so suggestions are off. The editor works without them." }, 412);
    }

    let reply = "";
    if (anthropicKey) {
      const model = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";
      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "anthropic-version": "2023-06-01", "content-type": "application/json", "x-api-key": anthropicKey },
        body: JSON.stringify({ model, max_tokens: 1200, system: RULES, messages: [{ role: "user", content: input }] }),
        signal: AbortSignal.timeout(50_000)
      });
      const payload = (await response.json().catch(() => ({}))) as { content?: Array<{ type: string; text?: string }>; error?: { message?: string } };
      if (!response.ok) throw new WordingError(`Claude answered ${response.status}: ${payload.error?.message || "no detail"}`, 502);
      reply = (payload.content || []).filter((block) => block.type === "text").map((block) => block.text || "").join("");
      const usage = extractUsage(payload);
      await recordLlmUsage({ provider: "anthropic", model, ...usage, agent: "edit-a-page", project: site.id, task: "wording suggestions" }).catch(() => null);
    } else {
      const model = process.env.OPENAI_MODEL || "gpt-5.1";
      const response = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: { authorization: `Bearer ${openaiKey}`, "content-type": "application/json" },
        body: JSON.stringify({ model, instructions: RULES, input, max_output_tokens: 1200 }),
        signal: AbortSignal.timeout(50_000)
      });
      const payload = (await response.json().catch(() => ({}))) as { output_text?: string; output?: Array<{ content?: Array<{ text?: string }> }>; error?: { message?: string } };
      if (!response.ok) throw new WordingError(`OpenAI answered ${response.status}: ${payload.error?.message || "no detail"}`, 502);
      reply = payload.output_text || (payload.output || []).flatMap((item) => item.content || []).map((part) => part.text || "").join("");
      const usage = extractUsage(payload);
      await recordLlmUsage({ provider: "openai", model, ...usage, agent: "edit-a-page", project: site.id, task: "wording suggestions" }).catch(() => null);
    }
    const options = parseOptions(reply);
    if (!options.length) throw new WordingError("The suggestions came back in a shape the editor couldn't read. Try again.", 502);
    return json({ ok: true, options });
  } catch (caught) {
    return failure(caught);
  }
}
