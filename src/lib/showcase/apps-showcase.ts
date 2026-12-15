// Data for the public apps.unitedundergod.org showcase — "a unified page that
// displays all our apps and helps people understand the things we offer"
// (owner directive 2026-07-09).
//
// ONE RULE — the roster is NOT hand-written here. It is derived from the two
// existing registries:
//   1. source-of-truth/ecosystem-portfolio-registry.json (owner-verified
//      domains + urlStatus) — read via the existing
//      getPortfolioUrlStatusBoard() in portfolio-url-status.ts.
//   2. The code registry's imported ecosystem records
//      (src/lib/engine/imported-ecosystem-apps.ts, consumed by
//      app-portfolio-registry.ts) — merged in by slug for extra roster entries
//      and freshness notes.
//
// What IS authored here is presentation-only metadata keyed by slug:
//   - a one-line human description condensed faithfully from the owner's
//     ecosystem map (life-produces-life/_SOURCE_OF_TRUTH/01_ECOSYSTEM_MAP.md —
//     each app's Problem/Solution block) or, for apps not in the map, from the
//     registry's own status text. No invented philosophy.
//   - the preferred public URL for live apps: the unitedundergod.org
//     subdomains (owner directive 2026-07-09; each verified serving HTTP 200
//     on 2026-07-09), falling back to the registry's serving URL.
//   - group labels matching the ecosystem map's Group 1–4 structure.
//   - hide reasons for registry entries that the registry itself says are not
//     standalone public products (tenant configs, monorepo modules, content
//     brands, doctrine-gated future apps).
//
// A registry app with no metadata here still shows up (as "coming soon", name
// only) — new roster entries can never be silently dropped by this page.

import { IMPORTED_ECOSYSTEM_APPS } from "@/lib/engine/imported-ecosystem-apps";
import { getPortfolioUrlStatusBoard } from "@/lib/engine/portfolio-url-status";
import { LOM_TESTIMONIES_URL, SPARK_HOPE_STORIES_URL } from "@/lib/spark-of-hope-intake-lite/live-doors";

export type ShowcaseGroup =
  | "Hope & transformation"
  | "Church & community"
  | "Everyday services"
  | "The builder"
  | "The movement";

export type ShowcaseDoorLink = {
  label: string;
  href: string;
};

export type ShowcaseApp = {
  slug: string;
  name: string; // public-facing name (registry name unless a cleaner form exists)
  tagline: string; // one line, condensed from the ecosystem map / registry
  group: ShowcaseGroup;
  liveUrl: string; // "" when not live
  liveHost: string; // display form of liveUrl ("" when not live)
  reservedHost: string; // name-stub host shown on Coming soon; never makes the card Live
  doorLinks: ShowcaseDoorLink[]; // EXIST path Continuity on this app — not a new product
};

export type AppsShowcase = {
  live: ShowcaseApp[];
  comingSoon: ShowcaseApp[];
};

type DisplayMeta = {
  publicName?: string; // outward-facing name when the registry name is internal-flavored
  tagline: string;
  group: ShowcaseGroup;
  liveUrl?: string; // preferred public URL (UUG subdomain directive); overrides registry servingUrl
  comingSoon?: boolean; // honesty demotion — placeholder holds the name; do not list under Live
  reservedUrl?: string; // reserved host for a name stub; shown on Coming soon only
  hide?: string; // registry-grounded reason this entry is not a public product card
  doorLinks?: ShowcaseDoorLink[]; // quiet EXIST doors on this app (Hope Stories, /testimonies)
};

// Slug aliases between the JSON registry and the code registry.
const CODE_REGISTRY_SLUG_ALIASES: Record<string, string> = {
  ideas: "ideas-idea-capture"
};

// Presentation metadata per registry slug. Taglines condense the owner's
// ecosystem map (01_ECOSYSTEM_MAP.md) Problem/Solution lines; sources noted
// where they come from elsewhere.
const DISPLAY: Record<string, DisplayMeta> = {
  appengine: {
    publicName: "App Engine",
    tagline:
      "Describe a problem you want solved or a tool you want to build, and App Engine builds you a real, working app for it.",
    group: "The builder",
    // Lock 2026-09-07: App Engine is not we-succeed.org. Soft-launch door is
    // appengine.unitedundergod.org. we-succeed is reserved for a different future use.
    liveUrl: "https://appengine.unitedundergod.org"
  },
  "united-under-god": {
    publicName: "United Under God",
    tagline: "The movement home — who we are, and the vision that holds all of this together.",
    group: "The movement",
    liveUrl: "https://www.unitedundergod.org"
  },
  churchconnect: {
    tagline:
      "A church operating platform — communication, events, groups, volunteers, giving, discipleship, and growth in one system.",
    group: "Church & community",
    liveUrl: "https://churchconnect.unitedundergod.org"
  },
  "spark-of-hope": {
    tagline: "Real, living testimony — stories of what God is doing, with daily encouragement for anyone ready to give up.",
    group: "Hope & transformation",
    liveUrl: "https://spark.unitedundergod.org",
    doorLinks: [{ label: "Hope Stories", href: SPARK_HOPE_STORIES_URL }]
  },
  "live-on-mission": {
    tagline: "Small, practical acts of service — local opportunities to put hope into practice.",
    group: "Hope & transformation",
    liveUrl: "https://liveonmission.unitedundergod.org",
    doorLinks: [{ label: "Testimonies", href: LOM_TESTIMONIES_URL }]
  },
  "kids-need-dads": {
    tagline: "Support, mentorship, encouragement, and restoration for fathers — because children need their dads.",
    group: "Hope & transformation",
    liveUrl: "https://dads.unitedundergod.org"
  },
  "easy-peasy-website": {
    publicName: "EasyPeazy",
    tagline: "Domains, hosting, websites, and launch support in one simple package — without the tech overwhelm.",
    group: "Everyday services",
    liveUrl: "https://easypeazy.site"
  },
  "wp-easy-peazy": {
    publicName: "WP Easy Peazy",
    tagline: "A WordPress website with Divi, hosting, and backups — a separate offering from EasyPeazy.",
    group: "Everyday services",
    liveUrl: "https://wp.easypeazy.site"
  },
  "toner-management": {
    publicName: "Toner Management",
    tagline:
      "We watch your printers and get toner to the right desk before anyone runs out — managed monitoring and fulfillment.",
    group: "Everyday services",
    liveUrl: "https://toner.management"
  },
  "toner-connect": {
    publicName: "Toner Connect",
    tagline:
      "Keep your suppliers (or use ours / a buying group). Free monitoring, auto-order ~4–5 days early, $3 per facilitated order.",
    group: "Everyday services",
    liveUrl: "https://tonerconnect.unitedundergod.org"
  },
  pulse: {
    publicName: "Pulse",
    tagline: "Two-way alignment signals between people and leaders — so issues surface before they become crises.",
    group: "Church & community",
    liveUrl: "https://pulse.unitedundergod.org"
  },
  immerse: {
    publicName: "Immerse",
    tagline: "Find and plan nature immersion camping trips — public land, simple trip planning, and real outdoor time.",
    group: "Hope & transformation",
    liveUrl: "https://immerse.unitedundergod.org"
  },
  commons: {
    publicName: "Commons",
    tagline: "The city and county website that keeps itself up to date — plus a free review of any government site.",
    group: "Everyday services",
    liveUrl: "https://commons.unitedundergod.org"
  },
  neighborly: {
    publicName: "Neighborly",
    tagline: "Community connections for Milstead and beyond — neighbors helping neighbors, locally.",
    group: "Church & community",
    liveUrl: "https://neighborly.unitedundergod.org"
  },
  presence: {
    publicName: "Presence",
    tagline: "Real people, real places — simple ways to host and enjoy the presence of others.",
    group: "Hope & transformation",
    liveUrl: "https://presence.unitedundergod.org"
  },
  "speak-to-me": {
    publicName: "Speak to Me",
    tagline: "Simple personal Bible reading — hearing Scripture as a living word, one day at a time.",
    group: "Hope & transformation",
    liveUrl: "https://speak-to-me.unitedundergod.org"
  },
  "barefoot-coalition": {
    publicName: "Barefoot Coalition",
    tagline: "A community for natural living and grounding — rooted in nature, united in purpose.",
    group: "Hope & transformation",
    liveUrl: "https://barefoot.unitedundergod.org"
  },
  "laser-engrave-market": {
    publicName: "Laser Engrave Market",
    tagline: "Custom laser engraving with design assistance — personalized products, gifts, and business branding.",
    group: "Everyday services",
    // Customer door lock: laser.engrave.market. laser.unitedundergod.org may remain a redirect.
    // Partnerly is a host on this same project, not a second app (mint #446).
    liveUrl: "https://laser.engrave.market",
    doorLinks: [{ label: "Partnerly", href: "https://partnerly.unitedundergod.org" }]
  },
  remembered: {
    publicName: "Remembered",
    tagline:
      "B2B engraved keepsake packs — a prospect mark and an inspirational message on the front; seller contact is optional on the back. The laser shop fulfills them as its own brand.",
    group: "Everyday services",
    liveUrl: "https://remembered.unitedundergod.org"
  },
  "kindred-connections": {
    tagline:
      "Friendships and growth groups around purpose — become someone, then walk with people who help you grow.",
    group: "Hope & transformation",
    liveUrl: "https://kindred.unitedundergod.org"
  },
  "aligned-souls": {
    // Tagline condenses the owner's mission line in soul-dating-app-spec.md.
    tagline:
      "Dating partners who help you become who God designed you to be — grow, take risks, and really live together.",
    group: "Hope & transformation",
    liveUrl: "https://alignedsouls.unitedundergod.org"
  },
  sandlot: {
    publicName: "Sandlot",
    tagline:
      "Kids meetups, fidget and toy exchange, and supervised playdates — free, parent-run, in person.",
    group: "Hope & transformation",
    liveUrl: "https://sandlot.unitedundergod.org"
  },
  opportunity: {
    tagline: "Name the problem, find the opportunity hidden inside it, and take a practical next step.",
    group: "Hope & transformation",
    liveUrl: "https://opportunity.unitedundergod.org"
  },
  "best-life": {
    tagline: "Growth pathways across every aspect of life — relational, financial, spiritual, mental, emotional, and physical.",
    group: "Hope & transformation",
    liveUrl: "https://bestlife.unitedundergod.org"
  },
  "childfirst-solutions": {
    tagline: "Co-parenting support, mediation, and child-focused decision tools for families in conflict or transition.",
    group: "Hope & transformation",
    liveUrl: "https://childfirst.unitedundergod.org"
  },
  "community-connections": {
    // Live surface is Neighborly; keep this slug hidden so we do not double-card.
    tagline: "",
    group: "Church & community",
    hide: "Live as Neighborly (neighborly.unitedundergod.org) — see the Neighborly card."
  },
  milstead: {
    tagline:
      "milstead.us prototype — Community Connections at neighborhood scale: friends around local renewal and better connection.",
    group: "Church & community"
  },
  "snip-show": {
    publicName: "Snip.Show",
    tagline: "Turn long recordings into clips worth sharing — cut, publish, and keep what you earn.",
    group: "Everyday services",
    liveUrl: "https://snip.show"
  },
  iconium: {
    // Not in the ecosystem map; line condensed from the registry status text.
    tagline: "Brand kits generated for new ventures — identity and assets to launch with.",
    group: "Everyday services"
  },
  ideas: {
    publicName: "Ideas",
    // Not in the ecosystem map; line condensed from the registry status text.
    tagline: "Capture ideas the moment they arrive and forge them into content.",
    group: "Everyday services",
    liveUrl: "https://ideas.unitedundergod.org"
  },
  dreamstand: {
    publicName: "Dreamstand",
    tagline:
      "Kids turn their own ideas into real little businesses — learning money, courage, and that a flop is never a failure, just a lesson.",
    group: "Hope & transformation",
    liveUrl: "https://dreamstand.unitedundergod.org"
  },
  porchlight: {
    publicName: "Porchlight",
    tagline: "Find off-market houses in Vidalia and Toombs — buy, repair with your hands, live, rent, or sell.",
    group: "Everyday services",
    liveUrl: "https://porchlight.unitedundergod.org"
  },
  operate: {
    publicName: "Operate",
    tagline:
      "See the week. Run the desk. Keep more of what you earn — people, money, and stock on one shop desk.",
    group: "Everyday services",
    liveUrl: "https://operate.unitedundergod.org"
  },
  plenty: {
    publicName: "Plenty",
    // Condensed from the owner's published www.unitedundergod.org/apps card.
    tagline: "The Vidalia food pantry — get food, volunteer, or donate. Grocers can give here or through this site.",
    group: "Church & community",
    liveUrl: "https://plenty.unitedundergod.org"
  },
  backoffice: {
    publicName: "Backoffice.works",
    // Condensed from the owner-verified registry note (unique door, not a second Operate).
    tagline: "A branded shop door to Operate, toner, websites, group buying, and laser — not a second Operate.",
    group: "Everyday services",
    liveUrl: "https://backoffice.works"
  },
  rally: {
    publicName: "Rally",
    tagline: "Vidalia tennis and pickleball — find a hitting partner, book a lesson, start a league.",
    group: "Hope & transformation",
    liveUrl: "https://rally.unitedundergod.org"
  },
  // Added 2026-12-04: these were live on the page with no description. Lines
  // condense each app's own live site description and its registry note.
  "ai-website-design": {
    publicName: "AI Website Design",
    tagline:
      "Describe your business and AI designs a complete website — pages, layout, and copy. Free to design; pay when you go live.",
    group: "Everyday services",
    liveUrl: "https://ai-website.design"
  },
  groundwork: {
    publicName: "Groundwork",
    tagline:
      "A free website scan for small businesses — see what a new customer sees before you spend on marketing.",
    group: "Everyday services",
    liveUrl: "https://groundwork.unitedundergod.org"
  },
  furfriend: {
    publicName: "FurFriend",
    tagline:
      "QR pet ID tags that help them get home — a finder scans to call or text you, and you get an alert when it's scanned.",
    group: "Everyday services",
    liveUrl: "https://furfriend.pet"
  },
  kidsafe: {
    publicName: "Kid Safe",
    tagline: "Fun QR tags for kids — if your child gets lost, a staff member scans the tag and calls you in one tap.",
    group: "Everyday services",
    liveUrl: "https://kidsafe.unitedundergod.org"
  },
  "sanctuary-avl": {
    publicName: "Sanctuary AVL",
    // Condensed from the owner's published www.unitedundergod.org/apps card.
    tagline:
      "Church sound, livestream, lighting, and LED walls — planned and installed for your sanctuary, with your volunteers trained.",
    group: "Church & community",
    liveUrl: "https://sanctuaryavl.unitedundergod.org"
  },
  // Added 2026-12-15. We Succeed was live with a blank card; the other three
  // were live but missing from the registry. Lines condense each live site.
  "we-succeed": {
    publicName: "We Succeed",
    tagline:
      "One local partner for businesses, churches, charities, and local governments around Vidalia — get found, reach more people, and run smoother.",
    group: "Everyday services",
    liveUrl: "https://www.we-succeed.org"
  },
  "local-beef-club": {
    publicName: "Local Beef Club",
    tagline:
      "Know your farmer, know your food — scheduled beef drops from South Georgia ranches, processed and picked up in Vidalia.",
    group: "Everyday services",
    liveUrl: "https://beef.unitedundergod.org"
  },
  "solution-desk": {
    publicName: "Solution Desk",
    tagline:
      "Tell us what's eating your time and get a working custom tool for it — usually free, no account required.",
    group: "The builder",
    liveUrl: "https://desk.unitedundergod.org"
  },
  singtrue: {
    publicName: "SingTrue",
    tagline: "A real-time singing coach that shows your pitch as you sing — practice runs on your device, and no audio is uploaded.",
    group: "Hope & transformation",
    liveUrl: "https://singtrue.unitedundergod.org"
  },
  "jeep-meetup": {
    publicName: "South Georgia Jeep Meetup",
    // Condensed from the app's own live site description (2026-12-10).
    tagline:
      "A free club for Jeep owners across South Georgia — add your Jeep, see who's nearby, and get invited to meetups, trail rides, and Jeep Days.",
    group: "Church & community",
    liveUrl: "https://jeepmeetup.unitedundergod.org"
  },
  selah: {
    publicName: "Selah",
    tagline: "A cinematic mind-movie studio for the futures you are hoping for.",
    group: "Hope & transformation",
    comingSoon: true,
    reservedUrl: "https://selah.unitedundergod.org"
  },
  // Registry entries that the registry itself marks as not standalone public
  // products — hidden from the outward-facing page, with the registry reason.
  "milstead-church": {
    tagline: "",
    group: "Church & community",
    hide: "ChurchConnect tenant config, not a standalone app (registry blocker)."
  },
  // ChurchConnect Association door, not a new app brand. HOLD lifted:
  // Operate + Porchlight are LIVE, so apps.unitedundergod.org lists this
  // Continuity door (one LIVE card / listing-href only).
  "vidalia-toombs-pastors-circle": {
    publicName: "Pastors Circle",
    tagline:
      "A cross-denomination pastors meetup in Vidalia and Toombs — same ChurchConnect Association door, not a new app.",
    group: "Church & community",
    liveUrl: "https://churchconnect.unitedundergod.org/association/pastors-circle"
  },
  "churchconnect-bridge": {
    tagline: "",
    group: "Church & community",
    hide: "Monorepo integration module with no public surface (registry blocker)."
  },
  "million-mistakes": {
    tagline: "",
    group: "Hope & transformation",
    hide: "Content/principle brand, not a standalone app (registry blocker: no standalone build planned)."
  },
  "printer-protector-monitoring": {
    tagline: "",
    group: "Everyday services",
    hide: "Folds into the Toner Management product family (owner ruling 2026-07-04)."
  },
  "kindred-dating": {
    tagline: "",
    group: "Hope & transformation",
    hide: "Superseded — shipped as its own owner-approved app, Aligned Souls (see the aligned-souls card; live 2026-07-10)."
  },
  honestly: {
    tagline: "",
    group: "Hope & transformation",
    hide: "Module-vs-standalone boundary undecided; registry says DO_NOT_DEPLOY."
  },
  // Code-registry-only slugs whose registry records say they fold into other
  // apps rather than ship standalone.
  association: {
    tagline: "",
    group: "Church & community",
    hide: "Registry decision: fold association-tier features into ChurchConnect (not a separate app)."
  },
  jeepfix: {
    tagline: "",
    group: "Everyday services",
    hide: "Registry decision: becomes a config of the shared troubleshooting engine."
  },
  racketpro: {
    tagline: "",
    group: "Everyday services",
    hide: "Registry decision: becomes a sports config of the shared connection/growth engine."
  }
};

// Groups in display order — people-facing expressions first, infrastructure last,
// mirroring the ecosystem map's Group 1 -> 4 ordering.
export const GROUP_ORDER: ShowcaseGroup[] = [
  "Hope & transformation",
  "Church & community",
  "Everyday services",
  "The builder",
  "The movement"
];

function groupRank(group: ShowcaseGroup): number {
  const index = GROUP_ORDER.indexOf(group);
  return index === -1 ? GROUP_ORDER.length : index;
}

function hostLabel(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function getAppsShowcase(): AppsShowcase {
  const board = getPortfolioUrlStatusBoard();

  const live: ShowcaseApp[] = [];
  const comingSoon: ShowcaseApp[] = [];

  const place = (slug: string, registryName: string, servingUrl: string, urlStatusLive: boolean) => {
    const meta = DISPLAY[slug];
    if (meta?.hide) return;

    // Live = a preferred public URL is directed (owner directive, verified), or
    // the owner registry marks the URL live with a serving address.
    // comingSoon is an honesty override for name stubs that hold a host but
    // are not a live product (Selah — placeholder holds the name).
    const liveUrl = meta?.comingSoon ? "" : (meta?.liveUrl ?? (urlStatusLive && servingUrl ? servingUrl : ""));
    const reservedUrl = meta?.reservedUrl ?? "";

    const app: ShowcaseApp = {
      slug,
      name: meta?.publicName ?? registryName,
      // Never fall back to registry status text — that is operator language,
      // not something to show the public. Unknown apps show name-only.
      tagline: meta?.tagline ?? "",
      group: meta?.group ?? "Everyday services",
      liveUrl,
      liveHost: liveUrl ? hostLabel(liveUrl) : "",
      reservedHost: reservedUrl ? hostLabel(reservedUrl) : "",
      doorLinks: liveUrl ? (meta?.doorLinks ?? []) : []
    };

    (liveUrl ? live : comingSoon).push(app);
  };

  // Primary roster: the owner-verified JSON registry (domain facts win).
  const jsonSlugs = new Set<string>();
  for (const entry of board.entries) {
    jsonSlugs.add(entry.slug);
    place(entry.slug, entry.appName, entry.servingUrl, entry.status === "live");
  }

  // Union with the code registry's imported records: any slug the JSON registry
  // does not track (directly or via alias) still joins the roster.
  const aliasedJsonSlugs = new Set(
    [...jsonSlugs].map((slug) => CODE_REGISTRY_SLUG_ALIASES[slug] ?? slug)
  );
  for (const record of IMPORTED_ECOSYSTEM_APPS) {
    if (jsonSlugs.has(record.slug) || aliasedJsonSlugs.has(record.slug)) continue;
    const servingUrl = record.productionUrl.startsWith("https://") ? record.productionUrl : "";
    place(record.slug, record.name, servingUrl, record.deploymentState === "production_live" && Boolean(servingUrl));
  }

  const bySection = (a: ShowcaseApp, b: ShowcaseApp) =>
    groupRank(a.group) - groupRank(b.group) || a.name.localeCompare(b.name);
  live.sort(bySection);
  comingSoon.sort(bySection);

  return { live, comingSoon };
}
