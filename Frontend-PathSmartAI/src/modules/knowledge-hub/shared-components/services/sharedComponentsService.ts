import { apiClient } from "@/services/apiClient";
import type { SharedComponent, ComponentType } from "../types/shared-components.types";

/**
 * Shared Components API service (Task 6 pattern for Tasks 7-9).
 *
 * Uses the existing apiClient convention (baseURL http://localhost:3000,
 * timeout 30000, response normalized to backend `data` via normalizeResponse),
 * so each call resolves to the backend `data` payload directly — the equivalent
 * of the plan's `r.data.data` unwrap.
 */

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function getSharedContextIds(): { productId: string; userId: string } {
  const storedProduct =
    typeof localStorage !== "undefined"
      ? localStorage.getItem("selected_product_id")
      : null;
  const storedUser =
    typeof localStorage !== "undefined"
      ? localStorage.getItem("auth_user_id")
      : null;
  return {
    productId:
      storedProduct && UUID_RE.test(storedProduct)
        ? storedProduct
        : "",
    userId:
      storedUser && UUID_RE.test(storedUser)
        ? storedUser
        : "",
  };
}

const DB_TO_UI_TYPE: Record<string, ComponentType> = {
  template: "custom-template",
  snippet: "snippet",
  variable: "variable",
  glossary: "glossary",
  "custom-page": "custom-page",
  "custom-component": "custom",
};

/** Map a snake_case API row to the frontend SharedComponent shape. */
export function mapApiToComponent(row: Record<string, any>): SharedComponent {
  const uiType: ComponentType =
    DB_TO_UI_TYPE[row.type as string] ?? "custom-template";
  return {
    id: String(row.component_id ?? row.id),
    name: String(row.name ?? "Untitled"),
    slug: String(row.slug ?? ""),
    description: `${String(row.category ?? "custom")} ${String(
      row.type ?? "template"
    )} · ${String(row.language ?? "html")}`,
    type: uiType,
    status: (row.status as SharedComponent["status"]) ?? "draft",
    visibility: (row.visibility as SharedComponent["visibility"]) ?? "team",
    category: "my-components",
    content: String(row.content_html ?? row.content_text ?? ""),
    tags: Array.isArray(row.tags) ? row.tags.map(String) : [],
    createdBy: String(row.created_by ?? "You"),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(
      row.updated_at ?? row.created_at ?? new Date().toISOString()
    ),
    version: Number(row.version ?? 1),
    usageCount: Number(row.usage_count ?? 0),
    usedIn: [],
    isFavorite: false,
    permissions: [{ role: "editor", users: [] }],
    versions: [],
    metadata: {
      ...(row.value_text != null ? { value_text: String(row.value_text) } : {}),
      ...(row.file_url != null ? { file_url: String(row.file_url) } : {}),
      // Source PDF for imported documents (pixel-exact preview).
      ...(row.source_pdf_url != null
        ? { source_pdf_url: String(row.source_pdf_url) }
        : {}),
      ...(row.page_count != null
        ? { page_count: String(row.page_count) }
        : {}),
      ...(row.pdf_headings != null
        ? { pdf_headings: String(row.pdf_headings) }
        : {}),
      ...(row.term != null ? { term: String(row.term) } : {}),
      ...(row.definition != null ? { definition: String(row.definition) } : {}),
      ...(row.language != null ? { language: String(row.language) } : {}),
      ...(row.editor_mode != null ? { editor_mode: String(row.editor_mode) } : {}),
      ...(row.refs != null ? { refs: JSON.stringify(row.refs) } : {}),
      ...(row.props_schema != null ? { props_schema: JSON.stringify(row.props_schema) } : {}),
    },
  };
}

export interface SharedComponentListParams {
  productId: string;
  type?: string;
  status?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export type SharedDbType =
  | "template"
  | "snippet"
  | "variable"
  | "glossary"
  | "custom-page"
  | "custom-component";

export interface SharedRef {
  type: SharedDbType;
  slug: string;
}

/**
 * Full pass-through create payload (Task 9). Every field the backend create
 * accepts is forwarded verbatim; only display-level defaults are applied.
 * Existing Task 6/7 callers pass a subset — all new fields are optional so
 * those call sites keep working unchanged.
 */
export interface CreateSharedPayload {
  productId: string;
  userId: string;
  createdBy: string;
  type?: SharedDbType;
  name: string;
  category?: string;
  language?: string;
  editorMode?: "basic" | "advanced";
  contentHtml?: string;
  contentText?: string;
  valueText?: string;
  fileUrl?: string;
  storagePath?: string;
  mimeType?: string;
  term?: string;
  definition?: string;
  /** Source PDF for imported documents (pixel-exact preview). */
  sourcePdfUrl?: string | null;
  pageCount?: number | null;
  pdfHeadings?: string;
  propsSchema?: Record<string, unknown>;
  refs?: SharedRef[];
  tags?: string[];
  visibility?: string;
}

/** Back-compat alias for the Task 6/7 call sites. */
export type CreateTemplatePayload = CreateSharedPayload;

/**
 * Full pass-through update payload (Task 9). Name/slug stay immutable —
 * content-only fields, matching updateSharedComponentSchema on the backend.
 */
export interface UpdateSharedPayload {
  contentHtml?: string;
  contentText?: string;
  valueText?: string;
  fileUrl?: string;
  storagePath?: string;
  mimeType?: string;
  term?: string;
  definition?: string;
  propsSchema?: Record<string, unknown>;
  refs?: SharedRef[];
  tags?: string[];
  userId: string;
}

export const sharedComponentsService = {
  list: async (
    params: SharedComponentListParams
  ): Promise<{ items: Record<string, any>[]; pagination: unknown }> => {
    const data = (await apiClient.get("/shared-components", {
      params: {
        productId: params.productId,
        ...(params.type ? { type: params.type } : {}),
        ...(params.status ? { status: params.status } : {}),
        ...(params.search ? { search: params.search } : {}),
        page: params.page ?? 1,
        limit: params.limit ?? 100,
      },
    })) as unknown as { items: Record<string, any>[]; pagination: unknown };
    return data;
  },

  get: async (componentId: string): Promise<Record<string, any>> => {
    return (await apiClient.get(
      `/shared-components/${componentId}`
    )) as unknown as Record<string, any>;
  },

  getBySlug: async (
    type: string,
    slug: string,
    productId: string
  ): Promise<Record<string, any>> => {
    return (await apiClient.get(`/shared-components/by-slug/${type}/${slug}`, {
      params: { productId },
    })) as unknown as Record<string, any>;
  },

  create: async (payload: CreateSharedPayload): Promise<Record<string, any>> => {
    return (await apiClient.post("/shared-components", {
      userId: payload.userId,
      productId: payload.productId,
      type: payload.type ?? "template",
      name: payload.name.slice(0, 50),
      category: payload.category ?? "custom",
      language: payload.language ?? "html",
      editorMode: payload.editorMode ?? "basic",
      ...(payload.contentHtml !== undefined ? { contentHtml: payload.contentHtml } : {}),
      ...(payload.contentText !== undefined ? { contentText: payload.contentText } : {}),
      ...(payload.valueText !== undefined ? { valueText: payload.valueText } : {}),
      ...(payload.fileUrl !== undefined ? { fileUrl: payload.fileUrl } : {}),
      ...(payload.storagePath !== undefined ? { storagePath: payload.storagePath } : {}),
      ...(payload.mimeType !== undefined ? { mimeType: payload.mimeType } : {}),
      ...(payload.term !== undefined ? { term: payload.term } : {}),
      ...(payload.definition !== undefined ? { definition: payload.definition } : {}),
      // Imported PDF source (exact-fidelity preview)
      ...(payload.sourcePdfUrl !== undefined
        ? { sourcePdfUrl: payload.sourcePdfUrl }
        : {}),
      ...(payload.pageCount !== undefined ? { pageCount: payload.pageCount } : {}),
      ...(payload.pdfHeadings !== undefined
        ? { pdfHeadings: payload.pdfHeadings }
        : {}),
      propsSchema: payload.propsSchema ?? {},
      refs: payload.refs ?? [],
      tags: payload.tags ?? [],
      visibility: payload.visibility ?? "team",
      createdBy: payload.createdBy,
    })) as unknown as Record<string, any>;
  },

  update: async (
    componentId: string,
    payload: UpdateSharedPayload
  ): Promise<Record<string, any>> => {
    // Name/slug immutable: content-only fields on the update path.
    const body: Record<string, unknown> = { userId: payload.userId };
    if (payload.contentHtml !== undefined) body.contentHtml = payload.contentHtml;
    if (payload.contentText !== undefined) body.contentText = payload.contentText;
    if (payload.valueText !== undefined) body.valueText = payload.valueText;
    if (payload.fileUrl !== undefined) body.fileUrl = payload.fileUrl;
    if (payload.storagePath !== undefined) body.storagePath = payload.storagePath;
    if (payload.mimeType !== undefined) body.mimeType = payload.mimeType;
    if (payload.term !== undefined) body.term = payload.term;
    if (payload.definition !== undefined) body.definition = payload.definition;
    if (payload.propsSchema !== undefined) body.propsSchema = payload.propsSchema;
    if (payload.refs !== undefined) body.refs = payload.refs;
    if (payload.tags !== undefined) body.tags = payload.tags;
    return (await apiClient.put(
      `/shared-components/${componentId}`,
      body
    )) as unknown as Record<string, any>;
  },

  publish: async (
    componentId: string,
    userId: string
  ): Promise<{ success: boolean }> => {
    return (await apiClient.post(
      `/shared-components/${componentId}/publish`,
      { userId }
    )) as unknown as { success: boolean };
  },

  unpublish: async (
    componentId: string,
    userId: string
  ): Promise<{ success: boolean }> => {
    return (await apiClient.post(
      `/shared-components/${componentId}/unpublish`,
      { userId }
    )) as unknown as { success: boolean };
  },

  versions: async (componentId: string): Promise<unknown> => {
    return (await apiClient.get(
      `/shared-components/${componentId}/versions`
    )) as unknown;
  },

  restore: async (
    componentId: string,
    versionNumber: number,
    userId: string
  ): Promise<Record<string, any>> => {
    return (await apiClient.post(
      `/shared-components/${componentId}/restore`,
      { versionNumber, userId }
    )) as unknown as Record<string, any>;
  },

  archive: async (
    componentId: string,
    userId: string
  ): Promise<Record<string, any>> => {
    return (await apiClient.post(
      `/shared-components/${componentId}/archive`,
      { userId }
    )) as unknown as Record<string, any>;
  },

  remove: async (
    componentId: string,
    userId: string
  ): Promise<Record<string, any>> => {
    return (await apiClient.delete(
      `/shared-components/${componentId}`,
      { data: { userId } }
    )) as unknown as Record<string, any>;
  },

  recordUsage: async (
    componentId: string,
    articleId: string,
    userId: string
  ): Promise<Record<string, any>> => {
    return (await apiClient.post(
      `/shared-components/${componentId}/usage`,
      { articleId, userId }
    )) as unknown as Record<string, any>;
  },

  getUsage: async (componentId: string): Promise<unknown> => {
    return (await apiClient.get(
      `/shared-components/${componentId}/usage`
    )) as unknown;
  },

/**
 * Import a PDF/DOCX document (templates): returns the editable content plus,
 * for PDFs, the stored source URL so the template can be previewed exactly.
 */
importDocument: async (params: {
  file: File;
  productId: string;
  userId: string;
}): Promise<{
  content: string;
  text: string;
  sourcePdfUrl: string | null;
  pageCount: number | null;
  headings: { text: string; level: number; page: number }[];
  meta: Record<string, any>;
}> => {
  const form = new FormData();
  form.append("file", params.file);
  form.append("productId", params.productId);
  form.append("userId", params.userId);
  return (await apiClient.post("/shared-components/import-preview", form, {
    headers: { "Content-Type": "multipart/form-data" },
  })) as unknown as {
    content: string;
    text: string;
    sourcePdfUrl: string | null;
    pageCount: number | null;
    headings: { text: string; level: number; page: number }[];
    meta: Record<string, any>;
  };
},

  upload: async (
   productId: string,
   file: File
   ): Promise<{
    fileUrl: string;
    storagePath: string;
    mimeType: string;
    extractedText?: string;
  }> => {
    const form = new FormData();
    const ext = file.name.split('.').pop()?.toLowerCase();
    // Browser MIME reports for Markdown vary between Windows installations.
    const textType = ext === 'md' || ext === 'markdown' ? 'text/markdown'
      : ext === 'txt' ? 'text/plain' : ext === 'html' || ext === 'htm' ? 'text/html' : null;
    form.append("file", textType ? new File([file], file.name, {type:textType}) : file);
    form.append("productId", productId);
    return (await apiClient.post("/shared-components/upload", form, {
      headers: { "Content-Type": "multipart/form-data" },
    })) as unknown as {
      fileUrl: string;
      storagePath: string;
      mimeType: string;
      extractedText?: string;
    };
  },

  resolve: async (content: string, productId: string): Promise<string> => {
    const data = (await apiClient.post("/shared-components/resolve", {
      content,
      productId,
    })) as unknown as { html: string };
    return data.html;
  },
};
