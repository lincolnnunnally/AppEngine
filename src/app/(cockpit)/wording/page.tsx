import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { canAccessEngineAdmin } from "@/lib/auth/access";
import { normalizeUserKey } from "@/lib/engine/billing";
import { githubToken } from "@/lib/engine/wording-github";
import { safePath, siteForUrl, wordingSite, WORDING_SITES } from "@/lib/engine/wording-sites";
import { WordingEditor } from "@/components/engine/wording-editor";

export const dynamic = "force-dynamic";

// Edit a page (owner, 2026-12-05): "a place I can go and just update the
// wording", on every one of our sites, without asking an agent. Tap a sentence
// on the live page, change it, Publish. Plus advice for the page beside it.
const GITHUB_KEY_TASK_ID = "appengine-save-a-github-key-so-edit-a-page-can-publish-wording";

export default async function WordingPage({ searchParams }: { searchParams: Promise<{ site?: string; path?: string; url?: string }> }) {
  if (!(await canAccessEngineAdmin())) redirect("/");
  const params = await searchParams;
  const fromUrl = params.url ? siteForUrl(params.url) : null;
  const site = fromUrl?.site || wordingSite(params.site || "") || WORDING_SITES[0];
  const path = fromUrl?.path || safePath(params.path || "/");
  const session = await auth().catch(() => null);
  const hasKey = Boolean(await githubToken(normalizeUserKey(session?.user?.email)).catch(() => ""));

  return (
    <main className="shell">
      <section className="panel">
        <p className="dx-label">Edit a page</p>
        <h1 className="dx-display">
          Change the words on <em>any of our sites</em>.
        </h1>
        <p className="dx-lede">
          Open a page, tap a sentence, type the new wording and press Publish. The change is saved to that site&rsquo;s code
          and the site updates in a minute or two. Every change is listed beside the page with an Undo. If a new version ever
          fails to build, the old page stays up.
        </p>
      </section>
      <section className="panel">
        <WordingEditor
          sites={WORDING_SITES.map(({ id, label, origin }) => ({ id, label, origin }))}
          initialSite={site.id}
          initialPath={path}
          hasKey={hasKey}
          keyTaskId={GITHUB_KEY_TASK_ID}
        />
      </section>
    </main>
  );
}
