import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  decodeWithMap,
  editCommitMessage,
  htmlFilesForPath,
  htmlPieces,
  locateSegmentEdit,
  readEditRecord
} from "./wording-core.ts";
import { applyEdit, findMatches, isSearchableFile } from "./wording-source.ts";

describe("decodeWithMap", () => {
  it("decodes entities and collapses whitespace like a browser", () => {
    const raw = "  Don&rsquo;t\n    pay  more &amp; wait ";
    const mapped = decodeWithMap(raw, "html");
    assert.equal(mapped.text, "Don’t pay more & wait");
    assert.equal(raw.slice(mapped.starts[3], mapped.ends[3]), "&rsquo;");
  });

  it("reads backslash escapes in code strings", () => {
    assert.equal(decodeWithMap("It\\'s \\u2014 ok\\n", "js").text, "It's — ok");
  });
});

describe("htmlPieces", () => {
  it("skips tags, comments, scripts and styles", () => {
    const raw = `<p class="a>b">Hello <a href="/x">there</a>!</p><!-- note --><script>var s = "<p>no</p>";</script><style>p{}</style><b>Bye</b>`;
    const texts = htmlPieces(raw).map((piece) => raw.slice(piece.start, piece.end));
    assert.deepEqual(texts, ["Hello ", "there", "!", "Bye"]);
  });
});

describe("findMatches + applyEdit on static HTML", () => {
  const page = `<main>\n  <p>We look at what you have\n    and recommend the smallest step that will have an impact for your residents.</p>\n  <p>Don&rsquo;t wait.</p>\n</main>\n`;
  const files = [
    { path: "government.html", text: page },
    { path: "index.html", text: "<p>Don&rsquo;t wait.</p>" }
  ];

  it("changes only the words that changed and keeps the source formatting", () => {
    const old = "We look at what you have and recommend the smallest step that will have an impact for your residents.";
    const next = "We look at what you have and recommend the simplest step that will make a significant impact for your residents.";
    const matches = findMatches(files, old, "/government");
    assert.equal(matches.length, 1);
    assert.equal(matches[0].onThisPage, true);
    const [changed] = applyEdit(files, matches, old, next);
    assert.equal(
      changed.after,
      `<main>\n  <p>We look at what you have\n    and recommend the simplest step that will make a significant impact for your residents.</p>\n  <p>Don&rsquo;t wait.</p>\n</main>\n`
    );
  });

  it("finds entity-encoded words on every page and puts this page first", () => {
    const matches = findMatches(files, "Don’t wait.", "/government");
    assert.deepEqual(matches.map((m) => m.file), ["government.html", "index.html"]);
    const changed = applyEdit(files, matches, "Don’t wait.", "Don’t wait <long>.");
    assert.equal(changed.length, 2);
    assert.ok(changed[1].after.includes("<p>Don&rsquo;t wait &lt;long&gt;.</p>"));
  });
});

describe("findMatches + applyEdit on TSX", () => {
  const tsx = [
    `import { Link } from "@tanstack/react-router";`,
    `const steps = [{ title: "Tell us what you buy", body: 'It\\'s quick and free.' }];`,
    `export function Page() {`,
    `  return (`,
    `    <section title="Small towns">`,
    `      <h2>Small towns often pay more`,
    `        because they buy alone.</h2>`,
    `      <p>{steps[0].body} We&apos;ll {"compare"} it.</p>`,
    `    </section>`,
    `  );`,
    `}`,
    ``
  ].join("\n");
  const files = [{ path: "src/routes/index.tsx", text: tsx }];

  it("edits JSX text across a line break and escapes braces and quotes", () => {
    const old = "Small towns often pay more because they buy alone.";
    const next = 'Small towns often pay more {sometimes "much" more} because they buy alone.';
    const matches = findMatches(files, old);
    assert.equal(matches.length, 1);
    const [changed] = applyEdit(files, matches, old, next);
    assert.ok(changed.after.includes("<h2>Small towns often pay more\n        &#123;sometimes &quot;much&quot; more&#125; because they buy alone.</h2>"));
  });

  it("edits a string in a data array with the right quote escaping", () => {
    const matches = findMatches(files, "It's quick and free.");
    assert.equal(matches.length, 1);
    const [changed] = applyEdit(files, matches, "It's quick and free.", "It's quick, free and it's yours.");
    assert.ok(changed.after.includes(`body: 'It\\'s quick, free and it\\'s yours.'`));
  });

  it("never matches inside an import path or code", () => {
    assert.equal(findMatches(files, "@tanstack/react-router").length, 0);
    assert.equal(findMatches(files, "steps[0].body").length, 0);
  });
});

describe("locateSegmentEdit", () => {
  const segments = ["\n  Ask us and we will ", "compare prices", " for you.\n"];

  it("finds the one text node that changed", () => {
    const result = locateSegmentEdit(segments, "Ask us and we will gladly compare prices for you.");
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.index, 0);
    assert.equal(result.oldText, "Ask us and we will");
    assert.equal(result.newText, "Ask us and we will gladly");
    assert.equal(result.newData, "\n  Ask us and we will gladly ");
  });

  it("edits the link text alone", () => {
    const result = locateSegmentEdit(segments, "Ask us and we will compare costs for you.");
    assert.equal(result.ok && result.index, 1);
  });

  it("refuses a change across a link", () => {
    const result = locateSegmentEdit(segments, "Ask us to compare costs for you.");
    assert.equal(result.ok, false);
  });
});

describe("commit messages", () => {
  it("round-trips the edit record for history and undo", () => {
    const record = { site: "we-succeed", path: "/government", old: "smallest step", new: "simplest step — “big”", files: ["government.html"] };
    const message = editCommitMessage(record);
    assert.match(message.split("\n")[0], /^Wording: /);
    assert.deepEqual(readEditRecord(message), record);
  });
});

describe("pages and files", () => {
  it("maps a page address to its static file", () => {
    assert.deepEqual(htmlFilesForPath("/").slice(0, 1), ["index.html"]);
    assert.equal(htmlFilesForPath("/government")[0], "government.html");
    assert.equal(htmlFilesForPath("/guides/small-government-pitfalls")[0], "guides/small-government-pitfalls.html");
  });

  it("searches source, not tests, builds or config", () => {
    assert.equal(isSearchableFile("src/routes/index.tsx", 1000, ["src/"]), true);
    assert.equal(isSearchableFile("src/lib/x.test.ts", 1000, ["src/"]), false);
    assert.equal(isSearchableFile("vite.config.ts", 1000, []), false);
    assert.equal(isSearchableFile("government.html", 1000, []), true);
    assert.equal(isSearchableFile("node_modules/a/index.js", 1000, []), false);
    assert.equal(isSearchableFile("backend/server.py", 1000, []), false);
  });
});

describe("preview safety and page advice", async () => {
  const { pageChecks, previewDocument, visibleTextLength } = await import("./wording-preview.ts");
  const page = `<html><head><title>We Succeed | Help for new businesses, businesses, churches, charities and local governments</title><meta http-equiv="refresh" content="0;url=https://evil.example"><script src="/app.js"></script></head><body><h1 onclick="alert(1)" onmouseover='x()'>Hello</h1><img src="a.png"><noscript><p>Only without scripts</p></noscript><script>alert(2)</script></body></html>`;

  it("removes the page's scripts, handlers and refresh, and only lets the overlay run", () => {
    const doc = previewDocument(page, "https://www.we-succeed.org/government", "abc123", "/*overlay*/");
    assert.doesNotMatch(doc, /alert\(/);
    assert.doesNotMatch(doc, /onclick|onmouseover/i);
    assert.doesNotMatch(doc, /http-equiv="refresh"/i);
    assert.match(doc, /script-src 'nonce-abc123'/);
    assert.match(doc, /<base href="https:\/\/www\.we-succeed\.org\/government">/);
    assert.equal((doc.match(/<script/g) || []).length, 1);
    assert.match(doc, /<script nonce="abc123">\/\*overlay\*\/<\/script><\/body>/);
  });

  it("flags a long title, a missing phone link and missing alt text", () => {
    const checks = Object.fromEntries(pageChecks(page).map((check) => [check.id, check]));
    assert.equal(checks.title.pass, false);
    assert.match(checks.title.detail, /91 characters/);
    assert.equal(checks.tel.pass, false);
    assert.equal(checks.h1.pass, true);
    assert.equal(checks.alt.pass, false);
  });

  it("does not count <noscript> text as words on the page", () => {
    assert.ok(visibleTextLength(page) < 10);
  });
});
