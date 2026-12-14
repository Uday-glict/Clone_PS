import { z } from "zod";

const compType = z.enum(["template","snippet","variable","glossary","custom-page","custom-component"]);

export const createSharedComponentSchema = z.object({
  userId: z.string().uuid("Invalid userId"),
  productId: z.string().uuid("Invalid productId"),
  type: compType,
  name: z.string().min(1,"Name is required").max(50,"Name max 50 chars").regex(/^[A-Za-z0-9-_ ]+$/,"Letters, numbers, spaces, hyphens, underscores only"),
  category: z.string().default("custom"),
  language: z.string().default("html"),
  editorMode: z.enum(["basic","advanced"]).default("basic"),
  contentText: z.string().optional(),
  contentHtml: z.string().optional(),
  term: z.string().optional(),
  definition: z.string().optional(),
  valueText: z.string().max(100,"Variable max 100 chars").optional(),
  propsSchema: z.record(z.unknown()).default({}),
  refs: z.array(z.object({ type: compType, slug: z.string() })).default([]),
  fileUrl: z.string().optional(),
  // Imported PDF source (rendered pixel-exactly by the frontend viewer).
  sourcePdfUrl: z.string().optional(),
  pageCount: z.coerce.number().int().positive().optional(),
  pdfHeadings: z.string().optional(),
  tags: z.array(z.string()).default([]),
  visibility: z.string().default("team"),
  createdBy: z.string().uuid("Invalid createdBy"),
}).superRefine((v, ctx) => {
  if (v.type === "variable" && !v.valueText && !v.fileUrl) ctx.addIssue({ code: "custom", message: "Variable needs valueText or fileUrl" });
  if (v.type === "glossary" && (!v.term || !v.definition)) ctx.addIssue({ code: "custom", message: "Glossary needs term and definition" });
  if ((v.type === "template" || v.type === "snippet") && !v.contentHtml && !v.contentText && !v.fileUrl) ctx.addIssue({ code: "custom", message: "Content is required" });
});

export const componentIdParamSchema = z.object({ componentId: z.string().uuid("Invalid componentId") });
export const listSharedComponentsQuerySchema = z.object({
  productId: z.string().uuid("Invalid productId"),
  type: compType.optional(),
  status: z.enum(["all","draft","published","archived"]).default("all"),
  search: z.string().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});
export const publishSharedSchema = z.object({ userId: z.string().uuid("Invalid userId") });
export const restoreSharedSchema = z.object({ versionNumber: z.number().int().positive(), userId: z.string().uuid("Invalid userId") });
export const resolveContentSchema = z.object({ content: z.string().min(1), productId: z.string().uuid() });
export const recordUsageSchema = z.object({ articleId: z.string().uuid(), userId: z.string().uuid().optional() });
export const updateSharedComponentSchema = z.object({
  contentText: z.string().optional(), contentHtml: z.string().optional(),
  propsSchema: z.record(z.unknown()).optional(),
  refs: z.array(z.object({ type: compType, slug: z.string() })).optional(),
  valueText: z.string().max(100).optional(), term: z.string().optional(),
  definition: z.string().optional(), tags: z.array(z.string()).optional(),
  fileUrl: z.string().optional(), storagePath: z.string().optional(),
  mimeType: z.string().optional(),
  userId: z.string().uuid("Invalid userId"),
});
