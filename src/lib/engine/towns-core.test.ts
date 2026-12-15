import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildLanes, EMPTY_SHEET, laneSummary, townSlug, type GiftCatalog, type Holding, type TownSheet } from "./towns-core.ts";

const vidalia = { slug: "vidalia-ga", name: "Vidalia", state: "GA", county: "Toombs County" };

const sheet: TownSheet = {
  ...EMPTY_SHEET,
  gov: [
    { gov_name: "City of Vidalia", kind: "city", contact_name: "Pat Sample", contact_title: "City Manager", role_category: "manager", contact_phone: "555-0100", contact_email: null, status: "reviewed", website: "example.gov", checkup_id: "chk-1" },
    { gov_name: "City of Vidalia", kind: "city", contact_name: "Lee Sample", contact_title: "City Clerk", role_category: "clerk", contact_phone: null, contact_email: null, status: "reviewed", website: "example.gov", checkup_id: "chk-1" }
  ],
  catalogs: [{ name: "I ❤ Vidalia", slug: "vidalia", kind: "community", designs: 2, pieces: 7 }],
  places: [
    { name: "A Church", kind: "church", slug: "a-church", status: "dropped" },
    { name: "A Cafe", kind: "coffee", slug: "a-cafe", status: "to_go" }
  ],
  church_counts: { total: 100, reviewed: 24, no_website: 71 },
  reports: [{ id: "dd-1", business: "A Bakery" }]
};

const gifts: GiftCatalog = {
  towns: [{ name: "Vidalia", state: "GA" }],
  pieces: [
    { id: "acacia-coasters", name: "Wood coasters, square acacia" },
    { id: "slate-coaster", name: "Slate coaster" }
  ],
  claims: [
    { piece: "acacia-coasters", town: "vidalia-ga", church: "First Baptist Church Vidalia", since: "2026-12-11" },
    { piece: "slate-coaster", town: "lyons-ga", church: "Another Church" }
  ]
};

const holding: Holding = { id: "h1", townSlug: "vidalia-ga", lane: "tourism", item: "Laser engraved products", holder: "Vidalia tourist center", state: "sold", since: "2026-12-15", note: "", source: "" };

describe("town pages", () => {
  it("makes the same slug the visitor-gift page uses", () => {
    assert.equal(townSlug("Vidalia", "GA"), "vidalia-ga");
    assert.equal(townSlug("Mount Vernon", "ga"), "mount-vernon-ga");
    assert.equal(townSlug("", "GA"), "");
  });

  it("keeps each decision-maker's links apart", () => {
    const lanes = buildLanes(vidalia, sheet, [holding], [], gifts);
    const byId = Object.fromEntries(lanes.map((l) => [l.id, l]));
    assert.deepEqual(lanes.map((l) => l.id), ["city", "tourism", "churches", "schools", "businesses"]);
    // The city office gets the checkup and nothing about engraving.
    assert.deepEqual(byId.city.show.map((s) => s.href), ["https://commons.unitedundergod.org/checkup/chk-1"]);
    assert.equal(byId.city.people.length, 2);
    // The tourism office gets the town's designs and nothing about the website.
    assert.deepEqual(byId.tourism.show.map((s) => s.href), ["https://laser.engrave.market/vidalia"]);
    assert.equal(byId.tourism.taken.length, 1);
    assert.equal(byId.city.taken.length, 0);
    // A business gets only its own report.
    assert.equal(byId.businesses.show.length, 1);
    assert.ok(byId.businesses.show[0].label.includes("A Bakery"));
    assert.deepEqual(byId.businesses.places.map((p) => p.name), ["A Cafe"]);
  });

  it("greys a visitor gift only in the town where a church took it", () => {
    const churches = buildLanes(vidalia, sheet, [], [], gifts).find((l) => l.id === "churches")!;
    assert.deepEqual(churches.pieces, [
      { name: "Wood coasters, square acacia", takenBy: "First Baptist Church Vidalia", since: "2026-12-11" },
      { name: "Slate coaster", takenBy: "", since: "" }
    ]);
    assert.equal(churches.show[0].href, "https://laser.engrave.market/church-gifts/vidalia-ga");
    assert.equal(churches.show[1].href, "https://www.churchconnect.cloud/churches/ga/vidalia");
  });

  it("shows a cap on the lane it was set for and no other", () => {
    const lanes = buildLanes(vidalia, sheet, [], [{ lane: "tourism", status: "capped", note: "for now", setOn: "2026-12-15" }], gifts);
    assert.equal(laneSummary(lanes.find((l) => l.id === "tourism")!), "capped");
    assert.equal(lanes.find((l) => l.id === "city")!.capped, null);
    assert.equal(laneSummary(lanes.find((l) => l.id === "churches")!), "some taken");
  });

  it("says what is missing for a town with nothing prepared", () => {
    const lanes = buildLanes({ slug: "metter-ga", name: "Metter", state: "GA", county: "Candler County" }, EMPTY_SHEET, [], [], gifts);
    const byId = Object.fromEntries(lanes.map((l) => [l.id, l]));
    assert.ok(byId.city.missing[0].includes("City of Metter"));
    assert.ok(byId.tourism.missing[0].includes("No designs"));
    assert.ok(byId.churches.missing.some((m) => m.includes("not on the visitor-gift page")));
    assert.equal(laneSummary(byId.schools), "nothing yet");
  });
});
