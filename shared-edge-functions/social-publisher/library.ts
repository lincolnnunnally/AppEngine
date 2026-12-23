// Social Publisher: sharing new library pieces to the company channels (owner, 2026-11-24; moved here from
// ChurchConnect backend/utils/library_share.py on 2026-12-23, owner, 2026-12-22: "we want every app to have access
// to this service so it doesnt need to be controlled by churchconnect").
//
// The Ideas app writes guides and articles into public.lpl_articles; each site publishes its own rows. This turns a
// newly published piece into a scheduled post on the company channel whose readers it is for. The rules are
// ChurchConnect's, unchanged; only the way a channel is found changed: ChurchConnect matched a Page by its name, the
// service uses the brand the owner assigned the channel to on the dashboard, and only channels marked auto_share.
//
//   - Facebook: the app's own brand's Page (no fallback since 2026-12-23). Instagram: the
//     app's own brand only, and only pieces with a picture card. YouTube: one Short a day from pieces with a reel.
//   - A piece with a short line (social_line) goes out as its picture card with that line and the link (owner,
//     2026-12-14). Instagram and YouTube use the piece's version for that platform (social_versions, owner 2026-12-18).
//   - At most one post per channel per Eastern day (counting posts made by hand), guides first, nothing before 8am
//     Eastern. The United Under God Page also carries one sister-site piece a day in the afternoon (owner, 2026-12-12),
//     never a business tool (owner, 2026-12-15).
//   - A piece is shared once per channel, only within 48 hours of going live; a failure is retried up to 3 times.
//
// Pure: no network and no database, so Node can test it.

export const SHARE_WINDOW_MS = 48 * 3600_000;
export const REEL_PAUSE_MS = 2 * 86400_000;
export const MAX_TRIES = 3;
export const SHARE_FROM_HOUR = 8; // Eastern
export const FAMILY_AFTER_HOUR = 15; // Eastern
export const FAMILY_SLOT = 'family';
export const YOUTUBE_SLOT = 'youtube';
export const FAMILY_BRAND = 'uug';

/**
 * lpl_articles.app -> the public URL of a piece, the brand whose channels carry it and, when set, the only
 * lpl_articles.section its channels share. Church Connect's channels share only the stories of a church need and
 * the feature built for it (owner, 2026-12-23: "let's focus our posts on needs and solutions that Church Connect
 * helps solve"), which the Ideas app writes in section church-office (lane churchconnect-stories). Its devotionals,
 * verses and pastoral articles stay on churchconnect.cloud.
 */
export const APPS: Record<string, { url: string; brand: string; sections?: string[] }> = {
  'uug': { url: 'https://www.unitedundergod.org/articles/{slug}', brand: 'uug' },
  'churchconnect': { url: 'https://www.churchconnect.cloud/guides/{slug}', brand: 'churchconnect', sections: ['church-office'] },
  'sanctuary-avl': { url: 'https://sanctuaryavl.unitedundergod.org/guides/{slug}', brand: 'sanctuary-avl' },
  'kids-need-dads': { url: 'https://kidsneeddad.com/articles/{slug}', brand: 'knd' },
  'rally': { url: 'https://rally.unitedundergod.org/articles/{slug}', brand: 'rally' },
  'best-life': { url: 'https://bestlife.unitedundergod.org/articles/{slug}', brand: 'bestlife' },
  'kidsafe': { url: 'https://kidsafe.unitedundergod.org/guides/{slug}', brand: 'kidsafe' },
  'kindred': { url: 'https://kindred.unitedundergod.org/guides/{slug}', brand: 'kindred' },
  'aligned-souls': { url: 'https://alignedsouls.unitedundergod.org/guides/{slug}', brand: 'alignedsouls' },
  'furfriend': { url: 'https://furfriend.pet/guides/{slug}', brand: 'furfriend' },
  'laser': { url: 'https://laser.engrave.market/guides/{slug}', brand: 'laser' },
  'easypeazy': { url: 'https://easypeazy.site/guides/{slug}', brand: 'easypeazy' },
  'commons': { url: 'https://commons.unitedundergod.org/guides/{slug}', brand: 'commons' },
  'ai-website-design': { url: 'https://ai-website.design/guides/{slug}', brand: 'aiwebsite' },
  'childfirst': { url: 'https://childfirst.unitedundergod.org/guides/{slug}', brand: 'childfirst' },
  'groundwork': { url: 'https://groundwork.unitedundergod.org/guides/{slug}', brand: 'groundwork' },
  'operate': { url: 'https://operate.unitedundergod.org/guides/{slug}', brand: 'operate' },
  'snip': { url: 'https://snip.show/guides/{slug}', brand: 'snip' },
};

/**
 * A brand whose Facebook Page also takes an app's pieces when the app's own Page is busy or not connected. Empty on
 * purpose: Sanctuary AVL no longer posts on the Church Connect Page (owner, 2026-12-23: "This AVL post doesn't make
 * sense without some other context ... let's just stop posting Sanctuary AVL on Church Connect"). A business without
 * its own connected Page is not shared anywhere.
 */
export const FALLBACK_BRANDS: Record<string, string[]> = {};

/** Sister sites whose pieces speak United Under God's own why (06_UNITED_UNDER_GOD__VISION.md). */
export const FAMILY_MAP: Record<string, string> = {
  'kids-need-dads': 'https://kidsneeddad.com/articles/{slug}',
  'rebuilding': 'https://kidsneeddad.com/articles/{slug}',
  'rally': 'https://rally.unitedundergod.org/articles/{slug}',
  'kidsafe': 'https://kidsafe.unitedundergod.org/guides/{slug}',
  'kindred': 'https://kindred.unitedundergod.org/guides/{slug}',
  'aligned-souls': 'https://alignedsouls.unitedundergod.org/guides/{slug}',
};

/** United Under God's YouTube channel: the family sites and the three that posted before every app had channels. */
export const YOUTUBE_MAP: Record<string, string> = {
  ...FAMILY_MAP,
  'churchconnect': APPS['churchconnect'].url,
  'uug': APPS['uug'].url,
  'sanctuary-avl': APPS['sanctuary-avl'].url,
};

/** Every lpl_articles.app the share reads. */
export const LIBRARY_APPS = [...new Set([...Object.keys(APPS), ...Object.keys(FAMILY_MAP)])];

export const CARD_URL = 'https://ideas.unitedundergod.org/api/card/{id}.png';
export const CARD_JPEG_URL = 'https://ideas.unitedundergod.org/api/card-jpg/{id}.jpg';
const KIND_RANK: Record<string, number> = { article: 0, lesson: 1, sermon_starter: 2, devotional: 3, verse: 4 };

export type Piece = Record<string, unknown> & { id?: unknown; app?: unknown; slug?: unknown; published_at?: unknown };
export type Chan = {
  id: string; platform: string; brand_slug: string | null; account_name: string | null; status: string;
  token_secret_id: string | null; auto_share: boolean;
};
export type Shared = {
  connection_id: string | null; library_ref?: string | null; status?: string | null; slot?: string | null;
  source?: string | null; hidden?: boolean | null; created_at?: string | null; published_at?: string | null;
  scheduled_at?: string | null; media_urls?: string[] | null; format?: string | null;
};
export type Planned = {
  connection_id: string; account_name: string; library_ref: string; platform: string; text: string;
  media_urls: string[] | null; slot_key: string; slot?: string; format?: string; title?: string;
};

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));

export function when(value: unknown): Date | null {
  if (value instanceof Date) return value;
  const s = str(value);
  if (!s) return null;
  const d = new Date(/([zZ]|[+-]\d\d:?\d\d)$/.test(s) ? s : `${s}Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function eastern(d: Date): { day: string; hour: number } {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
  }).formatToParts(d).map((p) => [p.type, p.value]));
  return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

export const easternDay = (d: Date) => eastern(d).day;

export function libraryRef(p: Piece): string {
  const py = (v: unknown) => (v === null || v === undefined ? 'None' : String(v));
  return `${py(p.app)}:${py(p.slug)}`;
}

function pieceUrl(p: Piece, map: Record<string, string>): string | null {
  const pattern = map[str(p.app)];
  const slug = str(p.slug).trim();
  return pattern && slug ? pattern.replace('{slug}', slug) : null;
}

const APP_URLS: Record<string, string> = Object.fromEntries(Object.entries(APPS).map(([a, v]) => [a, v.url]));

/** Whether an app's own channels share this piece: any piece, or only its sections when the app names some. */
export function forOwnChannels(p: Piece): boolean {
  const only = APPS[str(p.app)]?.sections;
  return !only || only.includes(str(p.section));
}

export function cardUrl(p: Piece, platform = 'facebook'): string | null {
  const id = str(p.id).trim();
  if (!id || !str(p.social_line).trim()) return null;
  return (platform === 'instagram' ? CARD_JPEG_URL : CARD_URL).replace('{id}', id);
}

export function reelUrl(p: Piece): string | null {
  const url = str(p.reel_url).trim();
  return url.startsWith('https://') && url.split('?', 1)[0].toLowerCase().endsWith('.mp4') ? url : null;
}

function isMp4(u: unknown): boolean {
  return str(u).split('?', 1)[0].toLowerCase().endsWith('.mp4');
}

export function reelFailedLately(post: Shared, now: Date): boolean {
  if (post.status !== 'failed') return false;
  if (post.format !== 'reel' && !(post.media_urls ?? []).some(isMp4)) return false;
  const made = when(post.created_at);
  return Boolean(made && now.getTime() - made.getTime() < REEL_PAUSE_MS);
}

export function mediaFor(p: Piece, platform = 'facebook', reelsOk = true): string[] | null {
  if (platform === 'instagram' && reelsOk && cardUrl(p) && reelUrl(p)) return [reelUrl(p)!];
  const card = cardUrl(p, platform);
  return card ? [card] : null;
}

export function version(p: Piece, platform: string): { title: string; text: string; hashtags: string[] } | null {
  let raw = p.social_versions as unknown;
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw); } catch { return null; }
  }
  const v = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>)[platform] : null;
  if (!v || typeof v !== 'object' || Array.isArray(v) || !str((v as Record<string, unknown>).text).trim()) return null;
  const rec = v as Record<string, unknown>;
  const tags = (Array.isArray(rec.hashtags) ? rec.hashtags : []).map((t) => str(t).trim()).filter((t) => t.startsWith('#'));
  return { title: str(rec.title).trim(), text: str(rec.text).trim(), hashtags: tags };
}

export function host(url: string): string {
  const h = url.split('://').slice(-1)[0].split('/', 1)[0];
  return h.startsWith('www.') ? h.slice(4) : h;
}

export function instagramText(p: Piece, url: string): string {
  const v = version(p, 'instagram');
  const line = v ? v.text : str(p.social_line).trim();
  const h = host(url);
  const text = h ? `${line}\n\nRead more at ${h}` : line;
  return v && v.hashtags.length ? `${text}\n\n${v.hashtags.join(' ')}` : text;
}

/** Python's urllib.parse.quote(s, safe=''). */
function pyQuote(s: string): string {
  return encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}

/** The link a Facebook post carries, tagged so its visits can be counted per app, piece and Page (owner, 2026-12-19). */
export function trackedUrl(url: string, p: Piece, page: string, media: string[] | null = null): string {
  const slug = str(p.slug).trim();
  if (!url || !slug) return url;
  const kind = media && media.some(isMp4) ? 'reel' : media && media.length ? 'card' : 'text';
  const tags = `utm_source=facebook&utm_medium=organic_social&utm_campaign=${pyQuote(slug)}&utm_content=${page}_${kind}`;
  return `${url}${url.includes('?') ? '&' : '?'}${tags}`;
}

export function postText(p: Piece, url: string): string {
  const line = str(p.social_line).trim();
  if (line && cardUrl(p)) return `${line}\n\n${url}`;
  const social = str(p.social_post).trim();
  if (social) return `${social}\n\n${url}`;
  const title = str(p.title).trim();
  const blurb = (str(p.excerpt) || str(p.seo_description)).trim();
  return [title, blurb].filter(Boolean).concat([url]).join('\n\n');
}

export function postDay(post: Shared): Date | null {
  const status = str(post.status);
  if (status === 'published') return when(post.published_at) ?? when(post.created_at);
  if (status === 'scheduled' || status === 'publishing') return when(post.scheduled_at) ?? when(post.created_at);
  if (status === 'failed' || status === 'cancelled') return null;
  return when(post.published_at) ?? when(post.scheduled_at) ?? when(post.created_at);
}

function usable(c: Chan, platform: string): boolean {
  return c.platform === platform && c.status === 'connected' && Boolean(c.token_secret_id) && c.auto_share;
}

/** The channels an app's piece may go to on one platform, in order of preference. */
export function channelsFor(app: string, platform: string, channels: Chan[]): Chan[] {
  const own = APPS[app]?.brand;
  if (!own) return [];
  const brands = platform === 'facebook' ? [own, ...(FALLBACK_BRANDS[app] ?? [])] : [own];
  const byName = (a: Chan, b: Chan) => str(a.account_name).localeCompare(str(b.account_name)) || a.id.localeCompare(b.id);
  return brands.flatMap((b) => channels.filter((c) => usable(c, platform) && c.brand_slug === b).sort(byName));
}

const published = (p: Piece) => when(p.published_at)!.getTime();

/** Which pieces to post on which channels now: at most one per channel. */
export function planShares(pieces: Piece[], channels: Chan[], shared: Shared[], now: Date, platform = 'facebook'): Planned[] {
  const { day: today, hour } = eastern(now);
  if (hour < SHARE_FROM_HOUR) return [];
  const done = new Set<string>();
  const busy = new Set<string>();
  const failures = new Map<string, number>();
  const failedToday = new Map<string, number>();
  const noReels = new Set<string>();
  const key = (cid: unknown, ref: unknown) => `${str(cid)}|${str(ref)}`;
  for (const s of shared) {
    const k = key(s.connection_id, s.library_ref);
    if (reelFailedLately(s, now)) noReels.add(str(s.connection_id));
    const made = when(s.created_at);
    // A released library row of today moves the slot key on, so the next share that day gets a fresh row id.
    if (s.source === 'library' && s.slot !== FAMILY_SLOT && (s.status === 'failed' || s.status === 'cancelled') &&
        made && easternDay(made) === today) {
      failedToday.set(str(s.connection_id), (failedToday.get(str(s.connection_id)) ?? 0) + 1);
    }
    if (s.status === 'failed' && !s.hidden) {
      failures.set(k, (failures.get(k) ?? 0) + 1);
      if (failures.get(k)! >= MAX_TRIES) done.add(k);
    } else {
      done.add(k);
    }
    let d = postDay(s);
    if (d && d < now && (s.status === 'scheduled' || s.status === 'publishing')) d = now;
    if (d && easternDay(d) === today && s.slot !== FAMILY_SLOT) busy.add(str(s.connection_id));
  }
  const fresh = pieces.filter((p) => {
    const live = when(p.published_at);
    if (!live || live > now || now.getTime() - live.getTime() > SHARE_WINDOW_MS || !pieceUrl(p, APP_URLS)) return false;
    if (!forOwnChannels(p)) return false;
    return !(platform === 'instagram' && !cardUrl(p));
  });
  fresh.sort((a, b) => {
    const ra = platform === 'instagram' && !reelUrl(a) ? 1 : 0;
    const rb = platform === 'instagram' && !reelUrl(b) ? 1 : 0;
    if (ra !== rb) return ra - rb;
    const ka = KIND_RANK[str(a.kind)] ?? 9, kb = KIND_RANK[str(b.kind)] ?? 9;
    if (ka !== kb) return ka - kb;
    return published(b) - published(a);
  });
  const plan: Planned[] = [];
  for (const p of fresh) {
    const ref = libraryRef(p);
    for (const c of channelsFor(str(p.app), platform, channels)) {
      if (busy.has(c.id) || done.has(key(c.id, ref))) continue;
      const url = pieceUrl(p, APP_URLS)!;
      const media = mediaFor(p, platform, !noReels.has(c.id));
      plan.push({
        connection_id: c.id, account_name: c.account_name ?? c.brand_slug ?? '', library_ref: ref, platform,
        text: platform === 'instagram' ? instagramText(p, url) : postText(p, trackedUrl(url, p, 'own', media)),
        media_urls: media, slot_key: `library-share:${c.id}:${today}:${failedToday.get(c.id) ?? 0}`,
      });
      busy.add(c.id);
      done.add(key(c.id, ref));
      break;
    }
  }
  return plan;
}

/** At most one sister-site piece a day on the United Under God Page, in the afternoon, the sites taking turns. */
export function planFamilyShare(pieces: Piece[], channels: Chan[], shared: Shared[], now: Date): Planned[] {
  const { day: today, hour } = eastern(now);
  if (hour < FAMILY_AFTER_HOUR) return [];
  const conn = channelsFor('uug', 'facebook', channels).find((c) => c.brand_slug === FAMILY_BRAND);
  if (!conn) return [];
  const cid = conn.id;
  const done = new Set<string>();
  const failures = new Map<string, number>();
  let released = 0;
  const lastTurn = new Map<string, number>();
  let reelsOk = true;
  for (const s of shared) {
    if (s.connection_id !== cid) continue;
    if (reelFailedLately(s, now)) reelsOk = false;
    const ref = str(s.library_ref);
    if (s.status === 'failed' && !s.hidden) {
      failures.set(ref, (failures.get(ref) ?? 0) + 1);
      if (failures.get(ref)! >= MAX_TRIES) done.add(ref);
    } else {
      done.add(ref);
    }
    if (s.slot !== FAMILY_SLOT) continue;
    const made = when(s.created_at);
    if (s.status === 'failed' || s.status === 'cancelled') {
      if (made && easternDay(made) === today) released++;
      continue;
    }
    if (made && easternDay(made) === today) return [];
    const app = ref.split(':', 1)[0];
    if (made && (!lastTurn.has(app) || made.getTime() > lastTurn.get(app)!)) lastTurn.set(app, made.getTime());
  }
  const fresh = pieces.filter((p) => {
    const app = str(p.app);
    const live = when(p.published_at);
    if (!(app in FAMILY_MAP) || !str(p.slug).trim() || (str(p.kind) || 'article') !== 'article') return false;
    return Boolean(live && live <= now && now.getTime() - live.getTime() <= SHARE_WINDOW_MS && !done.has(libraryRef(p)));
  });
  if (!fresh.length) return [];
  const epoch = Date.UTC(2000, 0, 1);
  const hasReel = (p: Piece) => reelsOk && Boolean(cardUrl(p)) && Boolean(reelUrl(p));
  fresh.sort((a, b) => {
    const ta = lastTurn.get(str(a.app)) ?? epoch, tb = lastTurn.get(str(b.app)) ?? epoch;
    if (ta !== tb) return ta - tb;
    const ra = hasReel(a) ? 0 : 1, rb = hasReel(b) ? 0 : 1;
    if (ra !== rb) return ra - rb;
    return published(b) - published(a);
  });
  const p = fresh[0];
  const url = FAMILY_MAP[str(p.app)].replace('{slug}', str(p.slug).trim());
  const reel = reelsOk && cardUrl(p) ? reelUrl(p) : null;
  const media = reel ? [reel] : mediaFor(p);
  return [{
    connection_id: cid, account_name: conn.account_name ?? 'United Under God', library_ref: libraryRef(p),
    text: postText(p, trackedUrl(url, p, 'family', media)), slot: FAMILY_SLOT, platform: 'facebook', media_urls: media,
    ...(reel ? { format: 'reel' } : {}), slot_key: `library-share:${cid}:${today}:${FAMILY_SLOT}:${released}`,
  }];
}

/** The apps whose reels a YouTube channel takes: its own brand's, or the family list on United Under God's. */
export function youtubePool(conn: Chan): Record<string, string> {
  if (conn.brand_slug === FAMILY_BRAND) return YOUTUBE_MAP;
  // A brand's channel also takes the apps that fall back to it (Sanctuary AVL on Church Connect's), as ChurchConnect did.
  return Object.fromEntries(Object.entries(APPS)
    .filter(([a, v]) => v.brand === conn.brand_slug || (FALLBACK_BRANDS[a] ?? []).includes(String(conn.brand_slug)))
    .map(([a, v]) => [a, v.url]));
}

export function youtubeText(p: Piece, url: string): string {
  const v = version(p, 'youtube');
  const line = v ? v.text : str(p.social_line).trim();
  const tags = [...(v ? v.hashtags : []).filter((t) => t.toLowerCase() !== '#shorts'), '#Shorts'].join(' ');
  return `${line}\n\nRead more at ${host(url)}\n\n${tags}`;
}

export function youtubeTitle(p: Piece): string {
  const v = version(p, 'youtube');
  return [...((v && v.title) || str(p.social_line).trim())].slice(0, 100).join('');
}

/** At most one Short a day for each YouTube channel that shares automatically. */
export function planYoutubeShorts(pieces: Piece[], channels: Chan[], shared: Shared[], now: Date): Planned[] {
  const { day: today, hour } = eastern(now);
  if (hour < SHARE_FROM_HOUR) return [];
  const epoch = Date.UTC(2000, 0, 1);
  const plan: Planned[] = [];
  for (const conn of channels) {
    if (!usable(conn, 'youtube')) continue;
    const cid = conn.id;
    const pool = youtubePool(conn);
    const done = new Set<string>();
    const failures = new Map<string, number>();
    const lastTurn = new Map<string, number>();
    let released = 0;
    let busy = false;
    for (const s of shared) {
      if (s.connection_id !== cid) continue;
      const ref = str(s.library_ref);
      const made = when(s.created_at);
      if (s.status === 'failed' && !s.hidden) {
        failures.set(ref, (failures.get(ref) ?? 0) + 1);
        if (failures.get(ref)! >= MAX_TRIES) done.add(ref);
      } else {
        done.add(ref);
      }
      if (s.status === 'failed' || s.status === 'cancelled') {
        if (made && easternDay(made) === today) released++;
        continue;
      }
      let d = postDay(s);
      if (d && d < now && (s.status === 'scheduled' || s.status === 'publishing')) d = now;
      if (d && easternDay(d) === today) busy = true;
      const app = ref.split(':', 1)[0];
      if (made && (!lastTurn.has(app) || made.getTime() > lastTurn.get(app)!)) lastTurn.set(app, made.getTime());
    }
    if (busy) continue;
    const fresh = pieces.filter((p) => {
      const live = when(p.published_at);
      if (!(str(p.app) in pool) || !str(p.slug).trim() || !cardUrl(p) || !reelUrl(p)) return false;
      if (conn.brand_slug !== FAMILY_BRAND && !forOwnChannels(p)) return false;
      return Boolean(live && live <= now && now.getTime() - live.getTime() <= SHARE_WINDOW_MS && !done.has(libraryRef(p)));
    });
    if (!fresh.length) continue;
    fresh.sort((a, b) => {
      const ta = lastTurn.get(str(a.app)) ?? epoch, tb = lastTurn.get(str(b.app)) ?? epoch;
      return ta !== tb ? ta - tb : published(b) - published(a);
    });
    const p = fresh[0];
    const url = pool[str(p.app)].replace('{slug}', str(p.slug).trim());
    plan.push({
      connection_id: cid, account_name: conn.account_name ?? 'YouTube', library_ref: libraryRef(p), platform: 'youtube',
      slot: YOUTUBE_SLOT, text: youtubeText(p, url), title: youtubeTitle(p), media_urls: [reelUrl(p)!],
      slot_key: `library-share:${cid}:${today}:${YOUTUBE_SLOT}:${released}`,
    });
  }
  return plan;
}

/**
 * A post as the planners read it. A send that started and never reported back (outcome_unknown) may have gone
 * out: it counts as sent on the day it was tried, so the share neither retries that piece nor uses that day again.
 */
export function asShared<T extends Shared & { outcome_unknown?: boolean | null }>(row: T): Shared {
  if (!row.outcome_unknown) return row;
  return { ...row, status: 'published', published_at: row.published_at ?? row.scheduled_at ?? row.created_at ?? null };
}

/** Every share due now, in ChurchConnect's order: each Page, each Instagram, the family share, the Shorts. */
export function planAll(pieces: Piece[], channels: Chan[], recent: Shared[], turns: Shared[], now: Date): Planned[] {
  // A Short is one of the channel's posts for the day: posts made by hand or by an app count too.
  const youtubeHistory = [...turns, ...recent.filter((r) => !r.library_ref)];
  return [
    ...planShares(pieces, channels, recent, now),
    ...planShares(pieces, channels, recent, now, 'instagram'),
    ...planFamilyShare(pieces, channels, turns, now),
    ...planYoutubeShorts(pieces, channels, youtubeHistory, now),
  ];
}

/** A stable row id for a planned share: a second insert of the same channel's slot is refused. */
export async function slotId(slotKey: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(slotKey)));
  d[6] = (d[6] & 0x0f) | 0x50;
  d[8] = (d[8] & 0x3f) | 0x80;
  const h = [...d.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}
