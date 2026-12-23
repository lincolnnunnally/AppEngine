// SHARED EMAIL: one sending service and one do-not-contact list for every app (owner, 2026-12-23).
// source-of-truth/shared-email.md
//
// verify_jwt is OFF on purpose: apps call with their own key, the scheduler with the cron secret, and mail apps
// and people reach /u/<token> from an email. Every route checks its own credential.

import { createClient } from 'jsr:@supabase/supabase-js@2';
import {
  bearer, cleanEmail, deliver, HttpError, resendPayload, sha256Hex, shapeMail, stopToken, timingSafeEqual, type Grant,
} from './core.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const RESEND_KEY = Deno.env.get('RESEND_API_KEY') ?? '';
const BASE = `${SUPABASE_URL}/functions/v1/shared-email`;
// Supabase serves function HTML as plain text, so the page a person sees is App Engine's.
const STOP_PAGE = 'https://appengine.unitedundergod.org/email/stop';

const db = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}

function go(url: string): Response {
  return new Response(null, { status: 303, headers: { Location: url, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
}

function must<T>(res: { data: T; error: { message: string } | null }, what: string): T {
  if (res.error) {
    console.error(`[shared-email] ${what}: ${res.error.message}`);
    throw new HttpError(503, `Could not ${what}.`);
  }
  return res.data;
}

async function readBody(req: Request): Promise<Record<string, unknown>> {
  const v = await req.json().catch(() => null);
  return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
}

async function appGrant(req: Request): Promise<Grant> {
  const key = bearer(req.headers.get('authorization'));
  if (key.length < 24) throw new HttpError(401, 'Unknown email key.');
  const row = must(await db.from('mail_app_grants').select('id,app_slug,from_email,from_name,reply_to,postal_address,daily_limit,revoked_at')
    .eq('key_hash', await sha256Hex(key)).maybeSingle(), 'check the key') as Grant | null;
  if (!row || row.revoked_at) throw new HttpError(401, 'Unknown email key.');
  await db.from('mail_app_grants').update({ last_used_at: new Date().toISOString() }).eq('id', row.id);
  return row;
}

const SEND_COLUMNS = 'id,kind,status,detail,provider_id,external_ref,created_at';

/** The stopped people among these. A read that fails throws, so nobody is emailed on a guess. */
async function stopped(people: { email: string; opted_in_at?: string | null }[]) {
  return must(await db.rpc('mail_stopped', { p_people: people }), 'read the do-not-contact list') as { email: string; reason: string }[];
}

async function send(grant: Grant, body: Record<string, unknown>) {
  const mail = shapeMail(body, grant, new Date());
  if (!RESEND_KEY) throw new HttpError(503, 'The mail service is not set up.');
  const earlier = () => db.from('mail_sends').select(SEND_COLUMNS).eq('app_slug', grant.app_slug)
    .eq('external_ref', mail.external_ref).neq('status', 'failed').maybeSingle();
  const dup = must(await earlier(), 'check for a duplicate');
  if (dup) return { send: dup, duplicate: true };

  // Only marketing is stopped by the list. Receipts, sign-in links and answers still go (owner, 2026-12-05).
  const stop = mail.kind === 'marketing' ? (await stopped([{ email: mail.to, opted_in_at: mail.opted_in_at }]))[0] : undefined;
  if (!stop) {
    const since = new Date(Date.now() - 86400_000).toISOString();
    const used = await db.from('mail_sends').select('id', { count: 'exact', head: true })
      .eq('app_slug', grant.app_slug).neq('status', 'stopped').gte('created_at', since);
    must(used, 'count today\'s email');
    if ((used.count ?? 0) >= grant.daily_limit) throw new HttpError(429, `This app has reached its limit of ${grant.daily_limit} emails a day.`);
  }
  const ins = await db.from('mail_sends').insert({
    app_slug: grant.app_slug, kind: mail.kind, to_email: mail.to, subject: mail.subject, external_ref: mail.external_ref,
    status: stop ? 'stopped' : 'sending', detail: stop ? `On the do-not-contact list (${stop.reason}).` : null,
  }).select(`${SEND_COLUMNS},stop_token`).single();
  if (ins.error && (ins.error as { code?: string }).code === '23505') {
    return { send: must(await earlier(), 'read the email'), duplicate: true };
  }
  const { stop_token, ...row } = must(ins, 'save the email') as unknown as Record<string, unknown> & { id: string; stop_token: string };
  if (stop) return { send: row };
  const out = await deliver(fetch, RESEND_KEY, resendPayload(mail, grant, `${BASE}/u/${stop_token}`), row.id);
  const change = { status: out.status, provider_id: out.id, detail: out.detail, updated_at: new Date().toISOString() };
  const saved = await db.from('mail_sends').update(change).eq('id', row.id);
  if (saved.error) console.error(`[shared-email] outcome not saved for ${row.id}: ${saved.error.message}`);
  return { send: { ...row, ...change } };
}

/** Opening the link stops nothing (mail scanners open links). The button, or the mail app's own, does. */
async function unsubscribe(req: Request, token: string): Promise<Response> {
  if (req.method === 'GET' || req.method === 'HEAD') return go(`${STOP_PAGE}?t=${token}`);
  if (req.method !== 'POST') throw new HttpError(405, 'Use POST.');
  const fromPage = new URL(req.url).searchParams.get('page') === '1';
  try {
    const row = must(await db.from('mail_sends').select('to_email,app_slug').eq('stop_token', token).maybeSingle(), 'find the email') as { to_email: string; app_slug: string } | null;
    if (!row) return fromPage ? go(`${STOP_PAGE}?r=missing`) : json({ error: 'That link did not work.' }, 404);
    must(await db.rpc('mail_stop', { p_email: row.to_email, p_reason: 'opt_out', p_source: `shared_email:${row.app_slug}` }), 'save the stop');
    return fromPage ? go(`${STOP_PAGE}?r=done`) : json({ ok: true });
  } catch (e) {
    if (fromPage) return go(`${STOP_PAGE}?t=${token}&r=retry`);
    throw e;
  }
}

/** Everyone who marked any of our email as spam goes on the shared list. Bounces stay with Resend, which already refuses them. */
async function sync(): Promise<{ complaints: number; added: number }> {
  let complaints = 0, added = 0, after = '';
  for (let page = 0; page < 50; page++) {
    const res = await fetch(`https://api.resend.com/suppressions?origin=complaint&limit=100${after ? `&after=${after}` : ''}`,
      { headers: { Authorization: `Bearer ${RESEND_KEY}` }, signal: AbortSignal.timeout(12_000) });
    if (!res.ok) throw new HttpError(502, `Mail service ${res.status} reading complaints.`);
    const body = await res.json() as { has_more?: boolean; data?: { id: string; email: string; created_at: string }[] };
    const rows = (body.data ?? []).map((r) => ({ ...r, email: cleanEmail(r.email) })).filter((r) => r.email);
    complaints += rows.length;
    const known = new Set(rows.length ? (await stopped(rows.map((r) => ({ email: r.email })))).map((r) => r.email) : []);
    for (const r of rows.filter((x) => !known.has(x.email))) {
      must(await db.rpc('mail_stop', { p_email: r.email, p_reason: 'complaint', p_source: 'shared_email:complaint', p_at: r.created_at }), 'save a complaint');
      added++;
    }
    after = body.data?.at(-1)?.id ?? '';
    if (!body.has_more || !after) return { complaints, added };
  }
  throw new HttpError(500, 'Too many complaint pages.');
}

Deno.serve(async (req) => {
  try {
    const path = new URL(req.url).pathname.replace(/^\/(functions\/v1\/)?shared-email/, '').replace(/\/+$/, '') || '/';
    if (path === '/health') return json({ ok: Boolean(RESEND_KEY), service: 'shared-email' });
    if (path.startsWith('/u/')) {
      const token = stopToken(path);
      if (!token) throw new HttpError(404, 'That link did not work.');
      return await unsubscribe(req, token);
    }
    if (req.method !== 'POST') throw new HttpError(404, 'Not found.');
    if (path === '/sync') {
      const secret = must(await db.rpc('mail_cron_secret'), 'read the settings') as string | null;
      if (!secret || !timingSafeEqual(bearer(req.headers.get('authorization')), secret)) throw new HttpError(401, 'Scheduler only.');
      return json({ ok: true, ...await sync() });
    }
    const grant = await appGrant(req);
    const body = await readBody(req);
    if (path === '/v1/send') return json(await send(grant, body));
    if (path === '/v1/stop') {
      const email = cleanEmail(body.email);
      if (!email) throw new HttpError(400, 'Give one full email address.');
      must(await db.rpc('mail_stop', { p_email: email, p_reason: 'opt_out', p_source: `shared_email:${grant.app_slug}` }), 'save the stop');
      return json({ ok: true });
    }
    throw new HttpError(404, 'Not found.');
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error('[shared-email]', e instanceof Error ? e.message : e);
    return json({ error: 'Something went wrong.' }, 500);
  }
});
