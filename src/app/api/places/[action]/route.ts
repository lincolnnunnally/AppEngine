// Shared address lookup: a ZIP, town, address or place name to a point, and a point to its town, for every app.
// source-of-truth/location-proximity-module.md
//
// There is no key, on purpose: pages call it from the browser, and all it returns is public map data. The caller names
// its app, only listed apps are answered, and each has a daily limit. Questions come in the body, never the URL,
// because URLs are kept in logs. Never log a question.
import { getSolutionEngineDbConfig } from "@/lib/solution-engine/db";
import { at, cacheKey, find, HttpError, type Place, shapeAsk, shapePoint } from "@/lib/geo/place-lookup";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, x-app",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
  "Cache-Control": "no-store",
};
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: HEADERS });
const answer = (places: Place[]) => json({ place: places[0] ?? null, places, credit: "© OpenStreetMap contributors" });

async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const db = getSolutionEngineDbConfig();
  const res = db && await fetch(`${db.url}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: db.serviceKey, Authorization: `Bearer ${db.serviceKey}` },
    body: JSON.stringify(args),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (!res || !res.ok) {
    console.error(`[places] ${name}: ${db ? res?.status ?? "no answer" : "not configured"}`);
    throw new HttpError(503, "The lookup is not available just now.");
  }
  return (res.status === 204 ? null : await res.json()) as T;
}

/** Waits for our turn at OpenStreetMap, which every app shares. False when the line is too long. */
async function turn(): Promise<boolean> {
  const wait = await rpc<number | null>("place_turn", { p_max_wait_ms: 4000 });
  if (wait === null) return false;
  if (wait > 0) await new Promise((done) => setTimeout(done, wait));
  return true;
}

/** A map service refusing us is worth knowing about. Its name and status only, never what was asked. */
const mapFetch: typeof fetch = async (input, init) => {
  const res = await fetch(input, { ...init, cache: "no-store" });
  if (!res.ok && res.status !== 404) console.error(`[places] ${new URL(String(input)).host} ${res.status}`);
  return res;
};

export function OPTIONS() {
  return new Response(null, { status: 204, headers: HEADERS });
}

export async function POST(request: Request, { params }: { params: Promise<{ action: string }> }) {
  try {
    const { action } = await params;
    if (action !== "find" && action !== "at") throw new HttpError(404, "Not found.");
    const raw: unknown = await request.json().catch(() => null);
    const body = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
    const ask = action === "find" ? shapeAsk(body) : null;
    const point = ask ? null : shapePoint(body);
    const key = ask?.keep ? cacheKey(ask) : null;

    const app = (request.headers.get("x-app") ?? "").slice(0, 41);
    const start = await rpc<{ status: string; answer?: Place[] }>("place_start", { p_app: app, p_key: key });
    if (start.status === "unknown") throw new HttpError(401, "Name your app in the x-app header.");
    if (start.status === "known") return answer(start.answer ?? []);
    if (start.status === "over") throw new HttpError(429, "This app has reached its lookups for today.");

    const deps = { fetch: mapFetch, turn };
    if (point) {
      const town = await at(deps, point);
      return answer(town ? [town] : []);
    }
    const places = await find(deps, ask!);
    if (key) await rpc("place_keep", { p_key: key, p_answer: places }).catch(() => {}); // the answer is still good
    return answer(places);
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error("[places]", e instanceof Error ? e.name : "error");
    return json({ error: "Something went wrong." }, 500);
  }
}
