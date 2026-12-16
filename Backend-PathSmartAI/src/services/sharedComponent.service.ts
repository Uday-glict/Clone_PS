import sanitizeHtml from "sanitize-html";
import { env } from "../config/env";
import {
  SharedComponent,
  SharedComponentUsage,
  SharedComponentVersion,
} from "../models/sharedComponent.model";
import { SharedComponentRepository } from "../repositories/sharedComponent.repository";
import { StorageService } from "./storage.service";
import { MediaService } from "./media.service";
import { FileExtractorUtil } from "../utils/fileExtractor.util";
import { HtmlFormatterUtil } from "../utils/htmlFormatter.util";
import { extractPdfStructure } from "../utils/pdfStructureExtractor.util";

/** Max size for imported documents (PDF/DOCX), matching the article import. */
const MAX_DOCUMENT_BYTES = 25 * 1024 * 1024;

const SANITIZE = {
  allowedTags: sanitizeHtml.defaults.allowedTags.concat([
    "img",
    "span",
    "details",
    "summary",
    "kbd",
    "mark",
    "u",
    "s",
    "hr",
    "col",
    "colgroup",
  ]),
  allowedAttributes: {
    "*": [
      "style",
      "class",
      "id",
      "href",
      "src",
      "alt",
      "data-id",
      "data-color",
      "data-term",
      "data-definition",
    ],
    a: ["href", "target", "rel", "title"],
    img: ["src", "alt", "title", "width", "height"],
    video: ["width", "height", "controls", "loop", "autoplay", "poster", "preload"],
    source: ["src", "type"],
    td: ["colspan", "rowspan"],
    th: ["colspan", "rowspan", "scope"],
    ol: ["start", "type"],
    ul: ["type"],
    col: ["span"],
    colgroup: ["span"],
    details: ["open"],
  },
  // base64 images are valid pre-save (the editor asset picker inserts data
  // URLs; save converts them to uploaded file URLs afterwards)
  allowedSchemesByTag: {
    img: ["http", "https", "data"],
  },
};

const UPLOAD_MIME_ALLOWLIST = [
  "text/html",
  "text/markdown",
  "text/plain",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
];

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

// Max nesting level for refs[] expansion inside resolveContent.
const MAX_RESOLVE_DEPTH = 3;

// Plan-approved [[...]] placeholder kinds → hyphenated DB/model type names
// (glossary is auto-linked separately, never a [[...]] ref).
const REF_TYPE_ALIASES: Record<string, string> = {
  template: "template",
  snippet: "snippet",
  variable: "variable",
  component: "custom-component",
  page: "custom-page",
};

export interface SharedComponentListResult {
  items: SharedComponent[];
  pagination: {
    page: number;
    limit: number;
    totalRecords: number;
    totalPages: number;
  };
}

export interface SharedComponentUploadResult {
  fileUrl: string;
  storagePath: string;
  mimeType: string;
  extractedText?: string;
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export class SharedComponentService {
  constructor(
    private repo: SharedComponentRepository = new SharedComponentRepository(),
    private storage: typeof StorageService = StorageService
  ) {}

  async create(p: Record<string, unknown>): Promise<SharedComponent> {
    const res = await this.repo.create(p);
    return res as SharedComponent;
  }

  async list(q: {
    productId: string;
    type?: string;
    status: string;
    search?: string;
    page: number;
    limit: number;
  }): Promise<SharedComponentListResult> {
    const res = await this.repo.list(q);
    return res as SharedComponentListResult;
  }

  async get(componentId: string): Promise<SharedComponent> {
    const res = await this.repo.getById(componentId);
    return res as SharedComponent;
  }

  async update(
    componentId: string,
    p: Record<string, unknown>
  ): Promise<{ success: boolean }> {
    await this.repo.update(componentId, p);
    return { success: true };
  }

  async publish(
    componentId: string,
    userId: string
  ): Promise<{ success: boolean }> {
    await this.repo.publish(componentId, userId);
    return { success: true };
  }

  async unpublish(
    componentId: string,
    userId: string
  ): Promise<{ success: boolean }> {
    await this.repo.unpublish(componentId, userId);
    return { success: true };
  }

  async archive(
    componentId: string,
    userId: string
  ): Promise<{ success: boolean }> {
    await this.repo.archive(componentId, userId);
    return { success: true };
  }

  async remove(componentId: string, userId: string) {
    return this.repo.remove(componentId, userId);
  }

  async versions(componentId: string): Promise<SharedComponentVersion[]> {
    const res = await this.repo.versions(componentId);
    return (res ?? []) as SharedComponentVersion[];
  }

  async restore(
    componentId: string,
    versionNumber: number,
    userId: string
  ): Promise<{ success: boolean }> {
    await this.repo.restore(componentId, versionNumber, userId);
    return { success: true };
  }

  /**
   * Document import for templates - the same pipeline used by Knowledge Hub
   * articles, so PDFs preview pixel-exactly and DOCX keeps mammoth's
   * conversion:
   *   - PDF : source file stored + text/headings/images extracted (editable)
   *   - DOCX: mammoth conversion (images uploaded as extracted media)
   */
  async importDocumentPreview(params: {
    file: Express.Multer.File;
    productId?: string;
    userId: string;
  }): Promise<{
    content: string;
    text: string;
    media: unknown[];
    sourcePdfUrl: string | null;
    pageCount: number | null;
    headings: unknown[];
    meta: Record<string, unknown>;
  }> {
    const file = params.file;
    if (!file || !file.buffer?.length) {
      throw Object.assign(new Error("No file provided"), { status: 400 });
    }
    if (file.size > MAX_DOCUMENT_BYTES) {
      throw Object.assign(new Error("File exceeds the 25MB limit"), { status: 400 });
    }

    const isPdf =
      file.mimetype === "application/pdf" ||
      file.originalname.toLowerCase().endsWith(".pdf");

    if (!isPdf) {
      // DOCX (and any other allowed document) - existing converter.
      const extracted = await FileExtractorUtil.extractFileContent(file, {
        userId: params.userId,
        productId: params.productId,
      });
      const wordCount = HtmlFormatterUtil.getWordCount(extracted.text || "");
      return {
        content: extracted.html,
        text: extracted.text,
        media: extracted.media ?? [],
        sourcePdfUrl: null,
        pageCount: null,
        headings: [],
        meta: {
          wordCount,
          estimatedReadTime: HtmlFormatterUtil.getEstimatedReadTime(wordCount),
          imageCount: (extracted.media ?? []).filter(
            (m: any) => m.mediaType === "image"
          ).length,
        },
      };
    }

    // PDF - same extraction as articles (text + headings + embedded images).
    const structure = await extractPdfStructure(file.buffer, {
      productId: params.productId,
      userId: params.userId,
    });

    let sourcePdfUrl: string | null = null;
    try {
      sourcePdfUrl = await MediaService.uploadMedia(
        file.buffer,
        params.productId,
        params.userId,
        file.originalname,
        "source"
      );
    } catch (error) {
      // Text extraction still succeeded - keep it usable without the viewer.
      console.warn("Could not store template source PDF:", error);
    }

    return {
      content: structure.html,
      text: structure.text,
      media: [],
      sourcePdfUrl,
      pageCount: structure.meta.pageCount,
      headings: structure.headings,
      meta: {
        wordCount: structure.meta.wordCount,
        estimatedReadTime: structure.meta.readMinutes,
        pageCount: structure.meta.pageCount,
        headingCount: structure.meta.headingCount,
        imageCount: structure.meta.imageCount,
        scannedPdf: structure.meta.scannedPdf,
      },
    };
  }

  async upload(
    productId: string,
    file: Express.Multer.File
  ): Promise<SharedComponentUploadResult> {
    if (!file) {
      throw Object.assign(new Error("No file provided"), { status: 400 });
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      throw Object.assign(new Error("File max 5MB"), { status: 400 });
    }
    if (!UPLOAD_MIME_ALLOWLIST.includes(file.mimetype)) {
      throw Object.assign(new Error("Only HTML, MD, TXT, PNG, JPG, WEBP, GIF"), {
        status: 400,
      });
    }
    const extensions: Record<string,string> = {
      "text/html": ".html", "text/plain": ".txt", "text/markdown": ".md",
      "image/png": ".png", "image/jpeg": ".jpg", "image/gif": ".gif", "image/webp": ".webp",
    };
    const ext = extensions[file.mimetype];
    let saved: { fileUrl: string; storagePath: string };
    try {
      saved = await this.storage.saveFile(
        file.buffer,
        productId,
        "shared-components",
        ext
      );
    } catch {
      throw Object.assign(new Error("Failed to store file"), { status: 500 });
    }
    return {
      fileUrl: new URL(saved.fileUrl, env.BACKEND_URL).href,
      storagePath: saved.storagePath,
      mimeType: file.mimetype,
      extractedText: file.mimetype.startsWith("text/")
        ? file.buffer.toString("utf8")
        : undefined,
    };
  }

  async resolveContent(content: string, productId: string): Promise<string> {
    const visited = new Set<string>();
    let html = await this.resolveRefs(content, productId, visited, 0);

    const vars = new Set(Array.from(html.matchAll(/\{\{variable\.([A-Za-z0-9-_]+)\}\}/g), match => match[1]));
    for (const slug of vars) {
      const row = (await this.repo
        .getBySlug(productId, "variable", slug)
        .catch(() => null)) as {
        value_text?: string | null;
        file_url?: string | null;
      } | null;
      const placeholder = `{{variable.${slug}}}`;
      const replacement = row?.file_url
        ? `<img src="${escapeAttr(row.file_url)}" alt="${escapeAttr(slug)}"/>`
        : (row?.value_text != null ? escapeAttr(row.value_text) :
          `<span class="shared-missing">[variable:${slug} missing]</span>`);
      html = html.split(placeholder).join(replacement);
    }

    html = await this.applyGlossaryLinks(html, productId);

    return sanitizeHtml(html, SANITIZE);
  }

  private missingRefPlaceholder(type: string, slug: string): string {
    return `<span class="shared-missing">[${type}:${slug} missing or unpublished]</span>`;
  }

  private async resolveRefs(
    html: string,
    productId: string,
    visited: Set<string>,
    depth: number
  ): Promise<string> {
    const refs = [
      ...html.matchAll(/\[\[(template|snippet|component|page):([A-Za-z0-9-_]+)\]\]/g),
    ];
    for (const [, type, slug] of refs) {
      const replacement = await this.resolveRefValue(
        type,
        slug,
        productId,
        visited,
        depth
      );
      html = html.split(`[[${type}:${slug}]]`).join(replacement);
    }
    return html;
  }

  private async resolveRefValue(
    type: string,
    slug: string,
    productId: string,
    visited: Set<string>,
    depth: number
  ): Promise<string> {
    const dbType = REF_TYPE_ALIASES[type] ?? type;
    const key = `${dbType}:${slug}`;
    if (visited.has(key)) return this.missingRefPlaceholder(type, slug);
    const row = (await this.repo
      .getBySlug(productId, dbType, slug)
      .catch(() => null)) as {
      content_html?: string | null;
      refs?: unknown;
      value_text?: string | null;
      file_url?: string | null;
    } | null;
    if (!row) return this.missingRefPlaceholder(type, slug);
    if (dbType === "variable") {
      return row.file_url
        ? `<img src="${escapeAttr(row.file_url)}" alt="${escapeAttr(slug)}"/>`
        : (row.value_text != null ? escapeAttr(row.value_text) : this.missingRefPlaceholder(type, slug));
    }
    const nested = Array.isArray(row.refs) ? row.refs : [];
    if (
      (dbType === "custom-page" || dbType === "custom-component") &&
      nested.length > 0
    ) {
      if (depth >= MAX_RESOLVE_DEPTH)
        return this.missingRefPlaceholder(type, slug);
      visited.add(key);
      const parts: string[] = [];
      for (const n of nested) {
        if (
          !n ||
          typeof (n as { type?: unknown }).type !== "string" ||
          typeof (n as { slug?: unknown }).slug !== "string"
        ) {
          parts.push(this.missingRefPlaceholder(type, slug));
          continue;
        }
        parts.push(
          await this.resolveRefValue(
            (n as { type: string }).type,
            (n as { slug: string }).slug,
            productId,
            visited,
            depth + 1
          )
        );
      }
      visited.delete(key);
      return parts.join("");
    }
    if (row.content_html == null)
      return this.missingRefPlaceholder(type, slug);
    if (depth >= MAX_RESOLVE_DEPTH) return row.content_html;
    visited.add(key);
    const expanded = await this.resolveRefs(
      row.content_html,
      productId,
      visited,
      depth + 1
    );
    visited.delete(key);
    return expanded;
  }

  async recordUsage(
    componentId: string,
    articleId: string,
    insertedBy?: string
  ): Promise<{ success: boolean }> {
    await this.repo.recordUsage(componentId, articleId, insertedBy);
    return { success: true };
  }

  async usage(componentId: string): Promise<SharedComponentUsage[]> {
    const res = await this.repo.getUsage(componentId);
    return (res ?? []) as SharedComponentUsage[];
  }

  private async applyGlossaryLinks(
    html: string,
    productId: string
  ): Promise<string> {
    let items: Array<{ term?: string | null; definition?: string | null }> = [];
    try {
      const res = (await this.repo.list({
        productId,
        type: "glossary",
        status: "published",
        page: 1,
        limit: 100,
      })) as { items?: Array<{ term?: string | null; definition?: string | null }> };
      items = res?.items ?? [];
    } catch {
      return html;
    }
    const terms = items.filter(
      (g): g is { term: string; definition: string } =>
        !!g.term && typeof g.definition === "string"
    );
    if (terms.length === 0) return html;

    const linked = new Set<string>();
    const parts = html.split(/(<[^>]*>)/g);
    for (let i = 0; i < parts.length; i += 2) {
      let text = parts[i];
      if (!text) continue;
      for (const g of terms) {
        const key = g.term.toLowerCase();
        if (linked.has(key)) continue;
        const idx = text.toLowerCase().indexOf(key);
        if (idx === -1) continue;
        const before = text.slice(0, idx);
        const match = text.slice(idx, idx + g.term.length);
        const after = text.slice(idx + g.term.length);
        text =
          `${before}<span class="glossary-term" data-term="${escapeAttr(g.term)}" ` +
          `data-definition="${escapeAttr(g.definition)}">${match}</span>${after}`;
        linked.add(key);
      }
      parts[i] = text;
    }
    return parts.join("");
  }
}
