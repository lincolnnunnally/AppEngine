import { test } from 'node:test';
import assert from 'node:assert/strict';
import { at, cacheKey, find, fromCensus, HttpError, shapeAsk, shapePoint, stateCode, stateIn } from './place-lookup.ts';

type Reply = unknown | number;
/** Answers by the first matching piece of the address. A number is a status code. Remembers what was asked. */
function maps(replies: Record<string, Reply>, turn = true) {
  const asked: string[] = [];
  const deps = {
    turn: async () => turn,
    fetch: (async (url: string) => {
      asked.push(url);
      const hit = Object.entries(replies).find(([part]) => url.includes(part));
      if (!hit) return new Response('{}', { status: 404 });
      return typeof hit[1] === 'number' ? new Response('', { status: hit[1] }) : new Response(JSON.stringify(hit[1]));
    }) as typeof fetch,
  };
  return { deps, asked };
}
const town = (name: string, state: string, county: string, extra = {}) => ({ lat: '32.2', lon: '-82.4', name, addresstype: 'town', address: { town: name, county: `${county} County`, state: 'x', 'ISO3166-2-lvl4': `US-${state}` }, ...extra });
const censusHit = (matchedAddress: string) => ({ matchedAddress, coordinates: { x: -82.4135, y: 32.2177 }, addressComponents: { city: 'VIDALIA', state: 'GA', zip: '30474' } });
const down = (e: unknown) => e instanceof HttpError && e.status === 503;

test('a state is read from the end of the question, and a town named like a state is left alone', () => {
  assert.equal(stateCode('georgia'), 'GA');
  for (const q of ['Oxford, GA', 'Oxford Georgia', 'Oxford, GA 30054', '12 Main St, Oxford, Georgia, USA']) assert.equal(stateIn(q), 'GA', q);
  assert.equal(stateIn('Charleston West Virginia'), 'WV');
  assert.equal(stateIn('Washington'), '');
  assert.equal(stateIn('Vidalia'), '');
});

test('a street address is not kept unless the app says the place is public; towns and ZIPs are', () => {
  for (const q of ['130 E 1st St, Vidalia, GA 30474', 'Apt 4, Elm Court, Lyons GA', 'Hwy 280 Lyons GA']) {
    assert.equal(shapeAsk({ q }).keep, false, q);
    assert.equal(shapeAsk({ q, public: true }).keep, true, q);
    assert.equal(shapeAsk({ q, public: 'true' }).keep, false, q);
  }
  for (const q of ['30474', '30474-1234', 'Vidalia, GA', 'Vidalia, GA 30474', 'Little River Canyon']) assert.equal(shapeAsk({ q }).keep, true, q);
  assert.equal(shapeAsk({ street: '5 Oak St', city: 'Lyons', state: 'GA', zip: '30436' }).q, '5 Oak St, Lyons, GA 30436');
  assert.equal(shapeAsk({ zip: '30436' }).zip, '30436');
});

test('empty and half-typed questions are refused', () => {
  for (const body of [{}, { q: ' ' }, { q: '304' }, { q: 7 }]) assert.throws(() => shapeAsk(body), HttpError);
  for (const body of [{}, { lat: null, lng: null }, { lat: 91, lng: 0 }, { lat: '', lng: '' }]) assert.throws(() => shapePoint(body), HttpError);
});

test('the same question typed two ways has one key; a different question does not', () => {
  assert.equal(cacheKey(shapeAsk({ q: 'Vidalia, GA' })), cacheKey(shapeAsk({ q: ' vidalia  ga ' })));
  assert.notEqual(cacheKey(shapeAsk({ q: 'Vidalia, GA' })), cacheKey(shapeAsk({ q: 'Vidalia, GA', towns: true })));
});

test('Census is not believed when it swaps the side of town or the house number', () => {
  assert.equal(fromCensus('130 E 1st St, Vidalia, GA', censusHit('130 W 1ST ST, VIDALIA, GA, 30474')), null);
  assert.equal(fromCensus('130 East 1st St, Vidalia, GA', censusHit('130 W 1ST ST, VIDALIA, GA, 30474')), null);
  assert.equal(fromCensus('130 W 1st St, Vidalia, GA', censusHit('13 W 1ST ST, VIDALIA, GA, 30474')), null);
  const p = fromCensus('130 West 1st St, Vidalia, GA', censusHit('130 W 1ST ST, VIDALIA, GA, 30474'));
  assert.equal(p?.label, '130 W 1st St, Vidalia, GA 30474');
  assert.equal(p?.kind, 'address');
  assert.ok(fromCensus('130 1st St, Vidalia, GA', censusHit('130 W 1ST ST, VIDALIA, GA, 30474')), 'no side given is not a conflict');
});

test('a refused Census match falls through to the next map', async () => {
  const { deps, asked } = maps({ 'census.gov': { result: { addressMatches: [censusHit('130 W 1ST ST, VIDALIA, GA, 30474')] } }, nominatim: [{ lat: '32.21', lon: '-82.40', address: { house_number: '130', road: 'East First Street', city: 'Vidalia', 'ISO3166-2-lvl4': 'US-GA', postcode: '30474' } }] });
  const [p] = await find(deps, shapeAsk({ q: '130 E 1st St, Vidalia, GA' }));
  assert.equal(p.source, 'openstreetmap');
  assert.equal(p.label, '130 East First Street, Vidalia, GA 30474');
  assert.equal(asked.length, 2);
});

test('a town comes back in the state that was asked for, with its ZIP', async () => {
  const { deps } = maps({ nominatim: [town('Vidalia', 'LA', 'Concordia'), town('Vidalia', 'GA', 'Toombs')], 'zippopotam.us/us/ga/Vidalia': { 'place name': 'Vidalia', 'state abbreviation': 'GA', places: [{ latitude: '1', longitude: '1', 'post code': '30474' }] } });
  const [p] = await find(deps, shapeAsk({ q: 'Vidalia, GA' }));
  assert.deepEqual([p.city, p.county, p.state, p.state_name, p.zip, p.label], ['Vidalia', 'Toombs', 'GA', 'x', '30474', 'Vidalia, GA 30474']);
});

test('same-named towns are listed once each, and towns-only leaves out parks and counties', async () => {
  const { deps } = maps({ nominatim: [town('Oxford', 'GA', 'Newton'), town('Oxford', 'GA', 'Newton'), town('Oxford', 'MS', 'Lafayette'), town('Oxford Park', 'GA', 'Newton', { addresstype: 'park' })] });
  assert.deepEqual((await find(deps, shapeAsk({ q: 'Oxford', towns: true, limit: 8 }))).map((p) => p.label), ['Oxford, GA', 'Oxford, MS']);
});

test('a ZIP uses the ZIP list, and OpenStreetMap when that is down', async () => {
  const list = { 'post code': '30474', places: [{ 'place name': 'Vidalia', latitude: '32.1934', longitude: '-82.4067', 'state abbreviation': 'GA' }] };
  const first = maps({ zippopotam: list });
  assert.equal((await find(first.deps, shapeAsk({ q: '30474' })))[0].label, 'Vidalia, GA 30474');
  assert.equal(first.asked.length, 1);
  const second = maps({ zippopotam: 500, nominatim: [{ lat: '32.2', lon: '-82.4', name: '30474', addresstype: 'postcode', address: { town: 'Vidalia', 'ISO3166-2-lvl4': 'US-GA' } }] });
  const [p] = await find(second.deps, shapeAsk({ q: '30474' }));
  assert.deepEqual([p.kind, p.zip, p.city], ['zip', '30474', 'Vidalia']);
});

test('"no such place" and "could not ask" are different answers', async () => {
  assert.deepEqual(await find(maps({ nominatim: [], photon: { features: [] } }).deps, shapeAsk({ q: 'Nowhereville, GA' })), []);
  await assert.rejects(find(maps({ nominatim: 429, photon: 500 }).deps, shapeAsk({ q: 'Vidalia, GA' })), down);
  await assert.rejects(find(maps({ nominatim: 429, photon: { features: [] } }).deps, shapeAsk({ q: 'Vidalia, GA' })), down);
});

test('when the line for OpenStreetMap is too long it is left alone and Photon answers', async () => {
  const { deps, asked } = maps({ photon: { features: [
    { geometry: { coordinates: [1, 2] }, properties: { name: 'Vidalia', countrycode: 'FR', osm_value: 'town' } },
    { geometry: { coordinates: [-82.4, 32.2] }, properties: { name: 'Vidalia', state: 'Georgia', countrycode: 'US', osm_value: 'town' } }] } }, false);
  assert.equal((await find(deps, shapeAsk({ q: 'Vidalia, GA' })))[0].source, 'photon');
  assert.ok(!asked.some((u) => u.includes('nominatim')));
});

test('a point is blurred before it leaves, and only the town comes back', async () => {
  const { deps, asked } = maps({ nominatim: { lat: '32.21770', lon: '-82.41350', name: '12 Private Rd', address: { house_number: '12', road: 'Private Rd', town: 'Vidalia', county: 'Toombs County', 'ISO3166-2-lvl4': 'US-GA', postcode: '30474' } } });
  const p = await at(deps, shapePoint({ lat: 32.2177123, lng: -82.4134987 }));
  assert.ok(asked[0].includes('lat=32.218&lon=-82.413'), asked[0]);
  assert.ok(!JSON.stringify(p).includes('Private'));
  assert.deepEqual([p?.label, p?.lat, p?.lng, p?.street], ['Vidalia, GA 30474', 32.218, -82.413, '']);
  await assert.rejects(at(maps({ nominatim: 500, photon: 500 }).deps, { lat: 1, lng: 1 }), down);
});

test('a point outside town limits gets the town on its mail', async () => {
  const { deps } = maps({
    nominatim: { lat: '32.27', lon: '-82.5', address: { county: 'Montgomery County', 'ISO3166-2-lvl4': 'US-GA', postcode: '30457' } },
    'zippopotam.us/us/30457': { 'post code': '30457', places: [{ 'place name': 'Mount Vernon', latitude: '32.2', longitude: '-82.6', 'state abbreviation': 'GA' }] },
  });
  assert.equal((await at(deps, { lat: 32.27, lng: -82.5 }))?.label, 'Mount Vernon, GA 30457');
});

test('a ZIP with no town is not a ZIP', async () => {
  const { deps } = maps({ zippopotam: 404, nominatim: [{ lat: '39.9', lon: '-81.8', name: '99999', addresstype: 'postcode', address: { county: 'Muskingum County', 'ISO3166-2-lvl4': 'US-OH' } }] });
  assert.deepEqual(await find(deps, shapeAsk({ q: '99999' })), []);
});
