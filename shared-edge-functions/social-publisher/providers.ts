// Social Publisher: the platform adapters. Ported from ChurchConnect backend/routes/meta_connect.py and
// youtube_connect.py with the same behavior (Graph v21.0; Reels upload from a URL and settle later;
// Instagram waits for FINISHED; YouTube resumable upload of a public Short). fetch and sleep are passed in
// so tests can stand in for Facebook and Google. Tokens never appear in an error this file returns.

import { firstMedia, IMAGE_EXT, scrub, VIDEO_EXT } from './core.ts';

export const GRAPH_VERSION = 'v21.0';
export const GRAPH = `https://graph.facebook.com/${GRAPH_VERSION}`;
export const DIALOG = `https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth`;
export const RUPLOAD = `https://rupload.facebook.com/video-upload/${GRAPH_VERSION}`;
export const POSTING_SCOPES = [
  'pages_show_list', 'pages_read_engagement', 'pages_manage_posts', 'instagram_basic', 'instagram_content_publish',
  'business_management',
];
export const GOOGLE_AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
export const GOOGLE_TOKEN = 'https://oauth2.googleapis.com/token';
export const YOUTUBE_API = 'https://www.googleapis.com/youtube/v3';
export const YOUTUBE_UPLOAD = 'https://www.googleapis.com/upload/youtube/v3/videos';
export const YOUTUBE_SCOPES = ['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube.readonly'];
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

export type Net = { fetch: typeof fetch; sleep: (ms: number) => Promise<void> };
export const realNet: Net = { fetch: (...a) => fetch(...a), sleep: (ms) => new Promise((r) => setTimeout(r, ms)) };

/** A refusal from the platform, already scrubbed of tokens. */
export class ProviderError extends Error {}
/** Facebook refused a Reel it was processing. */
export class ReelRefused extends ProviderError {}

export type SendResult = { external_post_id: string | null; post_url: string | null; pending?: boolean; note?: string | null };

async function json(resp: Response): Promise<Record<string, unknown>> {
  const text = await resp.text();
  if (!text) return {};
  try {
    const v = JSON.parse(text);
    return v && typeof v === 'object' ? v as Record<string, unknown> : {};
  } catch {
    return {};
  }
}

function metaMessage(body: Record<string, unknown>, ...secrets: string[]): string {
  const err = body.error as Record<string, unknown> | undefined;
  const msg = err && typeof err === 'object' ? err.message : null;
  return scrub(typeof msg === 'string' && msg ? msg : 'Meta request failed', ...secrets);
}

export async function graphGet(net: Net, path: string, token: string, params: Record<string, string> = {}): Promise<Record<string, unknown>> {
  const url = new URL(`${GRAPH}/${path.replace(/^\//, '')}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set('access_token', token);
  const resp = await net.fetch(url.toString());
  const body = await json(resp);
  if (resp.status !== 200 || body.error) throw new ProviderError(metaMessage(body, token));
  return body;
}

export async function graphPost(net: Net, path: string, token: string, data: Record<string, string>): Promise<Record<string, unknown>> {
  const resp = await net.fetch(`${GRAPH}/${path.replace(/^\//, '')}`, {
    method: 'POST', body: new URLSearchParams({ ...data, access_token: token }),
  });
  const body = await json(resp);
  if (resp.status !== 200 || body.error) throw new ProviderError(metaMessage(body, token));
  return body;
}

// ---------------------------------------------------------------- Facebook

export async function reelStatus(net: Net, videoId: string, token: string): Promise<'complete' | 'pending'> {
  const state = ((await graphGet(net, videoId, token, { fields: 'status' })).status ?? {}) as Record<string, any>;
  const phases = ['uploading_phase', 'processing_phase', 'publishing_phase'].map((k) => state[k] ?? {});
  if (state.video_status === 'error' || phases.some((p) => p.status === 'error')) {
    const first = phases.flatMap((p) => (Array.isArray(p.errors) ? p.errors : [])).find((e) => e && e.message);
    throw new ReelRefused('Facebook could not process this Reel' + (first ? `: ${scrub(String(first.message), token)}` : '.'));
  }
  return state.publishing_phase?.status === 'complete' ? 'complete' : 'pending';
}

async function facebookReel(net: Net, pageId: string, token: string, text: string, video: string): Promise<SendResult> {
  const start = await graphPost(net, `${pageId}/video_reels`, token, { upload_phase: 'start' });
  const videoId = String(start.video_id ?? '');
  if (!videoId) throw new ProviderError('Facebook did not start the Reel upload.');
  const uploadUrl = String(start.upload_url ?? `${RUPLOAD}/${videoId}`);
  const resp = await net.fetch(uploadUrl, { method: 'POST', headers: { Authorization: `OAuth ${token}`, file_url: video } });
  const body = await json(resp);
  if (resp.status !== 200 || !body.success) {
    if (body.error) throw new ProviderError(metaMessage(body, token));
    const info = (body.debug_info ?? {}) as Record<string, unknown>;
    throw new ProviderError('Facebook could not fetch the Reel video' + (info.message ? `: ${scrub(String(info.message), token)}` : '.'));
  }
  const done = await graphPost(net, `${pageId}/video_reels`, token, {
    upload_phase: 'finish', video_id: videoId, video_state: 'PUBLISHED', description: text,
  });
  if (!done.success) throw new ProviderError('Facebook did not accept the Reel.');
  const result: SendResult = { external_post_id: videoId, post_url: `https://www.facebook.com/reel/${videoId}` };
  // Facebook publishes the Reel when it has processed it. Wait a little; one still processing is returned
  // pending and settled by a later run (settleReel).
  for (let i = 0; i < 15; i++) {
    try {
      if (await reelStatus(net, videoId, token) === 'complete') return result;
    } catch (e) {
      if (e instanceof ReelRefused) throw e;
      break; // a failed status check says nothing about the Reel; keep its id
    }
    await net.sleep(3000);
  }
  return { ...result, pending: true };
}

export async function sendFacebook(net: Net, pageId: string, token: string, text: string, media: string[], asReel: boolean): Promise<SendResult> {
  const image = firstMedia(media, IMAGE_EXT);
  const video = firstMedia(media, VIDEO_EXT);
  if (video && asReel) return facebookReel(net, pageId, token, text, video);
  if (video) {
    const res = await graphPost(net, `${pageId}/videos`, token, { file_url: video, description: text });
    return { external_post_id: String(res.id ?? ''), post_url: `https://www.facebook.com/${pageId}/videos/${res.id}` };
  }
  if (image) {
    const res = await graphPost(net, `${pageId}/photos`, token, { url: image, caption: text });
    const id = String(res.post_id ?? res.id ?? '');
    return { external_post_id: id, post_url: `https://www.facebook.com/${id}` };
  }
  const res = await graphPost(net, `${pageId}/feed`, token, { message: text });
  return { external_post_id: String(res.id ?? ''), post_url: `https://www.facebook.com/${res.id}` };
}

// ---------------------------------------------------------------- Instagram

export async function sendInstagram(net: Net, igId: string, token: string, text: string, media: string[]): Promise<SendResult> {
  const image = firstMedia(media, IMAGE_EXT);
  const video = firstMedia(media, VIDEO_EXT);
  if (!image && !video) throw new ProviderError('Instagram needs a photo or video. Add one to this post and try again.');
  const container = video
    ? await graphPost(net, `${igId}/media`, token, { video_url: video, media_type: 'REELS', caption: text })
    : await graphPost(net, `${igId}/media`, token, { image_url: image!, caption: text });
  const kind = video ? 'video' : 'photo';
  // Publishing before Instagram says FINISHED fails with "Media ID is not available".
  let finished = false;
  for (let i = 0; i < (video ? 25 : 10); i++) {
    const code = (await graphGet(net, String(container.id), token, { fields: 'status_code' })).status_code;
    if (code === 'FINISHED') { finished = true; break; }
    if (code === 'ERROR' || code === 'EXPIRED') throw new ProviderError(`Instagram could not process this ${kind}.`);
    await net.sleep(2000);
  }
  if (!finished) throw new ProviderError(`Instagram is still preparing this ${kind}. Try again in a minute.`);
  let published: Record<string, unknown>;
  try {
    published = await graphPost(net, `${igId}/media_publish`, token, { creation_id: String(container.id) });
  } catch (e) {
    if (!String((e as Error).message).toLowerCase().includes('not available')) throw e;
    await net.sleep(3000);
    published = await graphPost(net, `${igId}/media_publish`, token, { creation_id: String(container.id) });
  }
  const mediaId = String(published.id ?? '');
  let permalink: string | null = null;
  try {
    permalink = String((await graphGet(net, mediaId, token, { fields: 'permalink' })).permalink ?? '') || null;
  } catch { /* the post went out; the link is a nicety */ }
  return { external_post_id: mediaId, post_url: permalink };
}

// ---------------------------------------------------------------- Meta connect

export type MetaConfig = { appId: string; appSecret: string; redirectUri: string; loginConfigId?: string };

export function metaDialogUrl(cfg: MetaConfig, state: string): string {
  const p = new URLSearchParams({ client_id: cfg.appId, redirect_uri: cfg.redirectUri, state, response_type: 'code' });
  if (cfg.loginConfigId) {
    p.set('config_id', cfg.loginConfigId);
    p.set('override_default_response_type', 'true');
  } else {
    p.set('scope', POSTING_SCOPES.join(','));
  }
  return `${DIALOG}?${p.toString()}`;
}

export type DiscoveredAccount = {
  platform: 'facebook' | 'instagram' | 'youtube';
  external_id: string;
  parent_external_id: string | null;
  account_name: string;
  token: string;
};

/** Exchange the code, then list every Page the person manages with its Page token and linked Instagram. */
export async function metaDiscover(net: Net, cfg: MetaConfig, code: string): Promise<DiscoveredAccount[]> {
  const shortUrl = new URL(`${GRAPH}/oauth/access_token`);
  shortUrl.search = new URLSearchParams({
    client_id: cfg.appId, client_secret: cfg.appSecret, redirect_uri: cfg.redirectUri, code,
  }).toString();
  const short = await json(await net.fetch(shortUrl.toString()));
  const userShort = String(short.access_token ?? '');
  if (!userShort) throw new ProviderError('Facebook did not accept the sign-in.');
  const llUrl = new URL(`${GRAPH}/oauth/access_token`);
  llUrl.search = new URLSearchParams({
    grant_type: 'fb_exchange_token', client_id: cfg.appId, client_secret: cfg.appSecret, fb_exchange_token: userShort,
  }).toString();
  const ll = await json(await net.fetch(llUrl.toString()));
  const userToken = String(ll.access_token ?? userShort);
  const accounts = await graphGet(net, 'me/accounts', userToken, {
    fields: 'id,name,access_token,instagram_business_account{id,username}', limit: '100',
  });
  const out: DiscoveredAccount[] = [];
  for (const page of (Array.isArray(accounts.data) ? accounts.data : []) as Record<string, any>[]) {
    if (!page.id || !page.access_token) continue;
    out.push({ platform: 'facebook', external_id: String(page.id), parent_external_id: null, account_name: String(page.name ?? 'Facebook Page'), token: String(page.access_token) });
    const ig = page.instagram_business_account;
    if (ig?.id) {
      out.push({ platform: 'instagram', external_id: String(ig.id), parent_external_id: String(page.id), account_name: ig.username ? `@${ig.username}` : String(page.name ?? 'Instagram'), token: String(page.access_token) });
    }
  }
  return out;
}

// ---------------------------------------------------------------- YouTube

export type GoogleConfig = { clientId: string; clientSecret: string; redirectUri: string };

export function googleDialogUrl(cfg: GoogleConfig, state: string): string {
  return `${GOOGLE_AUTH}?` + new URLSearchParams({
    client_id: cfg.clientId, redirect_uri: cfg.redirectUri, response_type: 'code', scope: YOUTUBE_SCOPES.join(' '),
    access_type: 'offline', prompt: 'consent', state,
  }).toString();
}

export async function youtubeDiscover(net: Net, cfg: GoogleConfig, code: string): Promise<DiscoveredAccount[]> {
  const tok = await net.fetch(GOOGLE_TOKEN, {
    method: 'POST',
    body: new URLSearchParams({ code, client_id: cfg.clientId, client_secret: cfg.clientSecret, redirect_uri: cfg.redirectUri, grant_type: 'authorization_code' }),
  });
  const body = await json(tok);
  const access = String(body.access_token ?? '');
  const refresh = String(body.refresh_token ?? '');
  if (tok.status !== 200 || !access || !refresh) throw new ProviderError('Google did not accept the sign-in.');
  const me = await net.fetch(`${YOUTUBE_API}/channels?part=snippet&mine=true`, { headers: { Authorization: `Bearer ${access}` } });
  const items = me.status === 200 ? (await json(me)).items : null;
  const ch = Array.isArray(items) ? items[0] as Record<string, any> : null;
  if (!ch?.id) throw new ProviderError('That Google account has no YouTube channel.');
  return [{ platform: 'youtube' as const, external_id: String(ch.id), parent_external_id: null, account_name: String(ch.snippet?.title ?? 'YouTube'), token: refresh }];
}

/** The body, or 'too_large' as soon as it passes max: a big file is never held in memory whole. */
export async function readCapped(resp: Response, max: number): Promise<Uint8Array<ArrayBuffer> | 'too_large'> {
  const declared = Number(resp.headers.get('content-length') ?? '');
  if (Number.isFinite(declared) && declared > max) {
    await resp.body?.cancel().catch(() => {});
    return 'too_large';
  }
  if (!resp.body) return new Uint8Array();
  const reader = resp.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > max) {
      await reader.cancel().catch(() => {});
      return 'too_large';
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

export function shortTitle(text: string): string {
  const line = (String(text ?? '').split('\n').map((l) => l.trim()).find(Boolean) ?? 'New post').replace(/[<>]/g, '');
  return line.length <= 100 ? line : line.slice(0, 99).trimEnd() + '…';
}

function googleMessage(body: Record<string, unknown>, status: number): string {
  const err = body.error as Record<string, unknown> | undefined;
  return (err && typeof err === 'object' && typeof err.message === 'string' && err.message) || `YouTube answered ${status}.`;
}

export async function sendYouTube(net: Net, cfg: GoogleConfig, refresh: string, video: string, title: string, description: string): Promise<SendResult> {
  const r = await net.fetch(GOOGLE_TOKEN, {
    method: 'POST',
    body: new URLSearchParams({ client_id: cfg.clientId, client_secret: cfg.clientSecret, refresh_token: refresh, grant_type: 'refresh_token' }),
  });
  const rb = await json(r);
  const token = String(rb.access_token ?? '');
  if (r.status !== 200 || !token) {
    throw new ProviderError(rb.error === 'invalid_grant'
      ? 'The YouTube sign-in has expired or was removed. Connect YouTube again.'
      : 'Google did not refresh the YouTube sign-in.');
  }
  const file = await net.fetch(video, { redirect: 'follow' });
  const bytes = file.status === 200 ? await readCapped(file, MAX_VIDEO_BYTES) : new Uint8Array();
  if (bytes === 'too_large') throw new ProviderError('The video is too large for a Short.');
  if (!bytes.length) throw new ProviderError('Could not fetch the video for YouTube.');
  const start = await net.fetch(`${YOUTUBE_UPLOAD}?uploadType=resumable&part=snippet,status`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'X-Upload-Content-Type': 'video/mp4', 'X-Upload-Content-Length': String(bytes.length) },
    body: JSON.stringify({
      snippet: { title, description, categoryId: '22' },
      status: { privacyStatus: 'public', selfDeclaredMadeForKids: false },
    }),
  });
  const session = start.headers.get('location');
  if (start.status !== 200 || !session) throw new ProviderError(scrub(googleMessage(await json(start), start.status), token, refresh));
  const put = await net.fetch(session, { method: 'PUT', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'video/mp4' }, body: bytes });
  const done = await json(put);
  if (put.status !== 200 && put.status !== 201) throw new ProviderError(scrub(googleMessage(done, put.status), token, refresh));
  const id = String(done.id ?? '');
  if (!id) throw new ProviderError('YouTube did not return the video.');
  const privacy = (done.status as Record<string, unknown> | undefined)?.privacyStatus;
  return {
    external_post_id: id, post_url: `https://www.youtube.com/shorts/${id}`,
    note: privacy && privacy !== 'public' ? 'YouTube kept this video private: uploads stay private until Google audits the project.' : null,
  };
}
