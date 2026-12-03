import { redirect } from "next/navigation";
import { canAccessEngineAdmin } from "@/lib/auth/access";
import { getPortfolioUrlStatusBoard } from "@/lib/engine/portfolio-url-status";
import { loadToolbox } from "@/lib/engine/owner-toolbox";
import {
  AUDIENCE_LABEL,
  groupByJob,
  isExternal,
  searchTools,
  STATE_LABEL,
  type OwnerTool
} from "@/lib/engine/owner-toolbox-core";

export const dynamic = "force-dynamic";

// Your tools: everything you open yourself, grouped by the job you are doing.
// The list is source-of-truth/owner-toolbox.json; agents add to it when they
// build something you can use (source-of-truth/owner-toolbox.md).

function ToolRow({ tool, appName, twin }: { tool: OwnerTool; appName: string; twin: OwnerTool | null }) {
  const external = isExternal(tool.url);
  return (
    <details className="owner-todo-item" id={tool.id}>
      <summary className="dx-row owner-todo-row">
        <span className={tool.state === "live" ? "dx-tag" : tool.state === "partial" ? "dx-tag dx-tag--warn" : "dx-tag dx-tag--alert"}>
          {STATE_LABEL[tool.state]}
        </span>
        <b className="owner-todo-title">{tool.name}</b>
        <span className="dx-note owner-todo-app">{tool.does}</span>
        <span className="owner-todo-how">How</span>
      </summary>
      <div className="owner-todo-body">
        {tool.useIt ? <p className="owner-todo-why">{tool.useIt}</p> : null}
        <p className="owner-todo-actions">
          <a
            className="dx-btn dx-btn--primary"
            href={tool.url}
            target={external ? "_blank" : undefined}
            rel={external ? "noreferrer" : undefined}
          >
            Open {tool.name} →
          </a>
          {appName ? (
            <a className="dx-btn" href={`/apps/${encodeURIComponent(tool.app)}`}>
              Part of {appName}
            </a>
          ) : null}
        </p>
        <p className="dx-note owner-todo-source">
          {AUDIENCE_LABEL[tool.audience]} · {tool.url.replace(/^https:\/\//, "")}
          {tool.verifiedOn ? ` · link checked ${tool.verifiedOn}` : ""}
          {twin ? (
            <>
              {" "}· same job for a different audience:{" "}
              <a className="account-link" href={`#${twin.id}`}>
                {twin.name}
              </a>
            </>
          ) : null}
        </p>
      </div>
    </details>
  );
}

export default async function ToolsPage({
  searchParams
}: {
  searchParams: Promise<{ q?: string; job?: string }>;
}) {
  if (!(await canAccessEngineAdmin())) redirect("/");
  const params = await searchParams;
  const query = (params.q || "").trim().slice(0, 120);
  const jobFilter = (params.job || "").trim();

  const toolbox = loadToolbox();
  const board = getPortfolioUrlStatusBoard();
  const names = new Map(board.entries.map((entry) => [entry.slug, entry.appName]));
  const byId = new Map(toolbox.tools.map((tool) => [tool.id, tool]));
  const twinOf = (tool: OwnerTool): OwnerTool | null => {
    if (tool.sameJobAs) return byId.get(tool.sameJobAs) ?? null;
    return toolbox.tools.find((other) => other.sameJobAs === tool.id) ?? null;
  };

  const found = searchTools(toolbox, query).filter((tool) => !jobFilter || tool.job === jobFilter);
  const groups = groupByJob(toolbox, found);
  const liveCount = toolbox.tools.filter((tool) => tool.state === "live").length;

  return (
    <main className="shell">
      <section className="panel">
        <p className="dx-label">Tools</p>
        <h1 className="dx-display">
          The things you <em>pick up and use</em>.
        </h1>
        <p className="dx-lede">
          Grade someone&rsquo;s website, show a town its report, find people to call. Each one opens in a click. The
          apps themselves live on{" "}
          <a className="account-link" href="/#explore">
            Businesses
          </a>
          ; what only you can do lives on{" "}
          <a className="account-link" href="/tasks">
            To do
          </a>
          .
        </p>

        <form className="owner-task-search" action="/tools" method="get" role="search">
          {jobFilter ? <input type="hidden" name="job" value={jobFilter} /> : null}
          <label className="owner-task-search-label" htmlFor="tool-search">
            Find a tool
          </label>
          <input
            id="tool-search"
            className="biz-search desk-input"
            type="search"
            name="q"
            defaultValue={query}
            placeholder="grade, website, church, town, prospects…"
            autoComplete="off"
          />
          <button className="dx-btn dx-btn--primary" type="submit">
            Search
          </button>
        </form>

        <div className="dx-chips" style={{ marginTop: 16 }}>
          <a className={`dx-chip${!jobFilter ? " dx-chip--active" : ""}`} href={query ? `/tools?q=${encodeURIComponent(query)}` : "/tools"}>
            Every job <strong>{liveCount}</strong>
          </a>
          {toolbox.jobs.map((job) => {
            const count = toolbox.tools.filter((tool) => tool.job === job.id).length;
            if (!count) return null;
            const href = `/tools?job=${encodeURIComponent(job.id)}${query ? `&q=${encodeURIComponent(query)}` : ""}`;
            return (
              <a key={job.id} className={`dx-chip${jobFilter === job.id ? " dx-chip--active" : ""}`} href={href}>
                {job.label} <strong>{count}</strong>
              </a>
            );
          })}
        </div>
      </section>

      {groups.length === 0 ? (
        <section className="panel">
          <p className="dx-note">
            Nothing matches &ldquo;{query}&rdquo;.{" "}
            <a className="account-link" href="/tools">
              Show every tool
            </a>{" "}
            or search the{" "}
            <a className="account-link" href={`/?apps=${encodeURIComponent(query)}#explore`}>
              apps
            </a>
            .
          </p>
        </section>
      ) : (
        groups.map(({ job, tools }) => (
          <section className="panel" key={job.id} id={`job-${job.id}`}>
            <p className="dx-label">{job.label}</p>
            {job.hint ? <p className="dx-note">{job.hint}</p> : null}
            {tools.map((tool) => (
              <ToolRow key={tool.id} tool={tool} appName={names.get(tool.app) || ""} twin={twinOf(tool)} />
            ))}
          </section>
        ))
      )}

      {toolbox.errors.length ? (
        <section className="panel">
          <p className="dx-label">Problems in the tool list</p>
          <p className="dx-note">
            These rows in source-of-truth/owner-toolbox.json were skipped. An agent can fix them; you don&rsquo;t need to.
          </p>
          {toolbox.errors.map((error) => (
            <p className="dx-note" key={error}>
              {error}
            </p>
          ))}
        </section>
      ) : null}
    </main>
  );
}
