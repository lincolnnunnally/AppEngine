import { loadOwnerDeck } from "@/lib/engine/owner-deck";
import { dollars, loadRecurringSummary, loadStripeSummary, type StripeSummary } from "@/lib/engine/stripe-summary";
import { loadSiteTraffic, SITE_TRAFFIC_STARTED } from "@/lib/engine/site-traffic";
import { loadRevenueDetail } from "@/lib/engine/revenue-detail";
import { buildWeeklyGoal, type WeeklyGoalReport } from "@/lib/engine/weekly-revenue-goal";
import { BusinessExplorer, type DeckRevenue } from "@/components/engine/business-explorer";
import { WeeklyGoalGlance } from "@/components/engine/weekly-goal-panel";
import { crmFollowUpCount } from "@/lib/engine/lpl-crm";
import { readSparkGlance, type SparkGlance } from "@/lib/engine/lpl-ops-stats";
import type { DeckApp } from "@/lib/engine/owner-deck";
import { listOwnerTasks } from "@/lib/engine/owner-tasks";
import { countTasks, isActiveStatus, PRIORITY_LABEL, type OwnerTask, taskLinkLabel } from "@/lib/engine/owner-tasks-core";
import { loadToolbox } from "@/lib/engine/owner-toolbox";
import { isExternal, pinnedTools } from "@/lib/engine/owner-toolbox-core";

// Second thing on the desk: the tools you reach for mid-conversation, one tap
// each. The full shelf, with search, is /tools.
function OwnerToolsStrip() {
  const toolbox = loadToolbox();
  const pinned = pinnedTools(toolbox);
  return (
    <section className="panel" id="tools">
      <p className="dx-label">Your tools</p>
      <p className="owner-todo-actions">
        {pinned.map((tool) => (
          <a
            key={tool.id}
            className="dx-btn"
            href={tool.url}
            title={tool.does}
            target={isExternal(tool.url) ? "_blank" : undefined}
            rel={isExternal(tool.url) ? "noreferrer" : undefined}
          >
            {tool.name}
          </a>
        ))}
        <a className="dx-btn dx-btn--primary" href="/tools">
          Every tool ({toolbox.tools.length}) →
        </a>
      </p>
    </section>
  );
}

// The first thing on the desk: what only Lincoln can do. Top five, blockers
// first, each one click from the place to do it. The full list is /tasks.
function OwnerToDoPanel({ tasks, nameFor }: { tasks: OwnerTask[]; nameFor: (slug: string) => string }) {
  const active = tasks.filter((task) => isActiveStatus(task.status));
  const counts = countTasks(tasks);
  if (active.length === 0) {
    return (
      <section className="panel" id="todo">
        <p className="dx-label">Your to-do</p>
        <p className="dx-note">
          Nothing is waiting on you. When an agent needs you, it shows up here and on{" "}
          <a className="account-link" href="/tasks">
            To do
          </a>
          .
        </p>
      </section>
    );
  }
  return (
    <section className={`panel${counts.blockers ? " owner-todo-panel--alert" : ""}`} id="todo">
      <p className="dx-label">
        Your to-do — {counts.open + counts.waiting} waiting on you
        {counts.blockers ? ` · ${counts.blockers} blocking` : ""}
      </p>
      {/* Only the top five show here, so a task further down can't be found by
          looking. Searching hands off to the full list. */}
      <form className="owner-todo-find" action="/tasks#list" method="get" role="search">
        <input
          className="biz-search desk-input"
          type="search"
          name="q"
          placeholder={`Find any of the ${counts.open + counts.waiting} — facebook, dns, stripe…`}
          aria-label="Find a task"
          autoComplete="off"
        />
        <button className="dx-btn" type="submit">
          Find
        </button>
      </form>
      {/* Each row opens where it sits. The glance stays a glance, but the ask
          carries its own instructions: what it unblocks, the steps, and the
          place to do it. Sending the owner to a bare link without telling him
          what to do there is how a to-do list becomes a list of riddles.

          Five slots, not the generic dx-row's four: index, priority, title,
          app, and the open/close hint. On the shared four-column grid the
          action wrapped onto a line of its own and the oversized label track
          left a gap before every title. */}
      {active.slice(0, 5).map((task, index) => (
        <details className="owner-todo-item" key={task.id}>
          <summary className="dx-row owner-todo-row">
            <span className="dx-index">{String(index + 1).padStart(2, "0")}</span>
            <span className={task.priority === "blocker" ? "dx-tag dx-tag--alert" : task.priority === "recommended" ? "dx-tag dx-tag--warn" : "dx-tag"}>
              {task.status === "waiting" ? "Waiting" : PRIORITY_LABEL[task.priority]}
            </span>
            <b className="owner-todo-title">{task.title}</b>
            <span className="dx-note owner-todo-app">{task.appSlug === "ecosystem" ? "All apps" : nameFor(task.appSlug)}</span>
            <span className="owner-todo-how">How</span>
          </summary>
          <div className="owner-todo-body">
            {task.why ? <p className="owner-todo-why">{task.why}</p> : null}
            {task.steps.length ? (
              <ol className="owner-task-steps">
                {task.steps.map((step, stepIndex) => (
                  <li key={stepIndex}>{step}</li>
                ))}
              </ol>
            ) : (
              <p className="dx-note">
                No steps were recorded for this one. Open{" "}
                <a className="account-link" href="/tasks">
                  To do
                </a>{" "}
                for everything the asking agent sent.
              </p>
            )}
            <p className="owner-todo-actions">
              {task.link ? (
                <a
                  className="dx-btn dx-btn--primary"
                  href={task.link}
                  target={task.link.startsWith("/") ? undefined : "_blank"}
                  rel="noreferrer"
                >
                  {taskLinkLabel(task.link)}
                </a>
              ) : null}
              <a className="dx-btn" href={`/tasks#${encodeURIComponent(task.id)}`}>
                Mark it done →
              </a>
            </p>
            <p className="dx-note owner-todo-source">
              Asked by {task.requestedBy || "an agent"}
              {task.source ? ` · ${task.source}` : ""}
            </p>
          </div>
        </details>
      ))}
      <p className="owner-todo-more">
        <a className="dx-btn dx-btn--primary" href="/tasks">
          Open the full list{active.length > 5 ? ` (${active.length - 5} more)` : ""} →
        </a>
      </p>
    </section>
  );
}

// Internal business desk. Money, people, help, and a table you can search
// and sort. Factory language stays on /start.
//
// Rule for this page: nothing states a number without offering the place that
// number came from. A figure with no destination is a dead end the owner has to
// reconstruct by hand, which is the thing this desk exists to stop.

// The chip filters the explorer already understands. ?apps= is matched against
// these first, then against a family id, and anything else is treated as a
// search term — so every link that lands here arrives pre-filtered.
const VIEW_KEYS = ["all", "live", "money", "growing", "help", "quiet", "doors"] as const;
type ViewKey = (typeof VIEW_KEYS)[number];

function isViewKey(value: string): value is ViewKey {
  return (VIEW_KEYS as readonly string[]).includes(value);
}

function figure(value: number | null | undefined) {
  return typeof value === "number" ? String(value) : "—";
}

function cardNumbers(app: DeckApp, spark: SparkGlance | null): { label: string; value: string }[] {
  if (app.slug === "spark-of-hope") {
    if (!spark || [spark.scans, spark.visits, spark.shares, spark.notes, spark.storiesWaiting].every((value) => value == null)) {
      return [];
    }
    return [
      { label: "scans", value: figure(spark.scans) },
      { label: "visits", value: figure(spark.visits) },
      { label: "shares", value: figure(spark.shares) },
      { label: "notes", value: figure(spark.notes) },
      { label: "stories waiting", value: figure(spark.storiesWaiting) }
    ];
  }
  const numbers: { label: string; value: string }[] = [];
  if (typeof app.users === "number") numbers.push({ label: "people", value: String(app.users) });
  if (typeof app.newUsers7d === "number") numbers.push({ label: "new, 7 days", value: String(app.newUsers7d) });
  if (typeof app.ticketsOpen === "number") numbers.push({ label: "open", value: String(app.ticketsOpen) });
  if (typeof app.ordersRecent === "number") numbers.push({ label: "orders, 30 days", value: String(app.ordersRecent) });
  return numbers.slice(0, 4);
}

function YourAppsGrid({ apps, spark }: { apps: DeckApp[]; spark: SparkGlance | null }) {
  const live = apps.filter((app) => app.status === "live");
  return (
    <section className="panel" id="your-apps">
      <p className="dx-label">Your apps</p>
      <h2 className="dx-display">Open any admin.</h2>
      <div className="owner-app-grid">
        {live.map((app) => {
          const numbers = cardNumbers(app, spark);
          return (
            <article className="owner-app-card" id={app.slug} key={app.slug}>
              <h3>{app.name}</h3>
              {numbers.length ? (
                <ul className="owner-app-numbers">
                  {numbers.map((item) => (
                    <li key={item.label}>
                      <strong>{item.value}</strong> {item.label}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="dx-note">no numbers yet</p>
              )}
              <p className="dx-app-actions">
                {app.adminUrl ? (
                  <a className="dx-btn dx-btn--primary" href={app.adminUrl}>
                    Open admin
                  </a>
                ) : (
                  <span className="dx-note">No admin yet</span>
                )}
                {app.url ? (
                  <a className="dx-btn" href={app.url}>
                    Public site
                  </a>
                ) : null}
              </p>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function MoneyStrip({ stripe, weekly }: { stripe: StripeSummary; weekly: WeeklyGoalReport }) {
  if (stripe.state === "ok") {
    return (
      <div className="dx-stat-grid">
        <WeeklyGoalGlance report={weekly} />
        <a className="dx-stat dx-stat--lime" href="/reports/money">
          <strong>
            {dollars(stripe.revenue30d)}
            {stripe.truncated ? "+" : ""}
          </strong>
          <span>revenue, 30 days</span>
          <p>
            {stripe.charges30d}
            {stripe.truncated ? "+" : ""} payment{stripe.charges30d === 1 ? "" : "s"}
            {stripe.otherCurrencies.length ? ` · non-USD not included` : ""} → the money report
          </p>
        </a>
        <a className="dx-stat dx-stat--cyan" href="/reports/money#accounts">
          <strong>{dollars(stripe.available)}</strong>
          <span>available now</span>
          <p>{stripe.currency} · which account holds it →</p>
        </a>
        <a className="dx-stat" href="/reports/money#accounts">
          <strong>{dollars(stripe.pending)}</strong>
          <span>on the way to the bank</span>
          <p>pending payout →</p>
        </a>
      </div>
    );
  }
  if (stripe.state === "no_key") {
    return (
      <>
        <div className="dx-stat-grid">
          <WeeklyGoalGlance report={weekly} />
        </div>
        <p className="dx-note">
          Money is dark until a Stripe key is in{" "}
          <a className="account-link" href="/integrations">
            Keys
          </a>
          . We will not invent a revenue number.
        </p>
      </>
    );
  }
  if (stripe.state === "denied") {
    return (
      <p className="dx-note">
        The Stripe key cannot read balance and charges. Give it Read on those two and money lights up. ({stripe.message})
      </p>
    );
  }
  return <p className="dx-note">Stripe could not be read just now: {stripe.message}</p>;
}

export async function OwnerCommandDeck({ userKey, appsFilter }: { userKey: string | null; appsFilter?: string }) {
  const [deck, stripe, detail, followUps, recurring, traffic, ownerTasks, spark] = await Promise.all([
    loadOwnerDeck(),
    loadStripeSummary(userKey),
    loadRevenueDetail(userKey),
    crmFollowUpCount(),
    loadRecurringSummary(userKey),
    loadSiteTraffic(),
    listOwnerTasks().catch(() => [] as OwnerTask[]),
    readSparkGlance().catch(() => null)
  ]);
  const appNames = new Map(deck.apps.map((app) => [app.slug, app.name]));
  const nameFor = (slug: string) => appNames.get(slug) || slug;
  const weekly = buildWeeklyGoal(detail);
  const actItems = deck.attention.filter((item) => item.severity === "act");
  const watchItems = deck.attention.filter((item) => item.severity === "watch");
  const ordersAcross = deck.apps.reduce((sum, app) => sum + (app.ordersRecent ?? 0), 0);
  const growing = deck.apps.filter((app) => app.growth === "up").length;
  const doorCount = deck.apps.filter((app) => app.adminUrl).length;

  // Money per app, keyed by revenue stream. Only real, classified charges —
  // an app with no classifier gets no figure rather than a $0.
  const revenueBySlug: Record<string, DeckRevenue> = {};
  if (stripe.state === "ok") {
    for (const stream of stripe.streams) {
      if (stream.slug) {
        revenueBySlug[stream.slug] = { revenue30d: stream.revenue30d, charges30d: stream.charges30d };
      }
    }
  }

  const requested = (appsFilter ?? "").trim();
  const initialView: ViewKey = isViewKey(requested) ? requested : "all";
  const initialFamily = deck.families.some((family) => family.id === requested) ? requested : "";
  const initialQuery = initialView === "all" && !initialFamily ? requested : "";

  const familyRollup = deck.families
    .filter((family) => family.id !== "parked" && family.id !== "factory")
    .map((family) => {
      const members = deck.apps.filter((app) => app.family === family.id);
      const people = members.reduce((sum, app) => sum + (app.users ?? 0), 0);
      const help = members.reduce((sum, app) => sum + app.inboxOpen + (app.ticketsOpen ?? 0), 0);
      const orders = members.reduce((sum, app) => sum + (app.ordersRecent ?? 0), 0);
      const live = members.filter((app) => app.status === "live").length;
      // A rollup adds only the apps that report. Saying how many did keeps the
      // total from reading as "the whole family", which it is not.
      const reporting = members.filter((app) => app.reporting).length;
      return { ...family, people, help, orders, live, reporting, total: members.length };
    });
  const rolledUp = familyRollup.reduce((sum, family) => sum + family.total, 0);
  const outsideRollup = deck.apps.length - rolledUp;

  return (
    <main className="shell wide-shell">
      <YourAppsGrid apps={deck.apps} spark={spark} />
      <OwnerToDoPanel tasks={ownerTasks} nameFor={nameFor} />
      <OwnerToolsStrip />
      <section className="panel biz-hero">
        <p className="dx-label">United Under God — the businesses</p>
        <h1 className="dx-display">
          How the work is <em>doing</em>.
        </h1>
        <p className="dx-lede">
          Money, people, and who needs a hand — across every live expression. Search and sort the table, open a row to
          drill in, and step straight into any app&apos;s own admin.
        </p>
        <p className="dx-note">
          {deck.apps.length} businesses on the deck · {deck.liveCount} live · {doorCount} with an admin door
          {deck.factsAsOf ? ` · roster facts as of ${deck.factsAsOf.slice(0, 10)}` : ""}
          {deck.opsCheckedAt
            ? ` · numbers checked ${deck.opsCheckedAt.slice(0, 16).replace("T", " ")}`
            : " · ops snapshot unavailable"}
        </p>
        <MoneyStrip stripe={stripe} weekly={weekly} />
        {stripe.state === "ok" ? (
          <div className="dx-table-wrap dx-inset">
            <table className="dx-table">
              <thead>
                <tr>
                  <th>Revenue stream</th>
                  <th>30 days</th>
                  <th>Payments</th>
                  <th>How we knew</th>
                </tr>
              </thead>
              <tbody>
                {stripe.streams.map((stream) => (
                  <tr key={stream.id}>
                    <td>
                      <a className="biz-name" href={`/reports/money?stream=${stream.id}`}>
                        {stream.label}
                      </a>
                      {stream.slug ? (
                        <div className="dx-domain">
                          <a className="dx-cell-link" href={`/apps/${stream.slug}`}>
                            open the business →
                          </a>
                        </div>
                      ) : null}
                    </td>
                    <td className="dx-mono">{stream.charges30d ? dollars(stream.revenue30d) : "no labeled charges"}</td>
                    <td className="dx-mono">{stream.charges30d || "—"}</td>
                    <td className="dx-note">{stream.evidence}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="dx-note dx-inset-note">
              Only charges this Stripe key can read. A stream with no labeled charges is not $0 — it means the charge
              did not name that app.{" "}
              <a className="account-link" href="/reports/money">
                Open the money report
              </a>{" "}
              for each service and Stripe account.
            </p>
          </div>
        ) : null}
        <div className="dx-stat-grid dx-inset">
          <a className="dx-stat dx-stat--cyan" href="/reports">
            <strong>{deck.usersAcrossApps ?? "—"}</strong>
            <span>people we can see</span>
            <p>
              {deck.reportingApps} of {deck.apps.length} reporting · {deck.liveCount} live → every app, one line
            </p>
          </a>
          <a className={`dx-stat ${deck.openTickets ? "dx-stat--pink" : ""}`} href="/inbox">
            <strong>{deck.openTickets}</strong>
            <span>people waiting</span>
            <p>{deck.openTickets ? "open the inbox →" : "inbox is clear →"}</p>
          </a>
          <a className={`dx-stat ${followUps ? "dx-stat--lime" : ""}`} href="/crm">
            <strong>{followUps ?? "—"}</strong>
            <span>follow-ups today</span>
            <p>{followUps === null ? "people & places — not connected" : "people & places →"}</p>
          </a>
          <a className={`dx-stat ${recurring.state === "ok" && recurring.payingCustomers ? "dx-stat--lime" : ""}`} href="/reports#customers">
            <strong>{recurring.state === "ok" ? recurring.payingCustomers.toLocaleString("en-US") : "—"}</strong>
            <span>paying customers</span>
            <p>
              {recurring.state === "ok"
                ? `${dollars(recurring.mrrCents)}/mo recurring →`
                : "subscriptions not reporting yet"}
            </p>
          </a>
          <a className="dx-stat dx-stat--cyan" href="/reports#websites">
            <strong>{traffic.state === "ok" ? traffic.totals.visits.toLocaleString("en-US") : "—"}</strong>
            <span>customer site views, 30 days</span>
            <p>
              {traffic.state === "ok"
                ? traffic.totals.visits
                  ? `${traffic.totals.fromGoogle.toLocaleString("en-US")} from Google →`
                  : `counting since ${SITE_TRAFFIC_STARTED}`
                : "visits not reporting yet"}
            </p>
          </a>
          <a className="dx-stat" href="/?apps=money#explore">
            <strong>{ordersAcross || "—"}</strong>
            <span>orders, 30 days</span>
            <p>from apps that report orders →</p>
          </a>
          <a className={`dx-stat ${actItems.length ? "dx-stat--pink" : ""}`} href="#attention">
            <strong>{actItems.length}</strong>
            <span>need a next step</span>
            <p>{growing ? `${growing} growing this week →` : "no growth signal yet →"}</p>
          </a>
        </div>
      </section>

      {familyRollup.length > 0 ? (
        <section className="panel">
          <p className="dx-label">By family</p>
          <div className="dx-table-wrap">
            <table className="dx-table">
              <thead>
                <tr>
                  <th>Family</th>
                  <th>Live</th>
                  <th>People</th>
                  <th>Orders 30d</th>
                  <th>Help</th>
                </tr>
              </thead>
              <tbody>
                {familyRollup.map((family) => {
                  const href = `/?apps=${encodeURIComponent(family.id)}#explore`;
                  return (
                    <tr key={family.id} className="biz-row">
                      <td>
                        <a className="biz-name" href={href}>
                          {family.label}
                        </a>
                      </td>
                      <td className="dx-mono">
                        <a className="dx-cell-link" href={href}>
                          {family.live}/{family.total}
                        </a>
                      </td>
                      <td className="dx-mono">
                        <a
                          className="dx-cell-link"
                          href={href}
                          title={`${family.reporting} of ${family.total} report usage`}
                        >
                          {family.people || "—"}
                        </a>
                      </td>
                      <td className="dx-mono">
                        <a className="dx-cell-link" href={href}>
                          {family.orders || "—"}
                        </a>
                      </td>
                      <td className="dx-mono">
                        <a className="dx-cell-link" href={href}>
                          {family.help || "—"}
                        </a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="dx-note">
            A family total adds only the apps that report, so it is a floor, not the whole family.
            {outsideRollup > 0 ? (
              <>
                {" "}
                {outsideRollup} {outsideRollup === 1 ? "app sits" : "apps sit"} outside these families (the factory
                itself and parked entries) —{" "}
                <a className="account-link" href="#explore">
                  every one of them is in the table below
                </a>
                .
              </>
            ) : null}
          </p>
        </section>
      ) : null}

      <section className="panel" id="explore">
        <p className="dx-label">Explore the businesses</p>
        <BusinessExplorer
          apps={deck.apps}
          families={deck.families}
          revenueBySlug={revenueBySlug}
          revenueReadable={stripe.state === "ok"}
          initialView={initialView}
          initialFamily={initialFamily}
          initialQuery={initialQuery}
        />
      </section>

      {actItems.length > 0 ? (
        <section className="panel" id="attention">
          <p className="dx-label">Needs a next step — {actItems.length}</p>
          {actItems.map((item, index) => (
            <p className="dx-row" key={`${item.appName}-${index}`}>
              <span className="dx-index">{String(index + 1).padStart(2, "0")}</span>
              {item.slug ? (
                <a className="biz-name" href={`/apps/${item.slug}`}>
                  {item.appName}
                </a>
              ) : (
                <b>{item.appName}</b>
              )}
              <span className="dx-note">
                {item.finding} — {item.action}
              </span>
              {item.link ? (
                <a className="account-link" href={item.link}>
                  Fix it →
                </a>
              ) : null}
            </p>
          ))}
        </section>
      ) : null}

      {watchItems.length > 0 ? (
        <section className="panel" id="watch">
          <details className="dx-fold">
            <summary className="dx-label">Worth watching — {watchItems.length}</summary>
            {watchItems.map((item, index) => (
              <p className="dx-row" key={`${item.appName}-watch-${index}`}>
                <span className="dx-index">{String(index + 1).padStart(2, "0")}</span>
                {item.slug ? (
                  <a className="biz-name" href={`/apps/${item.slug}`}>
                    {item.appName}
                  </a>
                ) : (
                  <b>{item.appName}</b>
                )}
                <span className="dx-note">
                  {item.finding} — {item.action}
                </span>
                {item.link ? (
                  <a className="account-link" href={item.link}>
                    Open →
                  </a>
                ) : null}
              </p>
            ))}
          </details>
        </section>
      ) : null}

      <p className="dx-note">
        {stripe.state === "ok"
          ? "Revenue is the Stripe account we can read, split only as far as the charges name an app. Orders are what each app reports. A dash means we do not have that number yet."
          : "A dash means we do not have that number yet. Nothing here is invented."}
      </p>
    </main>
  );
}
