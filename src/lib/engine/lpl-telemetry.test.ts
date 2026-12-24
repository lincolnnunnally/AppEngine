// The shared tracker (shared-client/lpl-telemetry/telemetry.ts) that every app copies byte for byte.
// Owner, 2026-11-24: guide clicks and the customers they bring must be credited to the right guide,
// and tracking must never stop a sign-up or payment screen.
import { test } from "node:test";
import assert from "node:assert/strict";

type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };
const mem = (): Store => {
  const m = new Map<string, string>();
  return { getItem: (k) => (m.has(k) ? m.get(k)! : null), setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
};

test("tagged links, visit boundaries and blocked storage", async () => {
  const sent: Array<{ session_id: string; utm: Record<string, string> }> = [];
  let search = "";
  let pathname = "/guides/x";
  let referrer = "";
  let throwing = false;
  const ls = mem();
  const ss = mem();
  const win: Record<string, unknown> = { location: { get search() { return search; }, get pathname() { return pathname; } }, navigator: {}, addEventListener() {} };
  Object.defineProperty(win, "localStorage", { get() { if (throwing) throw new Error("SecurityError"); return ls; } });
  Object.defineProperty(win, "sessionStorage", { get() { if (throwing) throw new Error("SecurityError"); return ss; } });
  Object.assign(globalThis, { window: win, document: { get referrer() { return referrer; }, addEventListener() {}, visibilityState: "visible" } });
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { sendBeacon: (_u: string, b: Blob) => { void b.text().then((t) => sent.push(...JSON.parse(t).events)); return true; } }
  });
  const T = await import("../../../shared-client/lpl-telemetry/telemetry.ts");
  const settle = async () => { T.flushTelemetry(); await new Promise((r) => setTimeout(r, 20)); };

  T.initTelemetry({ app: "test", respectDoNotTrack: false });
  search = "?utm_source=facebook&utm_campaign=post1";
  T.track("page_view");
  search = "?utm_source=guide&utm_campaign=lost-cat";
  T.track("page_view");
  search = "";
  T.track("signup_completed");
  await settle();
  assert.equal(sent[0].utm.utm_source, "facebook");
  assert.equal(sent[1].utm.utm_campaign, "lost-cat", "the guide's tagged link wins over an earlier tag");
  assert.equal(sent[2].utm.utm_campaign, "lost-cat", "a later sign-up in the same visit carries the guide");

  ss.setItem("lpl_sess_ts", String(Date.now() - 31 * 60 * 1000));
  T.track("page_view");
  await settle();
  assert.deepEqual(sent[3].utm, {}, "a new visit does not inherit the old campaign");
  assert.notEqual(sent[3].session_id, sent[2].session_id);

  // A site's own ref= (a report id) joins the visit's tags instead of wiping the guide's campaign.
  sent.length = 0;
  search = "?utm_source=guide&utm_campaign=city-website";
  T.track("page_view");
  search = "?ref=report-123";
  T.track("page_view");
  search = "";
  T.track("signup_completed");
  await settle();
  assert.equal(sent[1].utm.utm_campaign, "city-website", "a bare ref keeps the guide's campaign");
  assert.equal(sent[1].utm.ref, "report-123");
  assert.equal(sent[2].utm.utm_campaign, "city-website", "the sign-up after it is still the guide's");

  // Secrets in an address never reach analytics: tokens in the path, and anything past a referrer's site.
  sent.length = 0;
  pathname = "/invite/abcDEF123456789xyz";
  referrer = "https://example.org/reset-password?token=secret123&app=x";
  T.track("page_view");
  pathname = "/account/confirm/tok_987/next";
  referrer = "not a url";
  T.track("page_view");
  pathname = "/claim/abc123claimtoken456789xyz";
  T.track("page_view");
  pathname = "/family-pass/fp_secret_42";
  T.track("page_view");
  await settle();
  const recorded = sent as unknown as Array<{ path: string; referrer: string | null }>;
  assert.equal(recorded[2].path, "/claim/:token", "a church-claim link is a credential");
  assert.equal(recorded[3].path, "/family-pass/:token", "a family pass link is the login");

  assert.equal(recorded[0].path, "/invite/:token");
  assert.equal(recorded[0].referrer, "https://example.org");
  assert.equal(recorded[1].path, "/account/confirm/:token/next");
  assert.equal(recorded[1].referrer, null);
  assert.ok(!JSON.stringify(sent).includes("secret123") && !JSON.stringify(sent).includes("abcDEF123456789xyz"));
  sent.length = 0;
  pathname = "/tags/order/3f1c2b9a-7d4e-4c1a-9b2f-0a1b2c3d4e5f";
  T.track("payment_completed");
  pathname = "/ticket/tkt_abc123";
  T.track("page_view");
  pathname = "/tax-exempt/cert_987";
  T.track("page_view");
  pathname = "/checkup/0a1b2c3d-1111-4222-8333-444455556666/report";
  T.track("page_view");
  pathname = "/guides/church-av-cost-2026";
  T.track("page_view");
  await settle();
  const more = sent as unknown as Array<{ path: string }>;
  assert.equal(more[0].path, "/tags/order/:token", "an order link is the only key to its page");
  assert.equal(more[1].path, "/ticket/:token");
  assert.equal(more[2].path, "/tax-exempt/:token");
  assert.equal(more[3].path, "/checkup/:id/report", "a UUID anywhere in the path is replaced");
  assert.equal(more[4].path, "/guides/church-av-cost-2026", "guide slugs are kept as they are");
  pathname = "/guides/x";
  referrer = "";

  throwing = true;
  assert.doesNotThrow(() => {
    T.track("signup_completed");
    T.funnel.paymentCompleted({});
    T.trackPageView();
  }, "blocked storage never throws into a sign-up or payment handler");

  // With storage blocked, one page's events still belong to one visitor, one visit and one campaign.
  sent.length = 0;
  search = "?utm_source=guide&utm_campaign=lost-dog";
  T.track("page_view");
  search = "";
  T.track("signup_completed");
  await settle();
  const view = sent.find((e) => (e as { name?: string }).name === "page_view" && e.utm.utm_campaign === "lost-dog")!;
  const signup = sent[sent.length - 1] as typeof view & { anon_id: string };
  assert.ok(view, "the guide view was sent");
  assert.equal(signup.session_id, view.session_id, "same visit with storage blocked");
  assert.equal(signup.anon_id, (view as typeof signup).anon_id, "same visitor with storage blocked");
  assert.equal(signup.utm.utm_campaign, "lost-dog", "the sign-up keeps the guide's campaign with storage blocked");
});

// A "no" to ad measurement (the browser's signal, or the visitor's answer) means the click reference is not kept
// on the device either, and using a page is not a new arrival (Codex review, 2026-12-24).
test("an ad click is not kept after a no, and one arrival keeps one time", async () => {
  let search = "";
  const ls = mem();
  const ss = mem();
  const nav: Record<string, unknown> = {};
  const load = async (n: number) => {
    Object.assign(globalThis, {
      window: { location: { get search() { return search; }, pathname: "/" }, navigator: nav, addEventListener() {}, localStorage: ls, sessionStorage: ss },
      document: { referrer: "", addEventListener() {}, visibilityState: "visible" }
    });
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: { sendBeacon: () => true } });
    // A query string gives a fresh copy of the module, as a page load does.
    const T = await import(`../../../shared-client/lpl-telemetry/telemetry.ts?load=${n}`);
    T.initTelemetry({ app: "test" });
    return T;
  };
  const kept = () => JSON.parse(ls.getItem("lpl_attr") ?? "{}");
  const realNow = Date.now;
  const RealDate = Date;
  let ahead = 0;
  globalThis.Date = class extends RealDate {
    constructor(...a: unknown[]) { super(...((a.length ? a : [realNow() + ahead]) as [number])); }
    static now() { return realNow() + ahead; }
  } as DateConstructor;
  const day = 24 * 60 * 60 * 1000;
  try {
    // Allowed or not asked yet: kept, with the time it arrived, however long the page is used.
    search = "?utm_source=chatgpt&oppref=click-one";
    let T = await load(1);
    T.trackPageView();
    const arrived = kept();
    assert.equal(arrived.click_ids.oppref.value, "click-one");
    ahead = 20 * day;
    T.track("activated");
    assert.deepEqual(kept(), arrived, "an event on the same page is not a new arrival");
    ahead = 31 * day;
    assert.equal(T.getAttribution().click_ids, undefined, "the reference still ends after 30 days");
    T = await load(2);
    T.trackPageView();
    assert.equal(kept().click_ids.oppref.at, arrived.click_ids.oppref.at, "reloading the page does not renew the same click");

    // A new click is a new arrival.
    search = "?utm_source=chatgpt&oppref=click-two";
    T.trackPageView();
    assert.equal(T.getAttribution().click_ids.oppref.value, "click-two");

    // The visitor says no: forgotten, and nothing on the same address brings it back. The campaign stays.
    T.setAdConsent(false);
    T.track("activated");
    T.getAttribution();
    assert.ok(!ls.getItem("lpl_attr")!.includes("click-two"));
    T = await load(3);
    T.trackPageView();
    assert.ok(!ls.getItem("lpl_attr")!.includes("click-two"), "nor after a reload");
    assert.equal(kept().last.utm_source, "chatgpt");
    T.setAdConsent(true);
    T.track("activated");
    assert.equal(kept().click_ids.oppref.value, "click-two", "a later yes on the same page counts");

    T.setAdConsent(false);
    T.setAdConsent(true);
    T.track("activated");
    assert.equal(kept().click_ids.oppref.value, "click-two", "no, then yes, with nothing in between");

    // Going back to an earlier tagged address, or another parameter changing, is not a new arrival.
    const twoAt = kept().click_ids.oppref.at;
    ahead += day;
    search = "?utm_source=chatgpt&oppref=click-two&tab=2";
    T.trackPageView();
    assert.equal(kept().last.at, twoAt);
    search = "?utm_source=chatgpt&oppref=click-four";
    T.trackPageView();
    search = "?utm_source=chatgpt&oppref=click-two";
    T.trackPageView();
    assert.equal(kept().click_ids.oppref.value, "click-four");

    // A damaged entry is replaced, not kept.
    ls.setItem("lpl_attr", JSON.stringify({ click_ids: { oppref: { value: "click-two" } } }));
    T = await load(5);
    T.trackPageView();
    assert.ok(Date.parse(kept().click_ids.oppref.at));

    // The browser's own signal: a reference kept before is removed, and a new one is never written.
    nav.globalPrivacyControl = true;
    search = "";
    T = await load(4);
    T.trackPageView();
    assert.ok(!ls.getItem("lpl_attr")!.includes("click-two"));
    search = "?oppref=click-three";
    T.trackPageView();
    assert.ok(!ls.getItem("lpl_attr")!.includes("click-three"));
  } finally {
    globalThis.Date = RealDate;
  }
});

test("the landing-page tracker keeps the same two promises", async () => {
  const { readFileSync } = await import("node:fs");
  const code = readFileSync(new URL("../../../shared-client/lpl-telemetry/landing.js", import.meta.url), "utf8");
  const ls = mem();
  const visit = (search: string, gpc = false, dnt = "0") => new Function("window", "document", "navigator", "location", "crypto", code)(
    { localStorage: ls, sessionStorage: mem(), crypto },
    { currentScript: { getAttribute: (k: string) => (k === "data-app" ? "test" : null) }, referrer: "" },
    { globalPrivacyControl: gpc, doNotTrack: dnt, sendBeacon: () => true }, { search, pathname: "/" }, crypto);
  visit("?oppref=click-one");
  const first = JSON.parse(ls.getItem("lpl_attr")!).click_ids.oppref;
  assert.equal(first.value, "click-one");
  await new Promise((r) => setTimeout(r, 5));
  visit("?oppref=click-one");
  assert.equal(JSON.parse(ls.getItem("lpl_attr")!).click_ids.oppref.at, first.at);
  visit("", true);
  assert.ok(!ls.getItem("lpl_attr")!.includes("click-one"));
  visit("?utm_source=chatgpt&oppref=click-two", true);
  assert.ok(!ls.getItem("lpl_attr")!.includes("click-two"));
  assert.equal(JSON.parse(ls.getItem("lpl_attr")!).last.utm_source, "chatgpt");
  ls.setItem("lpl_attr", JSON.stringify({ click_ids: "damaged" }));
  visit("?oppref=click-three");
  assert.equal(JSON.parse(ls.getItem("lpl_attr")!).click_ids.oppref.value, "click-three");
  visit("", false, "1");
  assert.ok(!ls.getItem("lpl_attr")!.includes("click-three"), "Do Not Track removes it too");
});
