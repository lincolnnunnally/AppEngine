#!/usr/bin/env node
// Talks to the Ideas app for the reels workflow (.github/workflows/ideas-reels.yml). It holds no secret: each call
// carries a fresh GitHub OpenID Connect token for this run, which the Ideas app checks came from this workflow on
// main (ideas-app src/lib/githubOidc.ts). Needs `permissions: id-token: write` on the job.
//
//   node ideas.mjs next <next.json>            ask for the next piece; sets has_piece / piece_id in $GITHUB_OUTPUT
//   node ideas.mjs done <next.json> <mp4>      upload the reel to its one-time address and confirm it
//   node ideas.mjs fail <next.json> <reason>   record a failed try (a piece gets two)
import {appendFileSync, readFileSync, statSync, writeFileSync} from 'node:fs';

const BASE = process.env.IDEAS_BASE_URL || 'https://ideas.unitedundergod.org';
const AUDIENCE = 'https://ideas.unitedundergod.org/api/reels';

async function token() {
  const {ACTIONS_ID_TOKEN_REQUEST_URL: url, ACTIONS_ID_TOKEN_REQUEST_TOKEN: bearer} = process.env;
  if (!url || !bearer) throw Error('No GitHub OIDC token here: run inside the workflow with id-token: write.');
  const res = await fetch(`${url}&audience=${encodeURIComponent(AUDIENCE)}`, {headers: {authorization: `Bearer ${bearer}`}});
  if (!res.ok) throw Error(`OIDC token request failed: ${res.status}`);
  return (await res.json()).value;
}

async function call(path, init = {}) {
  const res = await fetch(`${BASE}${path}`, {...init, headers: {...init.headers, authorization: `Bearer ${await token()}`}});
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Error(`${path}: ${res.status} ${body.error || ''}`.trim());
  return body;
}

const output = (k, v) => process.env.GITHUB_OUTPUT && appendFileSync(process.env.GITHUB_OUTPUT, `${k}=${v}\n`);

const [cmd, file, arg] = process.argv.slice(2);
try {
  if (cmd === 'next') {
    const next = await call('/api/reels/next');
    writeFileSync(file, JSON.stringify(next, null, 1));
    output('has_piece', next.piece ? 'true' : 'false');
    if (next.piece) output('piece_id', next.piece.id);
    // Titles only: no plan text or upload address in the public log.
    console.log(next.piece ? `Making a reel for ${next.piece.app} ${next.piece.kind}: ${next.piece.title} (${next.remaining} more waiting)` : `Nothing to make${next.note ? ` (${next.note})` : ''}.`);
  } else if (cmd === 'done') {
    const next = JSON.parse(readFileSync(file, 'utf8'));
    const size = statSync(arg).size;
    const put = await fetch(next.upload.url, {method: 'PUT', body: readFileSync(arg), headers: {'content-type': 'video/mp4', 'x-upsert': 'true', 'cache-control': 'max-age=3600'}});
    if (!put.ok) throw Error(`upload failed: ${put.status} ${(await put.text()).slice(0, 200)}`);
    const r = await call(`/api/reels/${next.piece.id}`, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({status: 'made'})});
    console.log(`Reel stored (${(size / 1e6).toFixed(1)} MB): ${r.reel_url}${r.updated ? '' : ' (the piece already had one)'}`);
  } else if (cmd === 'fail') {
    const next = JSON.parse(readFileSync(file, 'utf8'));
    if (!next.piece) process.exit(0);
    await call(`/api/reels/${next.piece.id}`, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({status: 'failed', reason: arg || 'unknown'})});
    console.log('Recorded the failed try.');
  } else {
    throw Error('usage: ideas.mjs next|done|fail ...');
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
