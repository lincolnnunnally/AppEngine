// Social Publisher: the rules, with no network and no database, so they can be tested in Node.
//
// Carried over from ChurchConnect (backend/routes/publish_api.py, meta_connect.py,
// utils/library_share.py, routes/social_engagement.py) with the same behavior. In particular the
// approval hash is computed byte-for-byte the way ChurchConnect computes it, so a hash an app got
// from ChurchConnect's /api/publish/preview is accepted here and the other way round.
// See source-of-truth/social-publisher.md.

export const PLATFORMS = ['facebook', 'instagram', 'youtube'] as const;
export type Platform = (typeof PLATFORMS)[number];
export const PROVIDERS = ['direct'];

export const TEXT_MAX: Record<Platform, number> = { facebook: 63206, instagram: 2200, youtube: 5000 };
export const HASHTAG_MAX: Record<Platform, number> = { facebook: 30, instagram: 30, youtube: 15 };
export const TITLE_MAX = 100;
export const IMAGE_EXT = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];
export const VIDEO_EXT = ['.mp4', '.mov'];
export const STATE_TTL_SECONDS = 15 * 60;
export const REEL_GIVE_UP_SECONDS = 6 * 3600;

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function firstMedia(urls: unknown, exts: string[]): string | null {
  for (const u of Array.isArray(urls) ? urls : []) {
    if (typeof u === 'string' && exts.some((e) => u.split('?', 1)[0].toLowerCase().endsWith(e))) return u;
  }
  return null;
}

/**
 * The address to hand the platform after following redirects: the final one only when it still names the same
 * kind of file. The adapters tell a photo from a video by its extension, so an extensionless CDN address would
 * turn a photo post into a text post.
 */
export function keepMediaKind(original: string, final: string | null | undefined): string {
  if (!final || !final.startsWith('https://')) return original;
  for (const exts of [IMAGE_EXT, VIDEO_EXT]) {
    if (firstMedia([original], exts)) return firstMedia([final], exts) ? final : original;
  }
  return original;
}

export function cleanTags(tags: unknown): string[] {
  const out: string[] = [];
  for (const tag of Array.isArray(tags) ? tags : []) {
    const word = String(tag ?? '').replace(/\s+/g, '').replace(/^#+/, '');
    if (word && !out.some((t) => t.toLowerCase() === word.toLowerCase())) out.push(word);
  }
  return out;
}

export function caption(text: string, tags: string[] | null | undefined): string {
  const clean = (tags ?? []).map((t) => String(t).replace(/^#+/, '').trim()).filter(Boolean);
  return clean.length ? `${text}\n\n${clean.map((t) => '#' + t).join(' ')}` : text;
}

/** Python's datetime.isoformat() for a UTC time: 2026-12-23T15:00:00+00:00 (.ffffff only when nonzero). */
export function pyIsoUtc(d: Date): string {
  const base = d.toISOString().slice(0, 19);
  const ms = d.getUTCMilliseconds();
  return `${base}${ms ? '.' + String(ms * 1000).padStart(6, '0') : ''}+00:00`;
}

/** The scheduled time as UTC (Python form), or null to post now. 400 when unreadable or past. */
export function futureTime(raw: unknown, now: Date): string | null {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (!s) return null;
  // A time with no zone is read as UTC, as ChurchConnect does.
  const zoned = /([zZ]|[+-]\d\d:?\d\d)$/.test(s) ? s : `${s}Z`;
  const when = /^\d{4}-\d\d-\d\d[T ]\d\d:\d\d/.test(s) ? new Date(zoned.replace(' ', 'T')) : new Date(NaN);
  if (Number.isNaN(when.getTime())) throw new HttpError(400, 'The scheduled time could not be read.');
  if (when.getTime() <= now.getTime()) throw new HttpError(400, 'Pick a time in the future, or post now.');
  return pyIsoUtc(when);
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(value as Record<string, unknown>).sort()) out[k] = sortKeys((value as Record<string, unknown>)[k]);
    return out;
  }
  return value;
}

/** json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False). */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export type PostInput = {
  connection_id?: string;
  channel_id?: string;
  text?: string;
  title?: string | null;
  media_url?: string | null;
  hashtags?: string[];
  format?: string | null;
  scheduled_at?: string | null;
  provider?: string;
  approved_by?: string | null;
  approved_hash?: string | null;
  external_ref?: string | null;
};

export type ShapedPost = {
  connection_id: string;
  platform: Platform;
  text: string;
  title: string | null;
  media_url: string | null;
  hashtags: string[];
  format: string | null;
  scheduled_at: string | null;
  approval_hash: string;
  caption: string;
};

const HASH_KEYS = ['connection_id', 'text', 'title', 'media_url', 'hashtags', 'format', 'scheduled_at'] as const;

/** sha256 of what goes out: channel, words, title, media, hashtags, format and time. */
export async function approvalHash(post: Record<string, unknown>): Promise<string> {
  const picked: Record<string, unknown> = {};
  for (const k of HASH_KEYS) picked[k] = post[k] ?? null;
  return sha256Hex(canonicalJson(picked));
}

/** The post exactly as it will be sent, or 400 with every reason it cannot be. */
export async function shapePost(body: PostInput, channel: { id: string; platform: string }, now: Date): Promise<ShapedPost> {
  const provider = String(body.provider ?? 'direct').trim().toLowerCase() || 'direct';
  if (!PROVIDERS.includes(provider)) {
    throw new HttpError(400, `Provider '${provider}' is not active. Only 'direct' is. Blotato is a paid service waiting on the owner's decision.`);
  }
  const platform = channel.platform as Platform;
  if (!PLATFORMS.includes(platform)) throw new HttpError(400, `${platform} is not a channel this service posts to.`);
  const text = String(body.text ?? '').trim();
  const title = String(body.title ?? '').trim() || null;
  const media = String(body.media_url ?? '').trim() || null;
  const tags = cleanTags(body.hashtags);
  const fmt = String(body.format ?? '').trim().toLowerCase() || null;
  const issues: string[] = [];
  if (!text) issues.push('Write something to post.');
  if (media && (!media.startsWith('https://') || !firstMedia([media], [...IMAGE_EXT, ...VIDEO_EXT]))) {
    issues.push('The media link must start with https:// and end in .jpg, .png, .gif, .webp, .mp4 or .mov.');
  }
  const isVideo = Boolean(media && firstMedia([media], VIDEO_EXT));
  if (fmt !== null && fmt !== 'reel') issues.push("format can only be 'reel'.");
  if (fmt === 'reel' && (platform !== 'facebook' || !isVideo)) {
    issues.push('A Reel is a video on a Facebook Page. Instagram videos are Reels already.');
  }
  if (platform === 'instagram' && !media) issues.push('Instagram needs a photo or video.');
  if (platform === 'youtube') {
    if (!(media && media.split('?', 1)[0].toLowerCase().endsWith('.mp4'))) issues.push('YouTube needs an .mp4 video.');
    if (!title) issues.push('YouTube needs a title.');
  }
  if (title && title.length > TITLE_MAX) issues.push(`The title is ${title.length} characters; the most is ${TITLE_MAX}.`);
  const name = platform[0].toUpperCase() + platform.slice(1);
  if (tags.length > HASHTAG_MAX[platform]) issues.push(`${tags.length} hashtags; ${name} takes at most ${HASHTAG_MAX[platform]}.`);
  const cap = caption(text, tags);
  if (cap.length > TEXT_MAX[platform]) {
    issues.push(`The text with hashtags is ${cap.length} characters; ${name} takes at most ${TEXT_MAX[platform]}.`);
  }
  let scheduled_at: string | null = null;
  try {
    scheduled_at = futureTime(body.scheduled_at, now);
  } catch (e) {
    if (issues.length) issues.push((e as Error).message);
    else throw e;
  }
  if (issues.length) throw new HttpError(400, issues.join(' '));
  const post = {
    connection_id: channel.id, platform, text, title, media_url: media, hashtags: tags, format: fmt, scheduled_at,
  };
  return { ...post, approval_hash: await approvalHash(post), caption: cap };
}

/** The calendar day in New York (YYYY-MM-DD). */
export function easternDay(when: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(when);
}

type DayRow = { status?: string | null; published_at?: string | null; scheduled_at?: string | null; created_at?: string | null };

function readTime(v: unknown): Date | null {
  if (!v) return null;
  const s = String(v);
  const d = new Date(/([zZ]|[+-]\d\d:?\d\d)$/.test(s) ? s : `${s}Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** When a post goes (or went) out, for the one-a-day rule. Failed and cancelled posts use no day. */
export function postDay(row: DayRow): Date | null {
  const status = String(row.status ?? '');
  if (status === 'published') return readTime(row.published_at) ?? readTime(row.created_at);
  if (status === 'scheduled' || status === 'publishing') return readTime(row.scheduled_at) ?? readTime(row.created_at);
  if (status === 'failed' || status === 'cancelled') return null;
  return readTime(row.published_at) ?? readTime(row.scheduled_at) ?? readTime(row.created_at);
}

export function dayTaken<T extends DayRow>(rows: T[], when: Date): T | null {
  const day = easternDay(when);
  return rows.find((r) => {
    const went = postDay(r);
    return went !== null && easternDay(went) === day;
  }) ?? null;
}

const TOKEN_QUERY = /((?:access_token|refresh_token|client_secret|code)=)[^&\s"']+/gi;
const BEARER = /(Bearer\s+)[A-Za-z0-9._\-~+/]+=*/gi;

/** Remove tokens from text before it leaves the service. */
export function scrub(text: string, ...secrets: (string | null | undefined)[]): string {
  let out = text ?? '';
  for (const s of secrets) if (s && s.length >= 6) out = out.split(s).join('[redacted]');
  return out.replace(TOKEN_QUERY, '$1[redacted]').replace(BEARER, '$1[redacted]');
}

export function bearer(header: string | null | undefined): string {
  const raw = String(header ?? '').trim();
  return raw.toLowerCase().startsWith('bearer ') ? raw.slice(7).trim() : '';
}

function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64url(s: string): Uint8Array {
  const pad = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  return Uint8Array.from(atob(pad), (c) => c.charCodeAt(0));
}

/** A new app key: shown once, stored only as its sha256. */
export function newAppKey(): string {
  return 'sp_' + b64url(crypto.getRandomValues(new Uint8Array(32)));
}

export function timingSafeEqual(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

async function hmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data))));
}

export type ConnectState = { p: 'meta' | 'youtube'; u: string; r?: string | null; e: number; n: string };

/** A signed, expiring state for a connect round trip (who started it, which brand, where to go back). */
export async function signState(claims: Omit<ConnectState, 'e' | 'n'>, secret: string, now: Date): Promise<string> {
  if (!secret || secret.length < 32) throw new HttpError(503, 'The connect secret is not configured.');
  const full: ConnectState = { ...claims, e: Math.floor(now.getTime() / 1000) + STATE_TTL_SECONDS, n: b64url(crypto.getRandomValues(new Uint8Array(9))) };
  const body = b64url(new TextEncoder().encode(JSON.stringify(full)));
  return `${body}.${await hmac(secret, body)}`;
}

export async function verifyState(token: string, secret: string, now: Date): Promise<ConnectState | null> {
  if (!secret || secret.length < 32) return null;
  const [body, sig, extra] = String(token ?? '').split('.');
  if (!body || !sig || extra !== undefined) return null;
  if (!timingSafeEqual(sig, await hmac(secret, body))) return null;
  try {
    const claims = JSON.parse(new TextDecoder().decode(fromB64url(body))) as ConnectState;
    if (typeof claims.e !== 'number' || claims.e < Math.floor(now.getTime() / 1000)) return null;
    if (claims.p !== 'meta' && claims.p !== 'youtube') return null;
    return claims;
  } catch {
    return null;
  }
}

/** Where the connect flow may send the browser back to. Anything else falls back to the dashboard. */
export const RETURN_ORIGINS = ['https://dashboard.unitedundergod.org'];
export function safeReturn(url: string | null | undefined, fallback = 'https://dashboard.unitedundergod.org/social'): string {
  try {
    const u = new URL(String(url ?? ''));
    return RETURN_ORIGINS.includes(u.origin) ? u.toString() : fallback;
  } catch {
    return fallback;
  }
}

export type Grant = { app_slug: string; brand_slugs: string[]; can_publish: boolean; revoked_at: string | null };
export type ChannelRow = { id: string; platform: string; brand_slug: string | null; status: string };

/** An app may use a channel only if the owner assigned it to one of the app's brands and it is connected. */
export function grantAllows(grant: Grant, channel: ChannelRow): boolean {
  return !grant.revoked_at && grant.can_publish && Boolean(channel.brand_slug) &&
    grant.brand_slugs.includes(String(channel.brand_slug)) && PLATFORMS.includes(channel.platform as Platform);
}

export type BrandRow = { slug: string; kind: string; managed_by_app: string | null; status?: string };

/**
 * Why a key may not cover these brands, or null when it may. A key never mixes commercial and nonprofit
 * brands, and a customer (tenant) brand is reachable only by the app that manages it.
 */
export function grantBrandsProblem(appSlug: string, wanted: string[], brands: BrandRow[]): string | null {
  if (!wanted.length) return 'Name at least one brand this key may post for.';
  const bySlug = new Map(brands.map((b) => [b.slug, b]));
  const missing = wanted.filter((s) => !bySlug.has(s));
  if (missing.length) return `Unknown brand: ${missing.join(', ')}.`;
  const picked = wanted.map((s) => bySlug.get(s)!);
  const foreignTenant = picked.find((b) => b.kind === 'tenant' && b.managed_by_app !== appSlug);
  if (foreignTenant) return `${foreignTenant.slug} is a customer brand of another app.`;
  const kinds = new Set(picked.filter((b) => b.kind !== 'tenant').map((b) => b.kind));
  if (kinds.size > 1) return 'Keep commercial and nonprofit brands on separate keys.';
  return null;
}

/** The setup stage of a channel, for the owner's checklist. */
export function channelStage(c: { status: string; brand_slug: string | null; token_secret_id: string | null; last_error?: string | null },
  lastPublished: boolean): 'blocked' | 'authorized' | 'mapped' | 'posting tested' {
  if (c.status !== 'connected' || !c.token_secret_id) return 'blocked';
  if (!c.brand_slug) return 'authorized';
  return lastPublished ? 'posting tested' : 'mapped';
}
