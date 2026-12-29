// The rules of the story clip library, with no network in them so they can be tested.

export const APPS = ['snip', 'kindred', 'aligned-souls', 'best-life', 'kids-need-dads'] as const;
/** Apps whose people sign in with the shared Supabase account, so their browser can ask for its own pass. */
export const SESSION_APPS = ['snip', 'best-life', 'kids-need-dads'];
/** Apps where people have a circle. Elsewhere "people I'm connected with" is not offered. */
export const CIRCLE_APPS = ['kindred', 'aligned-souls'];

export const TONES = ['candid', 'professional', 'energetic'];
export const AUDIENCES = ['me', 'circle', 'help'];
export const MAX_FILE = 52_428_800; // the shared storage project takes no larger file
export const MAX_POSTER = 300_000;
const GB = 1024 ** 3;

export type Limits = { clips: number; bytes: number; seconds: number };

/** What one person may keep. Storage is the running cost, so a person in an app gets a small shelf. */
export function limitsFor(app: string, reviewer: boolean): Limits {
  if (app === 'snip') return reviewer ? { clips: 2000, bytes: 20 * GB, seconds: 900 } : { clips: 40, bytes: 1 * GB, seconds: 600 };
  return { clips: 12, bytes: 300 * 1024 * 1024, seconds: 180 };
}
/** The most any one app may keep, whoever is asking, so a flood of accounts cannot run up the bill. */
export const APP_CEILING = 25 * GB;

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

export type Pass = {
  app: string; person_id: string; person_name: string; circle: string[]; blocked: string[]; reviewer: boolean;
};
export type Video = {
  id: string; app: string; owner_id: string; owner_name: string; audience: string; status: string;
};

const MIME: Record<string, string> = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };

export function text(v: unknown, max: number): string {
  return typeof v === 'string' ? v.replace(/\u0000/g, '').trim().slice(0, max) : '';
}

/** Topics are how clips are found and compiled, so "Co-Parenting" and "co parenting" are one topic. */
export function topics(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const out = v.map((t) => text(t, 40).toLowerCase().replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
  return [...new Set(out)].slice(0, 6);
}

export function audience(v: unknown, app: string): string {
  const a = typeof v === 'string' && AUDIENCES.includes(v) ? v : 'me';
  if (a === 'circle' && !CIRCLE_APPS.includes(app)) throw new HttpError(400, 'This app has no circle to share with.');
  if (a !== 'me' && app === 'snip') return 'me'; // Snip is a person's own workshop: posting is how they share
  return a;
}

/** Sharing puts a clip in front of other people, so it needs a clear yes and the words said in it. */
export function sharingProblem(a: string, agreed: boolean, transcript: string): string | null {
  if (a === 'me') return null;
  if (!agreed) return 'Please agree to share it first.';
  if (transcript.length < 10) return 'Add the words said in the video, so people can read along.';
  return null;
}

/** A clip for everyone waits for a person to look at it. A clip for your circle goes to people you chose. */
export function statusFor(a: string): string {
  return a === 'help' ? 'waiting' : 'live';
}

export type Upload = { mime: string; ext: string; bytes: number; seconds: number };

export function checkUpload(input: Record<string, unknown>, limits: Limits, used: { clips: number; bytes: number; app_bytes: number }): Upload {
  const mime = String(input.mime ?? '').split(';')[0].trim().toLowerCase();
  const ext = MIME[mime];
  const bytes = Number(input.bytes);
  const seconds = Number(input.seconds);
  if (!ext) throw new HttpError(400, 'That is not a video this library can keep.');
  if (!Number.isFinite(bytes) || bytes <= 0 || !Number.isFinite(seconds) || seconds <= 0) throw new HttpError(400, 'That video could not be read.');
  if (bytes > MAX_FILE) throw new HttpError(413, 'That clip is over 50 MB. Make it a little shorter.');
  if (seconds > limits.seconds + 1) throw new HttpError(413, `Clips here can be up to ${Math.round(limits.seconds / 60)} minutes.`);
  if (used.clips >= limits.clips) throw new HttpError(409, `You have ${limits.clips} clips saved, which is the most for now. Remove one to add another.`);
  if (used.bytes + bytes > limits.bytes) throw new HttpError(409, 'Your library is full. Remove a clip to make room.');
  if (used.app_bytes + bytes > APP_CEILING) throw new HttpError(503, 'The library is full for now. Your clip is still on this device.');
  return { mime, ext, bytes: Math.round(bytes), seconds: Math.round(seconds * 10) / 10 };
}

/** Who may watch. The same rule decides what is listed and what plays. */
export function maySee(p: Pass, v: Video): boolean {
  // A Snip manager looks after what is waiting in every app, and nothing else in them.
  if (p.app === 'snip' && p.reviewer && v.audience !== 'me' && (v.status === 'waiting' || v.status === 'reported')) return true;
  if (v.app !== p.app || v.status === 'deleting') return false;
  if (v.owner_id === p.person_id) return v.status !== 'uploading';
  if (p.blocked.includes(v.owner_id)) return false;
  if (v.audience === 'circle' && v.status === 'live') return p.circle.includes(v.owner_id);
  if (v.audience === 'help' && v.status === 'live') return true;
  return p.reviewer && v.audience !== 'me' && (v.status === 'waiting' || v.status === 'reported');
}

export async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
