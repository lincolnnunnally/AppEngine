import { redirect } from "next/navigation";
import { canAccessEngineOwner } from "@/lib/auth/access";
import { loadSocialOverview } from "@/lib/engine/social-publisher";
import { brandChecklist, brandsByKind, CONNECT_ERRORS, PLATFORM_LABEL, STAGE_LABEL, unassigned } from "@/lib/engine/social-publisher-core";
import { IssueKeyForm, ProviderSettingsForm } from "@/components/engine/social-forms";
import { assignAction, autoShareAction, cancelPostAction, connectAction, disconnectAction, revokeKeyAction } from "./actions";

// Social Publisher (owner, 2026-12-22): one posting service for every app, not run by ChurchConnect.
// Here the owner connects Pages and channels, says which brand each belongs to, gives apps keys, and sees
// every post. OWNER ONLY. source-of-truth/social-publisher.md
export const dynamic = "force-dynamic";

function when(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function SocialPage({ searchParams }: { searchParams: Search }) {
  if (!(await canAccessEngineOwner())) redirect("/");
  const params = await searchParams;
  const one = (k: string) => (Array.isArray(params[k]) ? params[k]?.[0] : params[k]) as string | undefined;
  const result = await loadSocialOverview();

  const banner = one("connected")
    ? `Connected ${one("count") ?? ""} ${one("connected") === "youtube" ? "YouTube channel(s)" : "Facebook Page(s) and Instagram account(s)"}. Assign each to its brand below.`
    : one("connect_error")
      ? CONNECT_ERRORS[one("connect_error") ?? ""] ?? "The connection did not finish."
      : one("notice") ?? null;

  return (
    <main className="shell">
      <section className="panel">
        <p className="dx-label">Social Publisher</p>
        <h1 className="dx-display">
          One place every app <em>posts</em> from.
        </h1>
        <p className="dx-lede">
          Connect a Page or channel once, say which brand it belongs to, and give each app a key for its own brands. Every post still needs a
          person&apos;s approval of the exact words, and each channel gets at most one post a day. Sign-ins are stored encrypted and never shown.
        </p>
        {banner ? <p className="dx-callout">{banner}</p> : null}
      </section>

      {!result.ok ? (
        <section className="panel">
          <p className="dx-note">Not connected: {result.message}</p>
        </section>
      ) : (
        (() => {
          const { brands, channels, grants, posts, setup } = result.data;
          const checklist = brandChecklist(brands, channels);
          const loose = unassigned(channels);
          const kinds = brandsByKind(brands);
          const brandName = new Map(brands.map((b) => [b.slug, b.name]));
          const ready = checklist.filter((r) => r.ready).length;
          return (
            <>
              <section className="panel">
                <p className="dx-label">Connect</p>
                <div className="dx-row">
                  <b>Facebook &amp; Instagram</b>
                  <span className="dx-note">
                    {setup.meta_configured
                      ? "Signs in with the Meta app and brings every Page you manage, with its Instagram."
                      : "Add the Meta app ID and secret below first."}
                  </span>
                  <form action={connectAction}>
                    <input type="hidden" name="provider" value="meta" />
                    <button className="dx-btn dx-btn--primary" type="submit" disabled={!setup.meta_configured}>
                      Connect Facebook &amp; Instagram
                    </button>
                  </form>
                </div>
                <div className="dx-row">
                  <b>YouTube</b>
                  <span className="dx-note">
                    {setup.google_configured ? "Signs in with Google and brings that account's channel." : "Add the Google OAuth client below first."}
                  </span>
                  <form action={connectAction}>
                    <input type="hidden" name="provider" value="youtube" />
                    <button className="dx-btn dx-btn--primary" type="submit" disabled={!setup.google_configured}>
                      Connect YouTube
                    </button>
                  </form>
                </div>
                <details style={{ marginTop: 12 }}>
                  <summary className="dx-note">App credentials and the addresses Meta and Google must allow</summary>
                  <p className="dx-note">
                    Meta app → Facebook Login → Valid OAuth Redirect URIs: <code style={{ wordBreak: "break-all" }}>{setup.meta_callback}</code>
                  </p>
                  <p className="dx-note">
                    Google OAuth client → Authorized redirect URIs: <code style={{ wordBreak: "break-all" }}>{setup.youtube_callback}</code>
                  </p>
                  <p className="dx-label" style={{ marginTop: 12 }}>Meta app {setup.meta_configured ? "(saved)" : ""}</p>
                  <ProviderSettingsForm provider="meta" />
                  <p className="dx-label" style={{ marginTop: 12 }}>Google {setup.google_configured ? "(saved)" : ""}</p>
                  <ProviderSettingsForm provider="google" />
                </details>
              </section>

              <section className="panel">
                <p className="dx-label">
                  Brands: {ready} of {checklist.length} can post
                </p>
                {checklist.map((r) => (
                  <p className="dx-row" key={r.brand.slug}>
                    <b>{r.brand.name}</b>
                    <span className="dx-note">
                      {r.brand.kind} · {r.summary}
                    </span>
                  </p>
                ))}
              </section>

              <section className="panel">
                <p className="dx-label">Channels ({channels.length})</p>
                {loose.length ? (
                  <p className="dx-callout">
                    {loose.length} connected channel{loose.length === 1 ? " is" : "s are"} not under a brand yet. No app can post to{" "}
                    {loose.length === 1 ? "it" : "them"} until you pick one.
                  </p>
                ) : null}
                {channels.length === 0 ? (
                  <p className="dx-note">Nothing connected yet.</p>
                ) : (
                  <div className="dx-table-wrap">
                    <table className="dx-table">
                      <thead>
                        <tr>
                          <th>Channel</th>
                          <th>Status</th>
                          <th>Brand</th>
                          <th>Library share</th>
                          <th></th>
                        </tr>
                      </thead>
                      <tbody>
                        {channels.map((c) => (
                          <tr key={c.id}>
                            <td>
                              {PLATFORM_LABEL[c.platform] ?? c.platform}: <b>{c.account_name ?? c.account_id}</b>
                              {c.last_error ? <div className="dx-note">{c.last_error}</div> : null}
                            </td>
                            <td>{STAGE_LABEL[c.stage]}</td>
                            <td>
                              <form action={assignAction} style={{ display: "flex", gap: 6 }}>
                                <input type="hidden" name="channel_id" value={c.id} />
                                <select name="brand_slug" defaultValue={c.brand ?? ""}>
                                  <option value="">(no brand)</option>
                                  {brands
                                    .filter((b) => b.status !== "retired")
                                    .map((b) => (
                                      <option key={b.slug} value={b.slug}>
                                        {b.name}
                                      </option>
                                    ))}
                                </select>
                                <button className="dx-btn" type="submit">
                                  Save
                                </button>
                              </form>
                            </td>
                            <td>
                              {c.is_connected && c.brand ? (
                                <form action={autoShareAction}>
                                  <input type="hidden" name="channel_id" value={c.id} />
                                  <input type="hidden" name="on" value={c.auto_share ? "0" : "1"} />
                                  <button className="dx-btn" type="submit" title="New guides and articles from the Ideas app, one a day">
                                    {c.auto_share ? "On: turn off" : "Off: turn on"}
                                  </button>
                                </form>
                              ) : (
                                <span className="dx-note">Off</span>
                              )}
                            </td>
                            <td>
                              {c.is_connected ? (
                                <form action={disconnectAction}>
                                  <input type="hidden" name="channel_id" value={c.id} />
                                  <button className="dx-btn" type="submit">
                                    Disconnect
                                  </button>
                                </form>
                              ) : null}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className="panel">
                <p className="dx-label">App keys</p>
                {grants.length === 0 ? <p className="dx-note">No app has a key yet.</p> : null}
                {grants.map((g) => (
                  <div className="dx-row" key={g.id}>
                    <b>{g.app_slug}</b>
                    <span className="dx-note">
                      {g.brand_slugs.map((s) => brandName.get(s) ?? s).join(", ")}
                      {g.label ? ` · ${g.label}` : ""} · issued {when(g.created_at)}
                      {g.last_used_at ? ` · last used ${when(g.last_used_at)}` : " · not used yet"}
                      {g.revoked_at ? ` · revoked ${when(g.revoked_at)}` : ""}
                    </span>
                    {g.revoked_at ? null : (
                      <form action={revokeKeyAction}>
                        <input type="hidden" name="grant_id" value={g.id} />
                        <button className="dx-btn" type="submit">
                          Revoke
                        </button>
                      </form>
                    )}
                  </div>
                ))}
                <details style={{ marginTop: 12 }}>
                  <summary className="dx-note">Issue a key</summary>
                  <IssueKeyForm
                    commercial={kinds.commercial.map((b) => ({ slug: b.slug, name: b.name }))}
                    nonprofit={kinds.nonprofit.map((b) => ({ slug: b.slug, name: b.name }))}
                  />
                </details>
              </section>

              <section className="panel">
                <p className="dx-label">Posts (latest 100)</p>
                {posts.length === 0 ? <p className="dx-note">No posts through the Social Publisher yet.</p> : null}
                {posts.map((p) => (
                  <div className="dx-row" key={p.id}>
                    <b>{brandName.get(p.brand ?? "") ?? p.brand ?? "?"}</b>
                    <span className="dx-note">
                      {PLATFORM_LABEL[p.platform] ?? p.platform} · {p.status}
                      {p.status === "scheduled" ? ` for ${when(p.scheduled_at)}` : ""}
                      {p.published_at ? ` ${when(p.published_at)}` : ""} · from {p.app}
                      {p.approved_by ? `, approved by ${p.approved_by}` : ""} · “{p.content.slice(0, 80)}”
                      {p.error_message ? ` · ${p.error_message}` : ""}
                    </span>
                    {p.post_url ? (
                      <a className="dx-tag" href={p.post_url} target="_blank" rel="noreferrer">
                        open
                      </a>
                    ) : p.status === "scheduled" ? (
                      <form action={cancelPostAction}>
                        <input type="hidden" name="post_id" value={p.id} />
                        <button className="dx-btn" type="submit">
                          Cancel
                        </button>
                      </form>
                    ) : null}
                  </div>
                ))}
              </section>
            </>
          );
        })()
      )}
    </main>
  );
}
