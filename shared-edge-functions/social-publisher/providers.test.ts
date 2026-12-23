import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  metaDialogUrl, metaDiscover, ProviderError, readCapped, ReelRefused, sendFacebook, sendInstagram, sendYouTube, shortTitle,
  type Net,
} from './providers.ts';

const TOKEN = 'EAARpagetokenSECRET123';

type Call = { url: string; method: string; body: string; headers: Record<string, string> };

/** A fake Facebook/Google: each handler matches a URL substring and returns [status, json, headers?]. */
function fakeNet(handlers: [string, (c: Call) => [number, unknown, Record<string, string>?]][]): Net & { calls: Call[] } {
  const calls: Call[] = [];
  return {
    calls,
    sleep: async () => {},
    fetch: (async (input: string | URL, init: RequestInit = {}) => {
      const url = String(input);
      const body = init.body instanceof URLSearchParams ? init.body.toString() : typeof init.body === 'string' ? init.body : '';
      const call = { url, method: init.method ?? 'GET', body, headers: (init.headers ?? {}) as Record<string, string> };
      calls.push(call);
      for (const [match, fn] of handlers) {
        if (url.includes(match)) {
          const [status, json, headers] = fn(call);
          return new Response(json instanceof Uint8Array ? json : JSON.stringify(json), { status, headers });
        }
      }
      return new Response(JSON.stringify({ error: { message: `unexpected ${url}` } }), { status: 500 });
    }) as typeof fetch,
  };
}

test('Facebook: text goes to the feed, a photo to photos, a video to videos', async () => {
  const net = fakeNet([
    ['/feed', () => [200, { id: 'P_1' }]],
    ['/photos', () => [200, { id: 'ph', post_id: 'P_2' }]],
    ['/videos', () => [200, { id: 'v3' }]],
  ]);
  assert.deepEqual(await sendFacebook(net, 'P', TOKEN, 'hi', [], false), { external_post_id: 'P_1', post_url: 'https://www.facebook.com/P_1' });
  assert.equal((await sendFacebook(net, 'P', TOKEN, 'hi', ['https://x/a.jpg'], false)).external_post_id, 'P_2');
  assert.equal((await sendFacebook(net, 'P', TOKEN, 'hi', ['https://x/a.mp4'], false)).post_url, 'https://www.facebook.com/P/videos/v3');
  assert.ok(net.calls[0].body.includes('message=hi'));
});

test('Facebook Reel: start, upload from the URL, finish, and wait until published', async () => {
  let checks = 0;
  const net = fakeNet([
    ['rupload.facebook.com', () => [200, { success: true }]],
    ['/video_reels', (c) => [200, c.body.includes('upload_phase=start') ? { video_id: 'R1' } : { success: true }]],
    ['/R1?', () => [200, { status: { publishing_phase: { status: ++checks >= 2 ? 'complete' : 'in_progress' } } }]],
  ]);
  const r = await sendFacebook(net, 'P', TOKEN, 'reel', ['https://x/a.mp4'], true);
  assert.deepEqual(r, { external_post_id: 'R1', post_url: 'https://www.facebook.com/reel/R1' });
  const upload = net.calls.find((c) => c.url.includes('rupload'))!;
  assert.equal(upload.headers.file_url, 'https://x/a.mp4');
});

test('Facebook Reel still processing comes back pending; a refused one is an error', async () => {
  const pending = fakeNet([
    ['rupload.facebook.com', () => [200, { success: true }]],
    ['/video_reels', (c) => [200, c.body.includes('upload_phase=start') ? { video_id: 'R2' } : { success: true }]],
    ['/R2?', () => [200, { status: { publishing_phase: { status: 'in_progress' } } }]],
  ]);
  assert.equal((await sendFacebook(pending, 'P', TOKEN, 'r', ['https://x/a.mp4'], true)).pending, true);
  const refused = fakeNet([
    ['rupload.facebook.com', () => [200, { success: true }]],
    ['/video_reels', (c) => [200, c.body.includes('upload_phase=start') ? { video_id: 'R3' } : { success: true }]],
    ['/R3?', () => [200, { status: { processing_phase: { status: 'error', errors: [{ message: 'too long' }] } } }]],
  ]);
  await assert.rejects(sendFacebook(refused, 'P', TOKEN, 'r', ['https://x/a.mp4'], true), (e) => e instanceof ReelRefused && /too long/.test(e.message));
});

test('Instagram waits for FINISHED, retries once on "not available", and returns the permalink', async () => {
  let status = 0;
  let publishes = 0;
  const net = fakeNet([
    ['/IG/media_publish', () => (++publishes === 1 ? [400, { error: { message: 'Media ID is not available' } }] : [200, { id: 'M1' }])],
    ['/IG/media', () => [200, { id: 'C1' }]],
    ['/C1?', () => [200, { status_code: ++status >= 3 ? 'FINISHED' : 'IN_PROGRESS' }]],
    ['/M1?', () => [200, { permalink: 'https://instagram.com/p/x' }]],
  ]);
  const r = await sendInstagram(net, 'IG', TOKEN, 'cap', ['https://x/a.jpg']);
  assert.deepEqual(r, { external_post_id: 'M1', post_url: 'https://instagram.com/p/x' });
  assert.equal(publishes, 2);
  await assert.rejects(sendInstagram(net, 'IG', TOKEN, 'cap', []), /needs a photo or video/);
});

test('a Meta refusal never carries the token', async () => {
  const net = fakeNet([['/feed', () => [400, { error: { message: `Invalid token ${TOKEN}` } }]]]);
  await assert.rejects(sendFacebook(net, 'P', TOKEN, 'hi', [], false), (e) => {
    assert.ok(e instanceof ProviderError);
    assert.ok(!e.message.includes(TOKEN));
    return true;
  });
});

test('Meta connect lists every Page with its own token and its linked Instagram', async () => {
  const net = fakeNet([
    ['fb_exchange_token', () => [200, { access_token: 'LONG' }]],
    ['oauth/access_token', () => [200, { access_token: 'SHORT' }]],
    ['me/accounts', () => [200, { data: [
      { id: '111', name: 'Church Connect', access_token: 'PT1', instagram_business_account: { id: '999', username: 'churchconnect.cloud' } },
      { id: '222', name: 'United Under God', access_token: 'PT2' },
      { id: '333', name: 'No token page' },
    ] }]],
  ]);
  const got = await metaDiscover(net, { appId: 'A', appSecret: 'S', redirectUri: 'https://cb' }, 'CODE');
  assert.deepEqual(got.map((a) => [a.platform, a.external_id, a.account_name, a.token, a.parent_external_id]), [
    ['facebook', '111', 'Church Connect', 'PT1', null],
    ['instagram', '999', '@churchconnect.cloud', 'PT1', '111'],
    ['facebook', '222', 'United Under God', 'PT2', null],
  ]);
  assert.ok(net.calls.find((c) => c.url.includes('me/accounts'))!.url.includes('access_token=LONG'));
});

test('the Meta dialog uses the login configuration when one is set, else the posting scopes', () => {
  const cfg = { appId: 'A', appSecret: 'S', redirectUri: 'https://cb/x' };
  const plain = new URL(metaDialogUrl(cfg, 'ST'));
  assert.match(plain.searchParams.get('scope')!, /pages_manage_posts/);
  assert.equal(plain.searchParams.get('redirect_uri'), 'https://cb/x');
  const biz = new URL(metaDialogUrl({ ...cfg, loginConfigId: 'CFG' }, 'ST'));
  assert.equal(biz.searchParams.get('config_id'), 'CFG');
  assert.equal(biz.searchParams.get('scope'), null);
});

test('YouTube: an expired sign-in says so; an upload kept private says why', async () => {
  const g = { clientId: 'C', clientSecret: 'S', redirectUri: 'https://cb' };
  const expired = fakeNet([['oauth2.googleapis.com/token', () => [400, { error: 'invalid_grant' }]]]);
  await assert.rejects(sendYouTube(expired, g, 'REFRESH', 'https://x/a.mp4', 't', 'd'), /Connect YouTube again/);
  const ok = fakeNet([
    ['oauth2.googleapis.com/token', () => [200, { access_token: 'AT' }]],
    ['https://x/a.mp4', () => [200, new Uint8Array([1, 2, 3])]],
    ['upload/youtube/v3/videos?', () => [200, {}, { location: 'https://upload.session/1' }]],
    ['upload.session/1', () => [200, { id: 'YT1', status: { privacyStatus: 'private' } }]],
  ]);
  const r = await sendYouTube(ok, g, 'REFRESH', 'https://x/a.mp4', 'Title', 'desc');
  assert.equal(r.post_url, 'https://www.youtube.com/shorts/YT1');
  assert.match(r.note!, /private/);
  assert.equal(shortTitle('\n  <Hello> world\nsecond'), 'Hello world');
  assert.equal(shortTitle('x'.repeat(120)).length, 100);
});

test('a video over the limit is refused without reading it whole', async () => {
  let pulled = 0;
  const stream = () => new ReadableStream({ pull(c) { pulled++; c.enqueue(new Uint8Array(1024)); } });
  assert.equal(await readCapped(new Response(stream()), 4096), 'too_large');
  assert.ok(pulled <= 6, `read ${pulled} chunks`);
  assert.equal(await readCapped(new Response('x', { headers: { 'content-length': '999999' } }), 10), 'too_large');
  assert.deepEqual(await readCapped(new Response(new Uint8Array([1, 2, 3])), 10), new Uint8Array([1, 2, 3]));
});
