// Some addresses are the key to a private page: an invite, a family agreement, a household's food pass.
// Whoever has the link can open the page, so the link must not be kept in analytics.
//
// The tracker masks these in the browser too, but it is copied into each app and copies fall behind. The server
// masks every event on arrival, so an app is covered whatever copy it runs, and a new private route is added in
// one place: here.
//
// SECRET_WORDS is the tracker's own list (shared-client/lpl-telemetry/telemetry.ts); mask.test.ts fails if they differ.

/** Path words whose next segment is a secret in every app. */
export const SECRET_WORDS = [
  'invite', 'invites', 'invitation', 'confirm', 'unsubscribe', 'reset', 'reset-password', 'verify',
  'accept', 'magic', 'magic-link', 'token', 'claim', 'family-pass', 'order', 'orders', 'ticket',
  'tickets', 'tax-exempt',
];

/** More words that are private in one app only. The same word can be public elsewhere (/s/church on Engrave Market). */
export const APP_WORDS: Record<string, string[]> = {
  appengine: ['c'], // /solve/c/<token>: the link is the whole credential
  childfirst: ['mediate', 'agree'],
  kidsafe: ['s', 't'], // share links, and a child's tag
  operate: ['p', 'quick', 'check', 'evidence', 'reply', 'receipt', 'invoice'],
  plenty: ['pass', 's'], // a household's pass and store card
  sandlot: ['join'], // joins a family
  snip: ['studio'],
  uug: ['need'],
};

const UUID_SEGMENT = /\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?=\/|$)/gi;

const after = (words: string[]) => new RegExp(`(\\/(?:${words.join('|')})\\/)[^/]+`, 'gi');
const patterns = new Map<string, RegExp>();

/** The path with secrets replaced and no query or fragment. Masking a masked path changes nothing. */
export function maskPath(app: string, path: string | null): string | null {
  if (!path) return path;
  let pattern = patterns.get(app);
  if (!pattern) {
    const own = Object.prototype.hasOwnProperty.call(APP_WORDS, app) ? APP_WORDS[app] : [];
    pattern = after([...SECRET_WORDS, ...own]);
    patterns.set(app, pattern);
  }
  return path.replace(/[?#].*$/s, '').replace(pattern, '$1:token').replace(UUID_SEGMENT, '/:id');
}

/** Only the referring site: a full address can carry a secret in its path or query. */
export function maskReferrer(referrer: string | null): string | null {
  if (!referrer) return null;
  try {
    const { origin } = new URL(referrer);
    return origin === 'null' ? null : origin;
  } catch {
    return null;
  }
}
