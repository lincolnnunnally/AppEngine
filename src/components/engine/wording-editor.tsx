"use client";

// "Edit a page": the live page in a frame. Tap a sentence, change the words,
// press Publish. The dashboard finds those words in that app's code, saves the
// change, and the site rebuilds. See src/lib/engine/wording-core.ts.

import { useCallback, useEffect, useRef, useState } from "react";
import { locateSegmentEdit, normalizeText } from "@/lib/engine/wording-core";
import type { PageCheck } from "@/lib/engine/wording-preview";

type SiteOption = { id: string; label: string; origin: string };
type Place = { id: string; file: string; line: number; context: string; onThisPage: boolean };
type Deploy = { how: string; message: string; deploymentUrl?: string };
type PastEdit = { sha: string; at: string; undo: boolean; url: string; path: string; old: string; new: string; files: string[] };
type Advice = {
  grade: string;
  score: number;
  reportUrl: string | null;
  topFixes: Array<{ id: string; label: string; detail: string; fix?: string }>;
  groups: Array<{ id: string; label: string; score: number; needsWork: Array<{ id: string; label: string; detail: string; fix?: string; advisory: boolean }> }>;
};
type Picked = { segments: string[]; text: string; href: string };
type Pending = { oldText: string; newText: string; path: string; places: Place[]; undo?: boolean; files?: string[]; segmentIndex?: number; newData?: string };
type Status = { tone: "ok" | "warn" | "busy"; text: string; link?: { href: string; label: string } } | null;

async function call<T>(url: string, init?: RequestInit): Promise<T & { ok: boolean; error?: string }> {
  const response = await fetch(url, { ...init, headers: { "content-type": "application/json" }, cache: "no-store" });
  const body = (await response.json().catch(() => ({ ok: false, error: `The dashboard answered ${response.status}.` }))) as T & { ok: boolean; error?: string };
  return body;
}

const when = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function WordingEditor({
  sites,
  initialSite,
  initialPath,
  hasKey,
  keyTaskId
}: {
  sites: SiteOption[];
  initialSite: string;
  initialPath: string;
  hasKey: boolean;
  keyTaskId: string;
}) {
  const [siteId, setSiteId] = useState(initialSite);
  const [pathInput, setPathInput] = useState(initialPath);
  const [path, setPath] = useState(initialPath);
  const [doc, setDoc] = useState("");
  const [title, setTitle] = useState("");
  const [browserDrawn, setBrowserDrawn] = useState(false);
  const [checks, setChecks] = useState<PageCheck[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [picked, setPicked] = useState<Picked | null>(null);
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState<Status>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [freeOld, setFreeOld] = useState("");
  const [freeNew, setFreeNew] = useState("");
  const [history, setHistory] = useState<PastEdit[]>([]);
  const [advice, setAdvice] = useState<Advice | null>(null);
  const [adviceBusy, setAdviceBusy] = useState(false);
  const [adviceError, setAdviceError] = useState("");
  const [options, setOptions] = useState<Array<{ text: string; why: string }>>([]);
  const [suggestBusy, setSuggestBusy] = useState(false);
  const [suggestError, setSuggestError] = useState("");
  const [ask, setAsk] = useState("");
  const frame = useRef<HTMLIFrameElement>(null);
  const editor = useRef<HTMLDivElement>(null);
  const freeForm = useRef<HTMLDivElement>(null);
  const site = sites.find((candidate) => candidate.id === siteId) || sites[0];

  const load = useCallback(async (nextSite: string, nextPath: string) => {
    setLoading(true);
    setLoadError("");
    setPicked(null);
    setPending(null);
    setOptions([]);
    setAdvice(null);
    const result = await call<{ html: string; title: string; path: string; browserDrawn: boolean; checks: PageCheck[] }>(
      `/api/engine/wording/preview?site=${encodeURIComponent(nextSite)}&path=${encodeURIComponent(nextPath)}`
    );
    setLoading(false);
    if (!result.ok) {
      setLoadError(result.error || "The page could not be opened.");
      setDoc("");
      return;
    }
    setDoc(result.html);
    setTitle(result.title);
    setBrowserDrawn(result.browserDrawn);
    setChecks(result.checks);
    setPath(result.path);
    setPathInput(result.path);
    const url = new URL(window.location.href);
    url.searchParams.set("site", nextSite);
    url.searchParams.set("path", result.path);
    window.history.replaceState(null, "", url);
  }, []);

  const loadHistory = useCallback(async (nextSite: string) => {
    const result = await call<{ edits: PastEdit[] }>(`/api/engine/wording/history?site=${encodeURIComponent(nextSite)}`);
    setHistory(result.ok ? result.edits : []);
  }, []);

  useEffect(() => {
    void load(initialSite, initialPath);
    void loadHistory(initialSite);
  }, [initialSite, initialPath, load, loadHistory]);

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (!frame.current || event.source !== frame.current.contentWindow) return;
      const data = event.data as { source?: string; type?: string; segments?: string[]; href?: string };
      if (data?.source !== "we-edit") return;
      if (data.type === "pick" && Array.isArray(data.segments)) {
        const text = normalizeText(data.segments.join(""));
        setPicked({ segments: data.segments, text, href: data.href || "" });
        setDraft(text);
        setPending(null);
        setOptions([]);
        setSuggestError("");
        setStatus(null);
        if (window.matchMedia("(max-width: 1100px)").matches) editor.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      if (data.type === "miss") setPicked(null);
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  function tellFrame(message: Record<string, unknown>) {
    frame.current?.contentWindow?.postMessage({ source: "we-edit", ...message }, "*");
  }

  function open(event?: React.FormEvent) {
    event?.preventDefault();
    let nextSite = siteId;
    let nextPath = pathInput.trim() || "/";
    if (/^https?:\/\//i.test(nextPath) || /\.[a-z]{2,}(\/|$)/i.test(nextPath.split("/")[0])) {
      try {
        const url = new URL(/^https?:/i.test(nextPath) ? nextPath : `https://${nextPath}`);
        const match = sites.find((candidate) => new URL(candidate.origin).hostname.replace(/^www\./, "") === url.hostname.replace(/^www\./, ""));
        if (!match) {
          setLoadError("That address isn't one of the sites in the list.");
          return;
        }
        nextSite = match.id;
        nextPath = `${url.pathname}${url.search}`;
        setSiteId(nextSite);
        void loadHistory(nextSite);
      } catch {
        setLoadError("That doesn't look like a web address.");
        return;
      }
    }
    if (!nextPath.startsWith("/")) nextPath = `/${nextPath}`;
    void load(nextSite, nextPath);
  }

  function watchLive(text: string, forPath: string) {
    let tries = 0;
    const check = async () => {
      tries += 1;
      const result = await call<{ live: boolean }>(
        `/api/engine/wording/live?site=${encodeURIComponent(siteId)}&path=${encodeURIComponent(forPath)}&text=${encodeURIComponent(text.slice(0, 300))}`
      );
      if (result.ok && result.live) {
        setStatus({ tone: "ok", text: "Live: the new wording is on the site now." });
        return;
      }
      if (tries < 24) window.setTimeout(check, 10_000);
      else setStatus({ tone: "warn", text: "Saved, but the new words haven't shown up on the live page after four minutes. The rebuild may have failed (the old page stays up when that happens). Ask an agent to look." });
    };
    window.setTimeout(check, 20_000);
  }

  async function publish(job: Pending, ids?: string[] | "all") {
    setBusy(true);
    setStatus({ tone: "busy", text: "Finding those words in the site's code…" });
    const result = await call<{ choose?: Place[]; sha?: string; commitUrl?: string; files?: string[]; deploy?: Deploy; needsKey?: boolean; notFound?: boolean }>(
      "/api/engine/wording/publish",
      {
        method: "POST",
        body: JSON.stringify({ site: siteId, path: job.path, oldText: job.oldText, newText: job.newText, ids, undo: job.undo, files: job.files })
      }
    );
    setBusy(false);
    if (result.choose) {
      setPending({ ...job, places: result.choose });
      setChosen(result.choose.filter((place) => place.onThisPage).map((place) => place.id));
      setStatus({ tone: "warn", text: result.error || "Choose where to change it." });
      return;
    }
    if (!result.ok) {
      setStatus({ tone: "warn", text: result.error || "That didn't save." });
      return;
    }
    setPending(null);
    if (job.segmentIndex !== undefined && job.newData !== undefined) tellFrame({ type: "apply", index: job.segmentIndex, data: job.newData });
    setPicked(null);
    setStatus({
      tone: "ok",
      text: `${result.deploy?.message || "Saved."} Changed ${result.files?.join(", ")}.`,
      link: result.commitUrl ? { href: result.commitUrl, label: "See the change" } : undefined
    });
    if (browserDrawn) {
      setStatus({
        tone: "ok",
        text: `${result.deploy?.message || "Saved."} This page draws its words in the browser, so open the live page in a couple of minutes to see it.`,
        link: result.commitUrl ? { href: result.commitUrl, label: "See the change" } : undefined
      });
    } else {
      watchLive(job.newText, job.path);
    }
    void loadHistory(siteId);
  }

  function publishPicked() {
    if (!picked) return;
    const found = locateSegmentEdit(picked.segments, draft);
    if (!found.ok) {
      setStatus({ tone: "warn", text: found.reason });
      return;
    }
    void publish({ oldText: found.oldText, newText: found.newText, path, places: [], segmentIndex: found.index, newData: found.newData });
  }

  function publishFree(event: React.FormEvent) {
    event.preventDefault();
    if (!normalizeText(freeOld) || !normalizeText(freeNew)) {
      setStatus({ tone: "warn", text: "Fill in both boxes: the words as they are now, and the new words." });
      return;
    }
    void publish({ oldText: freeOld, newText: freeNew, path, places: [] });
  }

  function undo(edit: PastEdit) {
    if (!window.confirm(`Put back “${edit.old}”?`)) return;
    void publish({ oldText: edit.new, newText: edit.old, path: edit.path || "/", places: [], undo: true, files: edit.files });
  }

  async function runAdvice() {
    setAdviceBusy(true);
    setAdviceError("");
    const result = await call<Advice>("/api/engine/wording/advice", { method: "POST", body: JSON.stringify({ site: siteId, path }) });
    setAdviceBusy(false);
    if (!result.ok) setAdviceError(result.error || "The checkup didn't finish.");
    else setAdvice(result);
  }

  async function suggest() {
    if (!picked) return;
    setSuggestBusy(true);
    setSuggestError("");
    const result = await call<{ options: Array<{ text: string; why: string }> }>("/api/engine/wording/suggest", {
      method: "POST",
      body: JSON.stringify({ site: siteId, path, text: draft || picked.text, paragraph: picked.text, title, ask })
    });
    setSuggestBusy(false);
    if (!result.ok) setSuggestError(result.error || "No suggestions this time.");
    else setOptions(result.options);
  }

  function fixTitle() {
    setFreeOld(title.replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'"));
    setFreeNew("");
    freeForm.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  const linkPath = (() => {
    if (!picked?.href) return "";
    try {
      const url = new URL(picked.href);
      return new URL(site.origin).hostname.replace(/^www\./, "") === url.hostname.replace(/^www\./, "") ? `${url.pathname}${url.search}` : "";
    } catch {
      return "";
    }
  })();

  return (
    <div className="wording">
      {!hasKey ? (
        <div className="dx-callout dx-callout--alert">
          <b>One step before your first change.</b> The dashboard needs a GitHub key to save wording to the sites&rsquo; code. It&rsquo;s on your{" "}
          <a className="account-link" href="/tasks">
            To do
          </a>{" "}
          list ({keyTaskId}). Until then you can open pages, tap sentences, see the checks and get suggestions; Publish will say it can&rsquo;t save yet.
        </div>
      ) : null}

      <form className="wording-open" onSubmit={open}>
        <label className="wording-field">
          <span className="dx-label">Site</span>
          <select
            className="desk-input"
            value={siteId}
            onChange={(event) => {
              setSiteId(event.target.value);
              setPathInput("/");
              void load(event.target.value, "/");
              void loadHistory(event.target.value);
            }}
          >
            {sites.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="wording-field wording-field--grow">
          <span className="dx-label">Page (or paste the whole address)</span>
          <input className="desk-input" value={pathInput} onChange={(event) => setPathInput(event.target.value)} placeholder="/government" />
        </label>
        <button className="dx-btn dx-btn--primary" type="submit" disabled={loading}>
          {loading ? "Opening…" : "Open"}
        </button>
      </form>

      <div className="wording-layout">
        <div className="wording-stage">
          {loadError ? <p className="dx-callout dx-callout--alert">{loadError}</p> : null}
          {browserDrawn && !loadError ? (
            <p className="dx-callout">
              This page draws its words in the browser, so most of them can&rsquo;t be tapped here. Use{" "}
              <b>Change words that aren&rsquo;t on the page</b>: copy the sentence from the live site, then type the new one.
            </p>
          ) : null}
          {doc ? (
            <iframe
              ref={frame}
              className="wording-frame"
              title={`Live page: ${title}`}
              sandbox="allow-scripts"
              srcDoc={doc}
            />
          ) : (
            <div className="wording-frame wording-frame--empty">{loading ? "Opening the page…" : "Pick a site and a page."}</div>
          )}
          <p className="dx-note">
            Tap any sentence to change it. Links and buttons don&rsquo;t navigate here; type another page above, or tap a link and use{" "}
            <i>Open that page</i>.{" "}
            <a className="account-link" href={`${site.origin}${path}`} target="_blank" rel="noreferrer">
              Open the live page
            </a>
          </p>
        </div>

        <aside className="wording-side">
          <section className="wording-card" ref={editor}>
            <p className="dx-label">Change the words</p>
            {picked ? (
              <>
                <textarea className="desk-input wording-draft" value={draft} onChange={(event) => setDraft(event.target.value)} rows={Math.min(10, Math.max(3, Math.ceil(draft.length / 48)))} />
                <div className="wording-actions">
                  <button className="dx-btn dx-btn--primary" type="button" onClick={publishPicked} disabled={busy || normalizeText(draft) === picked.text}>
                    {busy ? "Saving…" : "Publish"}
                  </button>
                  <button
                    className="dx-btn"
                    type="button"
                    onClick={() => {
                      setDraft(picked.text);
                      setOptions([]);
                    }}
                  >
                    Start over
                  </button>
                  {linkPath ? (
                    <button
                      className="dx-btn"
                      type="button"
                      onClick={() => {
                        setPathInput(linkPath);
                        void load(siteId, linkPath);
                      }}
                    >
                      Open that page
                    </button>
                  ) : null}
                </div>
                <div className="wording-suggest">
                  <input className="desk-input" value={ask} onChange={(event) => setAsk(event.target.value)} placeholder="Optional: what should it do better? (warmer, shorter…)" />
                  <button className="dx-btn" type="button" onClick={suggest} disabled={suggestBusy}>
                    {suggestBusy ? "Thinking…" : "Suggest wording"}
                  </button>
                </div>
                {suggestError ? <p className="dx-note">{suggestError}</p> : null}
                {options.map((option) => (
                  <button key={option.text} type="button" className="wording-option" onClick={() => setDraft(option.text)}>
                    <span>{option.text}</span>
                    {option.why ? <small>{option.why}</small> : null}
                  </button>
                ))}
                {options.length ? <p className="dx-note">Tap one to put it in the box. Nothing is saved until you press Publish.</p> : null}
              </>
            ) : (
              <p className="dx-note">Tap a sentence on the page. It opens here to change.</p>
            )}

            {status ? (
              <p className={`wording-status wording-status--${status.tone}`}>
                {status.text}{" "}
                {status.link ? (
                  <a className="account-link" href={status.link.href} target="_blank" rel="noreferrer">
                    {status.link.label}
                  </a>
                ) : null}
              </p>
            ) : null}

            {pending?.places.length ? (
              <div className="wording-places">
                {pending.places.map((place) => (
                  <label key={place.id} className="wording-place">
                    <input
                      type="checkbox"
                      checked={chosen.includes(place.id)}
                      onChange={(event) =>
                        setChosen((current) => (event.target.checked ? [...current, place.id] : current.filter((id) => id !== place.id)))
                      }
                    />
                    <span>
                      <b>{place.onThisPage ? "This page" : place.file}</b>{" "}
                      <small>
                        {place.file}, line {place.line}
                      </small>
                      <br />
                      <small className="dx-note">{place.context}</small>
                    </span>
                  </label>
                ))}
                <div className="wording-actions">
                  <button className="dx-btn dx-btn--primary" type="button" disabled={busy || !chosen.length} onClick={() => publish(pending, chosen)}>
                    Change {chosen.length === 1 ? "this place" : `these ${chosen.length} places`}
                  </button>
                  <button className="dx-btn" type="button" onClick={() => setChosen(pending.places.map((place) => place.id))}>
                    Choose all
                  </button>
                </div>
              </div>
            ) : null}
          </section>

          <section className="wording-card" ref={freeForm}>
            <details open={browserDrawn || Boolean(freeOld)}>
              <summary className="dx-label">Change words that aren&rsquo;t on the page</summary>
              <form onSubmit={publishFree} className="wording-free">
                <p className="dx-note">For the page title, words an app draws in the browser, or anything you can&rsquo;t tap. Paste the words exactly as they read now.</p>
                <textarea className="desk-input" rows={2} value={freeOld} onChange={(event) => setFreeOld(event.target.value)} placeholder="The words as they are now" />
                <textarea className="desk-input" rows={2} value={freeNew} onChange={(event) => setFreeNew(event.target.value)} placeholder="The new words" />
                <button className="dx-btn dx-btn--primary" type="submit" disabled={busy}>
                  Publish
                </button>
              </form>
            </details>
          </section>

          <section className="wording-card">
            <p className="dx-label">Advice for this page</p>
            {checks.map((check) => (
              <div key={check.id} className="wording-check">
                <span className={check.pass ? "dx-tag" : check.advisory ? "dx-tag dx-tag--warn" : "dx-tag dx-tag--alert"}>
                  {check.pass ? "Good" : check.advisory ? "Idea" : "Fix"}
                </span>
                <div>
                  <b>{check.label}</b>
                  <p className="dx-note">{check.detail}</p>
                  {!check.pass && check.fix ? <p className="dx-note">{check.fix}</p> : null}
                  {!check.pass && check.id === "title" && title ? (
                    <button className="dx-btn" type="button" onClick={fixTitle}>
                      Shorten the title
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
            <div className="wording-actions">
              <button className="dx-btn" type="button" onClick={runAdvice} disabled={adviceBusy}>
                {adviceBusy ? "Checking the whole site (about 20 seconds)…" : advice ? "Check the whole site again" : "Check the whole site"}
              </button>
            </div>
            {adviceError ? <p className="dx-note">{adviceError}</p> : null}
            {advice ? (
              <div className="wording-advice">
                <p>
                  Grade <b>{advice.grade}</b> ({advice.score}/100), the same free checkup prospects get.{" "}
                  {advice.reportUrl ? (
                    <a className="account-link" href={advice.reportUrl} target="_blank" rel="noreferrer">
                      Full report
                    </a>
                  ) : null}
                </p>
                {advice.topFixes.length ? <p className="dx-label">Fix these first</p> : null}
                {advice.topFixes.map((fix) => (
                  <div key={fix.id} className="wording-check">
                    <span className="dx-tag dx-tag--alert">Fix</span>
                    <div>
                      <b>{fix.label}</b>
                      <p className="dx-note">{fix.detail}</p>
                      {fix.fix ? <p className="dx-note">{fix.fix}</p> : null}
                    </div>
                  </div>
                ))}
                {advice.groups.map((group) =>
                  group.needsWork.filter((item) => !advice.topFixes.some((fix) => fix.id === item.id)).length ? (
                    <details key={group.id} className="wording-group">
                      <summary>
                        {group.label} <small>{group.score}/100</small>
                      </summary>
                      {group.needsWork
                        .filter((item) => !advice.topFixes.some((fix) => fix.id === item.id))
                        .map((item) => (
                          <div key={item.id} className="wording-check">
                            <span className={item.advisory ? "dx-tag dx-tag--warn" : "dx-tag dx-tag--alert"}>{item.advisory ? "Idea" : "Fix"}</span>
                            <div>
                              <b>{item.label}</b>
                              <p className="dx-note">{item.detail}</p>
                              {item.fix ? <p className="dx-note">{item.fix}</p> : null}
                            </div>
                          </div>
                        ))}
                    </details>
                  ) : null
                )}
              </div>
            ) : null}
          </section>

          <section className="wording-card">
            <p className="dx-label">Recent changes to {site.label}</p>
            {history.length ? (
              history.slice(0, 12).map((edit) => (
                <div key={edit.sha} className="wording-history">
                  <p>
                    <small className="dx-note">
                      {when.format(new Date(edit.at))} · {edit.path || "/"}
                      {edit.undo ? " · undo" : ""}
                    </small>
                    <br />
                    <s>{edit.old}</s>
                    <br />
                    {edit.new}
                  </p>
                  <div className="wording-actions">
                    <button className="dx-btn" type="button" onClick={() => undo(edit)} disabled={busy}>
                      Undo
                    </button>
                    <a className="account-link" href={edit.url} target="_blank" rel="noreferrer">
                      Details
                    </a>
                  </div>
                </div>
              ))
            ) : (
              <p className="dx-note">No changes from this page yet.</p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
