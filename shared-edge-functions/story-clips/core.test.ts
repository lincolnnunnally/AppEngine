import assert from 'node:assert/strict';
import { test } from 'node:test';
import { APP_CEILING, audience, checkUpload, limitsFor, maySee, sharingProblem, statusFor, topics, type Pass, type Video } from './core.ts';

const me: Pass = { app: 'kindred', person_id: 'me', person_name: 'Me', circle: ['friend', 'ex'], blocked: ['ex'], reviewer: false };
const v = (o: Partial<Video>): Video => ({ id: '1', app: 'kindred', owner_id: 'friend', owner_name: '', audience: 'circle', status: 'live', ...o });
const none = { clips: 0, bytes: 0, app_bytes: 0 };
const small = { mime: 'video/mp4', bytes: 9e6, seconds: 60 };

test('only the right people can watch', () => {
  assert.equal(maySee(me, v({})), true);
  assert.equal(maySee(me, v({ owner_id: 'stranger' })), false);
  assert.equal(maySee(me, v({ audience: 'me' })), false);
  assert.equal(maySee(me, v({ audience: 'help', owner_id: 'stranger' })), true);
  assert.equal(maySee(me, v({ audience: 'help', owner_id: 'ex' })), false, 'blocked beats everything');
  assert.equal(maySee(me, v({ owner_id: 'ex' })), false);
});

test('apps never see each other', () => {
  assert.equal(maySee(me, v({ app: 'aligned-souls' })), false);
  assert.equal(maySee({ ...me, reviewer: true }, v({ app: 'best-life', audience: 'help', status: 'waiting' })), false);
});

test('a Snip manager sees only what is waiting in other apps', () => {
  const boss: Pass = { ...me, app: 'snip', circle: [], blocked: [], reviewer: true };
  assert.equal(maySee(boss, v({ audience: 'help', status: 'waiting' })), true);
  assert.equal(maySee(boss, v({ status: 'reported' })), true);
  assert.equal(maySee(boss, v({})), false);
  assert.equal(maySee(boss, v({ audience: 'me', status: 'reported' })), false);
  assert.equal(maySee({ ...boss, reviewer: false }, v({ audience: 'help', status: 'waiting' })), false);
});

test('nothing for everyone shows before review; a report hides it', () => {
  assert.equal(statusFor('help'), 'waiting');
  for (const status of ['waiting', 'declined', 'reported', 'uploading', 'deleting']) {
    assert.equal(maySee(me, v({ audience: 'help', status })), false, status);
    assert.equal(maySee(me, v({ status })), false, status);
  }
  assert.equal(maySee({ ...me, reviewer: true }, v({ audience: 'help', status: 'waiting' })), true);
  assert.equal(maySee({ ...me, reviewer: true }, v({ audience: 'me' })), false, 'a reviewer never sees a private clip');
  assert.equal(maySee(me, v({ owner_id: 'me', status: 'declined' })), true);
});

test('sharing needs a yes and the words', () => {
  assert.equal(sharingProblem('me', false, ''), null);
  assert.match(sharingProblem('circle', false, 'long enough words')!, /agree/);
  assert.match(sharingProblem('help', true, '')!, /words/);
  assert.throws(() => audience('circle', 'best-life'));
  assert.equal(audience('help', 'snip'), 'me');
  assert.equal(audience('everyone!', 'kindred'), 'me');
});

test('storage limits hold', () => {
  const lim = limitsFor('kindred', false);
  assert.equal(checkUpload({ ...small, mime: 'video/mp4;codecs=avc1' }, lim, none).ext, 'mp4');
  assert.throws(() => checkUpload({ ...small, bytes: 6e7 }, lim, none), /50 MB/);
  assert.throws(() => checkUpload({ ...small, seconds: 200 }, lim, none), /3 minutes/);
  assert.throws(() => checkUpload(small, lim, { ...none, clips: 12 }), /most/);
  assert.throws(() => checkUpload(small, lim, { ...none, bytes: lim.bytes }), /full/);
  assert.throws(() => checkUpload(small, lim, { ...none, app_bytes: APP_CEILING }), /full for now/);
  assert.throws(() => checkUpload({ ...small, mime: 'text/html' }, lim, none));
  assert.throws(() => checkUpload({ ...small, bytes: 'x' }, lim, none));
  assert.equal(limitsFor('kindred', true).clips, 12, 'only a Snip manager gets the big shelf');
});

test('topics are tidied so the same topic matches', () => {
  assert.deepEqual(topics(['Co-Parenting', 'co parenting', ' Divorce! ', 4, '']), ['co parenting', 'divorce']);
  assert.deepEqual(topics('x'), []);
});
