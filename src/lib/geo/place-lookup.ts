// The rules of the shared address lookup, with no network or database of their own so they can be tested.
// source-of-truth/location-proximity-module.md

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

export type Kind = 'address' | 'street' | 'zip' | 'town' | 'place';
export type Place = {
  lat: number; lng: number; label: string; name: string; street: string; city: string; county: string;
  state: string; state_name: string; zip: string; kind: Kind; source: string;
};
export type Ask = {
  q: string; zip: string; state: string; street: boolean; keep: boolean; towns: boolean; anywhere: boolean; limit: number;
};
export type Deps = {
  fetch: typeof fetch;
  /** Waits for our turn at OpenStreetMap. False when the line is too long. */
  turn: () => Promise<boolean>;
};

const STATES: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut',
  DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois',
  IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland',
  MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana',
  NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York',
  NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania',
  PR: 'Puerto Rico', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas',
  UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
};
const CODE_BY_NAME = Object.fromEntries(Object.entries(STATES).map(([code, name]) => [name.toLowerCase(), code]));

/** "Georgia", "ga" or "GA" to "GA"; anything else to ''. */
export function stateCode(v: unknown): string {
  const s = String(v ?? '').trim();
  return STATES[s.toUpperCase()] ? s.toUpperCase() : CODE_BY_NAME[s.toLowerCase()] ?? '';
}

const text = (v: unknown, max = 200) => (typeof v === 'string' ? v : '').replace(/\s+/g, ' ').trim().slice(0, max);
const ZIP_END = /(?:^|[\s,])(\d{5})(?:-\d{4})?$/;

/** The state a query ends with ("Oxford, GA", "Oxford Georgia 30054"), or ''. */
export function stateIn(q: string): string {
  const s = q.replace(/,?\s*(usa|united states)$/i, '').replace(ZIP_END, '').replace(/[\s,]+$/, '');
  if (s.includes(',')) return stateCode(s.slice(s.lastIndexOf(',') + 1));
  const words = s.split(' ');
  for (const n of [3, 2, 1]) {
    // The whole query may be a town that shares a state's name, so something must come before the state.
    if (words.length > n) { const code = stateCode(words.slice(-n).join(' ')); if (code) return code; }
  }
  return '';
}

/** What the app sent, cleaned. Refuses a query with nothing to look up. */
export function shapeAsk(body: Record<string, unknown>): Ask {
  const zipField = text(body.zip, 10);
  const parts = [text(body.street, 120), text(body.city, 80), [text(body.state, 30), zipField].filter(Boolean).join(' ')].filter(Boolean);
  const q = text(body.q) || parts.join(', ');
  const only = /^(\d{5})(?:-\d{4})?$/.exec(q.replace(/,?\s*(usa|united states)$/i, ''));
  if (q.length < 2) throw new HttpError(400, 'Send q, or street, city, state and zip.');
  if (/^\d+$/.test(q) && !only) throw new HttpError(400, 'A US ZIP has five digits.');
  // Anything with a number left once the ZIP is off the end may be someone's home.
  const street = !only && /\d/.test(q.replace(ZIP_END, ''));
  return {
    q, zip: only?.[1] ?? '', state: only ? '' : stateIn(q), street,
    keep: !street || body.public === true,
    towns: body.towns === true, anywhere: body.anywhere === true,
    limit: Math.min(10, Math.max(1, Math.trunc(Number(body.limit)) || 1)),
  };
}

/** The same question always has the same key. Bump the number when the answers change shape or get better. */
export const cacheKey = (a: Ask) => ['1', a.q.toLowerCase().replace(/[\s,]+/g, ' ').trim(), a.towns ? 't' : '', a.anywhere ? 'w' : '', a.limit].join('|');

/** About 100 metres: enough to name a town, and never the exact spot a person is standing on. */
export function shapePoint(body: Record<string, unknown>): { lat: number; lng: number } {
  const num = (v: unknown) => (typeof v === 'number' || (typeof v === 'string' && v.trim()) ? Number(v) : NaN);
  const lat = num(body.lat), lng = num(body.lng);
  if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) throw new HttpError(400, 'Send lat and lng.');
  return { lat: Math.round(lat * 1000) / 1000, lng: Math.round(lng * 1000) / 1000 };
}

function place(p: Partial<Place> & { lat: number; lng: number; kind: Kind; source: string }): Place | null {
  if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) return null;
  const state = p.state ?? '';
  const where = [p.city, state || p.state_name].filter(Boolean).join(', ');
  const label = p.label || [p.street || (p.name !== p.city ? p.name : ''), [where, p.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  return {
    name: p.name || p.street || p.city || p.zip || '', street: '', city: '', county: '', zip: '', ...p,
    state, state_name: p.state_name || STATES[state] || '', label,
  } as Place;
}

type Row = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');
const SETTLED = new Set(['city', 'town', 'village', 'hamlet', 'municipality', 'suburb', 'borough', 'locality']);

export function fromOsm(row: Row): Place | null {
  const a = (row.address ?? {}) as Row;
  const iso = str(a['ISO3166-2-lvl4']);
  const type = str(row.addresstype) || str(row.type);
  const road = str(a.road);
  const street = [str(a.house_number), road].filter(Boolean).join(' ');
  const named = str(row.name);
  const city = str(a.city) || str(a.town) || str(a.village) || str(a.hamlet) || str(a.municipality) || (SETTLED.has(type) ? named : '');
  return place({
    lat: Number(row.lat), lng: Number(row.lon), name: named, street, city,
    county: str(a.county).replace(/ County$/i, ''), state: iso.startsWith('US-') ? iso.slice(3) : stateCode(a.state),
    state_name: str(a.state), zip: str(a.postcode).slice(0, 5),
    kind: type === 'postcode' ? 'zip' : a.house_number ? 'address' : SETTLED.has(type) ? 'town' : type === 'road' || row.category === 'highway' ? 'street' : 'place',
    source: 'openstreetmap',
  });
}

export function fromPhoton(f: Row): Place | null {
  const p = (f.properties ?? {}) as Row;
  const c = ((f.geometry as Row)?.coordinates ?? []) as number[];
  const type = str(p.osm_value);
  const settled = SETTLED.has(type) || str(p.type) === 'city';
  const named = str(p.name);
  return place({
    lat: Number(c[1]), lng: Number(c[0]), name: named, city: settled ? named : str(p.city),
    street: [str(p.housenumber), str(p.street)].filter(Boolean).join(' '),
    county: str(p.county).replace(/ County$/i, ''), state: stateCode(p.state), state_name: str(p.state), zip: str(p.postcode).slice(0, 5),
    kind: p.housenumber ? 'address' : settled ? 'town' : str(p.type) === 'street' ? 'street' : 'place', source: 'photon',
  });
}

const COMPASS: Record<string, string> = { north: 'N', south: 'S', east: 'E', west: 'W', northeast: 'NE', northwest: 'NW', southeast: 'SE', southwest: 'SW' };
const titled = (s: string) => s.toLowerCase().replace(/(^|[\s-])[a-z]/g, (c) => c.toUpperCase());

/** The compass word in a street line, before or after the name: "130 E 1st St" is E, "10 Elm St NW" is NW. */
function compass(line: string): string[] {
  return line.split(/[\s.]+/).slice(1).map((w) => COMPASS[w.toLowerCase()] ?? w.toUpperCase()).filter((w) => /^(N|S)?(E|W)?$/.test(w) && w).sort();
}

/**
 * A Census match, or null when it is on another street. Asked for 130 E 1st St, Vidalia, Census answers
 * 130 W 1st St without a word about it: the wrong side of town.
 */
export function fromCensus(asked: string, m: Row): Place | null {
  const c = (m.addressComponents ?? {}) as Row, at = (m.coordinates ?? {}) as Row;
  const line = str(m.matchedAddress).split(',')[0];
  const wanted = compass(asked.split(',')[0]).join(), got = compass(line).join();
  if (wanted && got && wanted !== got) return null;
  const [streetNo] = /^\d+/.exec(asked) ?? [];
  if (streetNo && !line.startsWith(`${streetNo} `)) return null;
  const street = line.split(' ').map((w) => (/^(N|S)?(E|W)?$/.test(w) ? w : titled(w))).join(' ');
  return place({
    lat: Number(at.y), lng: Number(at.x), street, name: street, city: titled(str(c.city)), state: stateCode(c.state), zip: str(c.zip),
    kind: 'address', source: 'census',
  });
}

/** Null when the source could not answer, so "nothing there" is never confused with "it was down". */
async function read(deps: Deps, url: string): Promise<unknown | null> {
  try {
    const res = await deps.fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'UnitedUnderGodPlaceLookup/1.0 (+https://unitedundergod.org)' },
      signal: AbortSignal.timeout(6000),
    });
    if (res.status === 404) return {};
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

const list = (v: unknown) => (Array.isArray(v) ? v : []) as Row[];
const found = (places: (Place | null)[]) => places.filter((p): p is Place => p !== null);
const query = (o: Record<string, string>) => new URLSearchParams(o).toString();

async function zippo(deps: Deps, path: string): Promise<Place[] | null> {
  const d = await read(deps, `https://api.zippopotam.us/us/${path}`) as Row | null;
  if (!d) return null;
  return found(list(d.places).slice(0, 1).map((p) => place({
    lat: Number(p.latitude), lng: Number(p.longitude), city: str(p['place name']) || str(d['place name']),
    state: stateCode(p['state abbreviation'] ?? d['state abbreviation']), zip: str(d['post code']) || str(p['post code']), kind: 'zip', source: 'zippopotam',
  })));
}

async function census(deps: Deps, q: string): Promise<Place[] | null> {
  const d = await read(deps, `https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?${query({ address: q, benchmark: 'Public_AR_Current', format: 'json' })}`) as Row | null;
  return d && found(list((d.result as Row)?.addressMatches).map((m) => fromCensus(q, m)));
}

async function osm(deps: Deps, path: string, params: Record<string, string>): Promise<Row[] | null> {
  if (!await deps.turn()) return null;
  const d = await read(deps, `https://nominatim.openstreetmap.org/${path}?${query({ format: 'jsonv2', addressdetails: '1', ...params })}`);
  if (!d) return null;
  return path === 'search' ? list(d) : (d as Row).lat ? [d as Row] : [];
}

async function photon(deps: Deps, path: string, params: Record<string, string>): Promise<Row[] | null> {
  const d = await read(deps, `https://photon.komoot.io/${path}?${query({ lang: 'en', ...params })}`) as Row | null;
  return d && list(d.features);
}

/** Keeps what was asked for: the right state, towns only when asked, each place once. */
export function fitting(ask: Ask, places: Place[]): Place[] {
  const seen = new Set<string>();
  return places.filter((p) => {
    if (ask.state && p.state !== ask.state) return false;
    if (ask.towns && (p.kind !== 'town' || !p.city)) return false;
    const key = p.kind === 'town' ? `${p.city}|${p.county}|${p.state}`.toLowerCase() : `${p.label}|${p.lat.toFixed(3)}|${p.lng.toFixed(3)}`;
    return !seen.has(key) && Boolean(seen.add(key));
  }).slice(0, ask.limit);
}

/** The places for a question, best first. Throws 503 when nothing was found and a source could not be asked. */
export async function find(deps: Deps, ask: Ask): Promise<Place[]> {
  const us: Record<string, string> = ask.anywhere ? {} : { countrycodes: 'us' };
  const steps: (() => Promise<Place[] | null>)[] = ask.zip
    ? [
      () => zippo(deps, ask.zip),
      async () => (await osm(deps, 'search', { postalcode: ask.zip, country: 'USA', limit: '1' }))
        // No town: not a real ZIP.
        ?.map(fromOsm).flatMap((p) => (p?.city ? [{ ...p, kind: 'zip' as Kind, zip: ask.zip }] : [])) ?? null,
    ]
    : [
      ...(ask.street && !ask.towns && /^\d/.test(ask.q) ? [() => census(deps, ask.q)] : []),
      async () => { const r = await osm(deps, 'search', { q: ask.q, limit: String(ask.limit > 1 || ask.towns ? 10 : 3), ...us }); return r && found(r.map(fromOsm)); },
      async () => {
        const r = await photon(deps, 'api/', { q: ask.q, limit: '10' });
        return r && found(r.filter((f) => ask.anywhere || str((f.properties as Row)?.countrycode) === 'US').map(fromPhoton));
      },
    ];
  let down = false;
  for (const step of steps) {
    const got = await step();
    if (!got) { down = true; continue; }
    const places = ask.zip ? got.slice(0, 1) : fitting(ask, got);
    if (places.length) return withZip(deps, ask, places);
  }
  if (down) throw new HttpError(503, 'The map services did not answer. Try again shortly.');
  return [];
}

/** OpenStreetMap knows where a town is but not its ZIP. The ZIP list does. */
async function withZip(deps: Deps, ask: Ask, places: Place[]): Promise<Place[]> {
  const [p] = places;
  if (places.length !== 1 || ask.limit !== 1 || p.kind !== 'town' || p.zip || !p.city || !p.state) return places;
  const zip = (await zippo(deps, `${p.state.toLowerCase()}/${encodeURIComponent(p.city)}`))?.[0]?.zip;
  return zip ? [{ ...p, zip, label: `${p.label} ${zip}` }] : places;
}

/** The town at a point: never a street or house, even when the map knows it. */
export async function at(deps: Deps, point: { lat: number; lng: number }): Promise<Place | null> {
  const [lat, lon] = [String(point.lat), String(point.lng)];
  const first = await osm(deps, 'reverse', { lat, lon });
  let hit = first && found(first.map(fromOsm))[0];
  let second: Row[] | null = [];
  if (!hit?.city && !hit?.county) {
    second = await photon(deps, 'reverse', { lat, lon });
    hit = (second && found(second.map(fromPhoton))[0]) || hit;
  }
  if (!hit) {
    if (!first || !second) throw new HttpError(503, 'The map services did not answer. Try again shortly.');
    return null;
  }
  const { county, state, state_name, zip, source } = hit;
  // Outside town limits the map has no town, but the mail does.
  const city = hit.city || (state && zip && (await zippo(deps, zip))?.[0]?.city) || '';
  return place({ ...point, city, county, state, state_name, zip, source, kind: 'town' });
}
