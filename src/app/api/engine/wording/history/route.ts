import { githubToken, listEdits } from "@/lib/engine/wording-github";
import { denied, editorEmail, failure, json, siteOr400 } from "@/lib/engine/wording-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET ?site → the wording changes saved from this tool, newest first.
export async function GET(request: Request) {
  const email = await editorEmail();
  if (email === null) return denied();
  try {
    const site = siteOr400(new URL(request.url).searchParams.get("site"));
    const token = await githubToken(email);
    if (!token) return json({ ok: true, edits: [], needsKey: true });
    return json({ ok: true, edits: await listEdits(site, token) });
  } catch (caught) {
    return failure(caught);
  }
}
