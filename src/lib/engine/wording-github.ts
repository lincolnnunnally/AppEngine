// "Edit a page", server side: read a site's files from GitHub, save a change as
// one commit on its main branch, list past changes, and make sure the site
// rebuilds. SERVER ONLY.
//
// The GitHub token is APP_ENGINE_GITHUB_TOKEN, from the engine's own env or the
// owner's vault (dashboard → Keys). Without it the page says so; nothing else
// breaks. A failed build never takes a site down: Vercel keeps the last good
// deployment live until a new one succeeds.
import "server-only";
import { readVaultValue } from "@/lib/engine/env-vault";
import { vercelTeamId } from "@/lib/engine/domains";
import { readEditRecord, type EditRecord } from "@/lib/engine/wording-core";
import { isSearchableFile, type SourceFile } from "@/lib/engine/wording-source";
import type { WordingSite } from "@/lib/engine/wording-sites";

export const GITHUB_TOKEN_KEY = "APP_ENGINE_GITHUB_TOKEN";

export class WordingError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export async function githubToken(ownerEmail: string | null): Promise<string> {
  const fromEnv = process.env[GITHUB_TOKEN_KEY]?.trim();
  if (fromEnv) return fromEnv;
  if (!ownerEmail) return "";
  return ((await readVaultValue(ownerEmail, GITHUB_TOKEN_KEY).catch(() => null)) || "").trim();
}

async function gh<T>(token: string, path: string, init: RequestInit & { raw?: boolean } = {}): Promise<T> {
  const response = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${token}`,
      accept: init.raw ? "application/vnd.github.raw+json" : "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "user-agent": "we-succeed-dashboard",
      ...(init.body ? { "content-type": "application/json" } : {})
    },
    cache: "no-store",
    signal: AbortSignal.timeout(20_000)
  });
  if (response.status === 401) throw new WordingError("GitHub refused the saved key. It may have expired; make a new one (see Keys).", 401);
  if (response.status === 403 || response.status === 404) {
    const detail = await response.text().catch(() => "");
    if (/rate limit/i.test(detail)) throw new WordingError("GitHub asked us to slow down. Try again in a minute.", 429);
    throw new WordingError("The saved GitHub key can't reach that app's code. It needs Contents: Read and write on all repositories.", 403);
  }
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new WordingError(`GitHub answered ${response.status}${detail ? `: ${detail.slice(0, 160)}` : ""}`, response.status === 422 || response.status === 409 ? 409 : 502);
  }
  return (init.raw ? ((await response.text()) as unknown) : await response.json()) as T;
}

export type RepoFile = SourceFile & { sha: string; mode: string };
export type RepoSnapshot = { commitSha: string; treeSha: string; files: RepoFile[] };

// Blob contents never change for a given sha, so warm servers keep them.
const blobCache = new Map<string, string>();

async function pool<T, R>(items: T[], size: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await work(items[index]);
      }
    })
  );
  return results;
}

export async function loadSiteFiles(site: WordingSite, token: string): Promise<RepoSnapshot> {
  const head = await gh<{ sha: string; commit: { tree: { sha: string } } }>(token, `/repos/${site.repo}/commits/${encodeURIComponent(site.branch)}`);
  const tree = await gh<{ truncated: boolean; tree: Array<{ path: string; type: string; sha: string; size?: number; mode: string }> }>(
    token,
    `/repos/${site.repo}/git/trees/${head.commit.tree.sha}?recursive=1`
  );
  const wanted = tree.tree.filter((entry) => entry.type === "blob" && isSearchableFile(entry.path, entry.size ?? 0, site.roots));
  const files = await pool(wanted, 16, async (entry) => {
    let text = blobCache.get(entry.sha);
    if (text === undefined) {
      text = await gh<string>(token, `/repos/${site.repo}/git/blobs/${entry.sha}`, { raw: true });
      if (blobCache.size > 6000) blobCache.clear();
      blobCache.set(entry.sha, text);
    }
    return { path: entry.path, text, sha: entry.sha, mode: entry.mode };
  });
  return { commitSha: head.sha, treeSha: head.commit.tree.sha, files };
}

// One commit holding every changed file, on top of the exact snapshot the
// change was planned against. If main moved in between, the ref update is
// refused (no force) and the caller plans again.
export async function commitFiles(
  site: WordingSite,
  token: string,
  base: RepoSnapshot,
  changes: Array<{ path: string; content: string }>,
  message: string
): Promise<string> {
  const modes = new Map(base.files.map((file) => [file.path, file.mode]));
  const tree = await gh<{ sha: string }>(token, `/repos/${site.repo}/git/trees`, {
    method: "POST",
    body: JSON.stringify({
      base_tree: base.treeSha,
      tree: changes.map((change) => ({ path: change.path, mode: modes.get(change.path) || "100644", type: "blob", content: change.content }))
    })
  });
  const commit = await gh<{ sha: string }>(token, `/repos/${site.repo}/git/commits`, {
    method: "POST",
    body: JSON.stringify({ message, tree: tree.sha, parents: [base.commitSha] })
  });
  await gh(token, `/repos/${site.repo}/git/refs/heads/${site.branch}`, {
    method: "PATCH",
    body: JSON.stringify({ sha: commit.sha, force: false })
  });
  return commit.sha;
}

export type PastEdit = EditRecord & { sha: string; at: string; undo: boolean; url: string };

export async function listEdits(site: WordingSite, token: string): Promise<PastEdit[]> {
  const commits = await gh<Array<{ sha: string; html_url: string; commit: { message: string; committer: { date: string } } }>>(
    token,
    `/repos/${site.repo}/commits?sha=${encodeURIComponent(site.branch)}&per_page=60`
  );
  const edits: PastEdit[] = [];
  for (const row of commits) {
    if (!/^Wording( \(undo\))?: /.test(row.commit.message)) continue;
    const record = readEditRecord(row.commit.message);
    if (!record) continue;
    edits.push({ ...record, sha: row.sha, at: row.commit.committer.date, undo: row.commit.message.startsWith("Wording (undo)"), url: row.html_url });
  }
  return edits;
}

// ── Making sure the site rebuilds ───────────────────────────────────────────
// A project connected to GitHub rebuilds on its own when main changes. One that
// is not (we-succeed.org's uug-succeed, until it is connected) is asked to build
// the new commit through the Vercel API, the same way agents deploy it by hand.
async function vercelToken(ownerEmail: string | null): Promise<string> {
  const fromEnv = process.env.VERCEL_TOKEN?.trim();
  if (fromEnv) return fromEnv;
  if (!ownerEmail) return "";
  return ((await readVaultValue(ownerEmail, "VERCEL_TOKEN").catch(() => null)) || "").trim();
}

async function vercel<T>(token: string, path: string, init: RequestInit = {}): Promise<T> {
  const url = new URL(`https://api.vercel.com${path}`);
  url.searchParams.set("teamId", vercelTeamId());
  const response = await fetch(url, {
    ...init,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(20_000)
  });
  const body = (await response.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!response.ok) throw new Error(body.error?.message || `Vercel answered ${response.status}`);
  return body;
}

export type DeployNote = { how: "git" | "requested" | "unknown"; message: string; deploymentUrl?: string };

export async function makeSureItDeploys(site: WordingSite, commitSha: string, ownerEmail: string | null): Promise<DeployNote> {
  const token = await vercelToken(ownerEmail);
  if (!token) return { how: "unknown", message: "Saved. The site rebuilds if its hosting is connected to GitHub." };
  try {
    const project = await vercel<{ link?: { type?: string; repo?: string } | null }>(token, `/v9/projects/${encodeURIComponent(site.vercelProject)}`);
    if (project.link?.type === "github") {
      return { how: "git", message: "Saved. The site is rebuilding now; it usually takes one to three minutes." };
    }
    const [org, repo] = site.repo.split("/");
    const deployment = await vercel<{ id: string; url?: string }>(token, `/v13/deployments`, {
      method: "POST",
      body: JSON.stringify({
        name: site.vercelProject,
        project: site.vercelProject,
        target: "production",
        gitSource: { type: "github", org, repo, ref: site.branch, sha: commitSha }
      })
    });
    return {
      how: "requested",
      message: "Saved, and a rebuild was started (this site's hosting isn't connected to GitHub yet, so the dashboard asked for it). It usually takes about a minute.",
      deploymentUrl: deployment.url ? `https://${deployment.url}` : undefined
    };
  } catch (caught) {
    return { how: "unknown", message: `Saved, but the rebuild could not be confirmed: ${caught instanceof Error ? caught.message : String(caught)}` };
  }
}

// ── Reading the live page (preview, live check, advice) ─────────────────────
// Only the registered hosts of the chosen site, so this can't be pointed at
// anything else. Redirects are followed by hand and must stay on those hosts.
export async function fetchLivePage(site: WordingSite, path: string, bust = false): Promise<{ html: string; url: string }> {
  let url = new URL(path, site.origin);
  if (bust) url.searchParams.set("_edit", String(Date.now()));
  for (let hop = 0; hop < 5; hop += 1) {
    if (url.protocol !== "https:" || !site.hosts.includes(url.hostname.toLowerCase())) {
      throw new WordingError("That page leads off this site, so it can't be opened here.");
    }
    const response = await fetch(url, {
      redirect: "manual",
      headers: { "user-agent": "Mozilla/5.0 (compatible; WeSucceedEditor/1.0)", accept: "text/html", "cache-control": "no-cache" },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000)
    });
    if (response.status >= 300 && response.status < 400 && response.headers.get("location")) {
      url = new URL(response.headers.get("location") as string, url);
      continue;
    }
    if (!response.ok) throw new WordingError(`The page answered ${response.status}.`, 502);
    const type = response.headers.get("content-type") || "";
    if (!/html/i.test(type)) throw new WordingError("That address isn't a web page.");
    const html = await response.text();
    if (html.length > 3_000_000) throw new WordingError("That page is too large to open here.");
    return { html, url: url.toString() };
  }
  throw new WordingError("That page redirects too many times.");
}
