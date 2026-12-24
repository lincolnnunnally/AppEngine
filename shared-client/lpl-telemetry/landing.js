/* LPL landing tracker: the shared telemetry client for plain HTML pages (product pages, guides, doors)
 * that never load the app bundle. Canonical source: AppEngine shared-client/lpl-telemetry/landing.js.
 * Copy it to an app's public folder and add, before </body>:
 *
 *   <script src="/lpl-landing.js" data-app="churchconnect" data-ads-config="/api/ads/config" defer></script>
 *
 * It does what telemetry.ts does, with the same browser keys, so a reader who goes on to the app keeps
 * one visitor id, one visit and one campaign:
 *   1. sends a page_view to ecosystem-telemetry (skip with data-pageview="off" when the app's own
 *      tracker already does);
 *   2. remembers the campaign tags (utm_*) for 90 days and an ad click reference (oppref) for 30, on
 *      this device only (lpl_attr); the reference's value never goes in an analytics event;
 *   3. when the visitor arrived from an ad AND the app's server says ad measurement is switched on,
 *      asks once whether the ad service may be told about the visit. Only after a yes does it load the
 *      ad platform's pixel, and only on a page the server lists as a marketing page.
 * Do Not Track switches all of it off. Global Privacy Control counts as a "no" to ad measurement.
 * Nothing typed into a page, no email and no name is ever read.
 */
(function () {
  try {
    var script = document.currentScript;
    var app = (script && script.getAttribute('data-app')) || '';
    if (!app) return;
    var nav = navigator;
    var dnt = nav.doNotTrack || window.doNotTrack || nav.msDoNotTrack;
    if (dnt === '1' || dnt === 'yes') {
      // Off, and a click reference kept before the visitor turned this on goes too.
      try {
        var kept = JSON.parse(window.localStorage.getItem('lpl_attr') || 'null');
        if (kept && kept.click_ids) { delete kept.click_ids; window.localStorage.setItem('lpl_attr', JSON.stringify(kept)); }
      } catch (e) {}
      return;
    }

    var ENDPOINT = (script && script.getAttribute('data-endpoint')) ||
      'https://uqhqulrqcygsmmzdzemx.supabase.co/functions/v1/ecosystem-telemetry';
    var CLICK_KEYS = ['oppref'];
    var DAY = 86400000;

    var ls = null, ss = null;
    try { ls = window.localStorage; } catch (e) {}
    try { ss = window.sessionStorage; } catch (e) {}
    function get(st, k) { try { return st ? st.getItem(k) : null; } catch (e) { return null; } }
    function put(st, k, v) { try { if (st) st.setItem(k, v); } catch (e) {} }
    function uid() {
      if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
      return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
        var r = (Math.random() * 16) | 0;
        return (c === 'x' ? r : (r & 3) | 8).toString(16);
      });
    }
    function readJson(st, k) {
      var raw = get(st, k);
      if (!raw) return {};
      try { var v = JSON.parse(raw); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; }
    }
    function fresh(at, max) { var t = Date.parse(at || ''); return isFinite(t) && Date.now() - t <= max; }

    var anon = get(ls, 'lpl_anon');
    if (!anon) { anon = uid(); put(ls, 'lpl_anon', anon); }
    var now = Date.now(), seen = Number(get(ss, 'lpl_sess_ts') || 0), sess = get(ss, 'lpl_sess');
    if (!sess || !seen || now - seen > 1800000) {
      sess = uid(); put(ss, 'lpl_sess', sess);
      try { if (ss) ss.removeItem('lpl_utm'); } catch (e) {}
    }
    put(ss, 'lpl_sess_ts', String(now));

    var q = new URLSearchParams(location.search);
    var path = location.pathname
      .replace(/(\/(?:invite|invites|invitation|confirm|unsubscribe|reset|reset-password|verify|accept|magic|magic-link|token|claim|family-pass|order|orders|ticket|tickets|tax-exempt)\/)[^/]+/gi, '$1:token')
      .replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?=\/|$)/gi, '/:id');
    var ref = null;
    if (document.referrer) { try { ref = new URL(document.referrer).origin; } catch (e) {} }

    // The visit's tags, exactly as telemetry.ts keeps them.
    var utm = {};
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'ref'].forEach(function (k) {
      var v = q.get(k); if (v) utm[k] = v.slice(0, 120);
    });
    var clicked = CLICK_KEYS.filter(function (k) { return q.get(k); });
    if (clicked.length) utm.click_id = clicked.join(',');
    if (Object.keys(utm).some(function (k) { return k.indexOf('utm_') === 0 || k === 'click_id'; })) {
      put(ss, 'lpl_utm', JSON.stringify(utm));
    } else {
      var bare = utm.ref; utm = readJson(ss, 'lpl_utm');
      if (bare) { utm.ref = bare; put(ss, 'lpl_utm', JSON.stringify(utm)); }
    }

    function consent() {
      if (nav.globalPrivacyControl === true) return 'declined';
      var v = get(ls, 'lpl_ad_consent');
      return v === 'granted' || v === 'declined' ? v : 'unset';
    }

    // The arrival, kept across visits (telemetry.ts rememberArrival). After a "no" to ad measurement a click
    // reference is neither kept nor written again, and the same reference seen twice keeps the time it arrived.
    var declined = consent() === 'declined';
    var touch = { at: new Date().toISOString() }, tagged = false, clicks = {};
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'].forEach(function (k) {
      var v = q.get(k); if (v) { touch[k] = v.slice(0, 120); tagged = true; }
    });
    CLICK_KEYS.forEach(function (k) { var v = q.get(k); if (v && !declined) clicks[k] = { value: v.slice(0, 512), at: touch.at }; });
    var attr = readJson(ls, 'lpl_attr');
    if (declined && attr.click_ids) { delete attr.click_ids; put(ls, 'lpl_attr', JSON.stringify(attr)); }
    if (tagged || Object.keys(clicks).length) {
      touch.landing_path = path;
      if (ref) touch.referrer = ref;
      var old = attr.click_ids, merged = old && typeof old === 'object' && !Array.isArray(old) ? old : {};
      Object.keys(clicks).forEach(function (k) {
        var same = merged[k] && merged[k].value === clicks[k].value && isFinite(Date.parse(merged[k].at));
        if (!same) merged[k] = clicks[k];
      });
      attr = {
        first: attr.first && fresh(attr.first.at, 90 * DAY) ? attr.first : touch,
        last: touch,
        click_ids: merged
      };
      put(ls, 'lpl_attr', JSON.stringify(attr));
    }

    if (!script || script.getAttribute('data-pageview') !== 'off') {
      var body = JSON.stringify({ app: app, events: [{
        name: 'page_view', anon_id: anon, session_id: sess, user_id: null,
        path: path, referrer: ref, utm: utm, props: {}
      }] });
      if (!(nav.sendBeacon && nav.sendBeacon(ENDPOINT, new Blob([body], { type: 'text/plain;charset=UTF-8' })))) {
        fetch(ENDPOINT, { method: 'POST', body: body, headers: { 'content-type': 'application/json' }, keepalive: true })
          .catch(function () {});
      }
    }

    // ---- ad measurement: only for a visitor who came from an ad, only if the server has it on ----
    var configUrl = script && script.getAttribute('data-ads-config');
    if (!configUrl) return;
    var liveClick = attr.click_ids && attr.click_ids.oppref && fresh(attr.click_ids.oppref.at, 30 * DAY);
    if (!liveClick) return;

    function setConsent(yes) {
      put(ls, 'lpl_ad_consent', yes ? 'granted' : 'declined');
      if (!yes) {
        var a = readJson(ls, 'lpl_attr'); delete a.click_ids; put(ls, 'lpl_attr', JSON.stringify(a));
        if (window.oaiq) { try { window.oaiq('consent', false); } catch (e) {} }
      }
    }

    function kindOf(cfg) {
      // The server names its marketing pages. Anything else (a signed-in screen, a member page, a
      // directory or a church's own page) never loads or calls the pixel.
      var pages = (cfg && cfg.pages) || {};
      var here = location.pathname.replace(/\/+$/, '') || '/';
      return Object.prototype.hasOwnProperty.call(pages, here) ? pages[here] : null;
    }

    function loadPixel(cfg) {
      var kind = kindOf(cfg);
      if (!cfg.pixel_id || !kind) return;
      if (!window.oaiq) {
        var fn = function () { fn.q.push(arguments); };
        fn.q = [];
        window.oaiq = fn;
        var s = document.createElement('script');
        s.async = true;
        s.src = 'https://bzrcdn.openai.com/sdk/oaiq.min.js';
        var first = document.getElementsByTagName('script')[0];
        if (first && first.parentNode) first.parentNode.insertBefore(s, first); else document.head.appendChild(s);
        window.oaiq('consent', true);
        // No "user" object: no email, phone or name is ever handed to the pixel.
        window.oaiq('init', { pixelId: cfg.pixel_id });
      }
      // Only the kind of page is sent ("landing", "demo", "pricing", "signup"): never the address, the
      // title or anything on the page.
      var type = kind === 'demo' ? 'contents_viewed' : 'page_viewed';
      window.oaiq('measure', type, { type: 'contents', contents: [{ id: kind, content_type: kind === 'demo' ? 'product' : 'page' }] });
    }

    function ask(cfg) {
      if (document.getElementById('lpl-ad-consent')) return;
      var bar = document.createElement('div');
      bar.id = 'lpl-ad-consent';
      bar.setAttribute('role', 'region');
      bar.setAttribute('aria-label', 'Ad measurement');
      bar.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483000;max-width:640px;margin:0 auto;' +
        'background:#fff;color:#1f2937;border:1px solid #d1d5db;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.18);' +
        'padding:14px 16px;font:15px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif';
      var text = document.createElement('p');
      text.style.cssText = 'margin:0 0 10px';
      text.textContent = cfg.notice ||
        'You came here from an ad. May we tell the ad service whether this visit leads to a sign-up? ' +
        'We share nothing about you, your church or its people.';
      var row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap;align-items:center';
      function button(label, primary) {
        var b = document.createElement('button');
        b.type = 'button';
        b.textContent = label;
        b.style.cssText = 'min-height:44px;padding:0 18px;border-radius:8px;font:inherit;font-weight:600;cursor:pointer;' +
          (primary ? 'background:#1d4ed8;color:#fff;border:1px solid #1d4ed8' : 'background:#fff;color:#1f2937;border:1px solid #9ca3af');
        return b;
      }
      var yes = button('OK', true), no = button('No thanks', false);
      yes.onclick = function () { setConsent(true); bar.remove(); loadPixel(cfg); };
      no.onclick = function () { setConsent(false); bar.remove(); };
      row.appendChild(yes); row.appendChild(no);
      if (cfg.privacy_url) {
        var link = document.createElement('a');
        link.href = cfg.privacy_url; link.textContent = 'Privacy';
        link.style.cssText = 'color:#1d4ed8;margin-left:4px';
        row.appendChild(link);
      }
      bar.appendChild(text); bar.appendChild(row);
      document.body.appendChild(bar);
    }

    fetch(configUrl, { credentials: 'omit' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (cfg) {
        if (!cfg || !cfg.enabled) return;
        var state = consent();
        if (state === 'declined') return;
        if (state === 'granted') { loadPixel(cfg); return; }
        if (kindOf(cfg)) ask(cfg);
      })
      .catch(function () {});
  } catch (e) { /* tracking must never break a page */ }
})();
