import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  approvalHash, bearer, caption, channelStage, cleanTags, dayTaken, easternDay, futureTime, grantAllows, HttpError,
  grantBrandsProblem, keepMediaKind, newAppKey, pyIsoUtc, safeReturn, scrub, shapePost, signState, verifyState,
} from './core.ts';

const now = new Date('2026-12-22T12:00:00Z');
const fb = { id: 'chan-fb', platform: 'facebook' };
const ig = { id: 'chan-ig', platform: 'instagram' };
const yt = { id: 'chan-yt', platform: 'youtube' };
const SECRET = 'x'.repeat(40);

test('approval hash matches ChurchConnect publish_api.approval_hash byte for byte (contract)', async () => {
  // Expected values computed with ChurchConnect's own Python (json.dumps sort_keys, compact, ensure_ascii=False).
  const a = {
    connection_id: 'abc', text: 'Hello — “church” é 🙏\nline2', title: null, media_url: 'https://x.org/a.jpg',
    hashtags: ['Faith', 'Hope'], format: null, scheduled_at: '2026-12-23T15:00:00+00:00',
  };
  assert.equal(await approvalHash(a), '6933f57e3d1c35c642cccd20c5239eb72c29490eabae61344034e71fc5eb2d0b');
  const b = { ...a, scheduled_at: null, format: 'reel', title: 'Q "quoted" \\ back\ttab' };
  assert.equal(await approvalHash(b), '6f66c1c04d5206cfac4ae5009e40d7ff5da0eb08b611ee5f409b79ccdcf34439');
});

test('times are written the way Python writes them', () => {
  assert.equal(pyIsoUtc(new Date('2026-12-23T15:00:00Z')), '2026-12-23T15:00:00+00:00');
  assert.equal(pyIsoUtc(new Date('2026-12-23T15:00:00.250Z')), '2026-12-23T15:00:00.250000+00:00');
  assert.equal(futureTime('2026-12-23T10:00:00-05:00', now), '2026-12-23T15:00:00+00:00');
  assert.equal(futureTime('2026-12-23T15:00:00', now), '2026-12-23T15:00:00+00:00'); // no zone reads as UTC
  assert.equal(futureTime('', now), null);
  assert.throws(() => futureTime('2026-12-21T15:00:00Z', now), /future/);
  assert.throws(() => futureTime('tomorrow', now), /could not be read/);
});

test('changing one character after approval changes the hash', async () => {
  const one = await shapePost({ text: 'Join us Sunday', hashtags: ['#Faith'] }, fb, now);
  const two = await shapePost({ text: 'Join us Sunday!', hashtags: ['#Faith'] }, fb, now);
  assert.notEqual(one.approval_hash, two.approval_hash);
  assert.equal(one.caption, 'Join us Sunday\n\n#Faith');
  assert.equal(one.connection_id, 'chan-fb');
});

test('every reason a post cannot go out is reported at once', async () => {
  await assert.rejects(shapePost({ text: '', media_url: 'http://x/a.jpg' }, ig, now), (e: HttpError) => {
    assert.equal(e.status, 400);
    assert.match(e.message, /Write something/);
    assert.match(e.message, /https:\/\//);
    return true;
  });
  await assert.rejects(shapePost({ text: 'hi' }, ig, now), /Instagram needs a photo or video/);
  await assert.rejects(shapePost({ text: 'hi', media_url: 'https://x/a.mov' }, yt, now), /\.mp4 video.*title/s);
  await assert.rejects(shapePost({ text: 'hi', media_url: 'https://x/a.jpg', format: 'reel' }, fb, now), /Reel is a video/);
  await assert.rejects(shapePost({ text: 'hi', format: 'story' }, fb, now), /format can only be 'reel'/);
  await assert.rejects(shapePost({ text: 'x'.repeat(2201), media_url: 'https://x/a.jpg' }, ig, now), /at most 2200/);
  await assert.rejects(shapePost({ text: 'hi', provider: 'blotato' }, fb, now), /paid service/);
  await assert.rejects(shapePost({ text: 'hi', hashtags: Array.from({ length: 16 }, (_, i) => `t${i}`), media_url: 'https://x/a.mp4', title: 't' }, yt, now), /at most 15/);
});

test('hashtags are cleaned and deduplicated', () => {
  assert.deepEqual(cleanTags(['#Faith', 'faith', ' Hope Now ', '', '##Love']), ['Faith', 'HopeNow', 'Love']);
  assert.equal(caption('Hi', []), 'Hi');
});

test('one post per channel per Eastern day, any source', () => {
  // 03:00 UTC on Dec 23 is still Dec 22 in New York.
  assert.equal(easternDay(new Date('2026-12-23T03:00:00Z')), '2026-12-22');
  const rows = [
    { id: 'failed', status: 'failed', published_at: null, created_at: '2026-12-22T14:00:00+00:00' },
    { id: 'next-week', status: 'scheduled', scheduled_at: '2026-12-29T14:00:00+00:00', created_at: '2026-12-21T14:00:00+00:00' },
  ];
  assert.equal(dayTaken(rows, now), null);
  const went = [...rows, { id: 'went', status: 'published', published_at: '2026-12-23T02:00:00+00:00' }];
  assert.equal(dayTaken(went, now)?.id, 'went');
  assert.equal(dayTaken(went, new Date('2026-12-29T16:00:00Z'))?.id, 'next-week');
});

test('tokens never leave in error text', () => {
  const tok = 'EAARsecretpagetoken123';
  const msg = scrub(`bad https://graph.facebook.com/me?access_token=${tok}&x=1 Bearer abc.def-ghi ${tok}`, tok);
  assert.ok(!msg.includes(tok));
  assert.ok(!msg.includes('abc.def-ghi'));
  assert.match(msg, /access_token=\[redacted\]/);
});

test('connect state is signed, expires and cannot be altered', async () => {
  const token = await signState({ p: 'meta', u: 'owner', r: 'https://dashboard.unitedundergod.org/social' }, SECRET, now);
  const claims = await verifyState(token, SECRET, now);
  assert.equal(claims?.u, 'owner');
  assert.equal(claims?.r, 'https://dashboard.unitedundergod.org/social');
  assert.equal(await verifyState(token, SECRET, new Date(now.getTime() + 16 * 60 * 1000)), null, 'expired');
  assert.equal(await verifyState(token, 'y'.repeat(40), now), null, 'other secret');
  const [body, sig] = token.split('.');
  const forged = Buffer.from(JSON.stringify({ p: 'meta', u: 'attacker', e: 9999999999, n: 'x' })).toString('base64url');
  assert.equal(await verifyState(`${forged}.${sig}`, SECRET, now), null, 'altered body');
  assert.equal(await verifyState(`${body}`, SECRET, now), null, 'no signature');
  await assert.rejects(signState({ p: 'meta', u: 'o' }, 'short', now), /not configured/);
});

test('the connect flow only sends the browser back to the dashboard', () => {
  assert.equal(safeReturn('https://dashboard.unitedundergod.org/social?x=1'), 'https://dashboard.unitedundergod.org/social?x=1');
  assert.equal(safeReturn('https://evil.example/social'), 'https://dashboard.unitedundergod.org/social');
  assert.equal(safeReturn('javascript:alert(1)'), 'https://dashboard.unitedundergod.org/social');
});

test('an app reaches only connected channels of brands it was granted', () => {
  const grant = { app_slug: 'snip', brand_slugs: ['snip'], can_publish: true, revoked_at: null };
  const own = { id: '1', platform: 'facebook', brand_slug: 'snip', status: 'connected' };
  assert.equal(grantAllows(grant, own), true);
  assert.equal(grantAllows(grant, { ...own, brand_slug: 'church-connect' }), false, 'another brand');
  assert.equal(grantAllows(grant, { ...own, brand_slug: null }), false, 'unassigned channel');
  assert.equal(grantAllows({ ...grant, revoked_at: '2026-12-22' }, own), false, 'revoked key');
  assert.equal(grantAllows({ ...grant, can_publish: false }, own), false, 'read-only key');
  assert.equal(grantAllows(grant, { ...own, platform: 'tiktok' }), false, 'unsupported platform');
});

test('channel stages for the owner checklist', () => {
  assert.equal(channelStage({ status: 'disconnected', brand_slug: 'x', token_secret_id: 'v' }, false), 'blocked');
  assert.equal(channelStage({ status: 'connected', brand_slug: null, token_secret_id: 'v' }, false), 'authorized');
  assert.equal(channelStage({ status: 'connected', brand_slug: 'x', token_secret_id: 'v' }, false), 'mapped');
  assert.equal(channelStage({ status: 'connected', brand_slug: 'x', token_secret_id: 'v' }, true), 'posting tested');
});

test('keys and bearer parsing', () => {
  const k = newAppKey();
  assert.match(k, /^sp_[A-Za-z0-9_-]{43}$/);
  assert.notEqual(k, newAppKey());
  assert.equal(bearer('Bearer  abc '), 'abc');
  assert.equal(bearer('Basic abc'), '');
});

test('a key never mixes commercial and nonprofit brands, and tenants stay with their app', () => {
  const brands = [
    { slug: 'churchconnect', kind: 'commercial', managed_by_app: null },
    { slug: 'snip', kind: 'commercial', managed_by_app: null },
    { slug: 'uug', kind: 'nonprofit', managed_by_app: null },
    { slug: 'grace-church', kind: 'tenant', managed_by_app: 'churchconnect' },
  ];
  assert.equal(grantBrandsProblem('snip', ['snip'], brands), null);
  assert.equal(grantBrandsProblem('ideas', ['snip', 'churchconnect'], brands), null);
  assert.match(grantBrandsProblem('ideas', ['snip', 'uug'], brands)!, /separate keys/);
  assert.equal(grantBrandsProblem('churchconnect', ['churchconnect', 'grace-church'], brands), null);
  assert.match(grantBrandsProblem('snip', ['grace-church'], brands)!, /another app/);
  assert.match(grantBrandsProblem('snip', ['nope'], brands)!, /Unknown brand/);
  assert.match(grantBrandsProblem('snip', [], brands)!, /at least one/);
});

test('following a redirect never loses whether the media is a photo or a video', () => {
  assert.equal(keepMediaKind('https://a.org/p.jpg', 'https://cdn.org/x/p.jpg?sig=1'), 'https://cdn.org/x/p.jpg?sig=1');
  assert.equal(keepMediaKind('https://a.org/p.jpg', 'https://cdn.org/object/abc123'), 'https://a.org/p.jpg');
  assert.equal(keepMediaKind('https://a.org/v.mp4', 'https://cdn.org/v.png'), 'https://a.org/v.mp4');
  assert.equal(keepMediaKind('https://a.org/v.mp4', 'http://cdn.org/v.mp4'), 'https://a.org/v.mp4');
  assert.equal(keepMediaKind('https://a.org/v.mp4', null), 'https://a.org/v.mp4');
});
