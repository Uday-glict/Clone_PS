/**
 * Media Handling Utility - Production-Grade
 * Handles inline media extraction, conversion, upload, and HTML processing
 */

export const SUPPORTED_IMPORT_TYPES = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
export const SUPPORTED_MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'video/mp4', 'video/webm'];
export const SUPPORTED_ATTACHMENT_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'video/mp4', 'application/zip', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];

// File size limits (in bytes)
export const FILE_SIZE_LIMITS = {
  image: 5 * 1024 * 1024, // 5MB
  video: 50 * 1024 * 1024, // 50MB
  document: 20 * 1024 * 1024, // 20MB
  attachment: 100 * 1024 * 1024, // 100MB
};

// ============================================================================
// FILE VALIDATION
// ============================================================================

export interface ValidationResult {
  isValid: boolean;
  error?: string;
}

export function validateFile(file: File, type: 'image' | 'video' | 'document' | 'attachment'): ValidationResult {
  if (!file) {
    return { isValid: false, error: 'File is required' };
  }

  const maxSize = FILE_SIZE_LIMITS[type];
  if (file.size > maxSize) {
    return {
      isValid: false,
      error: `File size exceeds ${maxSize / 1024 / 1024}MB limit`,
    };
  }

  let allowedTypes: string[];
  if (type === 'image') {
    allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
  } else if (type === 'video') {
    allowedTypes = ['video/mp4', 'video/webm'];
  } else if (type === 'document') {
    allowedTypes = SUPPORTED_IMPORT_TYPES;
  } else {
    allowedTypes = SUPPORTED_ATTACHMENT_TYPES;
  }

  if (!allowedTypes.includes(file.type)) {
    return {
      isValid: false,
      error: `Unsupported file type: ${file.type}`,
    };
  }

  return { isValid: true };
}

// ============================================================================
// BASE64 & INLINE MEDIA HANDLING
// ============================================================================

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function base64ToBlob(base64: string, type: string = 'image/png'): Blob {
  const byteCharacters = atob(base64.split(',')[1]);
  const byteNumbers = new Array(byteCharacters.length);
  for (let i = 0; i < byteCharacters.length; i++) {
    byteNumbers[i] = byteCharacters.charCodeAt(i);
  }
  const byteArray = new Uint8Array(byteNumbers);
  return new Blob([byteArray], { type });
}

/**
 * Extract inline media (base64 images/videos) from HTML content
 */
export interface InlineMedia {
  type: 'image' | 'video';
  base64: string;
  mimeType: string;
}

export function extractInlineMedia(html: string): InlineMedia[] {
  const media: InlineMedia[] = [];
  
  // Extract base64 images
  const imgRegex = /<img[^>]+src="(data:image\/[^;]+;base64,[^"]+)"/g;
  let match;
  
  while ((match = imgRegex.exec(html)) !== null) {
    const [, base64Data] = match;
    const mimeType = base64Data.match(/data:([^;]+);base64/)?.[1] || 'image/png';
    media.push({ type: 'image', base64: base64Data, mimeType });
  }

  // Extract base64 videos
  const videoRegex = /<video[^>]*>.*?<source[^>]+src="(data:video\/[^;]+;base64,[^"]+)"/g;
  while ((match = videoRegex.exec(html)) !== null) {
    const [, base64Data] = match;
    const mimeType = base64Data.match(/data:([^;]+);base64/)?.[1] || 'video/mp4';
    media.push({ type: 'video', base64: base64Data, mimeType });
  }

  return media;
}

/**
 * Replace inline media base64 URLs with uploaded file URLs
 */
export function replaceInlineMediaUrls(html: string, replacements: Map<string, string>): string {
  let result = html;

  replacements.forEach((newUrl, base64) => {
    const escapedBase64 = base64.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const imgRegex = new RegExp(`src="${escapedBase64}"`, 'g');
    result = result.replace(imgRegex, `src="${newUrl}"`);
  });

  return result;
}

// ============================================================================
// HTML SANITIZATION & SECURITY
// ============================================================================

// List of allowed HTML tags for content
const ALLOWED_TAGS = new Set([
  'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'mark', 'hr',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'a', 'img', 'table', 'thead',
  'tbody', 'tr', 'td', 'th', 'col', 'colgroup', 'video', 'source', 'div', 'span', 'section',
  'details', 'summary'
]);

// Attributes allowed on every allowed tag (merged with tag-specific sets)
const COMMON_ATTRIBUTES = new Set([
  'class', 'id', 'style', 'data-id', 'data-color', 'data-definition', 'data-term',
  // Page boundary markers produced by PDF import (editable sidecar only).
  'data-page-break'
]);

// Tag-specific allowed attributes
const ALLOWED_ATTRIBUTES: Record<string, Set<string>> = {
  a: new Set(['href', 'title', 'target', 'rel']),
  img: new Set(['src', 'alt', 'title', 'width', 'height']),
  video: new Set(['width', 'height', 'controls', 'loop', 'autoplay', 'poster', 'preload']),
  source: new Set(['src', 'type']),
  details: new Set(['open']),
  ol: new Set(['start', 'type']),
  ul: new Set(['type']),
  col: new Set(['span']),
  colgroup: new Set(['span']),
  td: new Set(['colspan', 'rowspan']),
  th: new Set(['colspan', 'rowspan', 'scope']),
};

const DANGEROUS_VALUE = /expression\s*\(|javascript\s*:|url\s*\(\s*['"]?\s*javascript|-moz-binding|behavior\s*:/i;

function isSafeAttrValue(name: string, value: string): boolean {
  if (DANGEROUS_VALUE.test(value)) return false;
  if (name === 'href' && value.trim().toLowerCase().startsWith('javascript:')) return false;
  if (name === 'src' && value.trim().toLowerCase().startsWith('javascript:')) return false;
  return true;
}

/**
 * Sanitize HTML content to prevent XSS attacks
 */
export function sanitizeHtml(html: string): string {
  const div = document.createElement('div');
  div.innerHTML = html;
  
  const sanitize = (node: Node): Node => {
    if (node.nodeType === Node.TEXT_NODE) {
      return node;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) {
      return document.createTextNode('');
    }

    const element = node as Element;
    const tagName = element.tagName.toLowerCase();

    // Remove disallowed tags
    if (!ALLOWED_TAGS.has(tagName)) {
      // Non-text tags: drop content entirely (never surface script/style text)
      if (['script', 'style', 'textarea', 'noscript', 'iframe', 'object', 'embed'].includes(tagName)) {
        return document.createTextNode('');
      }
      const fragment = document.createDocumentFragment();
      const children = Array.from(node.childNodes);
      for (let i = 0; i < children.length; i++) {
        fragment.appendChild(sanitize(children[i]));
      }
      return fragment;
    }

    // Create new element to clean attributes
    const cleanElement = document.createElement(tagName);
    const allowedAttrs = new Set<string>([
      ...(ALLOWED_ATTRIBUTES[tagName] || []),
      ...COMMON_ATTRIBUTES,
    ]);

    for (let i = 0; i < element.attributes.length; i++) {
      const attr = element.attributes[i];
      if (allowedAttrs.has(attr.name) && isSafeAttrValue(attr.name, attr.value)) {
        cleanElement.setAttribute(attr.name, attr.value);
      }
    }

    // Recursively sanitize children (snapshot: appendChild MOVES nodes,
    // mutating the live childNodes list and skipping siblings otherwise)
    const children = Array.from(node.childNodes);
    for (let i = 0; i < children.length; i++) {
      cleanElement.appendChild(sanitize(children[i]));
    }

    return cleanElement;
  };

  const sanitized = sanitize(div);
  return (sanitized as Element).innerHTML;
}

/** Normalize imported content to the editor's document rules. */
export function normalizeImportedHtml(html: string): string {
  if (typeof document === 'undefined') return html;
  const wrapper = document.createElement('div');
  wrapper.innerHTML = sanitizeHtml(html || '<p></p>');

  wrapper.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach((node) => {
    node.classList.add('doc-import-heading');
  });
  wrapper.querySelectorAll('img').forEach((node) => {
    if (!node.getAttribute('alt')) node.setAttribute('alt', 'Imported image');
    node.setAttribute('loading', 'lazy');
    node.classList.add('doc-import-media');
  });
  wrapper.querySelectorAll('video').forEach((node) => {
    node.setAttribute('controls', '');
    node.setAttribute('preload', 'metadata');
    node.classList.add('doc-import-media');
  });
  wrapper.querySelectorAll('table').forEach((table) => {
    if (table.parentElement?.classList.contains('doc-import-table')) return;
    const container = document.createElement('div');
    container.className = 'doc-import-table';
    table.replaceWith(container);
    container.appendChild(table);
  });

  return sanitizeHtml(wrapper.innerHTML);
}

// ============================================================================
// FILE UPLOAD HELPERS
// ============================================================================

export interface MediaUploadResult {
  url: string;
  fileId: string;
  type: 'image' | 'video' | 'document';
  size: number;
}

/**
 * Prepare FormData for media upload
 */
export function prepareMediaFormData(
  file: File,
  articleId: string,
  category: 'inline' | 'attachment'
): FormData {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('articleId', articleId);
  formData.append('category', category);
  formData.append('originalName', file.name);
  formData.append('mimeType', file.type);
  formData.append('size', file.size.toString());
  return formData;
}

// ============================================================================
// HTML CONTENT PROCESSING
// ============================================================================

export interface ContentProcessResult {
  cleanHtml: string;
  inlineMedia: InlineMedia[];
  attachments: File[];
}

/**
 * Process raw HTML content for storage
 */
export function processContentForStorage(
  html: string,
  attachments: File[] = []
): ContentProcessResult {
  return {
    cleanHtml: sanitizeHtml(html),
    inlineMedia: extractInlineMedia(html),
    attachments,
  };
}

/**
 * Convert HTML to plain text (for preview/summary)
 */
export function htmlToPlainText(html: string): string {
  const div = document.createElement('div');
  div.innerHTML = html;
  return div.textContent || div.innerText || '';
}

/**
 * Extract first N words as summary
 */
export function generateSummary(html: string, wordCount: number = 50): string {
  const text = htmlToPlainText(html);
  const words = text.split(/\s+/);
  return words.slice(0, wordCount).join(' ') + (words.length > wordCount ? '...' : '');
}

// ============================================================================
// DOCUMENT CONVERSION (Placeholder for external service)
// ============================================================================

/**
 * Convert PDF/DOCX to HTML
 * NOTE: This requires backend support or external service (LibreOffice, pandoc, etc.)
 * Frontend placeholder that returns raw content
 */
export async function convertDocumentToHtml(file: File): Promise<string> {
  const validation = validateFile(file, 'document');
  if (!validation.isValid) {
    throw new Error(validation.error || 'Invalid document');
  }

  // DOCX EXTRACTION (Mammoth)
  if (file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    try {
      const mammothModule: any = await import('mammoth/mammoth.browser');
      const arrayBuffer = await file.arrayBuffer();
      const result = await mammothModule.convertToHtml({ arrayBuffer }, {
        includeDefaultStyleMap: true,
      });
      return sanitizeHtml(result.value || '<p></p>');
    } catch (err: any) {
      console.error('Mammoth extraction failed:', err);
      throw new Error('Failed to extract content from DOCX file.');
    }
  }

  // PDF EXTRACTION (PDF.js)
  if (file.type === 'application/pdf') {
    try {
      const pdfjs: any = await import('pdfjs-dist');
      // Production worker source
      pdfjs.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.js`;

      const data = new Uint8Array(await file.arrayBuffer());
      const loadingTask = pdfjs.getDocument({ data });
      const pdf = await loadingTask.promise;

      const escapeHtml = (s: string) =>
        s
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');

      const parts: string[] = [];
      for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
        const page = await pdf.getPage(pageNum);
        const textContent = await page.getTextContent();
        const text = (textContent.items || [])
          .map((it: any) => (typeof it.str === 'string' ? it.str : ''))
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (text) parts.push(`<p>${escapeHtml(text)}</p>`);
      }

      return parts.length > 0 ? parts.join('') : '<p></p>';
    } catch (err: any) {
      console.error('PDF extraction failed:', err);
      throw new Error('Failed to extract text from PDF. Ensure the file is not protected.');
    }
  }

  const fallback = await file.text();
  return sanitizeHtml(`<pre>${fallback}</pre>`);
}

// ============================================================================
// MARKDOWN PROCESSING
// ============================================================================

/**
 * Convert Markdown to HTML
 * NOTE: Requires markdown-it or similar library
 */
export function markdownToHtml(markdown: string): string {
  // Placeholder - actual implementation requires markdown-it library
  // For now, basic conversion
  const html = markdown
    .replace(/^### (.*?)$/gm, '<h3>$1</h3>')
    .replace(/^## (.*?)$/gm, '<h2>$1</h2>')
    .replace(/^# (.*?)$/gm, '<h1>$1</h1>')
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/\n\n/g, '</p><p>')
    .replace(/\n/g, '<br>');
  return `<p>${html}</p>`;
}

/**
 * Convert HTML to Markdown
 * NOTE: Requires turndown or similar library
 */
export function htmlToMarkdown(html: string): string {
  // Placeholder - actual implementation requires turndown library
  let markdown = html
    .replace(/<h1>(.*?)<\/h1>/g, '# $1')
    .replace(/<h2>(.*?)<\/h2>/g, '## $1')
    .replace(/<h3>(.*?)<\/h3>/g, '### $1')
    .replace(/<strong>(.*?)<\/strong>/g, '**$1**')
    .replace(/<em>(.*?)<\/em>/g, '*$1*')
    .replace(/<p>(.*?)<\/p>/g, '$1\n\n')
    .replace(/<br>/g, '\n');
  return markdown;
}

// ============================================================================
// EXPORT HELPERS
// ============================================================================

/**
 * Download file from URL
 */
export async function downloadFile(url: string, filename: string): Promise<void> {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
}

/**
 * Generate unique filename
 */
export function generateUniqueFilename(originalName: string): string {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(7);
  const name = originalName.replace(/\.[^/.]+$/, '');
  const ext = originalName.substring(originalName.lastIndexOf('.'));
  return `${name}_${timestamp}_${random}${ext}`;
}
