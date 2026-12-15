// Town pages (owner, 2026-12-15). Pure shaping, no database: what each app already holds about one town,
// arranged by WHO DECIDES. Lincoln: "someone deciding on a website or improved marketing and event
// scheduling for a government is going to be different than the person who runs the tourism center ...
// make it easy for me to navigate ... so that the person I'm talking to only receives the information
// they are concerned with."
//
// A lane is one decision-maker. Each lane carries only its own people, its own links to hand over, and
// what is already taken in the town, so two places in one town are never sold the same thing.

export const LANE_IDS = ["city", "tourism", "churches", "schools", "businesses"] as const;
export type LaneId = (typeof LANE_IDS)[number];

export const LANES: Record<LaneId, { label: string; decides: string; offer: string }> = {
  city: {
    label: "City or county office",
    decides: "The city or county manager or clerk. Not the tourism office: that is a different person.",
    offer: "Commons: a website that keeps itself up to date, events and texting."
  },
  tourism: {
    label: "Visitor center and tourism",
    decides: "Whoever runs the visitor center or tourism office. Not the city manager.",
    offer: "Designs made for this town, engraved on keepsakes they can sell or give."
  },
  churches: {
    label: "Churches",
    decides: "The pastor or the church office.",
    offer: "Visitor gifts, ChurchConnect, a website review, the buying group and Kid Safe."
  },
  schools: {
    label: "Schools",
    decides: "The principal or the school office.",
    offer: "Kid Safe tags for field trips and events."
  },
  businesses: {
    label: "Businesses",
    decides: "The owner or manager of each shop.",
    offer: "Engraved pieces for the shop, a report on how people find them, a website."
  }
};

export function isLaneId(value: string): value is LaneId {
  return (LANE_IDS as readonly string[]).includes(value);
}

export type Town = { slug: string; name: string; state: string; county: string };

export function townSlug(name: string, state: string): string {
  const base = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const st = state.trim().toLowerCase().replace(/[^a-z]/g, "");
  return base && st ? `${base}-${st}` : "";
}

export const HOLDING_STATES = ["sold", "offering", "tentative"] as const;
export type HoldingState = (typeof HOLDING_STATES)[number];
export const HOLDING_STATE_LABEL: Record<HoldingState, string> = {
  sold: "bought",
  offering: "offering it now",
  tentative: "tentative order"
};

// Something one place in the town already has. While it is not released, nobody else there is offered it.
export type Holding = {
  id: string;
  townSlug: string;
  lane: LaneId;
  item: string;
  holder: string;
  state: HoldingState;
  since: string; // ISO day
  note: string;
  source: string;
};

export type LaneStatus = { lane: LaneId; status: "open" | "capped"; note: string; setOn: string };

// What public.town_sheet returns (db/migrations/017_town_sheet.sql).
export type TownSheet = {
  gov: {
    gov_name: string;
    kind: string | null;
    contact_name: string | null;
    contact_title: string | null;
    role_category: string | null;
    contact_phone: string | null;
    contact_email: string | null;
    status: string | null;
    website: string | null;
    checkup_id: string | null;
  }[];
  gov_sites: { slug: string; name: string; demo: boolean }[];
  catalogs: { name: string; slug: string; kind: string; designs: number; pieces: number }[];
  places: { name: string; kind: string; slug: string; status: string }[];
  church_counts: { total: number; reviewed: number; no_website: number } | null;
  church_reviews: { id: string; name: string; pastor: string; phone: string }[];
  gift_claims: { piece: string; church: string; since: string; note: string }[];
  reports: { id: string; business: string }[];
  presence: { slug: string; status: string } | null;
};

export const EMPTY_SHEET: TownSheet = {
  gov: [],
  gov_sites: [],
  catalogs: [],
  places: [],
  church_counts: null,
  church_reviews: [],
  gift_claims: [],
  reports: [],
  presence: null
};

// The visitor-gift list Laser Engrave Market already publishes (public/data/church-gifts.json there).
// Its claims are what grey a piece out on the public page; this page shows the same list, never its own.
export type GiftCatalog = {
  towns: { name: string; state: string }[];
  pieces: { id: string; name: string }[];
  claims: { piece: string; town: string; church: string; since?: string }[];
};

export type Person = { name: string; role: string; org: string; phone: string; email: string };
export type HandLink = { label: string; href: string };
export type Piece = { name: string; takenBy: string; since: string };

export type LaneView = {
  id: LaneId;
  label: string;
  decides: string;
  offer: string;
  capped: LaneStatus | null;
  people: Person[];
  show: HandLink[]; // public pages, safe to hand to the person in this lane
  taken: Holding[];
  pieces: Piece[]; // things one place at a time can have; taken ones are greyed
  ready: string[];
  missing: string[];
  places: { name: string; detail: string; href: string }[]; // our own desk links, not for handing over
};

const LASER = "https://laser.engrave.market";
const COMMONS = "https://commons.unitedundergod.org";

function clean(value: string | null | undefined): string {
  return (value ?? "").trim();
}

// Extra pages written for one town that no table knows about. Add a line here when one is made.
const TOWN_EXTRAS: Record<string, { lane: LaneId; label: string; href: string }[]> = {
  "lyons-ga": [{ lane: "city", label: "A first look at downtown Lyons from the outside", href: "https://www.we-succeed.org/lyons" }]
};

export function buildLanes(
  town: Town,
  sheet: TownSheet,
  holdings: Holding[],
  statuses: LaneStatus[],
  gifts: GiftCatalog | null
): LaneView[] {
  const extras = TOWN_EXTRAS[town.slug] ?? [];
  const base = (id: LaneId): LaneView => ({
    id,
    ...LANES[id],
    capped: statuses.find((s) => s.lane === id && s.status === "capped") ?? null,
    people: [],
    show: extras.filter((e) => e.lane === id).map(({ label, href }) => ({ label, href })),
    taken: holdings.filter((h) => h.lane === id),
    pieces: [],
    ready: [],
    missing: [],
    places: []
  });

  // City or county office
  const city = base("city");
  const checkups = new Map<string, string>();
  for (const g of sheet.gov) {
    if (g.checkup_id && !checkups.has(g.checkup_id)) checkups.set(g.checkup_id, g.gov_name);
    if (clean(g.contact_name) || clean(g.contact_phone) || clean(g.contact_email)) {
      city.people.push({
        name: clean(g.contact_name) || clean(g.contact_title) || "Office",
        role: clean(g.contact_name) ? clean(g.contact_title) : "",
        org: g.gov_name,
        phone: clean(g.contact_phone),
        email: clean(g.contact_email)
      });
    }
  }
  for (const [id, name] of checkups) {
    city.show.push({ label: `Website checkup for ${name}`, href: `${COMMONS}/checkup/${id}` });
    city.ready.push(`Website checkup written for ${name}.`);
  }
  for (const site of sheet.gov_sites) {
    city.show.push({ label: site.demo ? `Sample site: ${site.name}` : site.name, href: `${COMMONS}/g/${site.slug}` });
    city.ready.push(site.demo ? `A sample Commons site is built for ${town.name}.` : `${site.name} is on Commons.`);
  }
  const cityOnFile = sheet.gov.some((g) => g.kind !== "county");
  if (!cityOnFile) city.missing.push(`Nobody at the City of ${town.name} is on file yet, and no checkup of the city's website.`);
  if (!sheet.gov.some((g) => g.kind === "county") && town.county) city.missing.push(`Nobody at ${town.county} is on file yet.`);

  // Visitor center and tourism
  const tourism = base("tourism");
  for (const c of sheet.catalogs) {
    tourism.show.push({ label: `${c.name}: the designs made for this town`, href: `${LASER}/${c.slug}` });
    tourism.ready.push(`${c.designs} ${c.designs === 1 ? "design" : "designs"} made for ${town.name}, on ${c.pieces} kinds of piece.`);
  }
  if (!sheet.catalogs.length) tourism.missing.push(`No designs are made for ${town.name} yet. Make them before the visit.`);
  if (!tourism.taken.length) tourism.missing.push("No name on file for who runs the visitor center.");

  // Churches
  const churches = base("churches");
  const inGiftTowns = gifts?.towns.some((t) => townSlug(t.name, t.state) === town.slug) ?? false;
  if (gifts && inGiftTowns) {
    churches.show.push({ label: `Visitor gifts for churches in ${town.name}`, href: `${LASER}/church-gifts/${town.slug}` });
    const claims = [
      ...gifts.claims.filter((c) => c.town === town.slug).map((c) => ({ piece: c.piece, church: c.church, since: c.since ?? "" })),
      ...sheet.gift_claims.map((c) => ({ piece: c.piece, church: c.church, since: c.since }))
    ];
    churches.pieces = gifts.pieces.map((p) => {
      const claim = claims.find((c) => c.piece === p.id);
      return { name: p.name, takenBy: claim?.church ?? "", since: claim?.since ?? "" };
    });
  } else {
    churches.missing.push(`${town.name} is not on the visitor-gift page yet.`);
  }
  const stateLower = town.state.toLowerCase();
  const citySlug = town.slug.slice(0, -(stateLower.length + 1));
  churches.show.push(
    { label: `Churches in ${town.name} on ChurchConnect`, href: `https://www.churchconnect.cloud/churches/${stateLower}/${citySlug}` },
    { label: "Group buying for churches", href: "https://www.unitedundergod.org/buying" },
    { label: "Kid Safe tags", href: "https://kidsafe.unitedundergod.org" }
  );
  const counts = sheet.church_counts;
  if (counts?.total) {
    churches.ready.push(`${counts.total} churches on file. ${counts.reviewed} have a website review ready. ${counts.no_website} have no website on file.`);
  } else {
    churches.missing.push(`No churches on file for ${town.name}.`);
  }
  churches.places = [
    ...sheet.places
      .filter((p) => p.kind === "church")
      .map((p) => ({ name: p.name, detail: p.status === "dropped" ? "gift already dropped off" : "on the drop list", href: `${LASER}/${p.slug}` })),
    ...sheet.church_reviews.map((c) => ({
      name: c.name,
      detail: ["website review ready", c.pastor, c.phone].filter(Boolean).join(" · "),
      href: `/crm/church/${c.id}`
    }))
  ];

  // Schools
  const schools = base("schools");
  schools.show.push({ label: "Kid Safe tags", href: "https://kidsafe.unitedundergod.org" });
  schools.missing.push(`No schools on file for ${town.name} yet.`);

  // Businesses
  const businesses = base("businesses");
  for (const r of sheet.reports) {
    businesses.show.push({ label: `Report for ${r.business} only: how people find them`, href: `https://groundwork.unitedundergod.org/deep-dive/${r.id}` });
  }
  if (sheet.reports.length) businesses.ready.push(`${sheet.reports.length} business ${sheet.reports.length === 1 ? "report" : "reports"} written.`);
  businesses.places = sheet.places
    .filter((p) => p.kind !== "church")
    .map((p) => ({ name: p.name, detail: `${p.kind}${p.status === "dropped" ? " · piece dropped off" : " · on the drop list"}`, href: `${LASER}/${p.slug}` }));
  if (!businesses.places.length && !sheet.reports.length) businesses.missing.push(`No businesses on file for ${town.name} yet.`);

  return [city, tourism, churches, schools, businesses];
}

// One line per lane for the list of towns.
export function laneSummary(lane: LaneView): string {
  if (lane.capped) return "capped";
  if (lane.taken.length || lane.pieces.some((p) => p.takenBy)) return "some taken";
  if (lane.ready.length) return "ready";
  return "nothing yet";
}
