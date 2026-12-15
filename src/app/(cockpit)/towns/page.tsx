import Link from "next/link";
import { redirect } from "next/navigation";
import { canAccessEngineAdmin } from "@/lib/auth/access";
import { loadTownList } from "@/lib/engine/towns";
import { laneSummary } from "@/lib/engine/towns-core";
import { addTownAction } from "./actions";

// Towns (owner, 2026-12-15): one page per town, so a trip covers everything we have there, and each
// person he meets is shown only their own part. This list is the way in.
export const dynamic = "force-dynamic";

export default async function TownsPage() {
  if (!(await canAccessEngineAdmin())) redirect("/");
  const towns = await loadTownList();

  return (
    <main className="shell">
      <section className="panel">
        <p className="dx-label">Towns</p>
        <h1 className="dx-display">
          One town, <em>one trip</em>.
        </h1>
        <p className="dx-lede">
          Each town page is split by who decides: the city office, the visitor center, churches, schools and businesses. Open one part on its
          own when you are with that person. What a place has already chosen is greyed out, so the same thing is not sold twice in one town.
        </p>
      </section>

      <section className="panel">
        {towns.length === 0 ? <p className="dx-note">No towns yet.</p> : null}
        {towns.map(({ town, lanes, sheetRead }) => (
          <div className="inbox-card" key={town.slug}>
            <h3>
              <Link className="account-link" href={`/towns/${town.slug}`}>
                {town.name}, {town.state}
              </Link>
            </h3>
            {town.county ? <p className="dx-note">{town.county}</p> : null}
            {!sheetRead ? <p className="dx-note">The other apps could not be read just now, so this may look emptier than it is.</p> : null}
            <p className="town-lanes">
              {lanes.map((lane) => {
                const summary = laneSummary(lane);
                return (
                  <Link className={`town-chip town-chip--${summary.replace(/\s+/g, "-")}`} href={`/towns/${town.slug}?lane=${lane.id}`} key={lane.id}>
                    {lane.label}: <b>{summary}</b>
                  </Link>
                );
              })}
            </p>
          </div>
        ))}
      </section>

      <section className="panel">
        <details>
          <summary className="dx-label">Add a town</summary>
          <form action={addTownAction} className="town-form">
            <label>
              Town
              <input name="name" required maxLength={80} autoComplete="off" />
            </label>
            <label>
              State (two letters)
              <input name="state" required maxLength={2} defaultValue="GA" autoComplete="off" />
            </label>
            <label>
              County (optional, like Toombs County)
              <input name="county" maxLength={80} autoComplete="off" />
            </label>
            <button type="submit" className="dx-btn dx-btn--primary">
              Add town
            </button>
          </form>
        </details>
      </section>
    </main>
  );
}
