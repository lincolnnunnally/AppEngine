// Finds the words a visitor sees inside an app's source files and changes them.
// Static .html is read by wording-core's htmlPieces. Code (.tsx/.jsx/.ts/.js) is
// read with the TypeScript parser, so a sentence is only ever matched inside JSX
// text or a string, never in code, and a changed file is re-parsed before it is
// saved: a change that would break the file is refused instead of committed.
//
// No Next imports, so node --test can load it.
import ts from "typescript";
import {
  applyReplacements,
  decodeWithMap,
  findInPiece,
  htmlFilesForPath,
  htmlPieces,
  lineAt,
  normalizeText,
  planReplacement,
  type Piece,
  type Replacement
} from "./wording-core.ts";

export type SourceFile = { path: string; text: string };

export type WordingMatch = {
  id: string; // file:pieceStart:visibleIndex
  file: string;
  line: number;
  piece: Piece;
  at: number;
  context: string; // the surrounding visible words, for choosing between places
  onThisPage: boolean;
};

const CODE = /\.(tsx|jsx|ts|js|mjs|cjs)$/i;
const HTML = /\.html?$/i;

function scriptKind(path: string): ts.ScriptKind {
  if (/\.tsx$/i.test(path)) return ts.ScriptKind.TSX;
  if (/\.jsx$/i.test(path)) return ts.ScriptKind.JSX;
  if (/\.ts$/i.test(path)) return ts.ScriptKind.TS;
  return ts.ScriptKind.JSX; // .js files in these apps often hold JSX
}

function parse(path: string, text: string): ts.SourceFile {
  return ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, scriptKind(path));
}

function parseErrors(file: ts.SourceFile): number {
  return ((file as unknown as { parseDiagnostics?: unknown[] }).parseDiagnostics || []).length;
}

function skipString(node: ts.Node): boolean {
  const parent = node.parent;
  if (!parent) return false;
  return (
    ts.isImportDeclaration(parent) ||
    ts.isExportDeclaration(parent) ||
    ts.isExternalModuleReference(parent) ||
    ts.isLiteralTypeNode(parent) ||
    (ts.isCallExpression(parent) && parent.expression.kind === ts.SyntaxKind.ImportKeyword) ||
    (ts.isPropertyAssignment(parent) && parent.name === node) ||
    (ts.isElementAccessExpression(parent) && parent.argumentExpression === node)
  );
}

function codePieces(path: string, text: string): Piece[] {
  const file = parse(path, text);
  const pieces: Piece[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node)) {
      if (text.slice(node.pos, node.end).trim()) pieces.push({ start: node.pos, end: node.end, mode: "jsx" });
    } else if (ts.isStringLiteral(node) && !skipString(node)) {
      const start = node.getStart(file);
      const quote = text[start];
      const inAttribute = ts.isJsxAttribute(node.parent);
      pieces.push({ start: start + 1, end: node.end - 1, mode: inAttribute ? "jsxattr" : "js", quote });
    } else if (ts.isNoSubstitutionTemplateLiteral(node)) {
      pieces.push({ start: node.getStart(file) + 1, end: node.end - 1, mode: "tpl" });
    } else if (ts.isTemplateHead(node) || ts.isTemplateMiddle(node)) {
      pieces.push({ start: node.getStart(file) + 1, end: node.end - 2, mode: "tpl" });
    } else if (ts.isTemplateTail(node)) {
      pieces.push({ start: node.getStart(file) + 1, end: node.end - 1, mode: "tpl" });
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return pieces;
}

export function piecesOf(path: string, text: string): Piece[] {
  if (HTML.test(path)) return htmlPieces(text);
  if (CODE.test(path)) return codePieces(path, text);
  return [];
}

function contextAround(raw: string, piece: Piece, at: number, length: number): string {
  const visible = decodeWithMap(raw, piece.mode, piece.start, piece.end).text;
  const from = Math.max(0, at - 50);
  const to = Math.min(visible.length, at + length + 50);
  return `${from > 0 ? "…" : ""}${visible.slice(from, to)}${to < visible.length ? "…" : ""}`;
}

// Every place in the site's files where these exact visible words appear.
export function findMatches(files: SourceFile[], oldText: string, pagePath = "/"): WordingMatch[] {
  const needle = normalizeText(oldText);
  if (!needle) return [];
  const pageFiles = new Set(htmlFilesForPath(pagePath));
  const matches: WordingMatch[] = [];
  // Cheap first pass: the longest plain word of the sentence must be in the file.
  const longestWord = (needle.match(/[A-Za-z0-9]{3,}/g) || []).sort((a, b) => b.length - a.length)[0] || "";
  for (const file of files) {
    if (longestWord && !file.text.includes(longestWord)) continue;
    let pieces: Piece[];
    try {
      pieces = piecesOf(file.path, file.text);
    } catch {
      continue;
    }
    for (const piece of pieces) {
      for (const at of findInPiece(file.text, piece, needle)) {
        matches.push({
          id: `${file.path}:${piece.start}:${at}`,
          file: file.path,
          line: lineAt(file.text, piece.start),
          piece,
          at,
          context: contextAround(file.text, piece, at, needle.length),
          onThisPage: pageFiles.has(file.path)
        });
      }
    }
  }
  // The page's own file first, then everything else in path order.
  return matches.sort((a, b) => Number(b.onThisPage) - Number(a.onThisPage) || a.file.localeCompare(b.file) || a.piece.start - b.piece.start);
}

export type ChangedFile = { path: string; before: string; after: string };

// Apply the change at the chosen places and prove each file still reads the
// new words and still parses. Throws with a plain reason if anything is off.
export function applyEdit(files: SourceFile[], chosen: WordingMatch[], oldText: string, newText: string): ChangedFile[] {
  const byFile = new Map<string, WordingMatch[]>();
  for (const match of chosen) byFile.set(match.file, [...(byFile.get(match.file) || []), match]);
  const changed: ChangedFile[] = [];
  const after = normalizeText(newText);
  for (const [path, matches] of byFile) {
    const file = files.find((candidate) => candidate.path === path);
    if (!file) throw new Error(`${path} is no longer in the app.`);
    const replacements: Replacement[] = matches.map((match) => planReplacement(file.text, match.piece, match.at, oldText, newText));
    const updated = applyReplacements(file.text, replacements);
    const reread = piecesOf(path, updated).some((piece) => decodeWithMap(updated, piece.mode, piece.start, piece.end).text.includes(after));
    if (!reread) throw new Error(`After the change, ${path} did not read the new words back. Nothing was saved.`);
    if (CODE.test(path) && parseErrors(parse(path, updated)) > parseErrors(parse(path, file.text))) {
      throw new Error(`That change would break ${path}. Nothing was saved. Ask an agent to make this one.`);
    }
    changed.push({ path, before: file.text, after: updated });
  }
  return changed;
}

export function isSearchableFile(path: string, size: number, roots: string[]): boolean {
  if (size > 400_000) return false;
  if (!HTML.test(path) && !CODE.test(path)) return false;
  if (roots.length && !roots.some((root) => (root.endsWith("/") ? path.startsWith(root) : path === root || path.startsWith(`${root}/`)))) {
    return false;
  }
  return !(
    /(^|\/)(node_modules|dist|build|out|\.next|\.output|coverage|tests?|__tests__|e2e|scripts|migrations|supabase|\.github|\.vercel)\//.test(path) ||
    /\.(test|spec|stories|d)\.[a-z]+$/i.test(path) ||
    /\.min\.js$/i.test(path) ||
    /(^|\/)(routeTree\.gen\.ts|sw\.js|service-worker\.js)$/.test(path) ||
    /(^|\/)[^/]*\.config\.[a-z]+$/i.test(path)
  );
}
