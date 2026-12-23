// SOCIAL PUBLISHER: one posting service for every app (owner, 2026-12-22). source-of-truth/social-publisher.md
//
// No app owns it. Apps call /v1 with their own key and reach only the brands the owner gave that key.
// The owner's dashboard (dashboard.unitedundergod.org/social) calls /owner from its server. The hourly run
// (pg_cron) calls /run. Facebook and Google send the browser to /meta/callback and /youtube/callback.
//
// verify_jwt is OFF on purpose: callers are apps with their own keys, the dashboard with the owner secret,
// the scheduler with the cron secret, and browsers returning from Facebook or Google with a signed state.
// Every route checks its own credential. Tokens are Vault secrets read through social_read_token and
// never returned, logged or put in an error.

import { createClient } from 'jsr:@supabase/supabase-js@2';
import {
  approvalHash, bearer, caption, channelStage, dayTaken, easternDay, grantAllows, grantBrandsProblem, HttpError, keepMediaKind, newAppKey, REEL_GIVE_UP_SECONDS,
  pyIsoUtc, safeReturn, scrub, sha256Hex, shapePost, signState, timingSafeEqual, verifyState,
  type BrandRow, type Grant, type PostInput,
} from './core.ts';
import {
  googleDialogUrl, metaDialogUrl, metaDiscover, ProviderError, realNet, reelStatus, ReelRefused, sendFacebook,
  sendInstagram, sendYouTube, shortTitle, youtubeDiscover, type DiscoveredAccount, type GoogleConfig, type MetaConfig,
} from './providers.ts';
import { asShared, LIBRARY_APPS, planAll, slotId, when as readTime, type Chan, type Piece, type Planned, type Shared } from './library.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const BASE = `${SUPABASE_URL}/functions/v1/social-publisher`;
const META_CALLBACK = `${BASE}/meta/callback`;
const YOUTUBE_CALLBACK = `${BASE}/youtube/callback`;
const STUCK_MINUTES = 30;

const db = createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false, autoRefreshToken: false } });

// ------------------------------------------------------------------ settings (Vault, cached a minute)

type Config = Record<string, string>;
let configCache: { at: number; cfg: Config } | null = null;

async function config(): Promise<Config> {
  if (configCache && Date.now() - configCache.at < 60_000) return configCache.cfg;
  const { data, error } = await db.rpc('social_get_config');
  if (error) throw new HttpError(503, 'Settings are unavailable.');
  configCache = { at: Date.now(), cfg: (data ?? {}) as Config };
  return configCache.cfg;
}

function metaConfig(cfg: Config): MetaConfig | null {
  if (!cfg.social_meta_app_id || !cfg.social_meta_app_secret) return null;
  return { appId: cfg.social_meta_app_id, appSecret: cfg.social_meta_app_secret, redirectUri: META_CALLBACK, loginConfigId: cfg.social_meta_login_config_id };
}

function googleConfig(cfg: Config): GoogleConfig | null {
  if (!cfg.social_google_client_id || !cfg.social_google_client_secret) return null;
  return { clientId: cfg.social_google_client_id, clientSecret: cfg.social_google_client_secret, redirectUri: YOUTUBE_CALLBACK };
}

// ------------------------------------------------------------------ helpers

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}

async function readBody(req: Request): Promise<Record<string, unknown>> {
  try {
    const v = await req.json();
    return v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {};
  } catch {
    return {};
  }
}

function must<T>(res: { data: T; error: { message: string } | null }, what: string): T {
  if (res.error) {
    console.error(`[social-publisher] ${what}: ${res.error.message}`);
    throw new HttpError(500, `Could not ${what}.`);
  }
  return res.data;
}

type Channel = {
  id: string; platform: string; external_id: string; parent_external_id: string | null; account_name: string | null;
  brand_slug: string | null; status: string; token_secret_id: string | null; token_kind: string | null;
  connected_at: string | null; updated_at: string; last_error: string | null; connected_by: string | null;
  auto_share?: boolean;
};
type Post = Record<string, any>;

const POST_COLUMNS = 'id,brand_slug,channel_id,platform,app_slug,source,external_ref,title,text,media_urls,hashtags,format,provider,status,scheduled_at,published_at,post_url,external_post_id,error_message,note,approved_by,approved_at,created_at,reel_pending,reel_sent_at,updated_at';

/** The fields an app sees, named as ChurchConnect's /api/publish named them. */
function publicPost(p: Post) {
  return {
    id: p.id, platform: p.platform, connection_id: p.channel_id, brand: p.brand_slug, content: p.text, title: p.title,
    media_urls: p.media_urls, hashtags: p.hashtags, format: p.format, provider: p.provider, status: p.status,
    scheduled_at: p.scheduled_at, published_at: p.published_at, post_url: p.post_url, external_post_id: p.external_post_id,
    error_message: p.error_message, note: p.note, approved_by: p.approved_by, approved_at: p.approved_at,
    external_ref: p.external_ref, source: p.source, created_at: p.created_at,
  };
}

function publicChannel(c: Channel) {
  return {
    id: c.id, platform: c.platform, account_id: c.external_id, account_name: c.account_name, brand: c.brand_slug,
    is_connected: c.status === 'connected', has_token: Boolean(c.token_secret_id), connected_at: c.connected_at,
    updated_at: c.updated_at,
  };
}

async function channelById(id: string): Promise<Channel | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return must(await db.from('social_channels').select('*').eq('id', id).maybeSingle(), 'read the channel') as Channel | null;
}

async function brandList(): Promise<BrandRow[]> {
  return must(await db.from('social_brands').select('slug,kind,managed_by_app,status'), 'read the brands') as BrandRow[];
}

// ------------------------------------------------------------------ who is calling

type Caller = { kind: 'owner'; who: string } | { kind: 'app'; grant: Grant & { id: string } };

async function ownerCaller(req: Request): Promise<Caller> {
  const secret = (await config()).social_owner_secret ?? '';
  const presented = bearer(req.headers.get('authorization'));
  if (!secret || !presented || !timingSafeEqual(presented, secret)) throw new HttpError(401, 'Owner access only.');
  const who = String(req.headers.get('x-owner') ?? '').slice(0, 120) || 'owner';
  return { kind: 'owner', who };
}

async function appCaller(req: Request): Promise<Caller> {
  const presented = bearer(req.headers.get('authorization'));
  if (presented.length < 24) throw new HttpError(401, 'Unknown publishing key.');
  const row = must(await db.from('social_app_grants').select('id,app_slug,brand_slugs,can_publish,revoked_at')
    .eq('key_hash', await sha256Hex(presented)).maybeSingle(), 'check the key') as (Grant & { id: string }) | null;
  if (!row || row.revoked_at) throw new HttpError(401, 'Unknown publishing key.');
  db.from('social_app_grants').update({ last_used_at: new Date().toISOString() }).eq('id', row.id).then(() => {});
  return { kind: 'app', grant: row };
}

/** A channel the caller may post to. Anything else reads as not found. */
async function usableChannel(caller: Caller, id: string): Promise<Channel> {
  const c = await channelById(String(id ?? '').trim());
  const ok = c && (caller.kind === 'owner'
    ? Boolean(c.brand_slug) && ['facebook', 'instagram', 'youtube'].includes(c.platform)
    : grantAllows(caller.grant, c));
  if (!c || !ok) throw new HttpError(404, 'That channel is not open to this caller.');
  if (c.status !== 'connected' || !c.token_secret_id) throw new HttpError(400, 'That channel is disconnected. Connect it again on the dashboard.');
  return c;
}

/** The brands whose posts this caller may see: a key sees only its own brands, never another key's. */
// deno-lint-ignore no-explicit-any
function scopeBrands(q: any, caller: Caller): any {
  return caller.kind === 'owner' ? q : q.in('brand_slug', caller.grant.brand_slugs.length ? caller.grant.brand_slugs : ['-']);
}

function callerSlug(caller: Caller): string {
  return caller.kind === 'owner' ? 'owner' : caller.grant.app_slug;
}

// ------------------------------------------------------------------ posting

async function dayConflict(channelId: string, when: Date): Promise<Post | null> {
  const lo = new Date(when.getTime() - 2 * 86400_000).toISOString();
  const hi = new Date(when.getTime() + 2 * 86400_000).toISOString();
  const rows = must(await db.from('social_posts').select('id,status,published_at,scheduled_at,created_at')
    .eq('channel_id', channelId).in('status', ['scheduled', 'publishing', 'published'])
    .or(`published_at.gte.${lo},scheduled_at.gte.${lo},created_at.gte.${lo}`), 'check the day') as Post[];
  return dayTaken(rows.filter((r) => {
    const t = r.published_at ?? r.scheduled_at ?? r.created_at;
    return t && t <= hi;
  }), when);
}

async function preview(caller: Caller, body: PostInput) {
  const channel = await usableChannel(caller, String(body.connection_id ?? body.channel_id ?? ''));
  const now = new Date();
  const post = await shapePost(body, channel, now);
  const when = post.scheduled_at ? new Date(post.scheduled_at) : now;
  const taken = await dayConflict(channel.id, when);
  return { ...post, account_name: channel.account_name, brand: channel.brand_slug, day: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(when), day_taken: Boolean(taken) };
}

async function createPost(caller: Caller, body: PostInput) {
  const app = callerSlug(caller);
  const ref = String(body.external_ref ?? '').trim().slice(0, 200) || null;
  if (ref) {
    const dup = must(await scopeBrands(db.from('social_posts').select(POST_COLUMNS).eq('app_slug', app).eq('external_ref', ref)
      .not('status', 'in', '(failed,cancelled)'), caller).limit(1).maybeSingle(), 'check for a duplicate') as Post | null;
    if (dup) return { post: publicPost(dup), duplicate: true };
  }
  const channel = await usableChannel(caller, String(body.connection_id ?? body.channel_id ?? ''));
  const now = new Date();
  const post = await shapePost(body, channel, now);
  const approvedBy = String(body.approved_by ?? '').trim();
  if (!approvedBy || approvedBy.length > 120) throw new HttpError(400, 'Name the person who approved this post (approved_by).');
  const presented = String(body.approved_hash ?? '').trim().toLowerCase();
  if (!presented || !timingSafeEqual(presented, post.approval_hash)) {
    throw new HttpError(409, 'This is not the post that was approved. Preview it again and approve what will go out.');
  }
  const when = post.scheduled_at ? new Date(post.scheduled_at) : now;
  if (await dayConflict(channel.id, when)) {
    throw new HttpError(409, `${channel.account_name ?? 'This channel'} already has a post that day (Eastern). One a day per channel.`);
  }
  const scheduled = Boolean(post.scheduled_at);
  const ins = await db.from('social_posts').insert({
    brand_slug: channel.brand_slug, channel_id: channel.id, platform: post.platform, app_slug: app,
    source: caller.kind === 'owner' ? 'owner' : `api:${app}`, external_ref: ref, title: post.title, text: post.text,
    media_urls: post.media_url ? [post.media_url] : null, hashtags: post.hashtags.length ? post.hashtags : null,
    format: post.format, provider: 'direct', status: scheduled ? 'scheduled' : 'publishing', scheduled_at: post.scheduled_at,
    approved_by: approvedBy, approval_hash: post.approval_hash, approved_at: now.toISOString(), attempts: scheduled ? 0 : 1,
    eastern_day: easternDay(when),
  }).select(POST_COLUMNS).single();
  if (ins.error) {
    const err = ins.error as { code?: string; message?: string; details?: string };
    const text = `${err.message ?? ''} ${err.details ?? ''}`;
    if (err.code === '23505' && text.includes('social_posts_one_a_day')) {
      // Another request took this channel's day a moment ago: the database holds the rule.
      throw new HttpError(409, `${channel.account_name ?? 'This channel'} already has a post that day (Eastern). One a day per channel.`);
    }
    if (err.code === '23505' && ref) {
      const dup = must(await db.from('social_posts').select(POST_COLUMNS).eq('app_slug', app).eq('brand_slug', channel.brand_slug ?? '')
        .eq('external_ref', ref).not('status', 'in', '(failed,cancelled)').limit(1).maybeSingle(), 'read the post') as Post | null;
      if (dup) return { post: publicPost(dup), duplicate: true };
    }
    must(ins, 'save the post');
  }
  const row = ins.data as Post;
  if (!scheduled) await deliver(row);
  const fresh = must(await db.from('social_posts').select(POST_COLUMNS).eq('id', row.id).single(), 'read the post') as Post;
  return { post: publicPost(fresh) };
}

async function publicMedia(url: string): Promise<string> {
  // Meta fetches media itself and does not follow redirects reliably: hand it the final address.
  try {
    const r = await fetch(url, { method: 'HEAD', redirect: 'follow' });
    if (r.status === 200) return keepMediaKind(url, r.url);
  } catch { /* keep the address we were given */ }
  return url;
}

/** Send one claimed post (status publishing) and record what happened on its row. Never throws. */
async function deliver(post: Post): Promise<'published' | 'pending' | 'failed'> {
  const fail = async (message: string) => {
    await db.from('social_posts').update({ status: 'failed', published_at: null, error_message: message.slice(0, 500), updated_at: new Date().toISOString() }).eq('id', post.id);
    return 'failed' as const;
  };
  const channel = await channelById(post.channel_id).catch(() => null);
  if (!channel || channel.status !== 'connected') return fail('This channel is not connected. Connect it again on the dashboard.');
  // Approved for one brand: never sent after the channel was moved to another (or taken off every brand).
  if (channel.brand_slug !== post.brand_slug) return fail('This channel was moved to another brand after the post was approved. Nothing was sent.');
  const tok = await db.rpc('social_read_token', { p_channel: channel.id });
  const token = typeof tok.data === 'string' ? tok.data : '';
  if (!token) return fail('This channel has no sign-in. Connect it again on the dashboard.');
  try {
    const media = await Promise.all((post.media_urls ?? []).map((u: string) => publicMedia(u)));
    const text = caption(post.text, post.hashtags);
    let result;
    if (post.platform === 'facebook') result = await sendFacebook(realNet, channel.external_id, token, text, media, post.format === 'reel');
    else if (post.platform === 'instagram') result = await sendInstagram(realNet, channel.external_id, token, text, media);
    else if (post.platform === 'youtube') {
      const g = googleConfig(await config());
      if (!g) return fail('YouTube is not set up on the dashboard yet.');
      const video = media.find((u: string) => u.split('?', 1)[0].toLowerCase().endsWith('.mp4'));
      if (!video) return fail('YouTube needs a video.');
      result = await sendYouTube(realNet, g, token, video, shortTitle(post.title ?? post.text), text);
    } else return fail(`${post.platform} is not a channel this service posts to.`);
    const pending = Boolean(result.pending);
    const now = new Date().toISOString();
    const receipt = {
      status: pending ? 'publishing' : 'published', published_at: pending ? null : now,
      external_post_id: result.external_post_id, post_url: result.post_url, error_message: null, note: result.note ?? null,
      reel_pending: pending, reel_sent_at: pending ? now : null, updated_at: now,
    };
    // The platform already has the post: keep trying to write the receipt rather than leave the row looking
    // unfinished (the hourly run would then mark a published post failed).
    for (let attempt = 1; ; attempt++) {
      const { error } = await db.from('social_posts').update(receipt).eq('id', post.id);
      if (!error) break;
      console.error(`[social-publisher] receipt write ${attempt} failed for ${post.id}: ${error.message}`);
      if (attempt >= 4) break;
      await new Promise((r) => setTimeout(r, 500 * attempt));
    }
    return pending ? 'pending' : 'published';
  } catch (e) {
    const name = post.platform[0].toUpperCase() + post.platform.slice(1);
    const msg = e instanceof ProviderError ? `${name}: ${scrub(e.message, token)}` : `Could not reach ${name} (${(e as Error).name}).`;
    return fail(msg);
  }
}

// ------------------------------------------------------------------ the hourly run

async function run(limit = 20) {
  const now = Date.now();
  const out = { published: 0, failed: 0, pending: 0, reels_confirmed: 0, reels_failed: 0, stuck: 0 };

  // Reels Facebook was still processing when they were sent.
  const reels = must(await db.from('social_posts').select('id,channel_id,external_post_id,reel_sent_at,created_at')
    .eq('status', 'publishing').eq('reel_pending', true).limit(50), 'read pending Reels') as Post[];
  for (const r of reels) {
    const tok = await db.rpc('social_read_token', { p_channel: r.channel_id });
    const token = typeof tok.data === 'string' ? tok.data : '';
    let message: string | null = null;
    let state = 'pending';
    if (!token) message = 'The channel was disconnected before Facebook finished the Reel.';
    else {
      try { state = await reelStatus(realNet, String(r.external_post_id), token); } catch (e) {
        if (e instanceof ReelRefused) message = scrub(e.message, token);
      }
    }
    const stamp = new Date().toISOString();
    if (state === 'complete') {
      await db.from('social_posts').update({ status: 'published', published_at: stamp, reel_pending: false, error_message: null, updated_at: stamp }).eq('id', r.id);
      out.reels_confirmed++;
      continue;
    }
    const sent = Date.parse(r.reel_sent_at ?? r.created_at);
    if (message === null && now - sent < REEL_GIVE_UP_SECONDS * 1000) continue;
    await db.from('social_posts').update({ status: 'failed', published_at: null, reel_pending: false, error_message: message ?? 'Facebook did not finish processing this Reel.', updated_at: stamp }).eq('id', r.id);
    out.reels_failed++;
  }

  // A send that started and never finished is marked, not retried: retrying could post twice.
  // outcome_unknown keeps the library share from sending it again (library.ts asShared).
  const stuck = must(await db.from('social_posts').update({
    status: 'failed', outcome_unknown: true, error_message: 'The send did not finish. Check the channel before posting it again.', updated_at: new Date().toISOString(),
  }).eq('status', 'publishing').eq('reel_pending', false).lt('updated_at', new Date(now - STUCK_MINUTES * 60_000).toISOString())
    .select('id'), 'mark unfinished sends') as Post[];
  out.stuck = stuck.length;

  // New library pieces for the channels that share automatically: queued due now, so this run sends them.
  let library: unknown = null;
  try {
    library = await libraryShare(new Date(now));
  } catch (e) {
    console.error(`[social-publisher] library share: ${(e as Error).message}`);
    library = { error: 'The library share did not run this hour.' };
  }

  const due = must(await db.rpc('social_claim_due', { p_limit: limit }), 'claim due posts') as Post[];
  for (const p of due) {
    const r = await deliver(p);
    out[r === 'published' ? 'published' : r === 'pending' ? 'pending' : 'failed']++;
  }
  return { success: true, ...out, library };
}

// ------------------------------------------------------------------ the library share (library.ts)

const SHARED_COLUMNS = 'channel_id,library_ref,status,slot,source,hidden,format,media_urls,created_at,scheduled_at,published_at,outcome_unknown';
// ChurchConnect's company posts (church_id platform:churchconnect) count too while its Super Admin can still post to
// the company Pages by hand: a Page's day used there is not used again here. Read only. Remove at cutover step 5.
const CC_OWNER = 'platform:churchconnect';
const DAY = 86400_000;

type LibChannel = Chan & { external_id: string };

async function libraryInputs(now: Date) {
  const iso = (ms: number) => new Date(ms).toISOString();
  const t = now.getTime();
  const [chans, pieces, own, ccPosts, ccConns] = await Promise.all([
    db.from('social_channels').select('id,platform,external_id,brand_slug,account_name,status,token_secret_id,auto_share'),
    db.from('lpl_articles').select('id,app,section,slug,kind,title,excerpt,seo_description,social_post,social_line,social_versions,reel_url,published_at,publish_at')
      .eq('status', 'published').in('app', LIBRARY_APPS)
      .or(`and(published_at.gte.${iso(t - 2 * DAY)},published_at.lte.${iso(t)}),and(published_at.is.null,publish_at.gte.${iso(t - 2 * DAY)},publish_at.lte.${iso(t)})`)
      .limit(200),
    db.from('social_posts').select(SHARED_COLUMNS)
      .or(`created_at.gte.${iso(t - 21 * DAY)},scheduled_at.gte.${iso(t - 3 * DAY)},published_at.gte.${iso(t - 3 * DAY)}`),
    db.from('cc_social_media_posts').select('doc').eq('doc->>church_id', CC_OWNER)
      .or(`doc->>created_at.gte.${iso(t - 21 * DAY)},doc->>scheduled_at.gte.${iso(t - 3 * DAY)},doc->>published_at.gte.${iso(t - 3 * DAY)}`),
    db.from('cc_social_media_connections').select('id,doc').eq('doc->>church_id', CC_OWNER),
  ]);
  const channels = must(chans, 'read channels') as LibChannel[];
  const byAccount = new Map(channels.map((c) => [`${c.platform}|${c.external_id}`, c.id]));
  const ccChannel = new Map<string, string>();
  for (const r of (must(ccConns, 'read ChurchConnect channels') ?? []) as { id: string; doc: Record<string, string> }[]) {
    const mine = byAccount.get(`${r.doc.platform}|${r.doc.account_id}`);
    if (mine) { ccChannel.set(String(r.id), mine); ccChannel.set(String(r.doc.id ?? r.id), mine); }
  }
  const rows: Shared[] = [
    ...((must(own, 'read posts') ?? []) as unknown as (Omit<Shared, 'connection_id'> & { channel_id: string; outcome_unknown: boolean })[])
      .map((r) => asShared({ ...r, connection_id: r.channel_id })),
    ...((must(ccPosts, 'read ChurchConnect posts') ?? []) as { doc: Record<string, any> }[])
      .map(({ doc }) => ({ ...doc, connection_id: ccChannel.get(String(doc.connection_id)) ?? null } as Shared))
      .filter((r) => r.connection_id),
  ];
  const latest = (r: Shared) => Math.max(...[r.created_at, r.scheduled_at, r.published_at].map((v) => readTime(v)?.getTime() ?? 0));
  const recent = rows.filter((r) => latest(r) >= t - 3 * DAY);
  const turns = rows.filter((r) => r.library_ref && (readTime(r.created_at)?.getTime() ?? 0) >= t - 21 * DAY);
  const live = ((must(pieces, 'read the library') ?? []) as Piece[])
    .map((p) => ({ ...p, published_at: p.published_at ?? p.publish_at }))
    .sort((a, b) => (readTime(b.published_at)?.getTime() ?? 0) - (readTime(a.published_at)?.getTime() ?? 0));
  return { channels, pieces: live, recent, turns };
}

/** Queue the library pieces due now on the channels that share automatically. dryRun returns the plan only. */
async function libraryShare(now: Date, opts: { dryRun?: boolean; allChannels?: boolean } = {}) {
  const input = await libraryInputs(now);
  const channels = opts.allChannels ? input.channels.map((c) => ({ ...c, auto_share: true })) : input.channels;
  if (!channels.some((c) => c.auto_share)) return { planned: 0, note: 'No channel shares library pieces automatically.' };
  const plan: Planned[] = planAll(input.pieces, channels, input.recent, input.turns, now);
  if (opts.dryRun) return { at: now.toISOString(), planned: plan.length, plan };
  const queued: string[] = [];
  for (const it of plan) {
    const ch = channels.find((c) => c.id === it.connection_id)!;
    const media = it.media_urls ?? null;
    const row = {
      id: await slotId(it.slot_key), brand_slug: ch.brand_slug, channel_id: ch.id, platform: it.platform, app_slug: 'library',
      source: 'library', library_ref: it.library_ref, slot: it.slot ?? null, title: it.title ?? null, text: it.text,
      media_urls: media, hashtags: null, format: it.format ?? null, provider: 'direct', status: 'scheduled',
      scheduled_at: now.toISOString(), approved_by: 'library share (owner, 2026-11-24)', approved_at: now.toISOString(),
      approval_hash: await approvalHash({ connection_id: ch.id, text: it.text, title: it.title ?? null, media_url: media?.[0] ?? null, hashtags: [], format: it.format ?? null, scheduled_at: pyIsoUtc(now) }),
      attempts: 0, eastern_day: easternDay(now),
    };
    const { error } = await db.from('social_posts').insert(row);
    if (error) {
      // 23505: an overlapping run already queued this slot, or the channel's day was taken a moment ago.
      if ((error as { code?: string }).code !== '23505') console.error(`[social-publisher] library insert: ${error.message}`);
      continue;
    }
    queued.push(`${ch.account_name ?? ch.id} (${it.platform})`);
  }
  return { planned: queued.length, channels: queued };
}

// ------------------------------------------------------------------ connect (owner)

async function startConnect(caller: Caller, body: Record<string, unknown>) {
  const cfg = await config();
  const provider = String(body.provider ?? '');
  const state = await signState({ p: provider === 'youtube' ? 'youtube' : 'meta', u: caller.kind === 'owner' ? caller.who : 'owner', r: safeReturn(String(body.return_to ?? '')) }, cfg.social_state_secret ?? '', new Date());
  if (provider === 'meta') {
    const m = metaConfig(cfg);
    if (!m) throw new HttpError(503, 'Add the Meta app ID and secret on the dashboard first.');
    return { oauth_url: metaDialogUrl(m, state), callback: META_CALLBACK };
  }
  if (provider === 'youtube') {
    const g = googleConfig(cfg);
    if (!g) throw new HttpError(503, 'Add the Google client ID and secret on the dashboard first.');
    return { oauth_url: googleDialogUrl(g, state), callback: YOUTUBE_CALLBACK };
  }
  throw new HttpError(400, "provider is 'meta' or 'youtube'.");
}

async function saveDiscovered(accounts: DiscoveredAccount[], by: string): Promise<number> {
  let saved = 0;
  for (const a of accounts) {
    const now = new Date().toISOString();
    const existing = must(await db.from('social_channels').select('id').eq('platform', a.platform).eq('external_id', a.external_id).maybeSingle(), 'read the channel') as { id: string } | null;
    const fields = {
      platform: a.platform, external_id: a.external_id, parent_external_id: a.parent_external_id, account_name: a.account_name,
      status: 'connected', token_kind: a.platform === 'youtube' ? 'refresh' : 'page', connected_by: by, connected_at: now,
      last_error: null, updated_at: now,
    };
    const row = existing
      ? must(await db.from('social_channels').update(fields).eq('id', existing.id).select('id').single(), 'update the channel') as { id: string }
      : must(await db.from('social_channels').insert(fields).select('id').single(), 'save the channel') as { id: string };
    must(await db.rpc('social_store_token', { p_channel: row.id, p_token: a.token }), 'store the sign-in');
    saved++;
  }
  return saved;
}

async function callback(req: Request, provider: 'meta' | 'youtube'): Promise<Response> {
  const url = new URL(req.url);
  const cfg = await config();
  const claims = await verifyState(url.searchParams.get('state') ?? '', cfg.social_state_secret ?? '', new Date());
  const back = (params: Record<string, string>) => {
    const target = new URL(safeReturn(claims?.r));
    for (const [k, v] of Object.entries(params)) target.searchParams.set(k, v);
    return Response.redirect(target.toString(), 302);
  };
  if (!claims || claims.p !== provider) return back({ connect_error: 'expired' });
  if (url.searchParams.get('error')) return back({ connect_error: 'denied' });
  const code = url.searchParams.get('code') ?? '';
  if (!code) return back({ connect_error: 'missing_code' });
  try {
    let accounts: DiscoveredAccount[];
    if (provider === 'meta') {
      const m = metaConfig(cfg);
      if (!m) return back({ connect_error: 'not_configured' });
      accounts = await metaDiscover(realNet, m, code);
    } else {
      const g = googleConfig(cfg);
      if (!g) return back({ connect_error: 'not_configured' });
      accounts = await youtubeDiscover(realNet, g, code);
    }
    if (!accounts.length) return back({ connect_error: 'no_accounts' });
    const n = await saveDiscovered(accounts, claims.u);
    return back({ connected: provider, count: String(n) });
  } catch (e) {
    console.error(`[social-publisher] ${provider} callback failed: ${(e as Error).name}`);
    return back({ connect_error: e instanceof ProviderError ? 'refused' : 'error' });
  }
}

// ------------------------------------------------------------------ owner

const SETTABLE = ['social_meta_app_id', 'social_meta_app_secret', 'social_meta_login_config_id', 'social_google_client_id', 'social_google_client_secret'];

async function overview() {
  const cfg = await config();
  const [brands, channels, grants, posts, published] = await Promise.all([
    db.from('social_brands').select('*').order('name'),
    db.from('social_channels').select('id,platform,external_id,parent_external_id,account_name,brand_slug,status,token_secret_id,connected_at,connected_by,updated_at,last_error,auto_share').order('account_name'),
    db.from('social_app_grants').select('id,app_slug,label,brand_slugs,can_publish,can_manage_channels,created_by,created_at,revoked_at,last_used_at').order('created_at', { ascending: false }),
    db.from('social_posts').select(POST_COLUMNS).order('created_at', { ascending: false }).limit(100),
    db.from('social_posts').select('channel_id').eq('status', 'published'),
  ]);
  const tested = new Set((must(published, 'read posts') as { channel_id: string }[]).map((p) => p.channel_id));
  return {
    brands: must(brands, 'read brands'),
    channels: (must(channels, 'read channels') as unknown as Channel[]).map((c) => ({
      ...publicChannel(c), parent_account_id: c.parent_external_id, connected_by: c.connected_by, last_error: c.last_error,
      auto_share: Boolean(c.auto_share),
      stage: channelStage(c, tested.has(c.id)),
    })),
    grants: must(grants, 'read keys'),
    posts: (must(posts, 'read posts') as Post[]).map((p) => ({ ...publicPost(p), app: p.app_slug })),
    setup: {
      meta_configured: Boolean(metaConfig(cfg)), google_configured: Boolean(googleConfig(cfg)),
      meta_callback: META_CALLBACK, youtube_callback: YOUTUBE_CALLBACK,
    },
  };
}

async function ownerRoute(req: Request, caller: Caller, parts: string[]): Promise<Response> {
  const [a, b, c] = parts;
  const body = req.method === 'POST' ? await readBody(req) : {};
  if (req.method === 'GET' && a === 'overview') return json(await overview());
  if (req.method === 'GET' && a === 'library') {
    // What the library share would queue: now, or at a given time, optionally as if every channel shared.
    const q = new URL(req.url).searchParams;
    const at = q.get('at') ? new Date(String(q.get('at'))) : new Date();
    if (Number.isNaN(at.getTime())) throw new HttpError(400, 'at must be a date and time.');
    return json(await libraryShare(at, { dryRun: true, allChannels: q.get('all') === '1' }));
  }
  if (req.method !== 'POST') throw new HttpError(405, 'Use POST.');
  if (a === 'connect') return json(await startConnect(caller, body));
  if (a === 'preview') return json(await preview(caller, body as PostInput));
  if (a === 'posts' && !b) return json(await createPost(caller, body as PostInput));
  if (a === 'posts' && c === 'cancel') {
    const rows = must(await db.from('social_posts').update({ status: 'cancelled', updated_at: new Date().toISOString() }).eq('id', b).eq('status', 'scheduled').select('id'), 'cancel the post') as Post[];
    if (!rows.length) throw new HttpError(409, 'Only a scheduled post can be cancelled.');
    return json({ success: true });
  }
  if (a === 'settings') {
    const name = String(body.name ?? '');
    if (!SETTABLE.includes(name)) throw new HttpError(400, 'Unknown setting.');
    must(await db.rpc('social_set_config', { p_name: name, p_value: String(body.value ?? '').trim() }), 'save the setting');
    configCache = null;
    return json({ success: true });
  }
  if (a === 'brands') {
    const slug = String(body.slug ?? '').trim().toLowerCase();
    const kind = String(body.kind ?? '');
    if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(slug) || !String(body.name ?? '').trim()) throw new HttpError(400, 'A brand needs a slug and a name.');
    if (!['commercial', 'nonprofit', 'tenant'].includes(kind)) throw new HttpError(400, 'kind is commercial, nonprofit or tenant.');
    const row = {
      slug, name: String(body.name).trim().slice(0, 120), kind, legal_entity: String(body.legal_entity ?? '').trim() || null,
      managed_by_app: kind === 'tenant' ? String(body.managed_by_app ?? '').trim() || null : null,
      guide_url: String(body.guide_url ?? '').trim() || null, status: ['active', 'planned', 'retired'].includes(String(body.status)) ? body.status : 'active',
      note: String(body.note ?? '').trim() || null, updated_at: new Date().toISOString(),
    };
    if (kind === 'tenant' && !row.managed_by_app) throw new HttpError(400, 'A tenant brand names the app that manages it.');
    return json({ brand: must(await db.from('social_brands').upsert(row).select('*').single(), 'save the brand') });
  }
  if (a === 'channels' && b && c === 'assign') {
    const ch = await channelById(b);
    if (!ch) throw new HttpError(404, 'Channel not found.');
    const brand = body.brand_slug ? String(body.brand_slug) : null;
    if (brand && !(await brandList()).some((x) => x.slug === brand)) throw new HttpError(400, 'Unknown brand.');
    must(await db.from('social_channels').update({ brand_slug: brand, updated_at: new Date().toISOString() }).eq('id', b), 'assign the channel');
    // Posts approved for the old brand do not go out under the new one.
    let stale = db.from('social_posts').update({ status: 'cancelled', error_message: 'The channel was moved to another brand.', updated_at: new Date().toISOString() })
      .eq('channel_id', b).eq('status', 'scheduled');
    stale = brand ? stale.neq('brand_slug', brand) : stale;
    const cancelled = must(await stale.select('id'), 'cancel posts for the old brand') as Post[];
    return json({ success: true, cancelled: cancelled.length });
  }
  if (a === 'channels' && b && c === 'auto_share') {
    const ch = await channelById(b);
    if (!ch) throw new HttpError(404, 'Channel not found.');
    const on = body.on === true;
    if (on && (!ch.brand_slug || ch.status !== 'connected')) throw new HttpError(400, 'Assign the channel to a brand and connect it first.');
    must(await db.from('social_channels').update({ auto_share: on, updated_at: new Date().toISOString() }).eq('id', b), 'change sharing');
    return json({ success: true, auto_share: on });
  }
  if (a === 'channels' && b && c === 'disconnect') {
    if (!(await channelById(b))) throw new HttpError(404, 'Channel not found.');
    must(await db.rpc('social_drop_token', { p_channel: b }), 'disconnect the channel');
    return json({ success: true });
  }
  if (a === 'grants' && !b) {
    const app = String(body.app_slug ?? '').trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9_-]{1,40}$/.test(app)) throw new HttpError(400, 'Name the app (its registry slug).');
    const wanted = Array.isArray(body.brand_slugs) ? [...new Set(body.brand_slugs.map(String))] : [];
    const problem = grantBrandsProblem(app, wanted, await brandList());
    if (problem) throw new HttpError(400, problem);
    const key = newAppKey();
    const row = must(await db.from('social_app_grants').insert({
      app_slug: app, label: String(body.label ?? '').trim() || null, key_hash: await sha256Hex(key), brand_slugs: wanted,
      can_publish: true, can_manage_channels: false, created_by: caller.kind === 'owner' ? caller.who : null,
    }).select('id,app_slug,brand_slugs').single(), 'save the key');
    return json({ grant: row, key, note: 'Shown once. Save it in the app as SOCIAL_PUBLISHER_KEY.' });
  }
  if (a === 'grants' && b && c === 'revoke') {
    must(await db.from('social_app_grants').update({ revoked_at: new Date().toISOString() }).eq('id', b).is('revoked_at', null), 'revoke the key');
    return json({ success: true });
  }
  throw new HttpError(404, 'Not found.');
}

// ------------------------------------------------------------------ apps

async function appRoute(req: Request, caller: Caller & { kind: 'app' }, parts: string[]): Promise<Response> {
  const [a, b] = parts;
  if (req.method === 'GET' && a === 'channels') {
    const rows = must(await db.from('social_channels').select('*').in('brand_slug', caller.grant.brand_slugs.length ? caller.grant.brand_slugs : ['-']), 'read channels') as Channel[];
    return json({ app: caller.grant.app_slug, providers: ['direct'], channels: rows.filter((c) => grantAllows(caller.grant, c)).map(publicChannel) });
  }
  if (req.method === 'POST' && a === 'preview') return json(await preview(caller, await readBody(req) as PostInput));
  if (req.method === 'POST' && a === 'posts' && !b) return json(await createPost(caller, await readBody(req) as PostInput));
  if (req.method === 'GET' && a === 'posts' && !b) {
    const rows = must(await scopeBrands(db.from('social_posts').select(POST_COLUMNS).eq('app_slug', caller.grant.app_slug), caller)
      .order('created_at', { ascending: false }).limit(100), 'read posts') as Post[];
    return json({ posts: rows.map(publicPost) });
  }
  if (req.method === 'GET' && a === 'posts' && b) {
    const row = /^[0-9a-f-]{36}$/i.test(b)
      ? must(await scopeBrands(db.from('social_posts').select(POST_COLUMNS).eq('id', b).eq('app_slug', caller.grant.app_slug), caller).maybeSingle(), 'read the post') as Post | null
      : null;
    if (!row) throw new HttpError(404, 'Post not found.');
    return json({ post: publicPost(row) });
  }
  throw new HttpError(404, 'Not found.');
}

// ------------------------------------------------------------------ router

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const i = url.pathname.indexOf('social-publisher');
  const parts = (i >= 0 ? url.pathname.slice(i + 'social-publisher'.length) : url.pathname).split('/').filter(Boolean);
  try {
    const [head, ...rest] = parts;
    if (!head || head === 'health') {
      const cfg = await config();
      return json({ ok: true, service: 'social-publisher', meta_configured: Boolean(metaConfig(cfg)), google_configured: Boolean(googleConfig(cfg)) });
    }
    if (req.method === 'GET' && head === 'meta' && rest[0] === 'callback') return await callback(req, 'meta');
    if (req.method === 'GET' && head === 'youtube' && rest[0] === 'callback') return await callback(req, 'youtube');
    if (req.method === 'POST' && head === 'run') {
      const secret = (await config()).social_cron_secret ?? '';
      const presented = bearer(req.headers.get('authorization'));
      if (!secret || !presented || !timingSafeEqual(presented, secret)) throw new HttpError(401, 'Scheduler only.');
      return json(await run());
    }
    if (head === 'owner') return await ownerRoute(req, await ownerCaller(req), rest);
    if (head === 'v1') return await appRoute(req, await appCaller(req) as Caller & { kind: 'app' }, rest);
    throw new HttpError(404, 'Not found.');
  } catch (e) {
    if (e instanceof HttpError) return json({ detail: e.message }, e.status);
    console.error(`[social-publisher] ${(e as Error).name}: ${scrub(String((e as Error).message))}`);
    return json({ detail: 'Something went wrong.' }, 500);
  }
});
