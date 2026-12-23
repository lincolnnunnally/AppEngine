import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bearer, cleanEmail, deliver, HttpError, resendPayload, shapeMail, stopToken, timingSafeEqual, type Grant } from './core.ts';

const now = new Date('2026-12-23T12:00:00Z');
const grant: Grant = { id: 'g', app_slug: 'demo', from_email: 'demo@emails.unitedundergod.org', from_name: 'Demo "Shop"', reply_to: 'a@b.org', postal_address: '1 Main <St>', daily_limit: 5, revoked_at: null };
const base = { kind: 'marketing', to: ' Pat@Example.org ', subject: 'New\n things', html: '<body><p>Hi</p></body>', external_ref: 'r1', opted_in_at: '2026-12-01T00:00:00Z' };
const refused = (body: Record<string, unknown>, g = grant) => assert.throws(() => shapeMail(body, g, now), (e) => e instanceof HttpError && e.status === 400);

test('an email is cleaned, and every missing piece is refused', () => {
  const m = shapeMail(base, grant, now);
  assert.equal(m.to, 'pat@example.org');
  assert.equal(m.subject, 'New things');
  for (const k of ['kind', 'to', 'subject', 'html', 'external_ref']) refused({ ...base, [k]: '' });
  refused({ ...base, to: 'a@b.org, c@d.org' });
  assert.equal(cleanEmail(['a@b.org']), '');
});

test('marketing needs the day the person said yes and a mailing address; service needs neither', () => {
  refused({ ...base, opted_in_at: undefined });
  refused({ ...base, opted_in_at: null });
  refused({ ...base, opted_in_at: '2027-01-01T00:00:00Z' });
  refused(base, { ...grant, postal_address: null });
  assert.equal(shapeMail({ ...base, kind: 'service', opted_in_at: undefined }, { ...grant, postal_address: null }, now).opted_in_at, null);
});

test('marketing carries the stop link, the address and one-click; service carries none of them', () => {
  const p = resendPayload(shapeMail({ ...base, text: 'Hi' }, grant, now), grant, 'https://x.org/u/1');
  assert.match(String(p.html), /https:\/\/x\.org\/u\/1.*1 Main &lt;St&gt;<\/p><\/body>$/);
  assert.match(String(p.text), /Unsubscribe: https:\/\/x\.org\/u\/1/);
  assert.deepEqual(p.headers, { 'List-Unsubscribe': '<https://x.org/u/1>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' });
  assert.equal(p.from, '"Demo Shop" <demo@emails.unitedundergod.org>');
  const s = resendPayload(shapeMail({ ...base, kind: 'service' }, grant, now), grant, 'https://x.org/u/1');
  assert.equal(s.html, base.html);
  assert.equal(s.headers, undefined);
});

test('a PDF or picture goes through as given; anything else is refused rather than dropped', () => {
  const pdf = { filename: 'receipt-2026.pdf', content: 'JVBERi0xLjQ=' };
  const service = { ...base, kind: 'service' };
  assert.deepEqual(resendPayload(shapeMail({ ...service, attachments: [pdf] }, grant, now), grant, 'u').attachments, [pdf]);
  assert.equal('attachments' in resendPayload(shapeMail(service, grant, now), grant, 'u'), false);
  for (const attachments of ['x', [null], [pdf, pdf, pdf, pdf], [{ ...pdf, filename: 'run.exe' }], [{ ...pdf, filename: '../a.pdf' }],
    [{ ...pdf, content: '' }], [{ ...pdf, content: 'not base64!' }], [{ ...pdf, content: 'A'.repeat(7_000_004) }]]) refused({ ...service, attachments });
});

test('a service email can name who gets the reply; otherwise replies go to the key\'s address', () => {
  const service = { ...base, kind: 'service' };
  const reply = (body: Record<string, unknown>, g = grant) => resendPayload(shapeMail(body, g, now), g, 'u').reply_to;
  assert.equal(reply({ ...service, reply_to: ' Visitor@Example.org ' }), 'visitor@example.org');
  assert.equal(reply(service), 'a@b.org');
  assert.equal(reply({ ...service, reply_to: null }), 'a@b.org');
  assert.equal(reply(service, { ...grant, reply_to: null }), undefined);
  for (const bad of ['', 'call me', 'a@b.org, c@d.org', 'a@b.org\r\nBcc: c@d.org', ['a@b.org']]) refused({ ...service, reply_to: bad });
  refused({ ...base, reply_to: 'visitor@example.org' });
});

test('a refusal is failed; no answer is tried once more with the same key, then unknown', async () => {
  const run = async (answers: (number | null)[]) => {
    const keys: string[] = [];
    const f = (async (_u: string, init: RequestInit) => {
      keys.push((init.headers as Record<string, string>)['Idempotency-Key']);
      const a = answers.shift();
      if (!a) throw new Error('down');
      return new Response(JSON.stringify(a < 300 ? { id: 'e1' } : { message: 'no' }), { status: a });
    }) as unknown as typeof fetch;
    return { out: await deliver(f, 'k', {}, 's1'), keys };
  };
  assert.deepEqual((await run([200])).out, { status: 'sent', id: 'e1', detail: null });
  assert.equal((await run([422])).out.status, 'failed');
  const retried = await run([null, 200]);
  assert.equal(retried.out.status, 'sent');
  assert.deepEqual(retried.keys, ['shared-email-s1', 'shared-email-s1']);
  assert.equal((await run([500, 429])).out.status, 'unknown');
});

test('only a whole token is a stop link', () => {
  assert.equal(stopToken('/u/' + 'a'.repeat(48)), 'a'.repeat(48));
  for (const p of ['/u/', '/u/abc', '/u/' + 'a'.repeat(48) + '/x', '/u/' + 'g'.repeat(48)]) assert.equal(stopToken(p), '');
  assert.equal(bearer('Bearer abc'), 'abc');
  assert.equal(timingSafeEqual('', 'abc'), false);
});
