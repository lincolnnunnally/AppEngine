// Marketing at a glance (owner, 2026-11-24: "is the marketing component accessible and usable from my
// dashboards?"). Pure helpers for /marketing: which sites publish from the shared library
// (public.lpl_articles, written by the Ideas app), what went out, what is queued, what was shared to the
// company Facebook Pages (ChurchConnect cc_social_media_posts, church_id platform:churchconnect), and what
// the writing cost (marketing_ai_usage). No database here; lib/engine/marketing.ts reads the rows.

export type MarketingSite = {
  app: string; // lpl_articles.app
  label: string;
  group: "business" | "ministry";
  guides: string; // where its pieces show up
  live: boolean; // the site renders these rows today
};

// Mirrors ideas-app src/lib/lanes.ts (LANES: app, url, live). Keep in step when a lane changes.
export const MARKETING_SITES: MarketingSite[] = [
  { app: "furfriend", label: "FurFriend", group: "business", guides: "https://furfriend.pet/guides", live: true },
  { app: "kidsafe", label: "Kid Safe", group: "business", guides: "https://kidsafe.unitedundergod.org/guides", live: true },
  { app: "laser", label: "Laser Engrave Market", group: "business", guides: "https://laser.engrave.market/guides", live: true },
  { app: "easypeazy", label: "EasyPeazy", group: "business", guides: "https://easypeazy.site/guides", live: true },
  { app: "sanctuary-avl", label: "Sanctuary AVL", group: "business", guides: "https://sanctuaryavl.unitedundergod.org/guides", live: true },
  { app: "commons", label: "Commons", group: "business", guides: "https://commons.unitedundergod.org/guides", live: true },
  { app: "ai-website-design", label: "AI Website Design", group: "business", guides: "https://ai-website.design/guides", live: true },
  { app: "churchconnect", label: "ChurchConnect", group: "ministry", guides: "https://www.churchconnect.cloud/guides", live: true },
  { app: "uug", label: "United Under God", group: "ministry", guides: "https://www.unitedundergod.org/articles", live: true },
  { app: "kids-need-dads", label: "Kids Need Dads", group: "ministry", guides: "https://kidsneeddad.com/articles", live: true },
  { app: "rally", label: "Rally", group: "ministry", guides: "https://rally.unitedundergod.org/articles", live: true },
  { app: "spark-of-hope", label: "Spark of Hope", group: "ministry", guides: "https://spark-of-hope.com/articles", live: false },
  { app: "best-life", label: "Best Life", group: "ministry", guides: "https://bestlife.unitedundergod.org/articles", live: false }
];

export type PieceRow = {
  app: string;
  slug: string;
  title: string;
  status: string;
  source?: string | null;
  publish_at?: string | null;
  published_at?: string | null;
  created_at?: string | null;
};

export type SiteSummary = MarketingSite & {
  published7d: number;
  queued: number;
  demandThisMonth: number;
  next: { title: string; at: string } | null;
  last: { title: string; at: string; url: string } | null;
};

const DAY = 86_400_000;

function time(value: string | null | undefined): number {
  const t = value ? Date.parse(value) : NaN;
  return Number.isFinite(t) ? t : NaN;
}

export function monthStartUtc(now: Date): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}

export function summarizeSites(rows: PieceRow[], now: Date, sites: MarketingSite[] = MARKETING_SITES): SiteSummary[] {
  const nowMs = now.getTime();
  const monthMs = time(monthStartUtc(now));
  return sites.map((site) => {
    const mine = rows.filter((r) => r.app === site.app);
    const published = mine
      .filter((r) => r.status === "published" && time(r.published_at ?? r.publish_at) <= nowMs)
      .sort((a, b) => time(b.published_at ?? b.publish_at) - time(a.published_at ?? a.publish_at));
    const queued = mine
      .filter((r) => r.status === "scheduled")
      .sort((a, b) => time(a.publish_at) - time(b.publish_at));
    const lastRow = published[0];
    return {
      ...site,
      published7d: published.filter((r) => nowMs - time(r.published_at ?? r.publish_at) <= 7 * DAY).length,
      queued: queued.length,
      demandThisMonth: mine.filter((r) => r.source === "demand" && time(r.created_at) >= monthMs).length,
      next: queued[0] ? { title: queued[0].title, at: String(queued[0].publish_at || "") } : null,
      last: lastRow
        ? { title: lastRow.title, at: String(lastRow.published_at ?? lastRow.publish_at ?? ""), url: `${site.guides}/${lastRow.slug}` }
        : null
    };
  });
}

export type SocialPost = {
  connection_id?: string;
  status?: string;
  source?: string;
  post_url?: string | null;
  content?: string;
  created_at?: string;
  error_message?: string | null;
};

/** A post sent by the shared Social Publisher (social_posts), read the way ChurchConnect's rows are read. */
export type PublisherPost = {
  channel_id?: string; status?: string; source?: string; post_url?: string | null; text?: string;
  created_at?: string; error_message?: string | null;
};
export type PublisherChannel = { id: string; account_name?: string | null; platform?: string };

/**
 * Company posts moved from ChurchConnect to the Social Publisher on 2026-12-23 (owner, 2026-12-22). Both tables
 * are read so a Page shows its whole week; a Page has the same name in both, so its posts land on one row.
 */
export function publisherPosts(rows: PublisherPost[], channels: PublisherChannel[]): { posts: SocialPost[]; names: Record<string, string> } {
  const names: Record<string, string> = {};
  for (const c of channels) names[c.id] = `${c.account_name || "Channel"} (${c.platform || "?"})`;
  const posts = rows.map((r) => ({
    connection_id: r.channel_id, status: r.status, source: r.source, post_url: r.post_url ?? null, content: r.text,
    created_at: r.created_at, error_message: r.error_message ?? null
  }));
  return { posts, names };
}

export type PageSummary = {
  page: string;
  published: number;
  scheduled: number;
  failed: number;
  automatic: number; // shared by the library job (source 'library') and actually posted
  latest: { text: string; url: string | null; at: string } | null;
  lastError: string | null;
};

export function summarizeSocial(posts: SocialPost[], pageNames: Record<string, string>): PageSummary[] {
  const byPage = new Map<string, SocialPost[]>();
  for (const p of posts) {
    const name = pageNames[String(p.connection_id || "")] || "Unknown channel";
    byPage.set(name, [...(byPage.get(name) || []), p]);
  }
  return [...byPage.entries()]
    .map(([page, list]) => {
      const sorted = [...list].sort((a, b) => time(b.created_at) - time(a.created_at));
      const latest = sorted.find((p) => p.status === "published");
      const failed = sorted.find((p) => p.status === "failed");
      return {
        page,
        published: list.filter((p) => p.status === "published").length,
        scheduled: list.filter((p) => p.status === "scheduled" || p.status === "publishing").length,
        failed: list.filter((p) => p.status === "failed").length,
        automatic: list.filter((p) => p.source === "library" && p.status === "published").length,
        latest: latest
          ? { text: String(latest.content || "").split("\n")[0].slice(0, 120), url: latest.post_url || null, at: String(latest.created_at || "") }
          : null,
        lastError: failed ? String(failed.error_message || "Failed").slice(0, 200) : null
      };
    })
    .sort((a, b) => a.page.localeCompare(b.page));
}

export type UsageRow = { app: string; input_tokens: number; output_tokens: number };

export function sumUsage(rows: UsageRow[]): { guides: number; inputTokens: number; outputTokens: number } {
  return rows.reduce(
    (acc, r) => ({
      guides: acc.guides + 1,
      inputTokens: acc.inputTokens + (Number(r.input_tokens) || 0),
      outputTokens: acc.outputTokens + (Number(r.output_tokens) || 0)
    }),
    { guides: 0, inputTokens: 0, outputTokens: 0 }
  );
}

// ---- Guide results (owner, 2026-11-24: "track the traffic ... learn from what gets the most attention ...
// actually get customers"). Rows come from public.marketing_guide_results (db/migrations/016). ----

export type GuideResultRow = {
  site: string;
  slug: string;
  title: string | null;
  published_at: string | null;
  views: number;
  visitors: number;
  clicks: number;
  signups: number;
  payments: number;
};

export type SiteResults = { site: string; label: string; guides: number; views: number; clicks: number; signups: number; payments: number };

export type GuideResult = GuideResultRow & { label: string; url: string };

const num = (v: unknown) => Number(v) || 0;

export type SiteResultRow = { site: string; guides: number; views: number; clicks: number; signups: number; payments: number };

/** Per-guide rows rank the guides; site totals come from public.marketing_site_results, which counts each
 * visitor once per site (one reader of two guides who buys once is one sale, not two). */
export function summarizeResults(
  rows: GuideResultRow[],
  siteRows: SiteResultRow[] = [],
  sites: MarketingSite[] = MARKETING_SITES
): { bySite: SiteResults[]; top: GuideResult[] } {
  const byApp = new Map(sites.map((s) => [s.app, s]));
  const clean = rows
    .filter((r) => r && r.site && r.slug && byApp.has(r.site))
    .map((r) => {
      const site = byApp.get(r.site)!;
      return {
        ...r,
        views: num(r.views), visitors: num(r.visitors), clicks: num(r.clicks), signups: num(r.signups), payments: num(r.payments),
        label: site.label,
        url: `${site.guides}/${r.slug}`
      };
    });
  const totals = new Map(siteRows.filter((r) => r && r.site).map((r) => [r.site, r]));
  const bySite = sites
    .map((s) => {
      const t = totals.get(s.app);
      return {
        site: s.app, label: s.label,
        guides: num(t?.guides), views: num(t?.views), clicks: num(t?.clicks), signups: num(t?.signups), payments: num(t?.payments)
      };
    })
    .filter((s) => s.guides + s.views + s.clicks + s.signups + s.payments > 0);
  // What's working: customers first, then clicks, then views. A guide with no views is not "working" yet.
  const top = clean
    .filter((r) => r.views + r.clicks + r.signups + r.payments > 0)
    .sort((a, b) => b.payments - a.payments || b.signups - a.signups || b.clicks - a.clicks || b.views - a.views)
    .slice(0, 10);
  return { bySite, top };
}
