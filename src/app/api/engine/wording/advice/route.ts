import { WordingError } from "@/lib/engine/wording-github";
import { denied, editorEmail, failure, json, siteOr400 } from "@/lib/engine/wording-route";
import { safePath } from "@/lib/engine/wording-sites";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// The same free website checkup we run for prospects (Commons scan), pointed at
// our own page, so the editor can show what to fix beside the page itself.
const SCAN_URL = "https://commons.unitedundergod.org/api/public/scan";

type Check = { id: string; label: string; pass: boolean | null; weight: number; detail: string; fix?: string; advisory?: boolean };
type Scan = {
  id?: string;
  result?: {
    grade: string;
    score: number;
    groups: Array<{ id: string; label: string; question: string; score: number; checks: Check[] }>;
    topFixes: Check[];
    limits: string[];
  };
  ok?: boolean;
  error?: string;
};

// POST { site, path } → grade, the three fixes that matter most, and the rest.
export async function POST(request: Request) {
  if ((await editorEmail()) === null) return denied();
  try {
    const body = (await request.json().catch(() => ({}))) as { site?: string; path?: string };
    const site = siteOr400(body.site);
    const url = new URL(safePath(body.path || "/"), site.origin).toString();
    const response = await fetch(SCAN_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url, profile: "business", source: "dashboard-edit-a-page" }),
      cache: "no-store",
      signal: AbortSignal.timeout(55_000)
    });
    const scan = (await response.json().catch(() => ({}))) as Scan;
    if (!response.ok || !scan.result) throw new WordingError(scan.error || `The checkup answered ${response.status}.`, 502);
    const { result } = scan;
    return json({
      ok: true,
      grade: result.grade,
      score: result.score,
      reportUrl: scan.id ? `https://commons.unitedundergod.org/checkup/${scan.id}` : null,
      topFixes: result.topFixes.map(({ id, label, detail, fix }) => ({ id, label, detail, fix })),
      groups: result.groups.map((group) => ({
        id: group.id,
        label: group.label,
        score: group.score,
        needsWork: group.checks
          .filter((check) => check.pass === false)
          .map(({ id, label, detail, fix, advisory }) => ({ id, label, detail, fix, advisory: Boolean(advisory) }))
      })),
      limits: result.limits
    });
  } catch (caught) {
    return failure(caught);
  }
}
