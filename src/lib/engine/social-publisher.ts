// The owner's side of the Social Publisher (source-of-truth/social-publisher.md). SERVER ONLY.
// The dashboard talks to the shared service's /owner routes with the owner secret, which lives in Vault
// on the shared database and is read here with the LPL service key. It never reaches a browser.

import { getLplConfig } from "@/lib/engine/lpl-ops-stats";

export type SocialBrand = {
  slug: string;
  name: string;
  kind: "commercial" | "nonprofit" | "tenant";
  legal_entity: string | null;
  managed_by_app: string | null;
  status: string;
  note: string | null;
};
export type SocialChannel = {
  id: string;
  platform: "facebook" | "instagram" | "youtube";
  account_id: string;
  account_name: string | null;
  brand: string | null;
  is_connected: boolean;
  has_token: boolean;
  connected_at: string | null;
  connected_by: string | null;
  last_error: string | null;
  parent_account_id: string | null;
  /** Shares new library pieces from the Ideas app by itself (the company library share). */
  auto_share?: boolean;
  stage: "blocked" | "authorized" | "mapped" | "posting tested";
};
export type SocialGrant = {
  id: string;
  app_slug: string;
  label: string | null;
  brand_slugs: string[];
  created_at: string;
  revoked_at: string | null;
  last_used_at: string | null;
};
export type SocialPost = {
  id: string;
  platform: string;
  brand: string | null;
  app: string;
  content: string;
  status: string;
  scheduled_at: string | null;
  published_at: string | null;
  post_url: string | null;
  error_message: string | null;
  approved_by: string | null;
  created_at: string;
};
export type SocialOverview = {
  brands: SocialBrand[];
  channels: SocialChannel[];
  grants: SocialGrant[];
  posts: SocialPost[];
  setup: { meta_configured: boolean; google_configured: boolean; meta_callback: string; youtube_callback: string };
};

export type OwnerResult<T> = { ok: true; data: T } | { ok: false; status: number; message: string };

let secretCache: { at: number; value: string } | null = null;

async function ownerSecret(url: string, serviceKey: string): Promise<string | null> {
  if (secretCache && Date.now() - secretCache.at < 5 * 60_000) return secretCache.value;
  const r = await fetch(`${url}/rest/v1/rpc/social_get_config`, {
    method: "POST",
    headers: { apikey: serviceKey, authorization: `Bearer ${serviceKey}`, "content-type": "application/json" },
    body: "{}",
    cache: "no-store",
    signal: AbortSignal.timeout(8000)
  }).catch(() => null);
  if (!r?.ok) return null;
  const cfg = (await r.json().catch(() => ({}))) as Record<string, string>;
  const value = cfg.social_owner_secret || "";
  if (!value) return null;
  secretCache = { at: Date.now(), value };
  return value;
}

export function socialPublisherBase(url: string): string {
  return `${url}/functions/v1/social-publisher`;
}

/** Call one /owner route. `who` is recorded as the person acting (connected_by, created_by). */
export async function ownerCall<T>(method: "GET" | "POST", path: string, body?: unknown, who = "owner"): Promise<OwnerResult<T>> {
  const cfg = getLplConfig();
  if (!cfg) return { ok: false, status: 503, message: "The shared database is not configured on this server." };
  const secret = await ownerSecret(cfg.url, cfg.serviceKey);
  if (!secret) return { ok: false, status: 503, message: "The Social Publisher's owner secret could not be read." };
  const r = await fetch(`${socialPublisherBase(cfg.url)}/owner/${path.replace(/^\//, "")}`, {
    method,
    headers: { authorization: `Bearer ${secret}`, "content-type": "application/json", "x-owner": who.slice(0, 120) },
    body: method === "POST" ? JSON.stringify(body ?? {}) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(60_000)
  }).catch((e: Error) => ({ ok: false, status: 502, json: async () => ({ detail: `Could not reach the Social Publisher (${e.name}).` }) }) as Response);
  const data = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok) {
    if (r.status === 401) secretCache = null;
    return { ok: false, status: r.status, message: String(data.detail || `The Social Publisher answered ${r.status}.`) };
  }
  return { ok: true, data: data as T };
}

export async function loadSocialOverview(): Promise<OwnerResult<SocialOverview>> {
  return ownerCall<SocialOverview>("GET", "overview");
}
