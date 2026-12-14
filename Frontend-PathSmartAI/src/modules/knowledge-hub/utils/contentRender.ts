import { markdownToHtml, sanitizeHtml } from './mediaHandling';

/**
 * Convert :::callout / :::accordion block markers into their HTML form.
 * Shared by the article editor (save + preview) and Reader View so both
 * render identically.
 */
export function transformBlocksToHtml(input: string): string {
  if (!input) return input;

  // NOTE: do NOT normalize `</p><p>` breaks here - that collapses every
  // paragraph boundary into literal newlines inside one <p>, breaking
  // preview/save parity. The marker regexes below already accept raw HTML
  // (`<p>:::info</p>...<p>:::</p>`), plain newlines, and <br> separators.
  const fromHtmlish = input;

  // A marker typed on a heading line captures the heading's closing tag as
  // the start of the body; a stray `</h1>` inside the callout div closes all
  // ancestor elements during parsing and destroys the output structure.
  const cleanBlockBody = (body: string) =>
    body.trim().replace(/^(?:<\/(h[1-6]|p)>)+/i, '').replace(/\n/g, '<br>');

  const toCallout = (kind: 'info' | 'warning' | 'tip', body: string) => {
    const title = kind === 'warning' ? 'Warning' : kind === 'tip' ? 'Tip' : 'Info';
    const cls = kind === 'warning' ? 'db-callout-warning' : kind === 'tip' ? 'db-callout-tip' : 'db-callout-info';
    const safeBody = cleanBlockBody(body);
    return `<div class="db-callout ${cls}"><div class="db-callout-title">${title}</div><div class="db-callout-body">${safeBody}</div></div>`;
  };

  const toAccordion = (title: string, body: string) => {
    const safeTitle = (title || '').trim();
    const safeBody = cleanBlockBody(body);
    return `<details class="db-accordion"><summary>${safeTitle || 'Details'}</summary><div class="db-accordion-body">${safeBody}</div></details>`;
  };

  const replaceAll = (s: string) => {
    let out = s;
    // Handle potential <p> tags around markers from rich text editors
    out = out.replace(/(?:<p>)?:::(info|warning|tip)(?:<\/p>)?\s*(?:\n|<br\s*\/?>)?([\s\S]*?)(?:\n|<br\s*\/?>)?(?:<p>)?:::(?:<\/p>)?/g, (_, kind, body) => toCallout(kind, body));
    out = out.replace(/(?:<p>)?:::accordion\s+([^\n<]+)(?:<\/p>)?\s*(?:\n|<br\s*\/?>)?([\s\S]*?)(?:\n|<br\s*\/?>)?(?:<p>)?:::(?:<\/p>)?/g, (_, title, body) => toAccordion(title, body));
    return out;
  };

  return replaceAll(fromHtmlish);
}

/**
 * Render stored article content (html | markdown | text) to sanitized HTML.
 * Single source of truth for the editor preview and Reader View.
 */
export function renderArticleHtml(content: string | null | undefined, contentType: string | null | undefined): string {
  const value = content || '';
  if (contentType === 'markdown') return sanitizeHtml(transformBlocksToHtml(markdownToHtml(value)));
  if (contentType === 'text') {
    const escaped = value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    return `<pre>${escaped}</pre>`;
  }
  return sanitizeHtml(transformBlocksToHtml(value));
}
