// Ad attribution for a Node or edge server (Operate, Commons, Remembered and the Next apps).
// The same rules as ChurchConnect's backend/utils/ad_attribution.py; read source-of-truth/ad-attribution.md.
//
//   import { cleanAttribution, campaignOf, reportConversion } from './ad-conversions.mjs';
//   const acquisition = cleanAttribution(body.attribution, request.headers.get('x-vercel-ip-country'));
//   // store `acquisition` on the new account, then at each step:
//   await reportConversion('registration_completed', { acquisition, isTest, origin: 'https://example.org' });
//
// Zero dependencies. Nothing is sent unless OPENAI_ADS_ENABLED, OPENAI_ADS_PIXEL_ID and
// OPENAI_ADS_CONVERSIONS_API_KEY are all set, the account arrived with a live click reference, and the
// visitor allowed it. An event has a fixed list of fields and no "user" block: no email (hashed or not),
// name, phone, address, IP or browser string, and nothing about what the person did or wrote in the app.

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];
const TOUCH_KEYS = [...UTM_KEYS, 'landing_path', 'referrer', 'at'];
const CLICK_ID_MAX_AGE_MS = 30 * 24 * 3600 * 1000;
const EVENTS_URL = 'https://bzr.openai.com/v1/events';

/** Funnel step -> [OpenAI event type, custom name, data type]. Add a step here, never ad hoc. */
export const EVENT_MAP = {
  registration_completed: ['registration_completed', null, 'customer_action'],
  organization_created: ['custom', 'organization_created', 'custom'],
  lead_created: ['lead_created', null, 'customer_action'],
  checkout_started: ['checkout_started', null, 'contents'],
  order_created: ['order_created', null, 'contents'],
  subscription_created: ['subscription_created', null, 'plan_enrollment'],
  trial_started: ['trial_started', null, 'plan_enrollment'],
};
export const ALLOWED_EVENT_FIELDS = ['id', 'type', 'timestamp_ms', 'action_source', 'source_url', 'oppref', 'data', 'custom_event_name'];
export const ALLOWED_DATA_FIELDS = ['type', 'amount', 'currency', 'plan_id', 'contents'];

function short(value, limit) {
  if (typeof value !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  const clean = value.trim().replace(/[\x00-\x1f\x7f]/g, '').slice(0, limit);
  return clean || null;
}

function touch(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  for (const key of TOUCH_KEYS) {
    const value = short(raw[key], key === 'landing_path' ? 512 : 120);
    if (value) out[key] = value;
  }
  return [...UTM_KEYS, 'landing_path'].some((k) => k in out) ? out : null;
}

/** Keep only what telemetry.ts getAttribution() is meant to send. Null when there is nothing to keep. */
export function cleanAttribution(raw, country) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  for (const name of ['first', 'last']) {
    const t = touch(raw[name]);
    if (t) out[name] = t;
  }
  out.ad_consent = ['granted', 'declined', 'unset'].includes(raw.ad_consent) ? raw.ad_consent : 'unset';
  const entry = raw.click_ids && typeof raw.click_ids === 'object' ? raw.click_ids.oppref : null;
  if (entry && typeof entry === 'object' && out.ad_consent !== 'declined') {
    const value = short(entry.value, 512);
    const at = short(entry.at, 40);
    if (value && at) out.click_ids = { oppref: { value, at } };
  }
  const anon = short(raw.anon_id, 64);
  if (anon) out.anon_id = anon;
  if (country) out.country = String(country).slice(0, 2).toUpperCase();
  if (!out.first && !out.last && !out.click_ids) return null;
  out.captured_at = new Date().toISOString();
  return out;
}

/** The source, medium and campaign an account is credited to: its latest tagged arrival. */
export function campaignOf(acquisition) {
  const a = acquisition || {};
  const t = a.last || a.first || {};
  let source = t.utm_source;
  let medium = t.utm_medium;
  if (!source && a.click_ids?.oppref) {
    source = 'chatgpt_ads';
    medium = medium || 'paid';
  }
  return { source: source || '(none)', medium: medium || '(none)', campaign: t.utm_campaign || '(none)' };
}

export function openaiConfig(env = process.env) {
  const pixelId = (env.OPENAI_ADS_PIXEL_ID || '').trim();
  const apiKey = (env.OPENAI_ADS_CONVERSIONS_API_KEY || '').trim();
  const on = ['1', 'true', 'yes', 'on'].includes((env.OPENAI_ADS_ENABLED || '').trim().toLowerCase());
  const mode = (env.OPENAI_ADS_CONSENT_MODE || 'opt_in').trim().toLowerCase();
  return {
    pixelId,
    apiKey,
    enabled: Boolean(on && pixelId),
    serverEnabled: Boolean(on && pixelId && apiKey),
    consentMode: mode === 'notice_us' ? 'notice_us' : 'opt_in',
  };
}

/** opt_in: only after OK. notice_us: also a US visitor who was shown the notice and did not say no. */
export function consentAllows(acquisition, mode = 'opt_in') {
  const consent = acquisition?.ad_consent;
  if (consent === 'granted') return true;
  if (consent === 'declined') return false;
  return mode === 'notice_us' && acquisition?.country === 'US';
}

export function liveOppref(acquisition, now = Date.now()) {
  const entry = acquisition?.click_ids?.oppref;
  if (!entry?.value) return null;
  const at = Date.parse(entry.at);
  if (!Number.isFinite(at) || now - at > CLICK_ID_MAX_AGE_MS) return null;
  return String(entry.value);
}

/** The whole of what OpenAI is told about one conversion. */
export function openaiEvent(step, { id, oppref, origin, timestampMs, amountCents, currency, planId }) {
  const [type, customName, dataType] = EVENT_MAP[step];
  const data = { type: dataType };
  if (Number.isInteger(amountCents) && amountCents >= 0) {
    data.amount = amountCents;
    data.currency = (currency || 'USD').toUpperCase();
  }
  if (planId && dataType === 'plan_enrollment') data.plan_id = planId;
  if (planId && dataType === 'contents') data.contents = [{ id: planId, content_type: 'product', quantity: 1 }];
  const event = {
    id,
    type,
    timestamp_ms: timestampMs ?? Date.now(),
    action_source: 'web',
    // The bare site address: a path could name a customer or the page a person was on.
    source_url: new URL(origin).origin + '/',
    oppref,
    data,
  };
  if (customName) event.custom_event_name = customName;
  return event;
}

export function assertSafe(event) {
  const extra = Object.keys(event).filter((k) => !ALLOWED_EVENT_FIELDS.includes(k));
  extra.push(...Object.keys(event.data || {}).filter((k) => !ALLOWED_DATA_FIELDS.includes(k)).map((k) => `data.${k}`));
  if (extra.length) throw new Error(`ad event carries fields that are not allowed: ${extra.sort().join(', ')}`);
}

/** POST events to OpenAI. Resolves to { ok, status, body }; never rejects. */
export async function sendOpenai(events, { validateOnly = false, config = openaiConfig(), source = 'lpl', fetchImpl = fetch } = {}) {
  if (!config.pixelId || !config.apiKey) return { ok: false, status: null, body: 'not configured' };
  try {
    events.forEach(assertSafe);
    const body = { events, integration_source: source };
    if (validateOnly) body.validate_only = true;
    const res = await fetchImpl(`${EVENTS_URL}?pid=${encodeURIComponent(config.pixelId)}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { ok: res.ok, status: res.status, body: (await res.text()).slice(0, 500) };
  } catch (error) {
    return { ok: false, status: null, body: String(error?.message || error).slice(0, 300) };
  }
}

/**
 * Decide whether a step may be reported and, if so, send it. Returns the row to store for the app's own
 * campaign report: { step, source, medium, campaign, openai: { sent, reason } }. The app writes that row
 * whether or not anything was sent. Call once per step; pass a stable `dedupeKey` and skip if stored.
 */
export async function reportConversion(step, { acquisition, isTest = false, origin, amountCents, currency, planId, env, fetchImpl } = {}) {
  if (!EVENT_MAP[step]) throw new Error(`unknown conversion step ${step}`);
  const config = openaiConfig(env);
  const oppref = liveOppref(acquisition);
  const row = { step, ...campaignOf(acquisition), is_test: isTest, amount_cents: amountCents ?? null, openai: { sent: false, reason: 'off' } };
  if (!config.serverEnabled) row.openai.reason = 'off';
  else if (!oppref) row.openai.reason = 'no_click_reference';
  else if (isTest) row.openai.reason = 'test_account';
  else if (!consentAllows(acquisition, config.consentMode)) row.openai.reason = 'no_consent';
  else {
    const id = crypto.randomUUID();
    const result = await sendOpenai([openaiEvent(step, { id, oppref, origin, amountCents, currency, planId })], { config, fetchImpl });
    row.openai = { sent: result.ok, reason: result.ok ? 'sent' : 'error', status: result.status, event_id: id };
  }
  return row;
}
