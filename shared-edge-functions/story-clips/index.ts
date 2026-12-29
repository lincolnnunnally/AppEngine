// STORY CLIPS: one private library of finished clips for every app (owner, 2026-12-29). README.md has the contract.
//
// verify_jwt is OFF on purpose: a browser carries a pass (two hours, one person, one app), an app's server issues
// passes through clip_issue_pass with the service role, and /pass checks a Supabase session itself.
// Nothing here calls AI. Video goes straight from the browser to the private bucket on a signed upload.

import { createClient } from 'jsr:@supabase/supabase-js@2';
import {
  audience, checkUpload, CIRCLE_APPS, HttpError, limitsFor, MAX_POSTER, maySee, SESSION_APPS, sha256Hex, sharingProblem,
  statusFor, text, TONES, topics, type Pass, type Video,
} from './core.ts';

const URL_ = Deno.env.get('SUPABASE_URL')!;
const db = createClient(URL_, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
const BUCKET = 'story-clips';
const PLAY_SECONDS = 1800;
const COLS = 'id, app, owner_id, owner_name, channel_id, title, note, transcript, topics, seconds, bytes, path, poster_path, audience, status, pack, posted, created_at';
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, x-clip-pass, apikey',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
  'Access-Control-Max-Age': '86400',
};

type Row = Video & { path: string; poster_path: string | null; transcript: string; [k: string]: unknown };
type Body = Record<string, unknown>;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}
function must<T>(res: { data: T; error: { message: string } | null }, what: string): NonNullable<T> {
  if (res.error || res.data === null) {
    console.error(`[story-clips] ${what}: ${res.error?.message ?? 'nothing back'}`);
    throw new HttpError(500, `Could not ${what}. Please try again.`);
  }
  return res.data as NonNullable<T>;
}
const isId = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);

async function passFrom(req: Request): Promise<Pass> {
  const raw = req.headers.get('x-clip-pass') ?? '';
  if (!raw.startsWith('clip_')) throw new HttpError(401, 'Please open this from the app again.');
  const { data } = await db.from('clip_passes').select('app, person_id, person_name, circle, blocked, reviewer')
    .eq('token_hash', await sha256Hex(raw)).gt('expires_at', new Date().toISOString()).maybeSingle();
  if (!data) throw new HttpError(401, 'This page has been open a while. Please open it from the app again.');
  return data as Pass;
}

/** For apps whose people sign in with the shared Supabase account. */
async function sessionPass(req: Request, body: Body): Promise<Response> {
  const app = String(body.app ?? '');
  if (!SESSION_APPS.includes(app)) throw new HttpError(400, 'Unknown app.');
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, 'Please sign in first.');
  const u = data.user;
  const meta = (u.user_metadata ?? {}) as Record<string, unknown>;
  const name = text(meta.full_name || meta.name || meta.display_name, 80);
  const boss = await db.from('snip_admin_users').select('user_id').eq('user_id', u.id).maybeSingle();
  let blocked: string[] = [];
  if (app === 'kids-need-dads') {
    const rows = must(await db.from('knd_user_blocks').select('blocker_id, blocked_id').or(`blocker_id.eq.${u.id},blocked_id.eq.${u.id}`), 'read your blocks');
    blocked = rows.map((r) => r.blocker_id === u.id ? r.blocked_id : r.blocker_id);
  }
  const pass = must(await db.rpc('clip_issue_pass', {
    p_app: app, p_person: u.id, p_name: name, p_circle: [], p_blocked: blocked, p_reviewer: Boolean(boss.data),
  }), 'open your library');
  return json({ pass });
}

async function usage(p: Pass) {
  const rows = must(await db.rpc('clip_usage', { p_app: p.app, p_person: p.person_id }), 'check your library');
  const r = rows[0] ?? { clips: 0, bytes: 0, app_bytes: 0 };
  return { clips: Number(r.clips), bytes: Number(r.bytes), app_bytes: Number(r.app_bytes) };
}

/** What a viewer gets. Paths never leave; another person's id leaves only for people already connected to them. */
async function shape(p: Pass, rows: Row[]) {
  const posters = rows.map((r) => r.poster_path).filter((x): x is string => Boolean(x));
  const links = new Map<string, string>();
  if (posters.length) {
    const { data } = await db.storage.from(BUCKET).createSignedUrls(posters, 3600);
    for (const d of data ?? []) if (d.path && d.signedUrl) links.set(d.path, d.signedUrl);
  }
  return rows.map(({ path: _p, poster_path, owner_id, pack, posted, bytes, channel_id, ...r }) => {
    const mine = r.app === p.app && owner_id === p.person_id;
    return {
      ...r, mine, seconds: Number(r.seconds), poster: poster_path ? links.get(poster_path) ?? null : null,
      ...(mine ? { pack, posted, bytes, channel_id } : {}),
      ...(!mine && p.circle.includes(owner_id) ? { person_id: owner_id } : {}),
    };
  });
}

async function clip(id: string): Promise<Row> {
  if (!isId(id)) throw new HttpError(404, 'That clip is gone.');
  const { data } = await db.from('clip_videos').select(COLS).eq('id', id).maybeSingle();
  if (!data) throw new HttpError(404, 'That clip is gone.');
  return data as Row;
}
async function myClip(p: Pass, id: string): Promise<Row> {
  const v = await clip(id);
  if (v.app !== p.app || v.owner_id !== p.person_id || v.status === 'deleting') throw new HttpError(404, 'That clip is gone.');
  return v;
}
async function myChannel(p: Pass, id: unknown): Promise<string | null> {
  if (!isId(id)) return null;
  const { data } = await db.from('clip_channels').select('id').eq('id', id).eq('app', p.app).eq('owner_id', p.person_id).maybeSingle();
  return data?.id ?? null;
}

async function home(p: Pass) {
  const mine = (t: string, cols: string) => db.from(t).select(cols).eq('app', p.app).eq('owner_id', p.person_id);
  const [videos, channels, collections, used] = await Promise.all([
    mine('clip_videos', COLS).not('status', 'in', '(uploading,deleting)').order('created_at', { ascending: false }).limit(500),
    mine('clip_channels', 'id, name, about, tone, captions').order('created_at'),
    mine('clip_collections', 'id, title, video_ids').order('created_at'),
    usage(p),
  ]);
  const limits = limitsFor(p.app, p.reviewer);
  return json({
    person: { name: p.person_name, reviewer: p.reviewer }, app: p.app, circle: CIRCLE_APPS.includes(p.app),
    limits, used: { clips: used.clips, bytes: used.bytes },
    videos: await shape(p, must(videos, 'open your library') as unknown as Row[]),
    channels: must(channels, 'read your channels'), collections: must(collections, 'read your collections'),
  });
}

async function shared(p: Pass, topic: string) {
  let q = db.from('clip_videos').select(COLS).eq('app', p.app).eq('status', 'live').in('audience', ['circle', 'help']).neq('owner_id', p.person_id);
  if (topic) q = q.contains('topics', [topic]);
  const rows = must(await q.order('created_at', { ascending: false }).limit(300), 'read the stories') as unknown as Row[];
  return json({ videos: await shape(p, rows.filter((v) => maySee(p, v)).slice(0, 100)) });
}

async function start(p: Pass, b: Body) {
  const file = checkUpload(b, limitsFor(p.app, p.reviewer), await usage(p));
  const aud = audience(b.audience, p.app);
  const transcript = text(b.transcript, 12000);
  const problem = sharingProblem(aud, b.agreed === true, transcript);
  if (problem) throw new HttpError(400, problem);
  const id = crypto.randomUUID();
  const base = `${p.app}/${await sha256Hex(`${p.app}:${p.person_id}`).then((h) => h.slice(0, 24))}/${id}`;
  const poster = Number(b.poster_bytes) > 0 && Number(b.poster_bytes) <= MAX_POSTER ? `${base}.jpg` : null;
  must(await db.from('clip_videos').insert({
    id, app: p.app, owner_id: p.person_id, owner_name: text(b.name, 80) || p.person_name, channel_id: await myChannel(p, b.channel_id),
    title: text(b.title, 120) || 'Untitled', note: text(b.note, 600), transcript, topics: topics(b.topics),
    seconds: file.seconds, bytes: file.bytes, path: `${base}.${file.ext}`, poster_path: poster,
    audience: aud, agreed_at: aud === 'me' ? null : new Date().toISOString(), pack: packOf(b.pack),
  }).select('id').single(), 'save that clip');
  const up = must(await db.storage.from(BUCKET).createSignedUploadUrl(`${base}.${file.ext}`), 'start the upload');
  const pic = poster ? must(await db.storage.from(BUCKET).createSignedUploadUrl(poster), 'start the upload') : null;
  return json({ id, upload: { url: up.signedUrl, mime: file.mime }, poster: pic ? { url: pic.signedUrl } : null });
}

function packOf(v: unknown) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const s = JSON.stringify(v);
  return s.length > 4000 ? null : JSON.parse(s);
}

/** The upload finished. The stored file, not the browser, says how big it is. */
async function finish(p: Pass, id: string) {
  const v = await myClip(p, id);
  if (v.status !== 'uploading') return json({ id, status: v.status });
  const cut = v.path.lastIndexOf('/');
  const files = must(await db.storage.from(BUCKET).list(v.path.slice(0, cut), { search: id }), 'check the upload');
  const file = files.find((f) => f.name === v.path.slice(cut + 1));
  const size = Number(file?.metadata?.size ?? 0);
  if (!size) throw new HttpError(409, 'The video did not finish sending. Try again.');
  const poster = v.poster_path && files.some((f) => f.name === v.poster_path!.slice(cut + 1)) ? v.poster_path : null;
  const status = statusFor(v.audience);
  must(await db.from('clip_videos').update({ status, bytes: size, poster_path: poster, updated_at: new Date().toISOString() }).eq('id', id).select('id'), 'save that clip');
  return json({ id, status });
}

async function change(p: Pass, id: string, b: Body) {
  const v = await myClip(p, id);
  const set: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if ('title' in b) set.title = text(b.title, 120) || 'Untitled';
  if ('note' in b) set.note = text(b.note, 600);
  if ('topics' in b) set.topics = topics(b.topics);
  if ('transcript' in b) set.transcript = text(b.transcript, 12000);
  if ('channel_id' in b) set.channel_id = await myChannel(p, b.channel_id);
  if ('pack' in b) set.pack = packOf(b.pack);
  if ('posted' in b && Array.isArray(b.posted)) {
    set.posted = b.posted.slice(0, 20).map((x) => ({ platform: text((x as Body)?.platform, 40), url: text((x as Body)?.url, 400), at: text((x as Body)?.at, 40) }));
  }
  const words = ['title', 'note', 'topics', 'transcript'].some((k) => k in b);
  const next = 'audience' in b ? audience(b.audience, p.app) : v.audience;
  if (next !== v.audience || (words && next === 'help')) {
    const problem = sharingProblem(next, next === v.audience || b.agreed === true, (set.transcript as string) ?? v.transcript);
    if (problem) throw new HttpError(400, problem);
    set.audience = next;
    if (next === 'me') set.agreed_at = null;
    else if (next !== v.audience) set.agreed_at = new Date().toISOString();
    // A clip that was reported or declined stays that way until a person looks: re-sharing it is not a way around them.
    set.status = v.status === 'reported' || v.status === 'declined' ? v.status : statusFor(next);
  }
  must(await db.from('clip_videos').update(set).eq('id', id).select('id'), 'save that');
  return json({ ok: true, status: set.status ?? v.status });
}

async function remove(p: Pass, id: string) {
  await myClip(p, id);
  must(await db.from('clip_videos').update({ status: 'deleting', updated_at: new Date().toISOString() }).eq('id', id).select('id'), 'remove that clip');
  await sweepDeleted();
  return json({ ok: true });
}

async function play(p: Pass, id: string, download: boolean) {
  const v = await clip(id);
  if (!maySee(p, v)) throw new HttpError(404, 'That clip is gone.');
  const mine = v.app === p.app && v.owner_id === p.person_id;
  const link = must(await db.storage.from(BUCKET).createSignedUrl(v.path, PLAY_SECONDS, download && mine ? { download: true } : undefined), 'play that clip');
  return json({ url: link.signedUrl });
}

/** One report takes a clip down until a person has looked. */
async function report(p: Pass, id: string, b: Body) {
  const v = await clip(id);
  if (!maySee(p, v) || v.owner_id === p.person_id) throw new HttpError(404, 'That clip is gone.');
  must(await db.from('clip_reports').upsert({ video_id: id, reporter_id: p.person_id, reason: text(b.reason, 500) }).select('video_id'), 'send that report');
  if (v.status === 'live') must(await db.from('clip_videos').update({ status: 'reported', updated_at: new Date().toISOString() }).eq('id', id).select('id'), 'send that report');
  return json({ ok: true });
}

async function review(p: Pass) {
  if (!p.reviewer) throw new HttpError(403, 'Only a reviewer can open this.');
  let q = db.from('clip_videos').select(COLS).in('status', ['waiting', 'reported']).neq('audience', 'me');
  if (p.app !== 'snip') q = q.eq('app', p.app);
  const rows = must(await q.order('created_at').limit(100), 'read what is waiting') as unknown as Row[];
  const reports = rows.length ? must(await db.from('clip_reports').select('video_id, reason').in('video_id', rows.map((r) => r.id)), 'read the reports') : [];
  const list = await shape(p, rows);
  return json({ videos: list.map((v) => ({ ...v, reports: reports.filter((r) => r.video_id === v.id).map((r) => r.reason) })) });
}

async function decide(p: Pass, id: string, b: Body) {
  const v = await clip(id);
  if (!p.reviewer || !maySee(p, v) || !['waiting', 'reported'].includes(v.status)) throw new HttpError(404, 'Nothing is waiting there.');
  const now = new Date().toISOString();
  must(await db.from('clip_videos').update({ status: b.approve === true ? 'live' : 'declined', reviewed_at: now, updated_at: now }).eq('id', id).eq('status', v.status).select('id'), 'save that');
  if (b.approve === true) await db.from('clip_reports').delete().eq('video_id', id);
  return json({ ok: true });
}

async function saveChannel(p: Pass, id: string | null, b: Body) {
  const name = text(b.name, 60);
  if (!name) throw new HttpError(400, 'Give the channel a name.');
  const row = { name, about: text(b.about, 600), tone: TONES.includes(String(b.tone)) ? b.tone : 'candid', captions: packOf(b.captions) };
  if (id) {
    if (!await myChannel(p, id)) throw new HttpError(404, 'That channel is gone.');
    return json(must(await db.from('clip_channels').update(row).eq('id', id).select('id, name, about, tone, captions').single(), 'save that channel'));
  }
  const { count } = await db.from('clip_channels').select('id', { count: 'exact', head: true }).eq('app', p.app).eq('owner_id', p.person_id);
  if ((count ?? 0) >= 30) throw new HttpError(409, 'You have 30 channels, which is the most.');
  return json(must(await db.from('clip_channels').insert({ ...row, app: p.app, owner_id: p.person_id }).select('id, name, about, tone, captions').single(), 'save that channel'));
}

async function saveCollection(p: Pass, id: string | null, b: Body) {
  const ask = [...new Set((Array.isArray(b.video_ids) ? b.video_ids : []).filter(isId))].slice(0, 50);
  const own = ask.length ? must(await db.from('clip_videos').select('id').in('id', ask).eq('app', p.app).eq('owner_id', p.person_id), 'read those clips').map((r) => r.id) : [];
  const row = { title: text(b.title, 120) || 'Untitled', video_ids: ask.filter((x) => own.includes(x)) };
  const mine = (q: any) => q.eq('app', p.app).eq('owner_id', p.person_id);
  if (id) {
    const { data } = await mine(db.from('clip_collections').update(row).eq('id', id)).select('id, title, video_ids').maybeSingle();
    if (!data) throw new HttpError(404, 'That collection is gone.');
    return json(data);
  }
  const { count } = await mine(db.from('clip_collections').select('id', { count: 'exact', head: true }));
  if ((count ?? 0) >= 50) throw new HttpError(409, 'You have 50 collections, which is the most.');
  return json(must(await db.from('clip_collections').insert({ ...row, app: p.app, owner_id: p.person_id }).select('id, title, video_ids').single(), 'save that collection'));
}

async function sweepDeleted() {
  const { data } = await db.from('clip_videos').select('id, path, poster_path').eq('status', 'deleting').limit(200);
  if (!data?.length) return 0;
  const { error } = await db.storage.from(BUCKET).remove(data.flatMap((r) => r.poster_path ? [r.path, r.poster_path] : [r.path]));
  if (error) { console.error(`[story-clips] tidy: ${error.message}`); return 0; } // the rows stay, so the next tidy tries again
  await db.from('clip_videos').delete().in('id', data.map((r) => r.id));
  return data.length;
}

/** Daily (pg_cron story-clips-tidy). Safe for anyone to call: it only finishes work already decided, and the note is sent once a day. */
async function tidy() {
  const old = new Date(Date.now() - 6 * 3600_000).toISOString();
  await db.from('clip_videos').update({ status: 'deleting' }).eq('status', 'uploading').lt('created_at', old);
  await db.from('clip_passes').delete().lt('expires_at', new Date().toISOString());
  const removed = await sweepDeleted();
  const { count } = await db.from('clip_videos').select('id', { count: 'exact', head: true }).in('status', ['waiting', 'reported']).neq('audience', 'me');
  if (count) await tellReviewers(count);
  return json({ ok: true, removed });
}

async function tellReviewers(n: number) {
  const { data: key } = await db.rpc('clip_mail_key');
  if (!key) return;
  const { data: bosses } = await db.from('snip_admin_users').select('user_id');
  for (const b of bosses ?? []) {
    const { data } = await db.auth.admin.getUserById(b.user_id);
    if (!data?.user?.email) continue;
    const many = n === 1 ? '1 story is' : `${n} stories are`;
    const res = await fetch(`${URL_}/functions/v1/shared-email/v1/send`, {
      method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'service', to: data.user.email, subject: `${many} waiting to be looked at`,
        html: `<p>${many} waiting. Nobody else can see ${n === 1 ? 'it' : 'them'} until you decide.</p><p><a href="https://snip.show/library?tab=review">Watch and decide</a></p>`,
        external_ref: `clips-review-${new Date().toISOString().slice(0, 10)}-${b.user_id}`,
      }),
    });
    if (!res.ok) console.error(`[story-clips] review note: ${res.status}`);
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  try {
    const parts = new URL(req.url).pathname.split('/').filter(Boolean);
    const [a = '', id = '', act = ''] = parts.slice(parts.indexOf('story-clips') + 1);
    const m = req.method;
    if (a === 'health') return json({ ok: true, service: 'story-clips' });
    if (a === 'tidy' && m === 'POST') return await tidy();
    let b: Body = {};
    if (m === 'POST' || m === 'PATCH') {
      const v = await req.json().catch(() => ({}));
      if (v && typeof v === 'object' && !Array.isArray(v)) b = v as Body;
    }
    if (a === 'pass' && m === 'POST') return await sessionPass(req, b);
    const p = await passFrom(req);
    if (a === 'me' && m === 'GET') return await home(p);
    if (a === 'shared' && m === 'GET') return await shared(p, topics([new URL(req.url).searchParams.get('topic')])[0] ?? '');
    if (a === 'review' && !id && m === 'GET') return await review(p);
    if (a === 'review' && id && m === 'POST') return await decide(p, id, b);
    if (a === 'videos') {
      if (!id && m === 'POST') return await start(p, b);
      if (act === 'done' && m === 'POST') return await finish(p, id);
      if (act === 'play' && m === 'POST') return await play(p, id, b.download === true);
      if (act === 'report' && m === 'POST') return await report(p, id, b);
      if (id && !act && m === 'PATCH') return await change(p, id, b);
      if (id && !act && m === 'DELETE') return await remove(p, id);
    }
    for (const [name, table, save] of [['channels', 'clip_channels', saveChannel], ['collections', 'clip_collections', saveCollection]] as const) {
      if (a !== name) continue;
      if (!id && m === 'POST') return await save(p, null, b);
      if (isId(id) && m === 'PATCH') return await save(p, id, b);
      if (isId(id) && m === 'DELETE') {
        must(await db.from(table).delete().eq('id', id).eq('app', p.app).eq('owner_id', p.person_id).select('id'), 'remove that');
        return json({ ok: true });
      }
    }
    throw new HttpError(404, 'Not found.');
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error('[story-clips]', e);
    return json({ error: 'Something went wrong. Please try again.' }, 500);
  }
});
