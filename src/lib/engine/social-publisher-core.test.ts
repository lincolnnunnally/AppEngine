import { test } from "node:test";
import assert from "node:assert/strict";
import { brandChecklist, brandsByKind, unassigned } from "./social-publisher-core.ts";
import type { SocialBrand, SocialChannel } from "./social-publisher.ts";

const brand = (slug: string, kind: SocialBrand["kind"] = "commercial", status = "active"): SocialBrand => ({
  slug, name: slug.toUpperCase(), kind, legal_entity: null, managed_by_app: null, status, note: null
});
const channel = (id: string, b: string | null, stage: SocialChannel["stage"], platform: SocialChannel["platform"] = "facebook"): SocialChannel => ({
  id, platform, account_id: id, account_name: `${id} Page`, brand: b, is_connected: stage !== "blocked", has_token: stage !== "blocked",
  connected_at: null, connected_by: null, last_error: null, parent_account_id: null, stage
});

test("brands that cannot post come first, with what is missing", () => {
  const rows = brandChecklist(
    [brand("snip"), brand("churchconnect"), brand("uug", "nonprofit"), brand("old", "commercial", "retired")],
    [channel("cc", "churchconnect", "posting tested"), channel("ig", "churchconnect", "mapped", "instagram"), channel("u", "uug", "blocked")]
  );
  assert.deepEqual(rows.map((r) => [r.brand.slug, r.ready]), [["snip", false], ["uug", false], ["churchconnect", true]]);
  assert.equal(rows[0].summary, "no channel yet");
  assert.equal(rows[1].summary, "1 channel need connecting again");
  assert.equal(rows[2].summary, "Facebook: cc Page · Instagram: ig Page");
});

test("unassigned channels are the ones no app can reach yet", () => {
  assert.deepEqual(unassigned([channel("a", null, "authorized"), channel("b", "x", "mapped"), channel("c", null, "blocked")]).map((c) => c.id), ["a"]);
});

test("the key form never offers commercial and nonprofit brands together", () => {
  const g = brandsByKind([brand("snip"), brand("uug", "nonprofit"), brand("t", "tenant"), brand("old", "nonprofit", "retired")]);
  assert.deepEqual(g.commercial.map((b) => b.slug), ["snip"]);
  assert.deepEqual(g.nonprofit.map((b) => b.slug), ["uug"]);
});
