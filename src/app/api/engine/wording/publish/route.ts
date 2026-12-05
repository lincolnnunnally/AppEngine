import { editCommitMessage, normalizeText } from "@/lib/engine/wording-core";
import { commitFiles, githubToken, loadSiteFiles, makeSureItDeploys, WordingError } from "@/lib/engine/wording-github";
import { denied, editorEmail, failure, json, siteOr400 } from "@/lib/engine/wording-route";
import { safePath } from "@/lib/engine/wording-sites";
import { applyEdit, findMatches } from "@/lib/engine/wording-source";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Body = {
  site?: string;
  path?: string;
  oldText?: string;
  newText?: string;
  ids?: string[] | "all";
  undo?: boolean;
  files?: string[]; // undo: only the files the original change touched
};

// POST { site, path, oldText, newText, ids? }
// Finds the words in the site's code. One place: saves it. Several places and no
// ids: answers with the places so the owner can choose. ids: saves those places.
export async function POST(request: Request) {
  const email = await editorEmail();
  if (email === null) return denied();
  try {
    const body = (await request.json().catch(() => ({}))) as Body;
    const site = siteOr400(body.site);
    const path = safePath(body.path || "/");
    const oldText = normalizeText(body.oldText || "");
    const newText = normalizeText(body.newText || "");
    if (!oldText) throw new WordingError("Which words should change? The old wording is empty.");
    if (!newText) throw new WordingError("Type the new wording first.");
    if (oldText === newText) throw new WordingError("The new wording is the same as the old.");
    if (oldText.length > 2000 || newText.length > 2000) throw new WordingError("That is longer than one paragraph. Change it a paragraph at a time.");

    const token = await githubToken(email);
    if (!token) {
      return json({ ok: false, needsKey: true, error: "The dashboard has no GitHub key yet, so it can't save changes. See the note at the top of this page." }, 412);
    }

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const snapshot = await loadSiteFiles(site, token);
      const found = findMatches(snapshot.files, oldText, path);
      const onlyFiles = Array.isArray(body.files) && body.files.length ? new Set(body.files.map(String)) : null;
      const matches = onlyFiles ? found.filter((match) => onlyFiles.has(match.file)) : found;
      if (!matches.length) {
        if (body.undo) {
          return json({ ok: false, notFound: true, error: "Those words have been changed again since, so this can't be undone automatically. Edit the sentence directly instead." }, 404);
        }
        return json({
          ok: false,
          notFound: true,
          error:
            "Those exact words aren't in this site's code. They may come from its database (a customer's or church's own text), or be put together from several pieces. Ask an agent to change this one."
        }, 404);
      }
      const places = matches.map(({ id, file, line, context, onThisPage }) => ({ id, file, line, context, onThisPage }));
      let chosen = matches;
      if (body.ids === "all") chosen = matches;
      else if (Array.isArray(body.ids) && body.ids.length) {
        chosen = matches.filter((match) => (body.ids as string[]).includes(match.id));
        if (chosen.length !== body.ids.length) {
          return json({ ok: false, choose: places, error: "The code changed since you chose. Choose again." }, 409);
        }
      } else if (matches.length > 1 && !(onlyFiles && matches.length === onlyFiles.size)) {
        return json({ ok: false, choose: places, error: `These words are in ${matches.length} places. Choose which to change.` });
      }

      const changed = applyEdit(snapshot.files, chosen, oldText, newText);
      const files = changed.map((file) => file.path);
      const message = editCommitMessage({ site: site.id, path, old: oldText, new: newText, files }, Boolean(body.undo));
      let sha: string;
      try {
        sha = await commitFiles(site, token, snapshot, changed.map((file) => ({ path: file.path, content: file.after })), message);
      } catch (caught) {
        // Someone else saved to this app a moment ago: plan again on top of it once.
        if (caught instanceof WordingError && caught.status === 409 && attempt === 0) continue;
        throw caught;
      }
      const deploy = await makeSureItDeploys(site, sha, email || null);
      return json({
        ok: true,
        sha,
        commitUrl: `https://github.com/${site.repo}/commit/${sha}`,
        files,
        deploy
      });
    }
    throw new WordingError("Other changes kept landing on this app at the same moment. Try again in a minute.", 409);
  } catch (caught) {
    return failure(caught);
  }
}
