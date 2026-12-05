// Shared by the "Edit a page" API routes: owner/admin only, plain JSON errors.
import "server-only";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { canAccessEngineAdmin } from "@/lib/auth/access";
import { normalizeUserKey } from "@/lib/engine/billing";
import { WordingError } from "@/lib/engine/wording-github";
import { wordingSite, type WordingSite } from "@/lib/engine/wording-sites";

// null = not allowed; "" = allowed but no email (local development).
export async function editorEmail(): Promise<string | null> {
  if (!(await canAccessEngineAdmin())) return null;
  const session = await auth().catch(() => null);
  return normalizeUserKey(session?.user?.email) || "";
}

export function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export function denied() {
  return json({ ok: false, error: "Sign in to the dashboard first." }, 401);
}

export function siteOr400(id: unknown): WordingSite {
  const site = wordingSite(String(id || ""));
  if (!site) throw new WordingError("Pick one of the sites in the list.");
  return site;
}

export function failure(caught: unknown) {
  if (caught instanceof WordingError) return json({ ok: false, error: caught.message }, caught.status);
  console.error("[wording]", caught);
  return json({ ok: false, error: caught instanceof Error ? caught.message : "Something went wrong." }, 500);
}
