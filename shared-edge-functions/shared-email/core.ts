// Shared email: the rules, with no network and no database, so they can be tested in Node.
// See source-of-truth/shared-email.md.

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export type Grant = {
  id: string; app_slug: string; from_email: string; from_name: string; reply_to: string | null;
  postal_address: string | null; daily_limit: number; revoked_at: string | null;
};

export type Attachment = { filename: string; content: string };

export type Mail = {
  kind: 'service' | 'marketing'; to: string; subject: string; html: string; text: string | null;
  external_ref: string; opted_in_at: string | null; attachments?: Attachment[]; reply_to?: string;
};

const MAX_FILES = 3;
const MAX_FILE_CHARS = 7_000_000; // base64, all files together: about 5 MB

/** PDFs and pictures only, as base64. Anything else is refused, never dropped: a receipt must not go without its PDF. */
function shapeAttachments(value: unknown): Attachment[] | undefined {
  if (value === undefined || value === null) return undefined;
  const bad = (m: string) => new HttpError(400, m);
  if (!Array.isArray(value) || value.length > MAX_FILES) throw bad(`Give up to ${MAX_FILES} attachments.`);
  let size = 0;
  const files = value.map((v) => {
    const filename = String(v?.filename ?? '');
    const content = typeof v?.content === 'string' ? v.content : '';
    if (!/^[\w][\w .-]{0,99}\.(pdf|png|jpe?g)$/i.test(filename)) throw bad('An attachment needs a plain file name ending in .pdf, .png or .jpg.');
    size += content.length;
    if (size > MAX_FILE_CHARS) throw bad('The attachments are too large (5 MB in all).');
    if (!content || content.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(content)) throw bad('An attachment needs its content as base64.');
    return { filename, content };
  });
  return files.length ? files : undefined;
}

const EMAIL = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]{2,}$/;

export function cleanEmail(value: unknown): string {
  const text = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return text.length <= 254 && EMAIL.test(text) ? text : '';
}

/** The email an app asked for, or a 400 saying what is wrong. */
export function shapeMail(body: Record<string, unknown>, grant: Grant, now: Date): Mail {
  const bad = (m: string) => new HttpError(400, m);
  if (body.kind !== 'service' && body.kind !== 'marketing') throw bad('Say what kind of email this is: service or marketing.');
  const to = cleanEmail(body.to);
  if (!to) throw bad('Give one full email address (to).');
  const subject = String(body.subject ?? '').replace(/\s+/g, ' ').trim();
  if (!subject || subject.length > 200) throw bad('Give a subject of up to 200 characters.');
  const html = typeof body.html === 'string' ? body.html : '';
  if (!html.trim() || html.length > 500_000) throw bad('Give the message (html).');
  const ref = String(body.external_ref ?? '').trim();
  if (!ref || ref.length > 200) throw bad('Give an external_ref, so a retry never sends the same email twice.');
  let yes: string | null = null;
  if (body.kind === 'marketing') {
    if (!grant.postal_address) throw bad('This key has no mailing address, so it can only send service email.');
    const when = new Date(String(body.opted_in_at ?? ''));
    if (Number.isNaN(when.getTime()) || when.getTime() > now.getTime() + 60_000) {
      throw bad('Say when this person asked for these emails (opted_in_at). This service does not send cold email.');
    }
    yes = when.toISOString();
  }
  // A website visitor's message is answered by writing back to the visitor, not to the app's own address.
  let reply: string | undefined;
  if (body.reply_to !== undefined && body.reply_to !== null) {
    if (body.kind !== 'service') throw bad('Only service email can name its own reply address.');
    reply = cleanEmail(body.reply_to);
    if (!reply) throw bad('Give one full email address to reply to (reply_to), or leave it out.');
  }
  return { kind: body.kind, to, subject, html, text: typeof body.text === 'string' && body.text.trim() ? body.text : null, external_ref: ref, opted_in_at: yes, attachments: shapeAttachments(body.attachments), reply_to: reply };
}

export function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** What goes to Resend. Marketing gets the stop link, the mailing address and the one-click header; service does not. */
export function resendPayload(mail: Mail, grant: Grant, stopUrl: string): Record<string, unknown> {
  const out: Record<string, unknown> = {
    from: `"${grant.from_name.replace(/["\\\r\n<>]/g, '')}" <${grant.from_email}>`,
    to: [mail.to], subject: mail.subject, html: mail.html,
  };
  if (mail.text) out.text = mail.text;
  const reply = mail.reply_to ?? grant.reply_to;
  if (reply) out.reply_to = reply;
  if (mail.attachments) out.attachments = mail.attachments;
  if (mail.kind === 'marketing') {
    const address = grant.postal_address ?? '';
    const foot = '<p style="font:12px/1.5 Arial,sans-serif;color:#6b7280;margin:28px 0 0">You asked for these emails from '
      + `${esc(grant.from_name)}. <a href="${esc(stopUrl)}" style="color:#6b7280">Unsubscribe</a><br>${esc(address)}</p>`;
    const at = mail.html.toLowerCase().lastIndexOf('</body>');
    out.html = at >= 0 ? mail.html.slice(0, at) + foot + mail.html.slice(at) : mail.html + foot;
    if (mail.text) out.text = `${mail.text}\n\nUnsubscribe: ${stopUrl}\n${address}`;
    out.headers = { 'List-Unsubscribe': `<${stopUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' };
  }
  return out;
}

export function stopToken(path: string): string {
  return /^\/u\/([0-9a-f]{48})$/.exec(path)?.[1] ?? '';
}

export function bearer(header: string | null | undefined): string {
  const raw = String(header ?? '').trim();
  return raw.toLowerCase().startsWith('bearer ') ? raw.slice(7).trim() : '';
}

export function timingSafeEqual(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export type Outcome = { status: 'sent' | 'failed' | 'unknown'; id: string | null; detail: string | null };

/**
 * One email to Resend. "failed" only when Resend refused it, so nothing went out. No answer, a 5xx or a rate
 * limit is tried once more with the same key (Resend delivers a key once), then left as "unknown".
 */
export async function deliver(fetcher: typeof fetch, apiKey: string, payload: unknown, sendId: string): Promise<Outcome> {
  let detail = 'No answer from the mail service.';
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetcher('https://api.resend.com/emails', {
        method: 'POST', signal: AbortSignal.timeout(12_000), body: JSON.stringify(payload),
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': `shared-email-${sendId}` },
      });
      const body = await res.json().catch(() => ({})) as { id?: string; message?: string };
      if (res.ok) return { status: 'sent', id: body.id ?? null, detail: null };
      detail = `Mail service ${res.status}: ${String(body.message ?? '').slice(0, 200)}`;
      if (res.status !== 409 && res.status !== 429 && res.status < 500) return { status: 'failed', id: null, detail };
    } catch {
      detail = 'No answer from the mail service.';
    }
  }
  return { status: 'unknown', id: null, detail };
}
