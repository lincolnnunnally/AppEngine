import crypto from "node:crypto";
import { fetchLivePage } from "@/lib/engine/wording-github";
import { OVERLAY_SCRIPT, pageChecks, previewDocument, visibleTextLength } from "@/lib/engine/wording-preview";
import { denied, editorEmail, failure, json, siteOr400 } from "@/lib/engine/wording-route";
import { safePath } from "@/lib/engine/wording-sites";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET ?site=we-succeed&path=/government → the live page, safe to tap on.
export async function GET(request: Request) {
  if ((await editorEmail()) === null) return denied();
  try {
    const params = new URL(request.url).searchParams;
    const site = siteOr400(params.get("site"));
    const path = safePath(params.get("path") || "/");
    const page = await fetchLivePage(site, path);
    const nonce = crypto.randomBytes(16).toString("base64");
    const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(page.html)?.[1]?.trim() || "";
    return json({
      ok: true,
      url: page.url,
      path: new URL(page.url).pathname + new URL(page.url).search,
      title,
      // Apps that draw their words in the browser send almost no text in the page itself.
      browserDrawn: visibleTextLength(page.html) < 400,
      checks: pageChecks(page.html),
      html: previewDocument(page.html, page.url, nonce, OVERLAY_SCRIPT)
    });
  } catch (caught) {
    return failure(caught);
  }
}
