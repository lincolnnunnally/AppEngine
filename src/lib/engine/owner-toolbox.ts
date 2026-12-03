// Server-side loader for the owner's toolbox. The list is git-tracked in
// source-of-truth/owner-toolbox.json so any agent in any repo can add a tool
// with one PR; this module only reads it. Rules: owner-toolbox-core.ts.
import toolboxJson from "../../../source-of-truth/owner-toolbox.json" with { type: "json" };
import { parseToolboxFile, type ToolboxFile } from "@/lib/engine/owner-toolbox-core";

let cached: ToolboxFile | null = null;

export function loadToolbox(): ToolboxFile {
  if (!cached) cached = parseToolboxFile(toolboxJson);
  return cached;
}
