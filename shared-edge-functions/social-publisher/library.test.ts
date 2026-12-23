// The library share's rules, as ChurchConnect's backend/tests/test_library_share.py protected them. The port was
// also run against that Python, hour by hour over four days of real pieces, and gave identical plans.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  asShared, forOwnChannels, planAll, planFamilyShare, planShares, planYoutubeShorts, slotId, trackedUrl, youtubePool, type Chan, type Shared,
} from './library.ts';

const chan = (id: string, platform: string, brand: string, extra: Partial<Chan> = {}): Chan => ({
  id, platform, brand_slug: brand, account_name: id, status: 'connected', token_secret_id: 'v', auto_share: true, ...extra,
});
const CC = chan('cc-fb', 'facebook', 'churchconnect');
const CC_IG = chan('cc-ig', 'instagram', 'churchconnect');
const UUG = chan('uug-fb', 'facebook', 'uug');
// 2026-12-22 is a Tuesday; 14:00 UTC is 9am Eastern, 21:00 UTC is 4pm.
const MORNING = new Date('2026-12-22T14:00:00Z');
const AFTERNOON = new Date('2026-12-22T21:00:00Z');
// Church Connect's channels share only its story section (owner, 2026-12-23), so its test pieces are stories.
const piece = (app: string, slug: string, extra: Record<string, unknown> = {}) => ({
  id: `id-${slug}`, app, slug, section: app === 'churchconnect' ? 'church-office' : null, kind: 'article', title: `T ${slug}`, excerpt: `E ${slug}`, published_at: '2026-12-22T06:00:00Z', ...extra,
});

test('one post per channel a day, guides before devotionals, never before 8am Eastern', () => {
  const pieces = [piece('churchconnect', 'dev', { kind: 'devotional' }), piece('churchconnect', 'guide')];
  assert.deepEqual(planShares(pieces, [CC], [], new Date('2026-12-22T12:00:00Z')), []);
  const plan = planShares(pieces, [CC], [], MORNING);
  assert.equal(plan.length, 1);
  assert.equal(plan[0].library_ref, 'churchconnect:guide');
  assert.match(plan[0].text, /^T guide\n\nE guide\n\nhttps:\/\/www\.churchconnect\.cloud\/guides\/guide\?utm_source=facebook/);
});

test('a channel already used today, even by hand, takes nothing more; a piece is never shared twice', () => {
  const hand: Shared = { connection_id: 'cc-fb', status: 'published', published_at: '2026-12-22T13:30:00Z', created_at: '2026-12-22T13:00:00Z' };
  assert.deepEqual(planShares([piece('churchconnect', 'a')], [CC], [hand], MORNING), []);
  const done: Shared = { connection_id: 'cc-fb', library_ref: 'churchconnect:a', status: 'published', published_at: '2026-12-21T14:00:00Z' };
  assert.deepEqual(planShares([piece('churchconnect', 'a')], [CC], [done], MORNING), []);
});

test('a failure is retried up to three times, each on a fresh row key', () => {
  const fail = (h: number): Shared => ({ connection_id: 'cc-fb', library_ref: 'churchconnect:a', status: 'failed', source: 'library', created_at: `2026-12-22T1${h}:00:00Z` });
  const once = planShares([piece('churchconnect', 'a')], [CC], [fail(3)], MORNING);
  assert.equal(once.length, 1);
  assert.match(once[0].slot_key, /:2026-12-22:1$/);
  assert.deepEqual(planShares([piece('churchconnect', 'a')], [CC], [fail(1), fail(2), fail(3)], MORNING), []);
});

test('only channels the owner turned on, connected, with a sign-in; nothing for an app without its own channel', () => {
  const off = chan('cc-fb', 'facebook', 'churchconnect', { auto_share: false });
  assert.deepEqual(planShares([piece('churchconnect', 'a')], [off], [], MORNING), []);
  assert.deepEqual(planShares([piece('churchconnect', 'a')], [chan('cc-fb', 'facebook', 'churchconnect', { token_secret_id: null })], [], MORNING), []);
  assert.deepEqual(planShares([piece('kindred', 'a')], [CC, UUG], [], MORNING), []);
});

test('Sanctuary AVL never posts on the Church Connect Page or its channels (owner, 2026-12-23)', () => {
  const p = piece('sanctuary-avl', 'sound', { social_line: 'Line' });
  assert.deepEqual(planShares([p], [CC], [], MORNING), []);
  assert.deepEqual(planShares([p], [CC_IG], [], MORNING, 'instagram'), []);
});

test('Instagram takes only pieces with a card, the reel first, captioned with where to read more', () => {
  const plain = piece('churchconnect', 'plain');
  const card = piece('churchconnect', 'card', { social_line: 'Short line' });
  const reel = piece('churchconnect', 'reel', { social_line: 'Reel line', reel_url: 'https://x/r.mp4', published_at: '2026-12-21T06:00:00Z' });
  const plan = planShares([plain, card, reel], [CC_IG], [], MORNING, 'instagram');
  assert.equal(plan.length, 1);
  assert.equal(plan[0].library_ref, 'churchconnect:reel');
  assert.deepEqual(plan[0].media_urls, ['https://x/r.mp4']);
  assert.equal(plan[0].text, 'Reel line\n\nRead more at churchconnect.cloud');
});

test('the family share goes to United Under God in the afternoon, takes turns, and never carries a business tool', () => {
  const pieces = [piece('kindred', 'k'), piece('rally', 'r'), piece('commons', 'c')];
  assert.deepEqual(planFamilyShare(pieces, [UUG], [], MORNING), []);
  const turn: Shared = { connection_id: 'uug-fb', library_ref: 'kindred:old', slot: 'family', status: 'published', created_at: '2026-12-21T20:07:00Z' };
  const plan = planFamilyShare(pieces, [UUG], [turn], AFTERNOON);
  assert.equal(plan.length, 1);
  assert.equal(plan[0].library_ref, 'rally:r');
  assert.equal(plan[0].slot, 'family');
  assert.ok(!planAll(pieces, [UUG], [], [], AFTERNOON).some((p) => p.library_ref.startsWith('commons')));
});

test('the family share does not use the Page own daily slot', () => {
  const own: Shared = { connection_id: 'uug-fb', library_ref: 'uug:a', status: 'published', published_at: '2026-12-22T13:07:00Z', created_at: '2026-12-22T13:07:00Z' };
  assert.equal(planFamilyShare([piece('kindred', 'k')], [UUG], [own], AFTERNOON).length, 1);
});

test('a YouTube channel takes its own brand reels (and its fallbacks); United Under God never takes business sites', () => {
  const cc = chan('cc-yt', 'youtube', 'churchconnect');
  const uug = chan('uug-yt', 'youtube', 'uug');
  assert.deepEqual(Object.keys(youtubePool(cc)).sort(), ['churchconnect']);
  assert.ok(!('commons' in youtubePool(uug)) && 'kindred' in youtubePool(uug));
  const reel = piece('churchconnect', 'r', { social_line: 'L', reel_url: 'https://x/r.mp4' });
  const plan = planYoutubeShorts([reel], [cc], [], MORNING);
  assert.equal(plan[0]?.title, 'L');
  assert.match(plan[0].text, /#Shorts$/);
});

test('Facebook links are tagged; a share row id is stable per slot', async () => {
  assert.equal(trackedUrl('https://a.b/c', { slug: "it's" }, 'own', ['https://x/c.png']),
    'https://a.b/c?utm_source=facebook&utm_medium=organic_social&utm_campaign=it%27s&utm_content=own_card');
  assert.equal(await slotId('library-share:x:2026-12-22:0'), await slotId('library-share:x:2026-12-22:0'));
  assert.notEqual(await slotId('library-share:x:2026-12-22:0'), await slotId('library-share:x:2026-12-22:1'));
});

test('a send that never reported back is not retried and holds its day', () => {
  const unknown = asShared({ connection_id: 'cc-fb', library_ref: 'churchconnect:a', status: 'failed', source: 'library',
    outcome_unknown: true, created_at: '2026-12-22T13:07:00Z', scheduled_at: '2026-12-22T13:07:00Z' } as Shared);
  assert.deepEqual(planShares([piece('churchconnect', 'a'), piece('churchconnect', 'b')], [CC], [unknown], MORNING), []);
  const tomorrow = new Date('2026-12-23T14:00:00Z');
  const plan = planShares([piece('churchconnect', 'a'), piece('churchconnect', 'b')], [CC], [unknown], tomorrow);
  assert.deepEqual(plan.map((p) => p.library_ref), ['churchconnect:b']);
});

test('a Short does not go out on a day the YouTube channel already has a post made by hand', () => {
  const yt = chan('cc-yt', 'youtube', 'churchconnect');
  const reel = piece('churchconnect', 'r', { social_line: 'L', reel_url: 'https://x/r.mp4' });
  const hand: Shared = { connection_id: 'cc-yt', status: 'scheduled', scheduled_at: '2026-12-22T22:00:00Z', created_at: '2026-12-22T12:00:00Z' };
  assert.deepEqual(planAll([reel], [yt], [hand], [], MORNING), []);
  assert.equal(planAll([reel], [yt], [], [], MORNING).length, 1);
});

test('Church Connect channels share only its need-and-feature stories (owner, 2026-12-23)', () => {
  const story = piece('churchconnect', 'story', { section: 'church-office', social_line: 'Retyping one announcement five times.' });
  const pastoral = piece('churchconnect', 'devo', { section: null, social_line: 'You can stop rushing.' });
  assert.deepEqual(planShares([pastoral], [CC], [], MORNING), []);
  assert.deepEqual(planShares([pastoral, story], [CC], [], MORNING).map((p) => p.library_ref), ['churchconnect:story']);
  assert.deepEqual(planShares([pastoral, story], [CC_IG], [], MORNING, 'instagram').map((p) => p.library_ref), ['churchconnect:story']);
  assert.equal(forOwnChannels(piece('laser', 'x')), true, 'an app with no sections shares every piece');
});
