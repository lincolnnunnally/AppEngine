// A sign-in code you can type, alongside the emailed link (owner, 2026-12-03).
//
// Phone mail apps (Spacemail, Gmail, Outlook) open links in their own built-in
// browser. The magic link signs you in *there*, inside the mail app, and the
// session never reaches Safari or Chrome. A short code read off the email and
// typed into the real browser fixes that: the code IS the Auth.js verification
// token, so typing it does exactly what tapping the link does.
//
// Imported by node's test runner: relative imports, no framework code.

/** 31 letters and digits with no look-alikes: no 0 or O, no 1, I or L. */
export const SIGN_IN_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export const SIGN_IN_CODE_LENGTH = 8;

/**
 * How long a link or code stays good. 8 characters from 31 is about 8.5 × 10^11
 * codes; with an hour to guess, brute force is not a practical attack.
 */
export const SIGN_IN_CODE_MAX_AGE_SECONDS = 60 * 60;

/** A fresh code, uniformly random (rejection sampling, so no letter is favoured). */
export function generateSignInCode(random: (bytes: Uint8Array) => Uint8Array = (b) => crypto.getRandomValues(b)): string {
  const alphabet = SIGN_IN_CODE_ALPHABET;
  const limit = 256 - (256 % alphabet.length);
  let code = "";
  while (code.length < SIGN_IN_CODE_LENGTH) {
    for (const byte of random(new Uint8Array(16))) {
      if (byte < limit) code += alphabet[byte % alphabet.length];
      if (code.length === SIGN_IN_CODE_LENGTH) break;
    }
  }
  return code;
}

/** ABCD-EFGH: easier to read off one screen and type on another. */
export function formatSignInCode(code: string): string {
  return code.length === SIGN_IN_CODE_LENGTH ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
}

/**
 * What a person typed, back to the stored code: any case, with or without the
 * dash or spaces. Returns undefined when it cannot be a code we sent.
 */
export function normalizeSignInCode(input: unknown): string | undefined {
  const cleaned = String(input ?? "")
    .toUpperCase()
    .replace(/[\s\-–—_.]/g, "");
  if (cleaned.length !== SIGN_IN_CODE_LENGTH) return undefined;
  for (const char of cleaned) {
    if (!SIGN_IN_CODE_ALPHABET.includes(char)) return undefined;
  }
  return cleaned;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
}

/** The sign-in email: the code first (it works in any browser), the link second. */
export function signInEmail({ url, host, code }: { url: string; host: string; code: string }) {
  const shown = formatSignInCode(code);
  const minutes = Math.round(SIGN_IN_CODE_MAX_AGE_SECONDS / 60);
  const subject = `Your sign-in code for ${host}: ${shown}`;
  const text = [
    `Your sign-in code: ${shown}`,
    "",
    `On your phone? Type this code on the page you signed in from, in Safari or Chrome. Tapping a link in a mail app often signs you in inside the mail app instead.`,
    "",
    `Or open this link in the same browser:`,
    url,
    "",
    `The code and the link work once and expire in ${minutes} minutes. If you didn't ask to sign in, ignore this email.`
  ].join("\n");
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f4f5f7;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#14161a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:12px;padding:28px">
<tr><td style="font-size:15px;line-height:1.5">Your sign-in code for <strong>${escapeHtml(host)}</strong></td></tr>
<tr><td style="padding:14px 0 6px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:34px;font-weight:700;letter-spacing:4px">${escapeHtml(shown)}</td></tr>
<tr><td style="font-size:15px;line-height:1.5;padding-bottom:20px">On your phone? Type this code on the page you signed in from, in Safari or Chrome. Tapping a link in a mail app often signs you in inside the mail app instead.</td></tr>
<tr><td style="padding-bottom:20px"><a href="${escapeHtml(url)}" style="display:inline-block;background:#14161a;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600">Or sign in with this link</a></td></tr>
<tr><td style="font-size:13px;line-height:1.5;color:#5b616e">The code and the link work once and expire in ${minutes} minutes. If you didn't ask to sign in, ignore this email.</td></tr>
</table></td></tr></table></body></html>`;
  return { subject, text, html };
}

/**
 * The address a sign-in was requested for, remembered for an hour on /signin
 * paths only, so the code box needs just the code. Not a secret: the code is.
 */
export const SIGN_IN_EMAIL_COOKIE = "signin-email";
