// Crawlers that run a page's JavaScript fire its page_view like a person does.
//
// 2026-12-21: ChurchConnect's 344,000 church pages each link to their own
// /submit-church?correction_for=<id> page (ChurchConnect #834, Dec 13). From
// that evening, 11,402 "visitors" in 7 days loaded /submit-church exactly once
// each: a fresh anon id every time, no referrer, desktop. ChurchConnect's 7-day
// visitors read 11,726 of which about 320 were people, so the growth loop filed
// "0.0% of visitors sign up" (ChurchConnect #891), and every one of those visits
// was a row written to the shared database.
//
// A client that names itself a crawler, a headless browser or a link-preview
// fetcher is not a visitor. Its events are acknowledged and not stored. This
// reads the user-agent header only to decide that; it is never stored.
const CRAWLER_UA =
  /(?<!cu)bot\b|bot\/|crawl|spider|slurp|headlesschrome|lighthouse|google-inspectiontool|mediapartners-google|adsbot|apis-google|feedfetcher|facebookexternalhit|embedly|bingpreview|phantomjs|puppeteer|playwright|python-requests|go-http-client|^curl\/|^wget\//i;

export function isCrawler(ua: string | null | undefined): boolean {
  if (!ua) return false;
  return CRAWLER_UA.test(ua);
}
