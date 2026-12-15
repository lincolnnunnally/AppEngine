// Town pages (owner, 2026-12-15): reads and saves. SERVER ONLY.
//
// What other apps hold about a town comes from public.town_sheet (db/migrations/017_town_sheet.sql) over
// the shared database's service key, the same way /marketing reads its results. What only this desk
// knows (which towns, what is capped, what one place already has) lives in three small tables of our own,
// made on first use like the domain inventory.
import { getDatabase } from "@/lib/db/client";
import { getConfiguredDatabaseUrl } from "@/lib/engine/local-mode";
import { getLplConfig } from "@/lib/engine/lpl-ops-stats";
import {
  buildLanes,
  EMPTY_SHEET,
  HOLDING_STATES,
  isLaneId,
  townSlug,
  type GiftCatalog,
  type Holding,
  type HoldingState,
  type LaneId,
  type LaneStatus,
  type LaneView,
  type Town,
  type TownSheet
} from "@/lib/engine/towns-core";

const GIFTS_URL = "https://laser.engrave.market/data/church-gifts.json";

// Lincoln, 2026-12-15: "we have already sold products to the Vidalia tourist center and one store in
// Vidalia is offering our products and one pet facility is offering our tags so for the time being
// downtown Vidalia is capped for laser engraved products". He did not name the store or the pet
// facility; the names can be typed in on the page. Seeds are written once and never put back after he
// changes or releases them.
const SEED_SOURCE = "Lincoln, 2026-12-15";
const SEED_TOWNS: Town[] = [
  { slug: "vidalia-ga", name: "Vidalia", state: "GA", county: "Toombs County" },
  { slug: "lyons-ga", name: "Lyons", state: "GA", county: "Toombs County" }
];
const SEED_CAPS: { town: string; lane: LaneId; note: string }[] = [
  { town: "vidalia-ga", lane: "tourism", note: "Downtown Vidalia is capped for laser engraved products for the time being." },
  {
    town: "vidalia-ga",
    lane: "businesses",
    note: "Downtown Vidalia is capped for laser engraved products for the time being. Websites and reports are still open."
  }
];
const SEED_HOLDINGS: { id: string; town: string; lane: LaneId; item: string; holder: string; state: HoldingState }[] = [
  { id: "seed-vidalia-tourist-center", town: "vidalia-ga", lane: "tourism", item: "Laser engraved products", holder: "Vidalia tourist center", state: "sold" },
  { id: "seed-vidalia-store", town: "vidalia-ga", lane: "businesses", item: "Laser engraved products", holder: "One store in Vidalia (name not written down yet)", state: "offering" },
  { id: "seed-vidalia-pet-facility", town: "vidalia-ga", lane: "businesses", item: "Pet tags", holder: "One pet facility in Vidalia (name not written down yet)", state: "offering" }
];

function hasDatabase(): boolean {
  return Boolean(getConfiguredDatabaseUrl());
}

let ensured = false;
async function ensureTables() {
  if (ensured || !hasDatabase()) return;
  const sql = getDatabase();
  await sql`
    create table if not exists app_towns (
      slug text primary key,
      name text not null,
      state text not null,
      county text not null default '',
      created_at timestamptz not null default now()
    )
  `;
  await sql`
    create table if not exists app_town_lanes (
      town_slug text not null,
      lane text not null,
      status text not null default 'open',
      note text not null default '',
      set_on date not null default current_date,
      primary key (town_slug, lane)
    )
  `;
  await sql`
    create table if not exists app_town_holdings (
      id text primary key default gen_random_uuid()::text,
      town_slug text not null,
      lane text not null,
      item text not null,
      holder text not null,
      state text not null default 'offering',
      since date not null default current_date,
      note text not null default '',
      source text not null default '',
      released_at timestamptz,
      created_at timestamptz not null default now()
    )
  `;
  for (const t of SEED_TOWNS) {
    await sql`insert into app_towns (slug, name, state, county) values (${t.slug}, ${t.name}, ${t.state}, ${t.county}) on conflict (slug) do nothing`;
  }
  for (const c of SEED_CAPS) {
    await sql`
      insert into app_town_lanes (town_slug, lane, status, note, set_on)
      values (${c.town}, ${c.lane}, 'capped', ${c.note}, '2026-12-15') on conflict (town_slug, lane) do nothing
    `;
  }
  for (const h of SEED_HOLDINGS) {
    await sql`
      insert into app_town_holdings (id, town_slug, lane, item, holder, state, since, source)
      values (${h.id}, ${h.town}, ${h.lane}, ${h.item}, ${h.holder}, ${h.state}, '2026-12-15', ${SEED_SOURCE})
      on conflict (id) do nothing
    `;
  }
  ensured = true;
}

function isoDay(value: unknown): string {
  if (value instanceof Date) {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
  }
  return value ? String(value).slice(0, 10) : "";
}

export async function listTowns(): Promise<Town[]> {
  if (!hasDatabase()) return [];
  await ensureTables();
  const sql = getDatabase();
  const rows = await sql`select slug, name, state, county from app_towns order by name asc`;
  return rows.map((r) => ({ slug: String(r.slug), name: String(r.name), state: String(r.state), county: String(r.county || "") }));
}

async function readSheet(town: Town): Promise<TownSheet | null> {
  const config = getLplConfig();
  if (!config) return null;
  try {
    const response = await fetch(`${config.url}/rest/v1/rpc/town_sheet`, {
      method: "POST",
      headers: {
        apikey: config.serviceKey,
        authorization: `Bearer ${config.serviceKey}`,
        "content-type": "application/json",
        accept: "application/json"
      },
      body: JSON.stringify({ p_name: town.name, p_state: town.state, p_county: town.county }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) return null;
    const data = (await response.json()) as Partial<TownSheet> | null;
    if (!data || typeof data !== "object" || Array.isArray(data)) return null;
    return { ...EMPTY_SHEET, ...data };
  } catch {
    return null;
  }
}

async function readGifts(): Promise<GiftCatalog | null> {
  try {
    const response = await fetch(GIFTS_URL, { next: { revalidate: 600 }, signal: AbortSignal.timeout(6000) });
    if (!response.ok) return null;
    const data = (await response.json()) as Partial<GiftCatalog>;
    if (!Array.isArray(data.pieces) || !Array.isArray(data.towns)) return null;
    return { towns: data.towns, pieces: data.pieces, claims: Array.isArray(data.claims) ? data.claims : [] };
  } catch {
    return null;
  }
}

async function readOwn(slug: string): Promise<{ holdings: Holding[]; statuses: LaneStatus[] }> {
  const sql = getDatabase();
  const [holdingRows, laneRows] = await Promise.all([
    sql`select * from app_town_holdings where town_slug = ${slug} and released_at is null order by since asc, created_at asc`,
    sql`select * from app_town_lanes where town_slug = ${slug}`
  ]);
  const holdings: Holding[] = [];
  for (const r of holdingRows) {
    const lane = String(r.lane);
    if (!isLaneId(lane)) continue;
    const state = String(r.state) as HoldingState;
    holdings.push({
      id: String(r.id),
      townSlug: slug,
      lane,
      item: String(r.item),
      holder: String(r.holder),
      state: HOLDING_STATES.includes(state) ? state : "offering",
      since: isoDay(r.since),
      note: String(r.note || ""),
      source: String(r.source || "")
    });
  }
  const statuses: LaneStatus[] = [];
  for (const r of laneRows) {
    const lane = String(r.lane);
    if (!isLaneId(lane)) continue;
    statuses.push({ lane, status: String(r.status) === "capped" ? "capped" : "open", note: String(r.note || ""), setOn: isoDay(r.set_on) });
  }
  return { holdings, statuses };
}

export type TownPage = {
  town: Town;
  lanes: LaneView[];
  // False when another app's data could not be read, so the page says so instead of showing "nothing".
  sheetRead: boolean;
  giftsRead: boolean;
  onPresence: boolean;
};

export async function loadTownPage(slug: string): Promise<TownPage | null> {
  const town = (await listTowns()).find((t) => t.slug === slug);
  if (!town) return null;
  const [sheet, gifts, own] = await Promise.all([readSheet(town), readGifts(), readOwn(slug)]);
  return {
    town,
    lanes: buildLanes(town, sheet ?? EMPTY_SHEET, own.holdings, own.statuses, gifts),
    sheetRead: sheet !== null,
    giftsRead: gifts !== null,
    onPresence: sheet?.presence?.status === "active"
  };
}

export async function loadTownList(): Promise<TownPage[]> {
  const towns = await listTowns();
  const pages = await Promise.all(towns.map((t) => loadTownPage(t.slug)));
  return pages.filter((p): p is TownPage => p !== null);
}

type Saved = { ok: boolean; message: string };

function short(value: FormDataEntryValue | null, max: number): string {
  return String(value ?? "").trim().replace(/\s+/g, " ").slice(0, max);
}

export async function addTown(form: FormData): Promise<Saved & { slug?: string }> {
  const name = short(form.get("name"), 80);
  const state = short(form.get("state"), 2).toUpperCase();
  const county = short(form.get("county"), 80);
  const slug = townSlug(name, state);
  if (!slug || state.length !== 2) return { ok: false, message: "A town needs a name and a two-letter state." };
  await ensureTables();
  const sql = getDatabase();
  await sql`insert into app_towns (slug, name, state, county) values (${slug}, ${name}, ${state}, ${county}) on conflict (slug) do nothing`;
  return { ok: true, message: `${name} added.`, slug };
}

export async function addHolding(form: FormData): Promise<Saved> {
  const slug = short(form.get("town"), 100);
  const lane = short(form.get("lane"), 20);
  const item = short(form.get("item"), 160);
  const holder = short(form.get("holder"), 160);
  const state = short(form.get("state"), 20) as HoldingState;
  const note = short(form.get("note"), 300);
  if (!isLaneId(lane) || !item || !holder) return { ok: false, message: "Say what was chosen and who chose it." };
  if (!(await listTowns()).some((t) => t.slug === slug)) return { ok: false, message: "That town is not on the list." };
  const sql = getDatabase();
  await sql`
    insert into app_town_holdings (town_slug, lane, item, holder, state, note, source)
    values (${slug}, ${lane}, ${item}, ${holder}, ${HOLDING_STATES.includes(state) ? state : "offering"}, ${note}, 'Typed in on the town page')
  `;
  return { ok: true, message: "Saved." };
}

export async function renameHolder(form: FormData): Promise<Saved> {
  const id = short(form.get("id"), 80);
  const holder = short(form.get("holder"), 160);
  if (!id || !holder) return { ok: false, message: "Type the name first." };
  await ensureTables();
  const sql = getDatabase();
  await sql`update app_town_holdings set holder = ${holder} where id = ${id} and released_at is null`;
  return { ok: true, message: "Saved." };
}

export async function releaseHolding(form: FormData): Promise<Saved> {
  const id = short(form.get("id"), 80);
  if (!id) return { ok: false, message: "Nothing to release." };
  await ensureTables();
  const sql = getDatabase();
  await sql`update app_town_holdings set released_at = now() where id = ${id} and released_at is null`;
  return { ok: true, message: "Released." };
}

export async function setLaneStatus(form: FormData): Promise<Saved> {
  const slug = short(form.get("town"), 100);
  const lane = short(form.get("lane"), 20);
  const status = short(form.get("status"), 10) === "capped" ? "capped" : "open";
  const note = short(form.get("note"), 300);
  if (!isLaneId(lane)) return { ok: false, message: "Unknown lane." };
  if (!(await listTowns()).some((t) => t.slug === slug)) return { ok: false, message: "That town is not on the list." };
  const sql = getDatabase();
  await sql`
    insert into app_town_lanes (town_slug, lane, status, note, set_on) values (${slug}, ${lane}, ${status}, ${note}, current_date)
    on conflict (town_slug, lane) do update set status = excluded.status, note = excluded.note, set_on = excluded.set_on
  `;
  return { ok: true, message: status === "capped" ? "Capped." : "Open again." };
}
