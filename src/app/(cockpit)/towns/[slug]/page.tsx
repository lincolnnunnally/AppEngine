import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { canAccessEngineAdmin } from "@/lib/auth/access";
import { loadTownPage } from "@/lib/engine/towns";
import { HOLDING_STATE_LABEL, HOLDING_STATES, isLaneId, type LaneView } from "@/lib/engine/towns-core";
import { addHoldingAction, releaseHoldingAction, renameHolderAction, setLaneStatusAction } from "../actions";

// One town, split by who decides (owner, 2026-12-15). ?lane=tourism shows that one part alone, so the
// person he is talking to sees only what concerns them. Reads come from the apps that own the data;
// the only things saved here are caps and what a place has already chosen.
export const dynamic = "force-dynamic";

function day(iso: string): string {
  if (!iso) return "";
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function Lane({ lane, town, alone }: { lane: LaneView; town: string; alone: boolean }) {
  const takenPieces = lane.pieces.filter((p) => p.takenBy);
  return (
    <section className="panel" id={lane.id}>
      <p className="dx-label">{lane.label}</p>
      <p className="dx-note">
        <b>Who decides:</b> {lane.decides}
      </p>
      <p className="dx-note">
        <b>What we offer them:</b> {lane.offer}
      </p>

      {lane.capped ? (
        <p className="town-cap">
          <b>Capped.</b> {lane.capped.note} {lane.capped.setOn ? `(${day(lane.capped.setOn)})` : ""}
        </p>
      ) : null}

      {lane.people.length ? (
        <>
          <p className="town-sub">People</p>
          <ul className="town-list">
            {lane.people.map((p, i) => (
              <li key={i}>
                <b>{p.name}</b>
                {p.role ? `, ${p.role}` : ""} · {p.org}
                {p.phone ? (
                  <>
                    {" · "}
                    <a className="account-link" href={`tel:${p.phone.replace(/[^0-9+]/g, "")}`}>
                      {p.phone}
                    </a>
                  </>
                ) : null}
                {p.email ? ` · ${p.email}` : ""}
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <p className="town-sub">Show them this</p>
      {lane.show.length ? (
        <ul className="town-list">
          {lane.show.map((s) => (
            <li key={s.href}>
              <a className="account-link" href={s.href} target="_blank" rel="noreferrer">
                {s.label}
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="dx-note">Nothing made for this person yet.</p>
      )}

      {lane.taken.length || lane.pieces.length ? (
        <>
          <p className="town-sub">Already chosen here</p>
          {lane.taken.length === 0 && takenPieces.length === 0 ? <p className="dx-note">Nothing yet. Everything below is open.</p> : null}
          <ul className="town-list">
            {lane.taken.map((h) => (
              <li className="town-taken" key={h.id}>
                <span>
                  <b>{h.item}</b> · {h.holder} · {HOLDING_STATE_LABEL[h.state]}
                  {h.since ? ` · since ${day(h.since)}` : ""}
                  {h.note ? ` · ${h.note}` : ""}
                </span>
                <details className="town-edit">
                  <summary>Change</summary>
                  <form action={renameHolderAction} className="town-form">
                    <input type="hidden" name="town" value={town} />
                    <input type="hidden" name="lane" value={alone ? lane.id : ""} />
                    <input type="hidden" name="id" value={h.id} />
                    <label>
                      Who has it
                      <input name="holder" defaultValue={h.holder} required maxLength={160} autoComplete="off" />
                    </label>
                    <button type="submit" className="dx-btn dx-btn--primary">
                      Save name
                    </button>
                  </form>
                  <form action={releaseHoldingAction} className="town-form">
                    <input type="hidden" name="town" value={town} />
                    <input type="hidden" name="lane" value={alone ? lane.id : ""} />
                    <input type="hidden" name="id" value={h.id} />
                    <button type="submit" className="dx-btn">
                      They no longer have it: open it again
                    </button>
                  </form>
                </details>
              </li>
            ))}
          </ul>
          {lane.pieces.length ? (
            <ul className="town-pieces">
              {lane.pieces.map((p) => (
                <li className={p.takenBy ? "town-piece town-piece--taken" : "town-piece"} key={p.name}>
                  {p.name}
                  {p.takenBy ? <span> · taken by {p.takenBy}{p.since ? `, ${day(p.since)}` : ""}</span> : <span> · open</span>}
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : null}

      {lane.ready.length || lane.missing.length ? (
        <>
          <p className="town-sub">Before you go</p>
          <ul className="town-list">
            {lane.ready.map((r) => (
              <li key={r}>
                <span className="dx-tag">ready</span> {r}
              </li>
            ))}
            {lane.missing.map((m) => (
              <li key={m}>
                <span className="dx-tag dx-tag--warn">missing</span> {m}
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {lane.places.length ? (
        <details className="town-edit">
          <summary>
            {lane.places.length} {lane.id === "churches" ? "churches" : "places"} on file (your notes, not for handing over)
          </summary>
          <ul className="town-list">
            {lane.places.map((p) => (
              <li key={p.href}>
                <a className="account-link" href={p.href} target={p.href.startsWith("/") ? undefined : "_blank"} rel="noreferrer">
                  {p.name}
                </a>{" "}
                <span className="dx-note">{p.detail}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <details className="town-edit">
        <summary>Someone chose something, or cap this part</summary>
        <form action={addHoldingAction} className="town-form">
          <input type="hidden" name="town" value={town} />
          <input type="hidden" name="lane" value={lane.id} />
          <label>
            What they chose (a design, a piece, a product)
            <input name="item" required maxLength={160} autoComplete="off" />
          </label>
          <label>
            Who chose it
            <input name="holder" required maxLength={160} autoComplete="off" />
          </label>
          <label>
            How firm
            <select name="state" defaultValue="tentative">
              {HOLDING_STATES.map((s) => (
                <option value={s} key={s}>
                  {HOLDING_STATE_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Note (optional)
            <input name="note" maxLength={300} autoComplete="off" />
          </label>
          <button type="submit" className="dx-btn dx-btn--primary">
            Save, and grey it out here
          </button>
        </form>
        <form action={setLaneStatusAction} className="town-form">
          <input type="hidden" name="town" value={town} />
          <input type="hidden" name="lane" value={lane.id} />
          <input type="hidden" name="status" value={lane.capped ? "open" : "capped"} />
          {lane.capped ? null : (
            <label>
              Why it is capped (shown at the top of this part)
              <input name="note" maxLength={300} autoComplete="off" />
            </label>
          )}
          <button type="submit" className="dx-btn">
            {lane.capped ? "Open this part again" : "Cap this part for now"}
          </button>
        </form>
      </details>
    </section>
  );
}

export default async function TownPage({
  params,
  searchParams
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!(await canAccessEngineAdmin())) redirect("/");
  const { slug } = await params;
  const query = await searchParams;
  const page = await loadTownPage(slug);
  if (!page) notFound();

  const wanted = typeof query.lane === "string" && isLaneId(query.lane) ? query.lane : null;
  const lanes = wanted ? page.lanes.filter((l) => l.id === wanted) : page.lanes;
  const { town } = page;

  return (
    <main className="shell">
      <section className="panel">
        <p className="dx-label">
          <Link className="account-link" href="/towns">
            Towns
          </Link>
        </p>
        <h1 className="dx-display">
          {town.name}, <em>{town.state}</em>
        </h1>
        <p className="dx-lede">
          Pick who you are with. Only that part shows, with only their links.
          {page.onPresence ? " This town is live on Presence." : ""}
        </p>
        <p className="town-lanes">
          <Link className={wanted ? "town-chip" : "town-chip town-chip--on"} href={`/towns/${town.slug}`}>
            Everything
          </Link>
          {page.lanes.map((lane) => (
            <Link className={wanted === lane.id ? "town-chip town-chip--on" : "town-chip"} href={`/towns/${town.slug}?lane=${lane.id}`} key={lane.id}>
              {lane.label}
              {lane.capped ? " (capped)" : ""}
            </Link>
          ))}
        </p>
        {!page.sheetRead ? <p className="town-cap">The other apps could not be read just now. People, links and counts below may be missing. Try again in a minute.</p> : null}
        {!page.giftsRead ? <p className="dx-note">The visitor-gift list could not be read just now, so church gifts are not shown.</p> : null}
        <p className="dx-note">
          To log a visit or a call, use{" "}
          <Link className="account-link" href={`/crm?q=${encodeURIComponent(town.name)}`}>
            People &amp; places
          </Link>
          .
        </p>
      </section>

      {lanes.map((lane) => (
        <Lane lane={lane} town={town.slug} alone={Boolean(wanted)} key={lane.id} />
      ))}
    </main>
  );
}
