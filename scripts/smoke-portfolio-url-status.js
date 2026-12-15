#!/usr/bin/env node
// Smoke: the ecosystem portfolio registry carries complete, valid URL/domain
// facts for EVERY app — the contract behind the owner dashboard's URL board.
// Guards the truths that matter: every app bucketed into a real status with a
// concrete next step, every owner-confirmed domain present exactly once, and
// milstead.us vs milstead.church kept as TWO different apps (owner-corrected
// 2026-07-03 — conflating them is the drift this registry exists to end).

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const registryPath = path.join(scriptDir, "..", "source-of-truth", "ecosystem-portfolio-registry.json");

const VALID_URL_STATUSES = new Set([
  "live",
  "deployed_awaiting_domain",
  "domain_owned_not_serving",
  "awaiting_url"
]);

// Owner-provided domain facts, 2026-07-03 — each must be recorded exactly once.
const OWNER_DOMAINS = [
  "we-succeed.org",
  "churchconnect.cloud",
  "laser.engrave.market",
  "snip.show",
  "easypeazy.site",
  "spark-of-hope.com",
  "live-on-mission.com",
  "best-life.us",
  "unitedundergod.org",
  "toner.management",
  "kidsneeddad.com",
  "milstead.us",
  "milstead.church"
];

let failures = 0;
function check(condition, message) {
  if (condition) {
    console.log(`ok - ${message}`);
  } else {
    failures += 1;
    console.error(`FAIL - ${message}`);
  }
}

const registry = JSON.parse(fs.readFileSync(registryPath, "utf8"));
const apps = Array.isArray(registry.apps) ? registry.apps : [];

check(apps.length > 0, "registry has apps");
check(registry.summary?.totalApps === apps.length, `summary.totalApps (${registry.summary?.totalApps}) matches apps.length (${apps.length})`);

const seenSlugs = new Set();
const domainOwners = new Map(); // intendedDomain -> slug
const statusCounts = { live: 0, deployed_awaiting_domain: 0, domain_owned_not_serving: 0, awaiting_url: 0 };

for (const app of apps) {
  const label = app.slug || app.name || "(unnamed)";
  check(typeof app.slug === "string" && app.slug.length > 0, `${label}: has a slug`);
  check(!seenSlugs.has(app.slug), `${label}: slug is unique`);
  seenSlugs.add(app.slug);

  const domain = app.domain;
  check(Boolean(domain) && typeof domain === "object", `${label}: has a domain block`);
  if (!domain || typeof domain !== "object") continue;

  check(VALID_URL_STATUSES.has(domain.urlStatus), `${label}: urlStatus "${domain.urlStatus}" is one of the four allowed values`);
  check(typeof domain.intendedDomain === "string", `${label}: intendedDomain is a string ("" allowed when no domain chosen)`);
  check(
    typeof domain.nextStep === "string" && domain.nextStep.trim().length >= 10,
    `${label}: nextStep is a concrete sentence`
  );

  if (VALID_URL_STATUSES.has(domain.urlStatus)) statusCounts[domain.urlStatus] += 1;

  // A status that asserts a domain exists must actually name the domain.
  if (domain.urlStatus === "live" || domain.urlStatus === "domain_owned_not_serving") {
    check(domain.intendedDomain.trim().length > 0, `${label}: status "${domain.urlStatus}" names its domain`);
  }
  // awaiting_url means no OWNED domain — an intended-but-unconfirmed name is allowed (live-on-mission).
  if (domain.intendedDomain) {
    const priorOwner = domainOwners.get(domain.intendedDomain);
    check(
      !priorOwner,
      priorOwner
        ? `${label}: domain ${domain.intendedDomain} already claimed by "${priorOwner}"`
        : `${label}: domain ${domain.intendedDomain} claimed by one app only`
    );
    domainOwners.set(domain.intendedDomain, app.slug);
  }
  // Owned brand domains that serve the same app as its unitedundergod.org host
  // (UUG subdomain standard moved intendedDomain there). Same one-app rule.
  if (domain.alsoServedBy !== undefined) {
    check(Array.isArray(domain.alsoServedBy), `${label}: alsoServedBy is a list of domains`);
    for (const extra of Array.isArray(domain.alsoServedBy) ? domain.alsoServedBy : []) {
      const priorOwner = domainOwners.get(extra);
      check(
        !priorOwner,
        priorOwner
          ? `${label}: domain ${extra} already claimed by "${priorOwner}"`
          : `${label}: domain ${extra} claimed by one app only`
      );
      domainOwners.set(extra, app.slug);
    }
  }
}

for (const ownerDomain of OWNER_DOMAINS) {
  check(domainOwners.has(ownerDomain), `owner-confirmed domain ${ownerDomain} is recorded on exactly one app`);
}

// The two Milstead domains belong to DIFFERENT apps — never the same entry.
const milsteadUs = domainOwners.get("milstead.us");
const milsteadChurch = domainOwners.get("milstead.church");
check(
  Boolean(milsteadUs) && Boolean(milsteadChurch) && milsteadUs !== milsteadChurch,
  `milstead.us (${milsteadUs}) and milstead.church (${milsteadChurch}) are different apps`
);

// Opened doors that belong on the owner map. Admin user-management stays HOLD
// invent until a verified /admin door exists in that app's source.
const porchlight = apps.find((app) => app.slug === "porchlight");
check(Boolean(porchlight), "porchlight is registered");
if (porchlight) {
  check(porchlight.productionUrl === "https://porchlight.unitedundergod.org", "porchlight live URL");
  check(String(porchlight.domain?.note || "").includes("HOLD invent"), "porchlight notes HOLD invent for admin");
}
const operate = apps.find((app) => app.slug === "operate");
check(Boolean(operate), "operate is registered");
if (operate) {
  check(operate.productionUrl === "https://operate.unitedundergod.org", "operate live URL");
  check(String(operate.domain?.note || "").includes("HOLD invent"), "operate notes HOLD invent for admin");
}

const remembered = apps.find((app) => app.slug === "remembered");
check(Boolean(remembered), "remembered is registered");
if (remembered) {
  check(remembered.productionUrl === "https://remembered.unitedundergod.org", "remembered live URL");
  check(remembered.domain?.urlStatus === "live", "remembered urlStatus is live");
  // HOLD lifted 2026-11-05: Lincoln confirmed prices and set the production key (remembered PR #2).
  check(String(remembered.domain?.note || "").includes("Stripe hosted Checkout is live"), "remembered notes Stripe checkout state");
  check(String(remembered.domain?.note || "").includes("never on the front"), "remembered keeps the front/back design lock");
}
const wpEasyPeazy = apps.find((app) => app.slug === "wp-easy-peazy");
check(Boolean(wpEasyPeazy), "wp-easy-peazy is registered");
if (wpEasyPeazy) {
  check(wpEasyPeazy.productionUrl === "https://wp.easypeazy.site", "wp easy peazy live URL");
  check(wpEasyPeazy.domain?.urlStatus === "live", "wp easy peazy urlStatus is live");
  check(String(wpEasyPeazy.domain?.note || "").includes("waiting list"), "wp easy peazy notes the checkout waiting list");
  check(String(wpEasyPeazy.domain?.note || "").includes("HOLD invent"), "wp easy peazy notes HOLD invent for admin");
}
check(!apps.some((app) => app.slug === "partnerly"), "partnerly is not a second portfolio app");
const laser = apps.find((app) => app.slug === "laser-engrave-market");
check(
  String(laser?.domain?.note || "").includes("partnerly.unitedundergod.org"),
  "laser notes that Partnerly is a host on the same project"
);

const plenty = apps.find((app) => app.slug === "plenty");
check(Boolean(plenty), "plenty is registered");
if (plenty) {
  check(plenty.productionUrl === "https://plenty.unitedundergod.org", "plenty live URL");
  check(plenty.domain?.urlStatus === "live", "plenty urlStatus is live");
}
const backoffice = apps.find((app) => app.slug === "backoffice");
check(Boolean(backoffice), "backoffice is registered");
if (backoffice) {
  check(backoffice.productionUrl === "https://backoffice.works", "backoffice branded door is the customer face");
  check(backoffice.domain?.urlStatus === "live", "backoffice urlStatus is live");
}
const rally = apps.find((app) => app.slug === "rally");
check(Boolean(rally), "rally is registered");
if (rally) {
  check(rally.productionUrl === "https://rally.unitedundergod.org", "rally live URL");
  check(rally.deploymentState === "production_live", "rally deployment is production_live");
}

// Vidalia / Toombs Pastors Circle is a ChurchConnect Association door, not a new brand.
const pastorsCircle = apps.find((app) => app.slug === "vidalia-toombs-pastors-circle");
check(Boolean(pastorsCircle), "vidalia-toombs-pastors-circle is registered");
if (pastorsCircle) {
  check(
    pastorsCircle.productionUrl === "https://churchconnect.unitedundergod.org/association/pastors-circle",
    "pastors-circle live URL is the EXIST Pastors Circle deep link"
  );
  check(
    String(pastorsCircle.domain?.note || "").includes("Continuity home = ChurchConnect Association"),
    "pastors-circle notes Continuity home = ChurchConnect Association"
  );
  check(
    String(pastorsCircle.domain?.note || "").includes("apps.unitedundergod.org"),
    "pastors-circle notes apps.unitedundergod.org lists this door"
  );
  check(
    String(pastorsCircle.domain?.note || "").includes("/association/pastors-circle"),
    "pastors-circle notes the EXIST /association/pastors-circle deep link"
  );
  check(
    pastorsCircle.domain?.intendedDomain !== "churchconnect.unitedundergod.org" &&
      pastorsCircle.domain?.intendedDomain !== "churchconnect.cloud" &&
      pastorsCircle.domain?.intendedDomain !== "www.churchconnect.cloud",
    "pastors-circle does not steal ChurchConnect's host as its own domain"
  );
}

// Summary rollup stays honest when present.
if (registry.summary?.byUrlStatus) {
  for (const [status, count] of Object.entries(statusCounts)) {
    const recorded = registry.summary.byUrlStatus[status] || 0;
    check(recorded === count, `summary.byUrlStatus.${status} (${recorded}) matches actual count (${count})`);
  }
}

if (failures > 0) {
  console.error(`\nsmoke:portfolio-url-status FAILED — ${failures} check(s) failed`);
  process.exit(1);
}
console.log("\nsmoke:portfolio-url-status passed");
