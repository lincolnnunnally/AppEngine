import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { groupByJob, parseToolboxFile, pinnedTools, searchTools } from "./owner-toolbox-core.ts";

const JOBS = [
  { id: "grade", label: "Grade someone's website", hint: "Start a conversation with a fact." },
  { id: "find", label: "Find people to contact", hint: "" }
];

function tool(extra: Record<string, unknown>) {
  return {
    id: "groundwork-scan",
    name: "Groundwork website scan",
    job: "grade",
    does: "Grades a small business website in 20 seconds.",
    useIt: "Type their address, read the three fixes together.",
    url: "https://groundwork.unitedundergod.org",
    audience: "public",
    state: "live",
    app: "groundwork",
    pinned: true,
    verifiedOn: "2026-12-03",
    ...extra
  };
}

describe("owner toolbox", () => {
  it("reads a good file with no errors", () => {
    const file = parseToolboxFile({ jobs: JOBS, tools: [tool({})] });
    assert.deepEqual(file.errors, []);
    assert.equal(file.tools.length, 1);
    assert.equal(file.tools[0].audience, "public");
  });

  it("skips and names a row with an unknown job or an unsafe link", () => {
    const file = parseToolboxFile({
      jobs: JOBS,
      tools: [tool({ id: "a", job: "nope" }), tool({ id: "b", url: "javascript:alert(1)" }), tool({ id: "c", url: "//evil" })]
    });
    assert.equal(file.tools.length, 0);
    assert.equal(file.errors.length, 3);
    assert.match(file.errors[0], /a job that exists/);
    assert.match(file.errors[1], /https:\/\//);
  });

  it("refuses a repeated id and a sameJobAs that points nowhere", () => {
    const file = parseToolboxFile({
      jobs: JOBS,
      tools: [tool({}), tool({}), tool({ id: "x", sameJobAs: "missing" })]
    });
    assert.equal(file.tools.length, 2);
    assert.ok(file.errors.some((error) => /listed twice/.test(error)));
    assert.ok(file.errors.some((error) => /sameJobAs/.test(error)));
    assert.equal(file.tools.find((t) => t.id === "x")?.sameJobAs, "");
  });

  it("finds a tool by any word, including the job's words", () => {
    const file = parseToolboxFile({
      jobs: JOBS,
      tools: [tool({}), tool({ id: "dir", name: "Church directory", job: "find", does: "Lists churches.", pinned: false })]
    });
    assert.deepEqual(searchTools(file, "grade").map((t) => t.id), ["groundwork-scan"]);
    assert.deepEqual(searchTools(file, "WEBSITE grade").map((t) => t.id), ["groundwork-scan"]);
    assert.deepEqual(searchTools(file, "contact").map((t) => t.id), ["dir"]);
    assert.equal(searchTools(file, "").length, 2);
  });

  it("groups live before parked and pins only usable tools", () => {
    const file = parseToolboxFile({
      jobs: JOBS,
      tools: [tool({ id: "old", state: "parked" }), tool({ id: "new" })]
    });
    assert.deepEqual(groupByJob(file, file.tools)[0].tools.map((t) => t.id), ["new", "old"]);
    assert.deepEqual(pinnedTools(file).map((t) => t.id), ["new"]);
  });

  it("the real list in source-of-truth has no problems", () => {
    const raw = JSON.parse(readFileSync(new URL("../../../source-of-truth/owner-toolbox.json", import.meta.url), "utf8"));
    const file = parseToolboxFile(raw);
    assert.deepEqual(file.errors, []);
    assert.ok(file.tools.length > 0);
    assert.ok(pinnedTools(file).length <= 8, "keep the home strip short: pin 8 or fewer");
  });
});
