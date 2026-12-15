// Smoke: the shared ad attribution helper keeps only campaign data, sends nothing by default, and can
// never put a person or customer field in an event for an ad platform.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  cleanAttribution, campaignOf, consentAllows, liveOppref, openaiEvent, assertSafe, reportConversion, ALLOWED_EVENT_FIELDS,
} from '../shared-client/ad-attribution/ad-conversions.mjs';

const now = new Date().toISOString();
const raw = (consent = 'granted', at = now) => ({
  first: { utm_source: 'chatgpt', utm_medium: 'cpc', utm_campaign: 'launch', landing_path: '/pricing', at: now, name: 'Ann' },
  last: { utm_source: 'chatgpt', utm_medium: 'cpc', utm_campaign: 'launch', at: now },
  click_ids: { oppref: { value: 'gAAAAAb123', at }, gclid: { value: 'x', at } },
  ad_consent: consent, anon_id: 'a-1', email: 'ann@example.org',
});

const clean = cleanAttribution(raw(), 'us');
assert.equal(clean.country, 'US');
assert.deepEqual(Object.keys(clean.click_ids), ['oppref']);
assert.ok(!JSON.stringify(clean).includes('ann@') && !JSON.stringify(clean).includes('Ann'));
assert.equal(cleanAttribution(raw('declined')).click_ids, undefined);
assert.equal(cleanAttribution({ ad_consent: 'unset' }), null);
assert.deepEqual(campaignOf(clean), { source: 'chatgpt', medium: 'cpc', campaign: 'launch' });
assert.equal(campaignOf({ click_ids: { oppref: { value: 'v', at: now } } }).source, 'chatgpt_ads');
assert.equal(liveOppref(cleanAttribution(raw('granted', new Date(Date.now() - 31 * 864e5).toISOString()))), null);
assert.ok(consentAllows({ ad_consent: 'unset', country: 'US' }, 'notice_us'));
assert.ok(!consentAllows({ ad_consent: 'unset', country: 'DE' }, 'notice_us'));
assert.ok(!consentAllows({ ad_consent: 'unset', country: 'US' }, 'opt_in'));

const event = openaiEvent('subscription_created', { id: 'e1', oppref: 'r', origin: 'https://example.org/app/x', amountCents: 4900, currency: 'usd', planId: 'pro' });
assert.ok(Object.keys(event).every((k) => ALLOWED_EVENT_FIELDS.includes(k)));
assert.equal(event.source_url, 'https://example.org/');
assert.deepEqual(event.data, { type: 'plan_enrollment', amount: 4900, currency: 'USD', plan_id: 'pro' });
assert.throws(() => assertSafe({ ...event, user: { emails_sha256: ['x'] } }));
assert.throws(() => assertSafe({ ...event, data: { type: 'custom', note: 'x' } }));

const calls = [];
const fetchImpl = async (url, init) => { calls.push([url, JSON.parse(init.body)]); return { ok: true, status: 200, text: async () => '' }; };
const off = await reportConversion('registration_completed', { acquisition: clean, origin: 'https://example.org', env: {}, fetchImpl });
assert.deepEqual(off.openai, { sent: false, reason: 'off' });
const env = { OPENAI_ADS_ENABLED: '1', OPENAI_ADS_PIXEL_ID: 'px', OPENAI_ADS_CONVERSIONS_API_KEY: 'k' };
assert.equal((await reportConversion('registration_completed', { acquisition: cleanAttribution(raw('unset'), 'US'), origin: 'https://example.org', env, fetchImpl })).openai.reason, 'no_consent');
assert.equal((await reportConversion('registration_completed', { acquisition: clean, isTest: true, origin: 'https://example.org', env, fetchImpl })).openai.reason, 'test_account');
assert.equal(calls.length, 0);
const sent = await reportConversion('registration_completed', { acquisition: clean, origin: 'https://example.org', env, fetchImpl });
assert.equal(sent.openai.reason, 'sent');
assert.equal(calls.length, 1);
assert.ok(calls[0][0].endsWith('?pid=px') && !('user' in calls[0][1].events[0]));

// The two browser files agree on the keys they share, so a visit keeps one id across them.
const ts = readFileSync(new URL('../shared-client/lpl-telemetry/telemetry.ts', import.meta.url), 'utf8');
const js = readFileSync(new URL('../shared-client/lpl-telemetry/landing.js', import.meta.url), 'utf8');
for (const key of ['lpl_anon', 'lpl_sess', 'lpl_sess_ts', 'lpl_utm', 'lpl_attr', 'lpl_ad_consent', 'oppref']) {
  assert.ok(ts.includes(`'${key}'`) && js.includes(`'${key}'`), `both browser files use ${key}`);
}
assert.ok(!/emails?_sha256|"user"\s*:/.test(js), 'the landing tracker never hands the pixel a user object');
console.log('ad-attribution smoke ok');
