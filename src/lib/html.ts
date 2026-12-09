/**
 * Strip every HTML tag — for meta descriptions, search snippets and
 * "is this field empty?" checks on editor HTML.
 */
export function stripHtml(html: string): string {
  return (html ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

// Tags the rich text editor is allowed to produce. Everything else is
// dropped (its text is kept, except for the DROP_CONTENT tags below).
const ALLOWED_TAGS = new Set([
  "p", "br", "strong", "b", "em", "i", "u", "s", "a",
  "ul", "ol", "li", "blockquote",
  "h1", "h2", "h3", "h4",
  "img", "table", "thead", "tbody", "tr", "th", "td",
  "span", "div", "hr",
]);

// Tags whose CONTENT is dropped too (scripts, styles, frames, forms...).
const DROP_CONTENT_TAGS = new Set([
  "script", "style", "iframe", "object", "embed", "form", "noscript",
  "title", "textarea", "svg", "math", "video", "audio",
  "input", "button", "select", "link", "meta", "base",
]);

const ALLOWED_ATTR = new Set([
  "href", "src", "alt", "title", "target", "rel",
  "colspan", "rowspan", "width", "height",
]);

const VOID_TAGS = new Set(["br", "hr", "img"]);

// URL schemes that may appear in href/src. Anything else (javascript:,
// data:text/html, vbscript: ...) has the attribute dropped. data:image/*
// is allowed for <img> only (a pasted picture), never for links.
function urlAllowed(tag: string, attr: string, value: string): boolean {
  const v = value.trim().toLowerCase();
  if (v === "") return true;
  if (v.startsWith("#") || v.startsWith("/") || v.startsWith("./") || v.startsWith("../")) return true;
  if (v.startsWith("http://") || v.startsWith("https://")) return true;
  if (v.startsWith("mailto:") || v.startsWith("tel:")) return true;
  if (tag === "img" && attr === "src" && v.startsWith("data:image/")) return true;
  return false;
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// Keep only allowed attributes from a raw tag body (everything after the
// tag name, e.g. ` href="..." target="_blank"`). Event handlers (on*),
// style, class, id and dangerous URLs are all dropped.
function cleanAttrs(tag: string, rawTag: string): string {
  const body = rawTag.replace(/^\/?[a-zA-Z][a-zA-Z0-9]*/, "").replace(/\/$/, "");
  let out = "";
  let targetBlank = false;
  let hasRel = false;
  const re = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body)) !== null) {
    const name = m[1].toLowerCase();
    if (!ALLOWED_ATTR.has(name)) continue;
    const value = m[2] ?? m[3] ?? m[4] ?? "";
    if ((name === "href" || name === "src") && !urlAllowed(tag, name, value)) continue;
    if (name === "target" && value === "_blank") targetBlank = true;
    if (name === "rel") hasRel = true;
    out += ` ${name}="${escapeAttr(value)}"`;
  }
  // Links that open a new tab get rel="noopener" when the editor didn't set one.
  if (tag === "a" && targetBlank && !hasRel) out += ` rel="noopener"`;
  return out;
}

/**
 * Clean admin-authored HTML for the storefront. Keeps the formatting the
 * rich text editor produces (paragraphs, lists, links, images, tables) and
 * drops scripts, frames, event handlers and javascript: links.
 *
 * Dependency-free on purpose: the previous DOMPurify/jsdom implementation
 * initialised a jsdom window at import time, which crashed the product page
 * (500) in the Vercel serverless runtime while working locally. This
 * tokenizer does the same job with no runtime dependency at all.
 */
export function sanitizeHtml(html: string): string {
  const src = html ?? "";
  let out = "";
  let i = 0;
  const dropStack: string[] = [];
  while (i < src.length) {
    const lt = src.indexOf("<", i);
    if (lt === -1) {
      if (dropStack.length === 0) out += src.slice(i);
      break;
    }
    if (dropStack.length === 0) out += src.slice(i, lt);
    const gt = src.indexOf(">", lt);
    if (gt === -1) break; // unterminated tag — drop the rest
    const rawTag = src.slice(lt + 1, gt).trim();
    // Comments, doctypes, processing instructions — drop.
    if (rawTag.startsWith("!") || rawTag.startsWith("?")) {
      i = gt + 1;
      continue;
    }
    const isClose = rawTag.startsWith("/");
    const nameMatch = rawTag.replace(/^\//, "").match(/^[a-zA-Z][a-zA-Z0-9]*/);
    const name = (nameMatch?.[0] ?? "").toLowerCase();
    if (!name) {
      i = gt + 1;
      continue;
    }
    if (DROP_CONTENT_TAGS.has(name)) {
      if (!isClose) dropStack.push(name);
      else if (dropStack.length > 0 && dropStack[dropStack.length - 1] === name) dropStack.pop();
      i = gt + 1;
      continue;
    }
    if (dropStack.length > 0) {
      i = gt + 1;
      continue;
    }
    if (isClose) {
      if (ALLOWED_TAGS.has(name) && !VOID_TAGS.has(name)) out += `</${name}>`;
      i = gt + 1;
      continue;
    }
    if (!ALLOWED_TAGS.has(name)) {
      i = gt + 1;
      continue;
    }
    out += `<${name}${cleanAttrs(name, rawTag)}>`;
    i = gt + 1;
  }
  return out;
}

/**
 * A product description may be old plain text (no tags — written before the
 * rich text editor) or new editor HTML. Plain text is escaped and its line
 * breaks become <br>; HTML is sanitized.
 */
export function descriptionToHtml(raw: string): string {
  const text = raw ?? "";
  if (!/<[a-z][\s\S]*>/i.test(text)) {
    const escaped = text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
    return `<p>${escaped.replace(/\r?\n/g, "<br>")}</p>`;
  }
  return sanitizeHtml(text);
}
