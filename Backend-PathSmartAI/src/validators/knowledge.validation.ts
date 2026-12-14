import { z } from "zod";

export const createCategorySchema = z.object({
  userId: z.string().uuid("Invalid userId"),
  productId: z.string().uuid("Invalid productId"),
  workspaceId: z.string().uuid("Invalid workspaceId"),
  categoryName: z.string().min(1, "Category name is required"),
  parentId: z.string().uuid("Invalid parentId").nullable().optional(),
  categoryType: z.string().min(1, "Category type is required"),
  createdBy: z.string().uuid("Invalid createdBy"),
});

export const categoryIdParamSchema = z.object({
  categoryId: z.string().uuid("Invalid categoryId"),
});

export const articleStatusCodeParamSchema = z.object({
  statusCode: z
    .string()
    .min(2)
    .max(32)
    .regex(/^[a-z][a-z0-9_-]+$/, "Status code must start with a letter and use lower-case letters, numbers, _ or -"),
});

export const workspaceArticleStatusParamsSchema = z.object({
  workspaceId: z.string().uuid("Invalid workspaceId"),
  statusCode: z
    .string()
    .min(2)
    .max(32)
    .regex(/^[a-z][a-z0-9_-]+$/, "Status code must start with a letter and use lower-case letters, numbers, _ or -"),
});

export const createArticleStatusSchema = z.object({
  statusCode: z
    .string()
    .min(2)
    .max(32)
    .regex(/^[a-z][a-z0-9_-]+$/, "Status code must start with a letter and use lower-case letters, numbers, _ or -"),
  displayName: z.string().min(1, "Display name is required").max(100),
  description: z.string().max(500).nullable().optional(),
  badgeColor: z.string().max(20).nullable().optional(),
  isReaderVisible: z.boolean().optional(),
  isArchived: z.boolean().optional(),
  orderIndex: z.number().int().nullable().optional(),
  userId: z.string().uuid("Invalid userId"),
});

export const updateArticleStatusSchema = z.object({
  displayName: z.string().min(1).max(100).nullable().optional(),
  description: z.string().max(500).nullable().optional(),
  badgeColor: z.string().max(20).nullable().optional(),
  isReaderVisible: z.boolean().nullable().optional(),
  isArchived: z.boolean().nullable().optional(),
  isActive: z.boolean().nullable().optional(),
  orderIndex: z.number().int().nullable().optional(),
  userId: z.string().uuid("Invalid userId"),
});

export const deleteArticleStatusSchema = z.object({
  userId: z.string().uuid("Invalid userId"),
});

export const updateCategorySchema = z
  .object({
    categoryName: z.string().min(1, "Category name is required").optional(),
    status: z
      .enum(["draft", "review", "published", "archived"], {
        errorMap: () => ({ message: "Status must be draft, review, published, or archived" }),
      })
      .optional(),
    userId: z.string().uuid("Invalid userId"),
  })
  .refine((data) => Boolean(data.categoryName || data.status), {
    message: "categoryName or status is required",
  });

export const articleIdParamSchema = z.object({
  articleId: z.string().uuid("Invalid articleId"),
});

// GET /knowledge/articles/:articleId — 'published' returns the published
// version snapshot for Reader View; default stays 'draft' for the editor.
export const articleDetailsQuerySchema = z.object({
  status: z.enum(["draft", "published"]).default("draft"),
  // Optional: when present, the read is recorded as an "open" for that user.
  userId: z.string().uuid("Invalid userId").optional(),
});

export const WORKSPACE_VIEWS = [
  "all",
  "favorites",
  "recently-opened",
  "recently-edited",
  "drafts",
  "review",
  "scheduled",
  "hidden",
  "pinned",
] as const;

export const workspaceViewsQuerySchema = z.object({
  userId: z.string().uuid("Invalid userId").optional(),
  search: z.string().trim().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

export const workspaceViewParamsSchema = z.object({
  view: z.enum(WORKSPACE_VIEWS, {
    errorMap: () => ({ message: `view must be one of: ${WORKSPACE_VIEWS.join(", ")}` }),
  }),
  productId: z.string().uuid("Invalid productId"),
  workspaceId: z.string().uuid("Invalid workspaceId"),
});

export const productIdParamSchema = z.object({
  productId: z.string().uuid("Invalid productId"),
});
export const productWorkspaceParamsSchema = z.object({
  productId: z.string().uuid("Invalid productId"),
  workspaceId: z.string().uuid("Invalid workspaceId"),
});
// languageCode is optional and backward compatible: when omitted the response
// keeps returning every language of the workspace (legacy behaviour).
// Article statuses are defined per workspace, so any code is a valid filter.
export const rootNodeStatusSchema = z.object({
  status: z.string().trim().min(1).max(50).default("all"),
  languageCode: z.string().trim().min(2).max(20).optional(),
});

export const childNodesQuerySchema = z.object({
  productId: z.string().uuid("Invalid productId"),
  workspaceId: z.string().uuid("Invalid workspaceId"),
  status: z.string().trim().min(1).max(50).default("all"),
  languageCode: z.string().trim().min(2).max(20).optional(),
});

export const parentIdParamSchema = z.object({
  parentId: z.string().uuid("Invalid parentId"),
});

export const publishSchema = z.object({
  userId: z.string().uuid("Invalid userId"),
});

export const restoreVersionSchema = z.object({
  versionNumber: z.number().int().positive("Version number must be a positive integer"),
  userId: z.string().uuid("Invalid userId"),
});

export const createArticleSchema = z.object({
  userId: z.string().uuid("Invalid userId"),
  productId: z.string().uuid("Invalid productId"),
  workspaceId: z.string().uuid("Invalid workspaceId"),
  categoryId: z.string().uuid("Invalid categoryId").nullable().optional(),
  parentId: z.string().uuid("Invalid parentId").nullable().optional(),
  articleName: z.string().min(1, "Article name is required"),
  createdBy: z.string().uuid("Invalid createdBy"),
});

export const updateArticleContentSchema = z.object({
  articleId: z.string().uuid("Invalid articleId"),
  articleName: z.string().min(1, "Article name is required"),
  content: z.string().optional(),
  contentType: z.string().min(1, "Content type is required"),
  summary: z.string().max(2000, "Summary is too long").optional(),
  baseVersionId: z.string().uuid("Invalid baseVersionId").optional(),
  userId: z.string().uuid("Invalid userId"),
  productId: z.string().uuid("Invalid productId"),
  sourcePdfUrl: z.string().url("Invalid sourcePdfUrl").optional(),
  sourcePdfName: z.string().optional(),
  pageCount: z.coerce.number().int().positive().optional(),
  pdfHeadings: z.string().optional(),
});

export const uploadMediaSchema = z.object({
  productId: z.string().uuid("Invalid productId"),
  userId: z.string().uuid("Invalid userId"),
  fileData: z.string().min(1, "Base64 file data is required"),
  fileName: z.string().optional(),
});

export const reorderNodesSchema = z.object({
  productId: z.string().uuid("Invalid productId"),
  workspaceId: z.string().uuid("Invalid workspaceId"),
  parentId: z.string().uuid("Invalid parentId").nullable().optional(),
  nodes: z.array(z.object({
    id: z.string().uuid("Invalid node id"),
    type: z.enum(["category", "article"]),
    orderIndex: z.number().int().nonnegative(),
  })),
  userId: z.string().uuid("Invalid userId"),
});

export const moveNodeSchema = z.object({
  id: z.string().uuid("Invalid node id"),
  type: z.enum(["category", "article"]),
  newParentId: z.string().uuid("Invalid parentId").nullable(),
  productId: z.string().uuid("Invalid productId"),
  workspaceId: z.string().uuid("Invalid workspaceId"),
  oldParentId: z.string().uuid("Invalid oldParentId").nullable().optional(),
  sourceNodes: z.array(z.object({
    id: z.string().uuid("Invalid source node id"),
    type: z.enum(["category", "article"]),
    orderIndex: z.number().int().nonnegative(),
  })).optional(),
  destinationNodes: z.array(z.object({
    id: z.string().uuid("Invalid destination node id"),
    type: z.enum(["category", "article"]),
    orderIndex: z.number().int().nonnegative(),
  })).optional(),
  userId: z.string().uuid("Invalid userId"),
});

export const cloneNodeSchema = z.object({
  productId: z.string().uuid("Invalid productId"),
  workspaceId: z.string().uuid("Invalid workspaceId"),
  userId: z.string().uuid("Invalid userId"),
  name: z.string().trim().min(1, "Name cannot be empty").max(100, "Name is too long").optional(),
});

export const versionIdParamSchema = z.object({
  articleId: z.string().uuid("Invalid articleId"),
  versionId: z.string().uuid("Invalid versionId"),
});

export const articleVersionQuerySchema = z.object({
  status: z.enum(["draft", "published", "all"]).optional().default("all"),
});

export const restoreArticleVersionSchema = z.object({
  status: z.enum(["draft", "published", "all"]).optional(),
  userId: z.string().uuid("Invalid userId"),
});

const optionalUuid = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
  z.string().uuid().optional()
);

export const importPreviewSchema = z.object({
  userId: z.string().uuid("Invalid userId"),
  // These were being stripped by validateBody (which reassigns schema.parse),
  // so every imported PDF's media was stored unscoped. Optional: a brand-new
  // import has no article id yet.
  productId: optionalUuid,
  articleId: optionalUuid,
});

export const deleteNodeSchema = z.object({
  userId: z.string().uuid("Invalid userId").optional(),
});

export const updateArticleMetaSchema = z.object({
  articleName: z.string().min(1, "Article name is required").optional(),
  status: z.string().trim().min(1).max(50).optional(),
  userId: z.string().uuid("Invalid userId").optional(),
});

export const visibilitySchema = z.object({
  isVisible: z.boolean({ invalid_type_error: "isVisible must be a boolean" }),
  userId: z.string().uuid("Invalid userId"),
});

export const lockSchema = z.object({
  locked: z.boolean({ invalid_type_error: "locked must be a boolean" }),
  userId: z.string().uuid("Invalid userId"),
});

export const pinSchema = z.object({
  isPinned: z.boolean({ invalid_type_error: "isPinned must be a boolean" }),
  userId: z.string().uuid("Invalid userId"),
});

export const pinnedQuerySchema = z.object({
  productId: z.string().uuid("Invalid productId").optional(),
});

// --- Export (Print/PDF/DOCX) ------------------------------------------------
// The :format segment is part of req.params, so the export param schemas must
// include it: validateParams replaces the whole params object.
export const exportFormatParamSchema = z.object({
  articleId: z.string().uuid("Invalid articleId"),
  format: z.enum(["pdf", "docx"], {
    errorMap: () => ({ message: "Format must be pdf or docx" }),
  }),
});

export const categoryExportFormatParamSchema = z.object({
  categoryId: z.string().uuid("Invalid categoryId"),
  format: z.enum(["pdf", "docx"], {
    errorMap: () => ({ message: "Format must be pdf or docx" }),
  }),
});

export const exportQuerySchema = z.object({
  status: z.string().trim().min(1).max(50).optional(),
});

// --- Workspace management -------------------------------------------------
export const workspaceIdParamSchema = z.object({
  workspaceId: z.string().uuid("Invalid workspaceId"),
});

export const createWorkspaceSchema = z.object({
  productId: z.string().uuid("Invalid productId"),
  workspaceName: z.string().trim().min(1, "Workspace name is required").max(80, "Workspace name is too long"),
  userId: z.string().uuid("Invalid userId"),
});

export const updateWorkspaceSchema = z.object({
  workspaceName: z.string().trim().min(1, "Workspace name is required").max(80, "Workspace name is too long"),
  userId: z.string().uuid("Invalid userId"),
});

export const deleteWorkspaceSchema = z.object({
  userId: z.string().uuid("Invalid userId"),
});

export const workspaceExportFormatParamSchema = z.object({
  productId: z.string().uuid("Invalid productId"),
  workspaceId: z.string().uuid("Invalid workspaceId"),
  format: z.enum(["pdf", "docx"], {
    errorMap: () => ({ message: "Format must be pdf or docx" }),
  }),
});

// --- Activity trail -------------------------------------------------------
// `scope=node|subtree` needs a nodeId; `scope=workspace` does not.
export const auditQuerySchema = z
  .object({
    productId: z.string().uuid("Invalid productId"),
    workspaceId: z.string().uuid("Invalid workspaceId"),
    scope: z.enum(["node", "subtree", "workspace"]).default("node"),
    nodeId: z.string().uuid("Invalid nodeId").optional(),
    nodeType: z.enum(["article", "category"]).optional(),
    action: z.string().trim().max(50, "Action filter is too long").optional(),
    limit: z.coerce.number().int().min(1).max(200).default(50),
    offset: z.coerce.number().int().min(0).default(0),
  })
  .refine((data) => data.scope === "workspace" || Boolean(data.nodeId), {
    message: "nodeId is required for node and subtree scopes",
    path: ["nodeId"],
  });

// --- Group C: article metadata (tags, labels, SEO) ------------------------
// Blank/duplicate entries are dropped by the repository normalizer, so the
// schema only enforces the hard limits.
const metadataListSchema = z
  .array(z.string().trim().max(40, "Entries must be 40 characters or fewer"))
  .max(20, "At most 20 entries are allowed");

const seoSchema = z
  .object({
    title: z.string().trim().max(60, "SEO title must be 60 characters or fewer"),
    description: z
      .string()
      .trim()
      .max(160, "SEO description must be 160 characters or fewer"),
    keywords: z.array(z.string().trim().min(1).max(40)).max(10, "At most 10 keywords are allowed"),
    canonicalUrl: z
      .union([z.string().trim().url("Invalid canonicalUrl"), z.literal(""), z.null()])
      .optional(),
    ogImageUrl: z
      .union([z.string().trim().url("Invalid ogImageUrl"), z.literal(""), z.null()])
      .optional(),
    noIndex: z.boolean(),
  })
  .partial();

// A metadata write is a patch: any subset of the fields may be sent, but an
// empty body is rejected instead of silently doing nothing.
export const articleMetadataPatchSchema = z
  .object({
    summary: z.string().trim().max(500, "Summary must be 500 characters or fewer"),
    tags: metadataListSchema,
    labels: metadataListSchema,
    seo: seoSchema,
    userId: z.string().uuid("Invalid userId").optional(),
    productId: z.string().uuid("Invalid productId").optional(),
    workspaceId: z.string().uuid("Invalid workspaceId").optional(),
  })
  .partial()
  .refine(
    (data) =>
      data.summary !== undefined ||
      data.tags !== undefined ||
      data.labels !== undefined ||
      data.seo !== undefined,
    { message: "At least one of summary, tags, labels or seo is required" }
  );

export const articleMetadataQuerySchema = z.object({
  productId: z.string().uuid("Invalid productId").optional(),
  workspaceId: z.string().uuid("Invalid workspaceId").optional(),
});

export const metadataFacetsQuerySchema = z.object({
  productId: z.string().uuid("Invalid productId"),
  workspaceId: z.string().uuid("Invalid workspaceId"),
});

// --- Phase 2C: relations, engagement, feedback, scheduling ----------------
export const nodeTypeParamSchema = z.object({
  type: z.enum(["article", "category"]),
  id: z.string().uuid("Invalid node id"),
});

export const relationsBodySchema = z.object({
  productId: z.string().uuid("Invalid productId"),
  workspaceId: z.string().uuid("Invalid workspaceId"),
  userId: z.string().uuid("Invalid userId"),
  related: z
    .array(
      z.object({
        id: z.string().uuid("Invalid related id"),
        type: z.enum(["article", "category"]),
      })
    )
    .max(12, "At most 12 related items are allowed"),
});

export const engagementQuerySchema = z.object({
  userId: z.string().uuid("Invalid userId").optional(),
});

export const engagementBodySchema = z
  .object({
    userId: z.string().uuid("Invalid userId"),
    isFavorite: z.boolean().optional(),
    isFollowing: z.boolean().optional(),
    rating: z.union([z.number().int().min(1).max(5), z.null()]).optional(),
  })
  .refine(
    (data) =>
      data.isFavorite !== undefined || data.isFollowing !== undefined || data.rating !== undefined,
    { message: "At least one of isFavorite, isFollowing or rating is required" }
  );

export const feedbackBodySchema = z
  .object({
    userId: z.string().uuid("Invalid userId"),
    rating: z.number().int().min(1).max(5).nullish(),
    comment: z.string().trim().max(1000, "Feedback must be 1000 characters or fewer").nullish(),
  })
  .refine((data) => data.rating != null || Boolean(data.comment?.trim()), {
    message: "Add a rating or a comment",
  });

export const scheduleBodySchema = z.object({
  userId: z.string().uuid("Invalid userId"),
  // ISO-8601 in the future, or null to cancel the schedule.
  scheduledAt: z.union([z.string().datetime(), z.null()]),
});

// --- Phase 6: recycle bin ------------------------------------------------
export const recycleItemParamSchema = z.object({
  recycleId: z.string().uuid("Invalid recycleId"),
});

export const recycleScopeParamsSchema = z.object({
  productId: z.string().uuid("Invalid productId"),
  workspaceId: z.string().uuid("Invalid workspaceId"),
});

export const recycleActionBodySchema = z.object({
  userId: z.string().uuid("Invalid userId"),
});
