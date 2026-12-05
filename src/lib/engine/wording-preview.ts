// The live page, made safe to tap on inside the dashboard. The page's own
// scripts are removed and a Content-Security-Policy only lets our small overlay
// run; the dashboard also shows it in a sandboxed iframe with no access to the
// dashboard itself. Plus quick checks of the page's wording basics (title,
// description, heading, tap-to-call...), the "advice for this page" half.
// Pure functions, so node --test can load them.

export type PageCheck = { id: string; label: string; pass: boolean; detail: string; fix?: string; advisory?: boolean };

function attr(tag: string, name: string): string {
  const found = new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(tag);
  return found ? (found[2] ?? found[3] ?? found[4] ?? "") : "";
}

function decode(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;|&rsquo;/g, "’")
    .replace(/&nbsp;/g, " ")
    .replace(/&mdash;/g, "—")
    .replace(/&ndash;/g, "–")
    .replace(/\s+/g, " ")
    .trim();
}

function stripTags(html: string): string {
  return decode(html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " "));
}

export function visibleTextLength(html: string): number {
  const body = /<body[\s\S]*$/i.exec(html)?.[0] || html;
  // <noscript> text never shows in a browser that runs scripts, so it doesn't count.
  return stripTags(body.replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")).length;
}

export function pageChecks(html: string): PageCheck[] {
  const title = decode(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] || "");
  const metas = html.match(/<meta\b[^>]*>/gi) || [];
  const description = decode(attr(metas.find((tag) => /name\s*=\s*["']?description/i.test(tag)) || "", "content"));
  const h1s = (html.match(/<h1\b[\s\S]*?<\/h1>/gi) || []).map(stripTags).filter(Boolean);
  const tel = /href\s*=\s*["']?tel:/i.test(html);
  const email = /<input\b[^>]*type\s*=\s*["']?email/i.test(html);
  const analytics = /googletagmanager\.com|gtag\(|plausible\.io|\/_vercel\/insights|va\.vercel-scripts|umami|clarity\.ms|posthog|lpl-track/i.test(html);
  const images = html.match(/<img\b[^>]*>/gi) || [];
  const missingAlt = images.filter((tag) => !/\salt\s*=/i.test(tag)).length;
  const checks: PageCheck[] = [];

  checks.push(
    !title
      ? { id: "title", label: "Page title", pass: false, detail: "This page has no title.", fix: "Add a title of about 50 to 60 characters: what you offer and where." }
      : title.length > 60
        ? {
            id: "title",
            label: "Page title",
            pass: false,
            detail: `The title is ${title.length} characters, so Google cuts it off after about 60: “${title}”`,
            fix: "Press Shorten the title and type a shorter one: who you are, what you offer and where."
          }
        : { id: "title", label: "Page title", pass: true, detail: `“${title}” (${title.length} characters).` }
  );
  checks.push(
    !description
      ? { id: "description", label: "Search description", pass: false, detail: "No description, so Google picks a random sentence from the page.", fix: "Ask an agent to add one: a sentence or two on who it's for and what they get." }
      : description.length > 160
        ? { id: "description", label: "Search description", pass: false, detail: `${description.length} characters; Google shows about 155.`, fix: "Shorten it so the key point comes first." }
        : { id: "description", label: "Search description", pass: true, detail: `“${description}”` }
  );
  checks.push(
    h1s.length === 1
      ? { id: "h1", label: "One main heading", pass: true, detail: `“${h1s[0]}”` }
      : h1s.length === 0
        ? { id: "h1", label: "One main heading", pass: false, detail: "No main heading on the page (or the app draws it in the browser).", fix: "Every page should say what it is in one big line at the top." }
        : { id: "h1", label: "One main heading", pass: false, detail: `${h1s.length} main headings: ${h1s.slice(0, 3).map((h) => `“${h}”`).join(", ")}.`, fix: "Keep one; ask an agent to make the others smaller headings." }
  );
  checks.push(
    tel
      ? { id: "tel", label: "Tap to call", pass: true, detail: "A phone link is on the page." }
      : { id: "tel", label: "Tap to call", pass: false, detail: "No phone number someone can tap on a phone.", fix: "Decide which number visitors should call; an agent can add it to every page." }
  );
  checks.push(
    analytics
      ? { id: "analytics", label: "Visitor counting", pass: true, detail: "The page counts visitors." }
      : { id: "analytics", label: "Visitor counting", pass: false, detail: "Nothing on the page counts visitors, so you can't see whether a wording change helped.", fix: "Turn on Web Analytics for this site in Vercel (an agent can add the code)." }
  );
  checks.push(
    email
      ? { id: "email", label: "Email sign-up", pass: true, detail: "Visitors can leave an email address.", advisory: true }
      : { id: "email", label: "Email sign-up", pass: false, detail: "No place to leave an email address for later.", fix: "Optional: a short “Send me updates” box keeps interested people.", advisory: true }
  );
  if (images.length) {
    checks.push(
      missingAlt
        ? { id: "alt", label: "Picture descriptions", pass: false, detail: `${missingAlt} of ${images.length} pictures have no description for screen readers and Google.`, fix: "Ask an agent to describe them." }
        : { id: "alt", label: "Picture descriptions", pass: true, detail: `All ${images.length} pictures are described.` }
    );
  }
  return checks;
}

// Turn the live page into something safe to show and tap.
export function previewDocument(html: string, pageUrl: string, nonce: string, overlay: string): string {
  const origin = new URL(pageUrl).origin;
  let doc = html
    .replace(/<script\b[\s\S]*?<\/script\s*>/gi, "")
    .replace(/<script\b[^>]*\/>/gi, "")
    .replace(/<base\b[^>]*>/gi, "")
    .replace(/<meta\b[^>]*http-equiv\s*=\s*["']?(content-security-policy|refresh)[^>]*>/gi, "")
    .replace(/<link\b[^>]*rel\s*=\s*["']?(modulepreload|preload|prefetch|manifest|serviceworker)["']?[^>]*>/gi, "")
    .replace(/<iframe\b[\s\S]*?<\/iframe\s*>/gi, "")
    .replace(/(<[a-z][^>]*?)\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "$1");
  // Some removals above can leave a second handler on the same tag; run until stable.
  for (let pass = 0; pass < 5 && /<[a-z][^>]*?\son[a-z]+\s*=/i.test(doc); pass += 1) {
    doc = doc.replace(/(<[a-z][^>]*?)\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "$1");
  }
  const csp = [
    "default-src * data: blob: 'unsafe-inline'",
    `script-src 'nonce-${nonce}'`,
    "object-src 'none'",
    "frame-src 'none'",
    "form-action 'none'",
    `base-uri ${origin}`
  ].join("; ");
  const head =
    `<meta http-equiv="Content-Security-Policy" content="${csp}">` +
    `<base href="${pageUrl.replace(/"/g, "&quot;")}">` +
    // Content that waits for scripts to fade it in would stay invisible.
    `<style>[style*="opacity:0"],[style*="opacity: 0"]{opacity:1!important;transform:none!important}</style>`;
  const tail = `<script nonce="${nonce}">${overlay}</script>`;
  doc = /<head\b[^>]*>/i.test(doc) ? doc.replace(/<head\b[^>]*>/i, (tag) => `${tag}${head}`) : `${head}${doc}`;
  doc = /<\/body\s*>/i.test(doc) ? doc.replace(/<\/body\s*>(?![\s\S]*<\/body)/i, `${tail}</body>`) : `${doc}${tail}`;
  return doc;
}

// Runs inside the preview. Tap a sentence: it is outlined and its text nodes go
// to the dashboard, which does the editing. Links and forms do nothing here.
export const OVERLAY_SCRIPT = `(function(){
  var style=document.createElement('style');
  style.textContent='[data-we-hover]{outline:2px dashed #e0457b!important;outline-offset:2px;cursor:text!important}[data-we-picked]{outline:3px solid #e0457b!important;outline-offset:3px;background:rgba(224,69,123,.10)!important}';
  document.head.appendChild(style);
  var picked=null,hover=null,nodes=[];
  var INLINE=/^(A|EM|STRONG|B|I|SPAN|SMALL|MARK|U|CODE|ABBR|SUP|SUB|BR|TIME|Q|CITE)$/;
  function own(el){for(var c=el.firstChild;c;c=c.nextSibling){if(c.nodeType===3&&c.data.trim())return true;}return false;}
  function texts(el){var out=[];var w=document.createTreeWalker(el,4,null);var n;while((n=w.nextNode())){var p=n.parentElement;if(p&&/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(p.tagName))continue;out.push(n);}return out;}
  function blockFor(node){
    var el=node&&node.nodeType===3?node.parentElement:node;
    while(el&&el!==document.body&&!own(el))el=el.parentElement;
    if(!el||el===document.body||el===document.documentElement)return null;
    var block=el;
    while(block.parentElement&&block.parentElement!==document.body&&INLINE.test(block.tagName))block=block.parentElement;
    if((block.textContent||'').length>1500)block=el;
    return block;
  }
  function hit(e){
    var r=null;
    if(document.caretRangeFromPoint)r=document.caretRangeFromPoint(e.clientX,e.clientY);
    else if(document.caretPositionFromPoint){var p=document.caretPositionFromPoint(e.clientX,e.clientY);if(p)r={startContainer:p.offsetNode};}
    if(r&&r.startContainer&&r.startContainer.nodeType===3&&r.startContainer.data.trim()){
      var rect=r.startContainer.parentElement.getBoundingClientRect();
      if(e.clientX>=rect.left-2&&e.clientX<=rect.right+2&&e.clientY>=rect.top-2&&e.clientY<=rect.bottom+2)return r.startContainer;
    }
    return e.target;
  }
  function send(msg){parent.postMessage(Object.assign({source:'we-edit'},msg),'*');}
  document.addEventListener('mouseover',function(e){var b=blockFor(e.target);if(hover&&hover!==b)hover.removeAttribute('data-we-hover');hover=b;if(b)b.setAttribute('data-we-hover','');},true);
  document.addEventListener('click',function(e){
    e.preventDefault();e.stopPropagation();
    var b=blockFor(hit(e));
    if(picked)picked.removeAttribute('data-we-picked');
    picked=b;
    if(!b){send({type:'miss'});return;}
    b.setAttribute('data-we-picked','');
    nodes=texts(b);
    var link=(e.target.closest&&e.target.closest('a[href]'))||null;
    send({type:'pick',segments:nodes.map(function(n){return n.data;}),tag:b.tagName.toLowerCase(),href:link?link.href:''});
  },true);
  document.addEventListener('submit',function(e){e.preventDefault();},true);
  window.addEventListener('message',function(e){
    if(e.source!==parent||!e.data||e.data.source!=='we-edit')return;
    if(e.data.type==='apply'&&nodes[e.data.index]){nodes[e.data.index].data=e.data.data;}
    if(e.data.type==='clear'&&picked){picked.removeAttribute('data-we-picked');picked=null;}
  });
  send({type:'ready',title:document.title});
})();`;
