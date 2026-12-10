import { decodeWithMap, htmlPieces, normalizeText } from "@/lib/engine/wording-core";
import { fetchLivePage } from "@/lib/engine/wording-github";
import { denied, editorEmail, failure, json, siteOr400 } from "@/lib/engine/wording-route";
import { safePath } from "@/lib/engine/wording-sites";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Every text node of the page, decoded the way the browser shows it.
function textNodes(html: string): string[] {
  return htmlPieces(html).map((piece) => decodeWithMap(html, piece.mode, piece.start, piece.end).text);
}

// GET ?site&path&text → is the new wording on the live page yet?
export async function GET(request: Request) {
  if ((await editorEmail()) === null) return denied();
  try {
    const params = new URL(request.url).searchParams;
    const site = siteOr400(params.get("site"));
    const text = normalizeText(params.get("text") || "");
    const page = await fetchLivePage(site, safePath(params.get("path") || "/"), true);
    const fold = (value: string) => value.replace(/[‘’']/g, "'").replace(/[“”"]/g, '"');
    const wanted = fold(text);
    return json({ ok: true, live: Boolean(text) && textNodes(page.html).some((node) => fold(node).includes(wanted)) });
  } catch (caught) {
    return failure(caught);
  }
}
