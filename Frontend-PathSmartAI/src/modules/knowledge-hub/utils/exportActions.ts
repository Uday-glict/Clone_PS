import { apiClient } from '@/services/apiClient';
import { knowledgeHubService } from '@/services/knowledgeHubService';
import { renderArticleHtml } from './contentRender';
import { sanitizeHtml } from './mediaHandling';

export type ExportFormat = 'pdf' | 'docx';

const API_BASE = (apiClient.defaults.baseURL || 'http://localhost:3000').replace(/\/$/, '');

const MAX_PRINT_ARTICLES = 120;
const MAX_PRINT_DEPTH = 10;

type PrintSection = { name: string; html: string; heading?: boolean };

function authHeaders(): Record<string, string> {
  const token = localStorage.getItem('auth_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function safeFilename(name: string, format: ExportFormat): string {
  const stem = (name || 'document')
    .normalize('NFKD')
    .replace(/[^\w\s.-]/g, '')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[_.-]+|[_.-]+$/g, '')
    .slice(0, 80);
  return `${stem || 'document'}.${format}`;
}

function filenameFromHeaders(header: string | null, fallback: string): string {
  if (!header) return fallback;
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(header);
  if (!match) return fallback;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoke on the next frame so the download has started.
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function downloadExport(path: string, name: string, format: ExportFormat) {
  const response = await fetch(`${API_BASE}${path}`, {
    method: 'GET',
    headers: authHeaders(),
  });

  if (!response.ok) {
    let message = `Export failed (${response.status})`;
    try {
      const payload = await response.json();
      if (payload?.message) message = payload.message;
    } catch {
      // Non-JSON error body: keep the status message.
    }
    throw new Error(message);
  }

  const blob = await response.blob();
  saveBlob(blob, filenameFromHeaders(response.headers.get('Content-Disposition'), safeFilename(name, format)));
}

export async function downloadArticleExport(
  articleId: string,
  name: string,
  format: ExportFormat,
  status: 'draft' | 'published' = 'draft'
) {
  const suffix = status === 'published' ? '?status=published' : '';
  await downloadExport(`/knowledge/articles/${articleId}/export/${format}${suffix}`, name, format);
}

export async function downloadCategoryExport(
  categoryId: string,
  name: string,
  format: ExportFormat,
  status: 'draft' | 'published' | 'all' = 'all'
) {
  await downloadExport(`/knowledge/categories/${categoryId}/export/${format}?status=${status}`, name, format);
}

export async function downloadWorkspaceExport(
  productId: string,
  workspaceId: string,
  name: string,
  format: ExportFormat,
  status: 'draft' | 'published' | 'all' = 'all'
) {
  await downloadExport(
    `/knowledge/workspaces/${productId}/${workspaceId}/export/${format}?status=${status}`,
    name,
    format
  );
}

/* -------------------------------------------------------------------------- */
/*                                   Print                                    */
/* -------------------------------------------------------------------------- */

const PRINT_STYLES = `
  @page { size: A4; margin: 18mm; }
  * { box-sizing: border-box; }
  body {
    font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    color: #111827; font-size: 11.5pt; line-height: 1.55; margin: 0;
  }
  .doc-print-header { border-bottom: 1px solid #d1d5db; padding-bottom: 8px; margin-bottom: 18px; }
  .doc-print-header h1 { font-size: 20pt; margin: 0 0 4px; }
  .doc-print-header .meta { color: #6b7280; font-size: 9pt; }
  section.article { break-before: page; page-break-before: always; }
  section.article:first-of-type { break-before: auto; page-break-before: auto; }
  section.article > h2 { font-size: 15pt; margin: 0 0 4px; }
  section.article .section-path { color: #6b7280; font-size: 9pt; margin-bottom: 12px; }
  h1, h2, h3, h4, h5, h6 { color: #111827; line-height: 1.25; break-after: avoid; page-break-after: avoid; }
  h1 { font-size: 17pt; margin: 18px 0 8px; }
  h2 { font-size: 14pt; margin: 16px 0 7px; }
  h3 { font-size: 12.5pt; margin: 14px 0 6px; }
  p { margin: 0 0 9px; }
  ul, ol { margin: 0 0 10px; padding-left: 22px; }
  li { margin-bottom: 4px; }
  table { border-collapse: collapse; width: 100%; margin: 8px 0 14px; font-size: 10pt; }
  th, td { border: 1px solid #9ca3af; padding: 5px 6px; vertical-align: top; text-align: left; }
  th { background: #f3f4f6; }
  img { max-width: 100%; height: auto; }
  figure { margin: 10px 0; }
  figcaption { color: #6b7280; font-size: 9pt; }
  blockquote { margin: 10px 0; padding: 6px 12px; border-left: 3px solid #d1d5db; color: #4b5563; }
  pre { background: #f9fafb; border: 1px solid #e5e7eb; padding: 8px; font-size: 9pt; white-space: pre-wrap; }
  code { font-family: Consolas, "Courier New", monospace; font-size: 0.92em; }
  .db-callout, .db-accordion { border: 1px solid #d1d5db; border-radius: 6px; padding: 8px 10px; margin: 10px 0; }
  .db-callout-title { font-weight: 600; margin-bottom: 4px; }
  .db-accordion > summary { font-weight: 600; cursor: default; }
`;

export function buildPrintDocument(title: string, sections: PrintSection[]): string {
  const escapedTitle = escapeHtml(title);
  const date = new Date().toLocaleDateString();
  const body = sections
    .map((section) => {
      if (section.heading) {
        return `<section class="article"><h2>${escapeHtml(section.name)}</h2></section>`;
      }
      return `<section class="article">
        <h2>${escapeHtml(section.name)}</h2>
        <div class="article-body">${section.html}</div>
      </section>`;
    })
    .join('\n');

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>${escapedTitle}</title>
<style>${PRINT_STYLES}</style>
</head>
<body>
  <header class="doc-print-header">
    <h1>${escapedTitle}</h1>
    <div class="meta">PathSmart Knowledge Hub · Printed ${escapeHtml(date)}</div>
  </header>
  ${body}
</body>
</html>`;
}

function escapeHtml(value: string): string {
  return (value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function openPrintFrame(html: string) {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  // Positioned off-screen instead of `visibility:hidden`: some engines print a
  // hidden iframe as a blank page.
  frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:900px;height:1200px;border:0;opacity:0;';
  frame.srcdoc = html;
  document.body.appendChild(frame);

  await new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    frame.addEventListener('load', done, { once: true });
    setTimeout(done, 2500);
  });

  const win = frame.contentWindow;
  const doc = frame.contentDocument;
  if (!win || !doc) {
    frame.remove();
    throw new Error('Print preview could not be prepared');
  }

  // Give images a moment to load; printing an empty frame is worse than a
  // slightly delayed dialog.
  const images = Array.from(doc.images);
  await Promise.all(
    images.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete) return resolve();
          img.addEventListener('load', () => resolve(), { once: true });
          img.addEventListener('error', () => resolve(), { once: true });
          setTimeout(resolve, 3000);
        })
    )
  );

  win.focus();
  win.print();
  setTimeout(() => frame.remove(), 1500);
}

async function articleSection(articleId: string, name: string): Promise<PrintSection | null> {
  try {
    const data: any = await knowledgeHubService.getArticle(articleId, 'draft');
    if (!data?.content || !String(data.content).trim()) return null;
    const html = sanitizeHtml(renderArticleHtml(data.content, data.contentType));
    return { name: data.articleName || name || 'Article', html };
  } catch {
    return null;
  }
}

export async function printArticle(articleId: string, name: string) {
  const section = await articleSection(articleId, name);
  if (!section) throw new Error('This article has no content to print');
  await openPrintFrame(buildPrintDocument(section.name, [section]));
}

export async function printCategory(
  categoryId: string,
  name: string,
  productId: string,
  workspaceId: string
) {
  const sections: PrintSection[] = [];
  const visited = new Set<string>([categoryId]);

  const walk = async (parentId: string, depth: number) => {
    if (sections.length >= MAX_PRINT_ARTICLES || depth > MAX_PRINT_DEPTH) return;
    const children: any[] =
      ((await knowledgeHubService.getChildNodes(parentId, productId, workspaceId, 'all')) as unknown as any[]) || [];
    for (const child of children) {
      if (sections.length >= MAX_PRINT_ARTICLES) return;
      if (visited.has(child.id)) continue;
      visited.add(child.id);
      if (child.type === 'category') {
        sections.push({ name: child.name || 'Category', html: '', heading: true });
        await walk(child.id, depth + 1);
      } else {
        const section = await articleSection(child.id, child.name);
        if (section) sections.push(section);
        await walk(child.id, depth + 1);
      }
    }
  };

  await walk(categoryId, 0);

  if (!sections.some((section) => !section.heading)) {
    throw new Error('This category has no content to print');
  }

  await openPrintFrame(buildPrintDocument(name || 'Category', sections));
}
