// The owner's toolbox: the tools Lincoln opens himself, mid-conversation or to
// run the businesses — "grade this person's website", "show this town its
// report", "find churches to call". Apps live on the desk home ("/"); this is
// the shelf of things you pick up and use.
//
// Why it exists (owner, 2026-12-03): a website grader was built, deployed and
// working, and on the day he needed it he could not find it. A tool nobody can
// find is a tool we do not have. Agents who build an owner-usable tool add it
// to source-of-truth/owner-toolbox.json (see source-of-truth/owner-toolbox.md).
//
// Pure functions only, so node --test can load this without Next.

export const TOOL_STATES = ["live", "partial", "parked"] as const;
export type ToolState = (typeof TOOL_STATES)[number];

export const TOOL_AUDIENCES = ["public", "owner"] as const;
export type ToolAudience = (typeof TOOL_AUDIENCES)[number];

export type ToolJob = {
  id: string;
  label: string; // the job in Lincoln's words: "Grade someone's website"
  hint: string; // one line: when you reach for this shelf
};

export type OwnerTool = {
  id: string;
  name: string; // what the product calls it
  job: string; // ToolJob.id
  does: string; // one plain sentence
  useIt: string; // how to use it with a person in front of you
  url: string; // where it opens (https:// or a dashboard path like /tasks)
  audience: ToolAudience; // public = you can send the link; owner = only you
  state: ToolState;
  app: string; // portfolio slug that owns it ("" when none)
  pinned: boolean; // shown as a one-tap button on the desk home
  sameJobAs: string; // id of the tool that does the same job for another audience ("" when none)
  verifiedOn: string; // YYYY-MM-DD the link was last opened and worked
};

export type ToolboxFile = {
  jobs: ToolJob[];
  tools: OwnerTool[];
  errors: string[];
};

export const STATE_LABEL: Record<ToolState, string> = {
  live: "Live",
  partial: "Partly built",
  parked: "Parked"
};

export const AUDIENCE_LABEL: Record<ToolAudience, string> = {
  public: "You can send this link",
  owner: "Only you"
};

function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function isSafeUrl(url: string): boolean {
  return url.startsWith("https://") || (url.startsWith("/") && !url.startsWith("//"));
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Reads the JSON file's shape. Bad rows are skipped and named, never silent. */
export function parseToolboxFile(raw: unknown): ToolboxFile {
  const errors: string[] = [];
  const root = (raw && typeof raw === "object" ? raw : {}) as { jobs?: unknown; tools?: unknown };
  const jobs: ToolJob[] = [];
  const jobIds = new Set<string>();
  for (const [index, item] of (Array.isArray(root.jobs) ? root.jobs : []).entries()) {
    const row = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
    const job = { id: str(row.id), label: str(row.label), hint: str(row.hint) };
    if (!job.id || !job.label) {
      errors.push(`jobs[${index}] needs an id and a label.`);
      continue;
    }
    if (jobIds.has(job.id)) {
      errors.push(`jobs[${index}] repeats the id "${job.id}".`);
      continue;
    }
    jobIds.add(job.id);
    jobs.push(job);
  }

  const tools: OwnerTool[] = [];
  const toolIds = new Set<string>();
  for (const [index, item] of (Array.isArray(root.tools) ? root.tools : []).entries()) {
    const row = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
    const tool: OwnerTool = {
      id: str(row.id),
      name: str(row.name),
      job: str(row.job),
      does: str(row.does),
      useIt: str(row.useIt),
      url: str(row.url),
      audience: (TOOL_AUDIENCES as readonly string[]).includes(str(row.audience)) ? (str(row.audience) as ToolAudience) : "owner",
      state: (TOOL_STATES as readonly string[]).includes(str(row.state)) ? (str(row.state) as ToolState) : "live",
      app: str(row.app),
      pinned: row.pinned === true,
      sameJobAs: str(row.sameJobAs),
      verifiedOn: str(row.verifiedOn)
    };
    const where = tool.id ? `tool "${tool.id}"` : `tools[${index}]`;
    const problems: string[] = [];
    if (!tool.id) problems.push("an id");
    if (!tool.name) problems.push("a name");
    if (!tool.does) problems.push("a one-line 'does'");
    if (!jobIds.has(tool.job)) problems.push(`a job that exists (got "${tool.job}")`);
    if (!isSafeUrl(tool.url)) problems.push("a url starting with https:// or /");
    if (problems.length) {
      errors.push(`${where} needs ${problems.join(", ")}.`);
      continue;
    }
    if (toolIds.has(tool.id)) {
      errors.push(`${where} is listed twice.`);
      continue;
    }
    if (tool.verifiedOn && !DAY.test(tool.verifiedOn)) {
      errors.push(`${where} has verifiedOn "${tool.verifiedOn}"; use YYYY-MM-DD.`);
      tool.verifiedOn = "";
    }
    toolIds.add(tool.id);
    tools.push(tool);
  }
  for (const tool of tools) {
    if (tool.sameJobAs && !toolIds.has(tool.sameJobAs)) {
      errors.push(`tool "${tool.id}" points sameJobAs at "${tool.sameJobAs}", which is not on the list.`);
      tool.sameJobAs = "";
    }
  }
  return { jobs, tools, errors };
}

function haystack(tool: OwnerTool, jobLabel: string): string {
  return [tool.name, tool.does, tool.useIt, tool.url, tool.app, jobLabel].join(" ").toLowerCase();
}

/** Every word of the query must appear somewhere in the tool or its job. */
export function searchTools(file: ToolboxFile, query: string): OwnerTool[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return file.tools;
  const labels = new Map(file.jobs.map((job) => [job.id, job.label]));
  return file.tools.filter((tool) => {
    const text = haystack(tool, labels.get(tool.job) || "");
    return words.every((word) => text.includes(word));
  });
}

/** Jobs in file order, each with its tools: live first, then partly built, then parked. */
export function groupByJob(file: ToolboxFile, tools: OwnerTool[]): Array<{ job: ToolJob; tools: OwnerTool[] }> {
  const rank: Record<ToolState, number> = { live: 0, partial: 1, parked: 2 };
  return file.jobs
    .map((job) => ({
      job,
      tools: tools.filter((tool) => tool.job === job.id).sort((a, b) => rank[a.state] - rank[b.state])
    }))
    .filter((group) => group.tools.length > 0);
}

export function pinnedTools(file: ToolboxFile): OwnerTool[] {
  return file.tools.filter((tool) => tool.pinned && tool.state !== "parked");
}

export function isExternal(url: string): boolean {
  return url.startsWith("https://");
}
