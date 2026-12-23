"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { canAccessEngineOwner } from "@/lib/auth/access";
import { ownerCall } from "@/lib/engine/social-publisher";

// The owner's controls for the Social Publisher (source-of-truth/social-publisher.md). OWNER ONLY: every
// action checks the owner gate on the server before it reads the form. Nothing here posts anything.

export type SocialFormState = { ok: boolean; message: string; key?: string; at: number } | null;

const field = (fd: FormData, name: string) => String(fd.get(name) ?? "").trim();
const done = (ok: boolean, message: string, key?: string): SocialFormState => ({ ok, message, key, at: Date.now() });

async function who(): Promise<string> {
  const session = await auth().catch(() => null);
  return (session?.user?.email || process.env.APP_ENGINE_OWNER_EMAIL || "owner").trim().toLowerCase();
}

const RETURN = "https://dashboard.unitedundergod.org/social";

export async function connectAction(formData: FormData): Promise<void> {
  if (!(await canAccessEngineOwner())) redirect("/social?connect_error=owner_only");
  const provider = field(formData, "provider") === "youtube" ? "youtube" : "meta";
  const r = await ownerCall<{ oauth_url: string }>("POST", "connect", { provider, return_to: RETURN }, await who());
  if (!r.ok) redirect(`/social?notice=${encodeURIComponent(r.message)}`);
  redirect(r.data.oauth_url);
}

/** Run an owner change and come back to the page saying what happened, including when it was refused. */
async function change(path: string, body: Record<string, unknown>, success: string): Promise<never> {
  const r = await ownerCall<{ cancelled?: number }>("POST", path, body, await who());
  revalidatePath("/social");
  const cancelled = r.ok && r.data?.cancelled ? ` ${r.data.cancelled} scheduled post(s) for the old brand were cancelled.` : "";
  redirect(`/social?notice=${encodeURIComponent(r.ok ? success + cancelled : r.message)}`);
}

export async function assignAction(formData: FormData): Promise<void> {
  if (!(await canAccessEngineOwner())) redirect("/social?connect_error=owner_only");
  const brand = field(formData, "brand_slug") || null;
  await change(`channels/${encodeURIComponent(field(formData, "channel_id"))}/assign`, { brand_slug: brand },
    brand ? `Channel assigned to ${brand}.` : "Channel taken off its brand.");
}

export async function disconnectAction(formData: FormData): Promise<void> {
  if (!(await canAccessEngineOwner())) redirect("/social?connect_error=owner_only");
  await change(`channels/${encodeURIComponent(field(formData, "channel_id"))}/disconnect`, {}, "Channel disconnected.");
}

export async function autoShareAction(formData: FormData): Promise<void> {
  if (!(await canAccessEngineOwner())) redirect("/social?connect_error=owner_only");
  const on = field(formData, "on") === "1";
  await change(`channels/${encodeURIComponent(field(formData, "channel_id"))}/auto_share`, { on },
    on ? "This channel now shares new library pieces by itself." : "This channel no longer shares library pieces by itself.");
}

export async function revokeKeyAction(formData: FormData): Promise<void> {
  if (!(await canAccessEngineOwner())) redirect("/social?connect_error=owner_only");
  await change(`grants/${encodeURIComponent(field(formData, "grant_id"))}/revoke`, {}, "Key revoked.");
}

export async function cancelPostAction(formData: FormData): Promise<void> {
  if (!(await canAccessEngineOwner())) redirect("/social?connect_error=owner_only");
  await change(`posts/${encodeURIComponent(field(formData, "post_id"))}/cancel`, {}, "Post cancelled.");
}

export async function issueKeyAction(_prev: SocialFormState, formData: FormData): Promise<SocialFormState> {
  if (!(await canAccessEngineOwner())) return done(false, "Only the owner can issue a key.");
  const brands = formData.getAll("brand_slugs").map(String).filter(Boolean);
  const r = await ownerCall<{ key: string; grant: { app_slug: string } }>("POST", "grants", {
    app_slug: field(formData, "app_slug"), label: field(formData, "label"), brand_slugs: brands
  }, await who());
  if (!r.ok) return done(false, r.message);
  revalidatePath("/social");
  return done(true, `Key for ${r.data.grant.app_slug}. Copy it now: it is shown once. Save it in that app as SOCIAL_PUBLISHER_KEY.`, r.data.key);
}

const SETTINGS = new Set(["social_meta_app_id", "social_meta_app_secret", "social_meta_login_config_id", "social_google_client_id", "social_google_client_secret"]);

export async function saveSettingAction(_prev: SocialFormState, formData: FormData): Promise<SocialFormState> {
  if (!(await canAccessEngineOwner())) return done(false, "Only the owner can change this.");
  const saved: string[] = [];
  for (const [name, raw] of formData.entries()) {
    const value = String(raw).trim();
    // A blank field keeps what is saved; "clear_<name>" removes an optional setting (the login configuration).
    const clear = name.startsWith("clear_") && SETTINGS.has(name.slice(6));
    if (clear) {
      const r = await ownerCall("POST", "settings", { name: name.slice(6), value: "" }, await who());
      if (!r.ok) return done(false, r.message);
      saved.push(name.slice(6));
      continue;
    }
    if (!SETTINGS.has(name) || !value) continue;
    const r = await ownerCall("POST", "settings", { name, value }, await who());
    if (!r.ok) return done(false, r.message);
    saved.push(name);
  }
  revalidatePath("/social");
  return saved.length ? done(true, "Saved. Values are stored encrypted and are not shown again.") : done(false, "Nothing to save.");
}
