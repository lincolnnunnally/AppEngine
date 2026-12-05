// "Edit a page" (owner, 2026-12-05): Lincoln taps a sentence on one of our live
// sites, types the new wording and presses Publish. This file is the part that
// has to be exactly right: finding that sentence in an app's source and swapping
// it without breaking the file around it.
//
// The words on a page reach the browser through different kinds of source:
//   html      text between tags in a static .html file   (&rsquo; style entities)
//   jsx       text between tags in a .tsx/.jsx file        (entities, no { } < >)
//   jsxattr   a "quoted" JSX attribute value               (entities, no escapes)
//   js        a '...' or "..." string in code               (backslash escapes)
//   tpl       a `...` template string                       (backslash escapes, no ${)
// Each kind is decoded to the text a visitor sees, with whitespace collapsed the
// way a browser shows it, and every visible character remembers where it came
// from in the file. A change is then written back into only the characters that
// actually changed, re-encoded for that kind of source.
//
// Pure functions only (no Node, no Next), so node --test and the browser can both
// load it. The TypeScript-aware part that finds strings and JSX text in code is in
// wording-source.ts.

export type PieceMode = "html" | "jsx" | "jsxattr" | "js" | "tpl" | "plain";

export type Piece = {
  start: number; // raw offsets of the piece inside its file
  end: number;
  mode: PieceMode;
  quote?: string; // the quote character for js / jsxattr strings
};

export type Mapped = { text: string; starts: number[]; ends: number[] };

const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘",
  rdquo: "”", ldquo: "“", sbquo: "‚", bdquo: "„", mdash: "—", ndash: "–",
  hellip: "…", copy: "©", reg: "®", trade: "™", middot: "·", bull: "•",
  rarr: "→", larr: "←", uarr: "↑", darr: "↓", harr: "↔", times: "×",
  divide: "÷", deg: "°", cent: "¢", pound: "£", euro: "€", yen: "¥",
  laquo: "«", raquo: "»", sect: "§", para: "¶", hearts: "♥", starf: "★",
  check: "✓", thinsp: " ", ensp: " ", emsp: " ", frac12: "½", frac14: "¼",
  frac34: "¾", plusmn: "±", minus: "−", prime: "′", Prime: "″", eacute: "é",
  egrave: "è", aacute: "á", ntilde: "ñ", ouml: "ö", uuml: "ü", auml: "ä",
  ccedil: "ç", iexcl: "¡", iquest: "¿", shy: "­", zwj: "‍", zwnj: "‌"
};

const ENTITY = /^&(#[0-9]{1,7}|#[xX][0-9a-fA-F]{1,6}|[A-Za-z][A-Za-z0-9]{1,31});/;

function decodeEntity(raw: string, at: number): { ch: string; len: number } | null {
  const found = ENTITY.exec(raw.slice(at, at + 40));
  if (!found) return null;
  const body = found[1];
  let ch: string | undefined;
  if (body[0] === "#") {
    const code = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
    if (Number.isFinite(code) && code > 0 && code <= 0x10ffff) ch = String.fromCodePoint(code);
  } else {
    ch = NAMED[body];
  }
  return ch === undefined ? null : { ch, len: found[0].length };
}

function decodeEscape(raw: string, at: number): { ch: string; len: number } {
  const next = raw[at + 1];
  if (next === undefined) return { ch: "\\", len: 1 };
  const simple: Record<string, string> = { n: "\n", t: "\t", r: "\r", b: "\b", f: "\f", v: "\v", "0": "\0" };
  if (next in simple && !(next === "0" && /[0-9]/.test(raw[at + 2] || ""))) return { ch: simple[next], len: 2 };
  if (next === "\r" && raw[at + 2] === "\n") return { ch: "", len: 3 };
  if (next === "\n" || next === "\r" || next === "\u2028" || next === "\u2029") return { ch: "", len: 2 };
  if (next === "x") {
    const hex = /^[0-9a-fA-F]{2}/.exec(raw.slice(at + 2, at + 4));
    if (hex) return { ch: String.fromCharCode(parseInt(hex[0], 16)), len: 4 };
  }
  if (next === "u") {
    const braced = /^\{([0-9a-fA-F]{1,6})\}/.exec(raw.slice(at + 2, at + 10));
    if (braced) return { ch: String.fromCodePoint(parseInt(braced[1], 16)), len: 3 + braced[0].length - 1 };
    const hex = /^[0-9a-fA-F]{4}/.exec(raw.slice(at + 2, at + 6));
    if (hex) return { ch: String.fromCharCode(parseInt(hex[0], 16)), len: 6 };
  }
  return { ch: next, len: 2 };
}

function usesEntities(mode: PieceMode): boolean {
  return mode === "html" || mode === "jsx" || mode === "jsxattr";
}

function usesEscapes(mode: PieceMode): boolean {
  return mode === "js" || mode === "tpl";
}

const SPACE = /\s/;

// Decode raw[start, end) the way `mode` is read, collapse whitespace like a
// browser, and remember the raw span every visible character came from.
export function decodeWithMap(raw: string, mode: PieceMode, start = 0, end = raw.length): Mapped {
  const units: Array<{ ch: string; s: number; e: number }> = [];
  let i = start;
  while (i < end) {
    if (usesEntities(mode) && raw[i] === "&") {
      const entity = decodeEntity(raw, i);
      if (entity && i + entity.len <= end) {
        units.push({ ch: entity.ch, s: i, e: i + entity.len });
        i += entity.len;
        continue;
      }
    }
    if (usesEscapes(mode) && raw[i] === "\\") {
      const escape = decodeEscape(raw, i);
      if (escape.ch) units.push({ ch: escape.ch, s: i, e: Math.min(i + escape.len, end) });
      i += escape.len;
      continue;
    }
    units.push({ ch: raw[i], s: i, e: i + 1 });
    i += 1;
  }

  let text = "";
  const starts: number[] = [];
  const ends: number[] = [];
  let pendingSpace: { s: number; e: number } | null = null;
  for (const unit of units) {
    if (unit.ch.length === 1 && SPACE.test(unit.ch)) {
      if (pendingSpace) pendingSpace.e = unit.e;
      else pendingSpace = { s: unit.s, e: unit.e };
      continue;
    }
    if (pendingSpace && text.length) {
      text += " ";
      starts.push(pendingSpace.s);
      ends.push(pendingSpace.e);
    }
    pendingSpace = null;
    for (let k = 0; k < unit.ch.length; k += 1) {
      text += unit.ch[k];
      starts.push(unit.s);
      ends.push(unit.e);
    }
  }
  return { text, starts, ends };
}

export function normalizeText(value: string): string {
  return String(value || "").replace(/\s+/g, " ").trim();
}

// Longest common prefix and suffix of two strings, never overlapping.
export function diffRegion(before: string, after: string): { prefix: number; suffix: number } {
  const limit = Math.min(before.length, after.length);
  let prefix = 0;
  while (prefix < limit && before[prefix] === after[prefix]) prefix += 1;
  let suffix = 0;
  while (
    suffix < limit - prefix &&
    before[before.length - 1 - suffix] === after[after.length - 1 - suffix]
  ) {
    suffix += 1;
  }
  return { prefix, suffix };
}

// Re-encode visible text for the kind of source it is going back into.
export function encodeFor(mode: PieceMode, text: string, quote = '"'): string {
  if (mode === "html") return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  if (mode === "jsx") {
    return text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\{/g, "&#123;")
      .replace(/\}/g, "&#125;")
      .replace(/'/g, "&apos;")
      .replace(/"/g, "&quot;");
  }
  if (mode === "jsxattr") {
    const out = text.replace(/&/g, "&amp;");
    return quote === "'" ? out.replace(/'/g, "&apos;") : out.replace(/"/g, "&quot;");
  }
  if (mode === "js") {
    return text
      .replace(/\\/g, "\\\\")
      .split(quote)
      .join(`\\${quote}`)
      .replace(/\n/g, "\\n")
      .replace(/\r/g, "\\r")
      .replace(/\u2028/g, "\\u2028")
      .replace(/\u2029/g, "\\u2029");
  }
  if (mode === "tpl") return text.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${");
  return text;
}

export type Replacement = { start: number; end: number; insert: string };

// Inside one piece, find every place the visible text `oldText` appears.
export function findInPiece(raw: string, piece: Piece, oldText: string): number[] {
  const needle = normalizeText(oldText);
  if (!needle) return [];
  const mapped = decodeWithMap(raw, piece.mode, piece.start, piece.end);
  const found: number[] = [];
  let from = 0;
  while (from <= mapped.text.length) {
    const at = mapped.text.indexOf(needle, from);
    if (at < 0) break;
    found.push(at);
    from = at + 1;
  }
  return found;
}

// The smallest raw change that turns `oldText` (found at visible index `at` of the
// piece) into `newText`. Characters that did not change keep their exact source,
// entities and line breaks included.
export function planReplacement(raw: string, piece: Piece, at: number, oldText: string, newText: string): Replacement {
  const before = normalizeText(oldText);
  const after = normalizeText(newText);
  const mapped = decodeWithMap(raw, piece.mode, piece.start, piece.end);
  if (mapped.text.slice(at, at + before.length) !== before) {
    throw new Error("The words are no longer at that place in the file.");
  }
  const { prefix, suffix } = diffRegion(before, after);
  const middle = after.slice(prefix, after.length - suffix);
  const from = at + prefix;
  const to = at + before.length - suffix; // exclusive, in visible characters
  let start: number;
  let end: number;
  if (to > from) {
    start = mapped.starts[from];
    end = mapped.ends[to - 1];
  } else if (from < mapped.text.length) {
    start = end = mapped.starts[from];
  } else {
    start = end = mapped.ends[from - 1];
  }
  return { start, end, insert: encodeFor(piece.mode, middle, piece.quote) };
}

export function applyReplacements(raw: string, replacements: Replacement[]): string {
  const sorted = [...replacements].sort((a, b) => b.start - a.start);
  let out = raw;
  let floor = Infinity;
  for (const change of sorted) {
    if (change.end > floor) throw new Error("Two changes overlap in the same place.");
    out = out.slice(0, change.start) + change.insert + out.slice(change.end);
    floor = change.start;
  }
  return out;
}

// ── Static HTML ─────────────────────────────────────────────────────────────
// Text between tags, skipping comments, <script>, <style> and the tags
// themselves. Each run of text is one piece, like one text node in the browser.
export function htmlPieces(raw: string): Piece[] {
  const pieces: Piece[] = [];
  let i = 0;
  let textStart = 0;
  const pushText = (end: number) => {
    if (end > textStart && raw.slice(textStart, end).trim()) pieces.push({ start: textStart, end, mode: "html" });
  };
  while (i < raw.length) {
    if (raw[i] !== "<") {
      i += 1;
      continue;
    }
    if (raw.startsWith("<!--", i)) {
      pushText(i);
      const close = raw.indexOf("-->", i + 4);
      i = close < 0 ? raw.length : close + 3;
      textStart = i;
      continue;
    }
    if (!/[A-Za-z!/?]/.test(raw[i + 1] || "")) {
      i += 1;
      continue;
    }
    pushText(i);
    let j = i + 1;
    let quote = "";
    while (j < raw.length) {
      const ch = raw[j];
      if (quote) {
        if (ch === quote) quote = "";
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === ">") {
        break;
      }
      j += 1;
    }
    const tag = /^<\s*([A-Za-z][A-Za-z0-9-]*)/.exec(raw.slice(i, i + 40));
    i = j + 1;
    const name = tag ? tag[1].toLowerCase() : "";
    if (name === "script" || name === "style" || name === "template" || name === "textarea") {
      const close = raw.toLowerCase().indexOf(`</${name}`, i);
      i = close < 0 ? raw.length : close;
    }
    textStart = i;
  }
  pushText(raw.length);
  return pieces;
}

export function lineAt(raw: string, offset: number): number {
  let line = 1;
  for (let k = 0; k < offset && k < raw.length; k += 1) if (raw.charCodeAt(k) === 10) line += 1;
  return line;
}

// ── Pages of a static site ──────────────────────────────────────────────────
// /government → government.html or government/index.html; / → index.html.
export function htmlFilesForPath(pathname: string): string[] {
  const clean = decodeURIComponent(pathname.split(/[?#]/)[0] || "/").replace(/\/+$/, "").replace(/^\/+/, "");
  if (!clean) return ["index.html", "public/index.html"];
  if (/\.html?$/.test(clean)) return [clean, `public/${clean}`];
  return [`${clean}.html`, `${clean}/index.html`, `public/${clean}.html`, `public/${clean}/index.html`];
}

// ── From a tap in the preview to one text node ──────────────────────────────
// The preview sends the text nodes of the paragraph that was tapped. The owner
// edits the whole paragraph as plain text; this works out which single text
// node changed. A change that crosses a link or a bold word cannot be written
// as one replacement, so it is refused with a plain reason.
export type SegmentEdit =
  | { ok: true; index: number; oldText: string; newText: string; newData: string }
  | { ok: false; reason: string };

export function locateSegmentEdit(segments: string[], edited: string): SegmentEdit {
  const raw = segments.join("");
  const mapped = decodeWithMap(raw, "plain");
  const before = mapped.text;
  const after = normalizeText(edited);
  if (before === after) return { ok: false, reason: "Nothing changed yet." };
  if (!after) return { ok: false, reason: "Type the new words first. To remove a whole sentence, ask an agent." };
  const { prefix, suffix } = diffRegion(before, after);
  const middle = after.slice(prefix, after.length - suffix);
  const from = prefix;
  const to = before.length - suffix;
  let start: number;
  let end: number;
  if (to > from) {
    start = mapped.starts[from];
    end = mapped.ends[to - 1];
  } else if (from < before.length) {
    start = end = mapped.starts[from];
  } else {
    start = end = mapped.ends[from - 1];
  }

  const bounds: Array<{ s: number; e: number }> = [];
  let offset = 0;
  for (const segment of segments) {
    bounds.push({ s: offset, e: offset + segment.length });
    offset += segment.length;
  }
  const inside = (b: { s: number; e: number }) =>
    start === end ? start >= b.s && start <= b.e : start >= b.s && end <= b.e;
  const candidates = bounds
    .map((b, index) => ({ b, index }))
    .filter(({ b, index }) => inside(b) && segments[index].trim());
  if (!candidates.length) {
    return {
      ok: false,
      reason: "That change runs across a link or a bold word. Change one part at a time."
    };
  }
  // An insertion right at the edge of two text nodes belongs to the one that ends there.
  const { b, index } = candidates[0];
  const segment = segments[index];
  const newData = segment.slice(0, start - b.s) + middle + segment.slice(end - b.s);
  const oldText = normalizeText(segment);
  const newText = normalizeText(newData);
  if (!newText) return { ok: false, reason: "That would empty this piece completely. Ask an agent to remove it." };
  return { ok: true, index, oldText, newText, newData };
}

// ── Commit messages carry the edit, so history and undo need no database ────
export type EditRecord = { site: string; path: string; old: string; new: string; files: string[] };

const TRAILER = "Wording-Edit:";

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string): string {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let k = 0; k < binary.length; k += 1) bytes[k] = binary.charCodeAt(k);
  return new TextDecoder().decode(bytes);
}

function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export function editCommitMessage(record: EditRecord, undo = false): string {
  const subject = `${undo ? "Wording (undo)" : "Wording"}: “${clip(record.old, 40)}” → “${clip(record.new, 40)}”`;
  return [
    subject,
    "",
    `Changed from the dashboard's Edit a page tool on ${record.path || "/"}.`,
    `Before: ${record.old}`,
    `After: ${record.new}`,
    "",
    `${TRAILER} ${toBase64(JSON.stringify(record))}`
  ].join("\n");
}

export function readEditRecord(message: string): EditRecord | null {
  const line = message.split("\n").find((row) => row.startsWith(TRAILER));
  if (!line) return null;
  try {
    const parsed = JSON.parse(fromBase64(line.slice(TRAILER.length).trim())) as EditRecord;
    if (typeof parsed.old !== "string" || typeof parsed.new !== "string" || !Array.isArray(parsed.files)) return null;
    return parsed;
  } catch {
    return null;
  }
}
