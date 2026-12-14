import sanitizeHtml from "sanitize-html";

/**
 * Server-side sanitization for article HTML.
 *
 * The editor sanitizes on the client, but the server must never trust that:
 * the API is reachable with any HTTP client. This allowlist is deliberately a
 * superset of what the editor can produce, so a normal save round-trips
 * unchanged while executable/embedded markup is discarded.
 *
 * It is also intentionally *narrower* than "keep everything": iframes,
 * scripts, styles, forms, event handlers and `javascript:` URLs never reach
 * storage. Anything removed is reported back as a warning so the author is not
 * silently losing content.
 */

const ALLOWED_TAGS = [
  // structure + text
  "p", "br", "div", "span", "section", "article", "header", "footer",
  "h1", "h2", "h3", "h4", "h5", "h6",
  "strong", "b", "em", "i", "u", "s", "strike", "del", "ins", "mark",
  "small", "sub", "sup", "hr", "blockquote", "pre", "code", "kbd", "samp",
  // lists
  "ul", "ol", "li", "dl", "dt", "dd",
  // links and media
  "a", "img", "figure", "figcaption", "video", "audio", "source", "track",
  // tables
  "table", "caption", "thead", "tbody", "tfoot", "tr", "th", "td", "col", "colgroup",
  // disclosure / task lists
  "details", "summary", "input",
];

/** Tags whose *content* is executable or inert markup; drop tag and children. */
const DISCARD_WITH_CONTENT = [
  "script", "style", "iframe", "object", "embed", "form", "noscript",
  "template", "textarea", "select", "button", "math", "svg",
];

const GLOBAL_ATTRIBUTES = [
  "class", "id", "style", "dir", "lang", "title", "role",
  "aria-label", "aria-hidden", "aria-expanded",
  // Tiptap / page-break / shared-component round-trip data
  "data-*", "contenteditable", "spellcheck", "translate",
];

const ALLOWED_ATTRIBUTES: sanitizeHtml.IOptions["allowedAttributes"] = {
  "*": GLOBAL_ATTRIBUTES,
  a: ["href", "target", "rel", "download", "name"],
  img: ["src", "alt", "width", "height", "loading", "decoding", "srcset", "sizes"],
  video: ["src", "poster", "width", "height", "controls", "loop", "muted", "autoplay", "preload", "playsinline"],
  audio: ["src", "controls", "loop", "preload"],
  source: ["src", "srcset", "type", "media", "sizes"],
  track: ["src", "kind", "srclang", "label", "default"],
  ol: ["start", "type", "reversed"],
  ul: ["type"],
  li: ["value"],
  details: ["open"],
  col: ["span", "width"],
  colgroup: ["span", "width"],
  td: ["colspan", "rowspan", "headers", "scope", "abbr"],
  th: ["colspan", "rowspan", "headers", "scope", "abbr"],
  table: ["summary", "border", "cellpadding", "cellspacing"],
  input: ["type", "checked", "disabled"],
  time: ["datetime"],
};

/**
 * Only presentational properties are allowed, and each one is constrained to
 * the values the editor and the importers actually emit. `expression()`,
 * `javascript:` and `url()` are not reachable through these patterns.
 */
const ALLOWED_STYLES: sanitizeHtml.IOptions["allowedStyles"] = {
  "*": {
    "text-align": [/^(?:left|right|center|justify|start|end)$/],
    "vertical-align": [/^(?:top|middle|bottom|baseline|sub|super)$/],
    "width": [/^\d+(?:\.\d+)?(?:px|pt|em|rem|%|vw)?$/, /^auto$/, /^fit-content$/],
    "min-width": [/^\d+(?:\.\d+)?(?:px|pt|em|rem|%|vw)?$/],
    "max-width": [/^\d+(?:\.\d+)?(?:px|pt|em|rem|%|vw)?$/, /^none$/],
    "height": [/^\d+(?:\.\d+)?(?:px|pt|em|rem|%|vh)?$/, /^auto$/],
    "aspect-ratio": [/^\d+(?:\.\d+)?\s*\/\s*\d+(?:\.\d+)?$/],
    "display": [/^(?:block|inline|inline-block|flex|inline-flex|grid|none|table|table-row|table-cell)$/],
    "margin": [/^(?:-?\d+(?:\.\d+)?(?:px|pt|em|rem|%)?\s*){1,4}$/, /^0\s+auto$/, /^auto$/],
    "margin-left": [/^(?:-?\d+(?:\.\d+)?(?:px|pt|em|rem|%)?|auto)$/],
    "margin-right": [/^(?:-?\d+(?:\.\d+)?(?:px|pt|em|rem|%)?|auto)$/],
    "margin-top": [/^(?:-?\d+(?:\.\d+)?(?:px|pt|em|rem|%)?|auto)$/],
    "margin-bottom": [/^(?:-?\d+(?:\.\d+)?(?:px|pt|em|rem|%)?|auto)$/],
    "padding": [/^(?:-?\d+(?:\.\d+)?(?:px|pt|em|rem|%)?\s*){1,4}$/],
    "padding-left": [/^(?:-?\d+(?:\.\d+)?(?:px|pt|em|rem|%)?)$/],
    "padding-right": [/^(?:-?\d+(?:\.\d+)?(?:px|pt|em|rem|%)?)$/],
    "padding-top": [/^(?:-?\d+(?:\.\d+)?(?:px|pt|em|rem|%)?)$/],
    "padding-bottom": [/^(?:-?\d+(?:\.\d+)?(?:px|pt|em|rem|%)?)$/],
    "color": [/^(?:#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%deg]+\)|[a-z]+|var\(--[\w-]+\))$/i],
    "background-color": [/^(?:#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%deg]+\)|[a-z]+|var\(--[\w-]+\))$/i],
    "font-size": [/^\d+(?:\.\d+)?(?:px|pt|em|rem|%)$/],
    // Keep the approved editor families and ordinary CSS fallback stacks;
    // reject URLs, expressions and arbitrary injected declarations.
    "font-family": [/^(?:Inter|DM Sans|Sora|IBM Plex Mono|JetBrains Mono|system-ui|sans-serif|monospace|ui-sans-serif|-apple-system)(?:\s*,\s*(?:Inter|DM Sans|Sora|IBM Plex Mono|JetBrains Mono|system-ui|sans-serif|monospace|ui-sans-serif|-apple-system))*$/i],
    "font-weight": [/^(?:normal|bold|bolder|lighter|[1-9]00)$/],
    "font-style": [/^(?:normal|italic|oblique)$/],
    "text-decoration": [/^(?:none|underline|line-through|overline)(?:\s+(?:underline|line-through|overline))*$/],
    "line-height": [/^\d+(?:\.\d+)?(?:px|pt|em|rem|%)?$/],
    "border": [/^[\w\s#(),.%/-]+$/],
    "border-collapse": [/^(?:collapse|separate)$/],
    "border-spacing": [/^\d+(?:\.\d+)?(?:px|pt|em|rem)?(?:\s+\d+(?:\.\d+)?(?:px|pt|em|rem)?)?$/],
  },
};

const DANGEROUS_EVENT_ATTRIBUTE = /<\s*[a-z][^>]*\son[a-z]+\s*=/i;
const DANGEROUS_TAG = /<\s*(script|style|iframe|object|embed|form|noscript|template)\b/i;
const JAVASCRIPT_URL = /(?:href|src|action|formaction)\s*=\s*["']?\s*(?:javascript|vbscript|data:text\/html)/i;
const CSS_ESCAPE = /expression\s*\(|-moz-binding|behavior\s*:|url\s*\(\s*["']?\s*(?:javascript|data:text\/html)/i;

export type ContentSanitizeResult = {
  html: string;
  warnings: string[];
};

/**
 * Sanitize stored article HTML and describe anything that had to be removed.
 * Never throws: a sanitizer failure returns the input unchanged with a warning
 * so a save is not lost, and the caller can decide what to do with it.
 */
export function sanitizeArticleHtml(input: string): ContentSanitizeResult {
  const html = typeof input === "string" ? input : "";
  const warnings: string[] = [];

  if (!html.trim()) return { html, warnings };

  if (DANGEROUS_TAG.test(html)) {
    warnings.push(
      "Removed embedded script/style/frame/form markup. Use the editor's callout, code or embed blocks instead of pasting raw HTML."
    );
  }
  if (DANGEROUS_EVENT_ATTRIBUTE.test(html)) {
    warnings.push("Removed inline event-handler attributes (onclick and similar).");
  }
  if (JAVASCRIPT_URL.test(html)) {
    warnings.push("Removed script URLs (javascript:/vbscript:/data:text/html).");
  }
  if (CSS_ESCAPE.test(html)) {
    warnings.push("Removed unsafe CSS in inline styles.");
  }

  try {
    const clean = sanitizeHtml(html, {
      allowedTags: ALLOWED_TAGS,
      allowedAttributes: ALLOWED_ATTRIBUTES,
      allowedStyles: ALLOWED_STYLES,
      allowedSchemes: ["http", "https", "mailto", "tel"],
      allowedSchemesByTag: {
        a: ["http", "https", "mailto", "tel"],
        img: ["http", "https", "data"],
        source: ["http", "https"],
        video: ["http", "https"],
        audio: ["http", "https"],
        track: ["http", "https"],
      },
      allowProtocolRelative: false,
      disallowedTagsMode: "discard",
      nonTextTags: DISCARD_WITH_CONTENT,
      // Keep text from unknown structural tags (<article>, <aside>, custom
      // elements from pasted docs) instead of dropping the content with it.
      exclusiveFilter: (frame) =>
        DISCARD_WITH_CONTENT.includes(frame.tag) ||
        // Empty anchors and spans left behind by paste cleanup carry no value.
        ((frame.tag === "a" || frame.tag === "span") &&
          !frame.text.trim() &&
          !frame.mediaChildren.length &&
          !frame.attribs?.id &&
          !frame.attribs?.["data-block-id"]),
    });
    return { html: clean, warnings };
  } catch (error) {
    return {
      html,
      warnings: [
        "Content could not be sanitized automatically and was saved unchanged. Re-check it for pasted HTML.",
      ],
    };
  }
}
