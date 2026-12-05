// The sites "Edit a page" can change: which address, which repository holds its
// words, and which Vercel project serves it. Add a site here when we launch one.
// Checked 2026-12-05 by finding live sentences of each site in its repository.
//
// roots narrows the search to where a site's words live (a monorepo's frontend);
// an empty list searches the whole repository (tests, builds, scripts and config
// are always skipped, see isSearchableFile).

export type WordingSite = {
  id: string;
  label: string;
  origin: string;
  hosts: string[]; // every host the preview may fetch for this site
  repo: string; // owner/name on GitHub
  branch: string;
  roots: string[];
  vercelProject: string;
};

export const WORDING_SITES: WordingSite[] = [
  {
    id: "we-succeed",
    label: "We Succeed (we-succeed.org)",
    origin: "https://www.we-succeed.org",
    hosts: ["www.we-succeed.org", "we-succeed.org"],
    repo: "lincolnnunnally/uug-succeed",
    branch: "main",
    roots: [],
    vercelProject: "uug-succeed"
  },
  {
    id: "commons",
    label: "Commons",
    origin: "https://commons.unitedundergod.org",
    hosts: ["commons.unitedundergod.org"],
    repo: "lincolnnunnally/commons",
    branch: "main",
    roots: ["src/"],
    vercelProject: "commons"
  },
  {
    id: "united-under-god",
    label: "United Under God",
    origin: "https://www.unitedundergod.org",
    hosts: ["www.unitedundergod.org", "unitedundergod.org"],
    repo: "lincolnnunnally/united-under-god",
    branch: "main",
    roots: ["src/"],
    vercelProject: "united-under-god"
  },
  {
    id: "churchconnect",
    label: "ChurchConnect",
    origin: "https://www.churchconnect.cloud",
    hosts: ["www.churchconnect.cloud", "churchconnect.cloud"],
    repo: "lincolnnunnally/ChurchConnect",
    branch: "main",
    roots: ["src/", "public/", "index.html", "features.html", "pricing.html"],
    vercelProject: "church-connect"
  },
  {
    id: "easypeazy",
    label: "EasyPeazy",
    origin: "https://easypeazy.site",
    hosts: ["easypeazy.site", "www.easypeazy.site"],
    repo: "lincolnnunnally/easypeazy",
    branch: "main",
    roots: ["frontend/src/", "frontend/public/"],
    vercelProject: "easypeazy-web"
  },
  {
    id: "ai-website-design",
    label: "AI Website Design",
    origin: "https://ai-website.design",
    hosts: ["ai-website.design", "www.ai-website.design"],
    repo: "lincolnnunnally/ai-website-design",
    branch: "main",
    roots: ["src/"],
    vercelProject: "ai-website-design"
  },
  {
    id: "operate",
    label: "Operate",
    origin: "https://operate.unitedundergod.org",
    hosts: ["operate.unitedundergod.org"],
    repo: "lincolnnunnally/operate",
    branch: "main",
    roots: ["src/"],
    vercelProject: "operate"
  },
  {
    id: "live-on-mission",
    label: "Live On Mission",
    origin: "https://liveonmission.unitedundergod.org",
    hosts: ["liveonmission.unitedundergod.org"],
    repo: "lincolnnunnally/live-on-mission",
    branch: "main",
    roots: ["src/"],
    vercelProject: "live-on-mission"
  },
  {
    id: "laser",
    label: "Engrave Market (laser)",
    origin: "https://laser.unitedundergod.org",
    hosts: ["laser.unitedundergod.org"],
    repo: "lincolnnunnally/LaserEngraving",
    branch: "main",
    roots: ["src/", "public/", "index.html"],
    vercelProject: "laser-engrave-market"
  }
];

export function wordingSite(id: string): WordingSite | null {
  return WORDING_SITES.find((site) => site.id === id) ?? null;
}

// The site a pasted address belongs to, and its path.
export function siteForUrl(value: string): { site: WordingSite; path: string } | null {
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  const site = WORDING_SITES.find((candidate) => candidate.hosts.includes(host));
  return site ? { site, path: `${url.pathname}${url.search}` || "/" } : null;
}

export function safePath(value: string): string {
  const path = String(value || "/").trim();
  if (!path.startsWith("/") || path.startsWith("//") || /[\s\\]/.test(path)) return "/";
  return path.slice(0, 300);
}
