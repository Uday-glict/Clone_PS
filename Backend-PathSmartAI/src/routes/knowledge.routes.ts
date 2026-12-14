import { Router, RequestHandler } from "express";
import multer from "multer";
import { KnowledgeController } from "../controllers/knowledge.controller";
import { requireAuth, requireKnowledgeScope } from "../middleware/authHandler";
import { validateBody, validateParams, validateQuery } from "../middleware/validator";
import {
  createCategorySchema,
  updateCategorySchema,
  createArticleStatusSchema,
  updateArticleStatusSchema,
  deleteArticleStatusSchema,
  workspaceArticleStatusParamsSchema,
  restoreVersionSchema,
  createArticleSchema,
  updateArticleContentSchema,
  uploadMediaSchema,
  reorderNodesSchema,
  moveNodeSchema,
  cloneNodeSchema,
  categoryIdParamSchema,
  articleIdParamSchema,
  productIdParamSchema,
  productWorkspaceParamsSchema,
  childNodesQuerySchema,
  parentIdParamSchema,
  publishSchema,
  versionIdParamSchema,
  articleVersionQuerySchema,
  restoreArticleVersionSchema,
  importPreviewSchema,
  rootNodeStatusSchema,
  updateArticleMetaSchema,
  visibilitySchema,
  lockSchema,
  pinSchema,
  pinnedQuerySchema,
  articleDetailsQuerySchema,
  exportFormatParamSchema,
  categoryExportFormatParamSchema,
  exportQuerySchema,
  auditQuerySchema,
  articleMetadataPatchSchema,
  articleMetadataQuerySchema,
  metadataFacetsQuerySchema,
  nodeTypeParamSchema,
  relationsBodySchema,
  engagementQuerySchema,
  engagementBodySchema,
  feedbackBodySchema,
  scheduleBodySchema,
  workspaceViewsQuerySchema,
  workspaceViewParamsSchema,
  workspaceIdParamSchema,
  workspaceExportFormatParamSchema,
  createWorkspaceSchema,
  updateWorkspaceSchema,
  deleteWorkspaceSchema,
  recycleItemParamSchema,
  recycleScopeParamsSchema,
  recycleActionBodySchema,
} from "../validators/knowledge.validation";

const router = Router();

// Reader content remains publicly readable only through the existing
// published/ancestor visibility checks. Every other Knowledge Hub operation,
// including direct article mutations and admin reads, requires a verified user.
router.use((req, res, next) => {
  if (req.method === "GET") {
    // Express may expose either the router-relative path or the full mounted
    // path here depending on which middleware layer is evaluating the request.
    // Normalize from originalUrl so public Reader matching is stable under
    // `/knowledge`, `/api/knowledge`, and nested router mounting.
    const routePath = req.originalUrl.split("?")[0].replace(/^.*\/knowledge(?=\/|$)/, "") || req.path;
    const readerStatus = typeof req.query.status === "string" ? req.query.status : "";
    const publicReaderPath =
      /^\/categories\/root\/[^/]+\/[^/]+$/.test(routePath) ||
      /^\/hierarchy\/[^/]+\/[^/]+$/.test(routePath) ||
      /^\/nodes\/[^/]+$/.test(routePath) ||
      /^\/articles\/[^/]+$/.test(routePath) ||
      /^\/articles\/[^/]+\/media$/.test(routePath) ||
      /^\/workspaces\/[^/]+\/[^/]+\/export\/(pdf|docx)$/.test(routePath);
    if (publicReaderPath && readerStatus && readerStatus !== "published") {
      return requireAuth(req, res, next);
    }
    if (publicReaderPath) {
      // Public reader requests are always published-scope. Manage Docs must
      // authenticate before requesting draft/all content explicitly.
      if (/^\/(categories\/root|hierarchy)\//.test(routePath) && !readerStatus) {
        req.query.status = "published";
      }
      if (/^\/nodes\/[^/]+$/.test(routePath) && !readerStatus) {
        req.query.status = "published";
      }
      if (/^\/articles\/[^/]+$/.test(routePath) && !readerStatus) {
        req.query.status = "published";
      }
      return next();
    }
  }
  return requireAuth(req, res, (error?: unknown) => {
    if (error) return next(error);
    return requireKnowledgeScope(req, res, next);
  });
});

/**
 * Article save accepts one optional source file plus up to ten attachments.
 * Clients post attachments as `attachments[0]`, `attachments[1]`, … (FormData
 * convention), which `upload.fields([{ name: "attachments" }])` rejects as an
 * unexpected field. `.any()` accepts them and `normalizeArticleUpload` groups
 * the result back into the `{ file, attachments }` shape the controller reads.
 */
const ARTICLE_ATTACHMENT_EXTENSIONS =
  /\.(pdf|docx?|xlsx?|pptx?|txt|csv|md|json|zip|png|jpe?g|gif|webp|svg)$/i;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 30 * 1024 * 1024, // 30 MB per file
    files: 11, // 1 source file + 10 attachments
    fields: 30,
  },
  fileFilter: (_req, file, cb) => {
    const name = (file.originalname || "").toLowerCase();
    if (ARTICLE_ATTACHMENT_EXTENSIONS.test(name)) {
      cb(null, true);
      return;
    }
    cb(new Error(`Unsupported file type: ${file.originalname || "unknown file"}`));
  },
});

const normalizeArticleUpload: RequestHandler = (req, res, next) => {
  upload.any()(req, res, (error: any) => {
    if (error) {
      const message =
        error?.code === "LIMIT_FILE_SIZE"
          ? "A file is larger than the 30 MB limit."
          : error?.code === "LIMIT_FILE_COUNT"
            ? "Too many files. Attach at most 10 files."
            : error?.message || "Upload failed.";
      res.status(400).json({ success: false, message, data: null });
      return;
    }
    const files = (Array.isArray(req.files) ? req.files : []) as Express.Multer.File[];
    const grouped: { file: Express.Multer.File[]; attachments: Express.Multer.File[] } = {
      file: [],
      attachments: [],
    };
    for (const entry of files) {
      if (entry.fieldname === "file") grouped.file.push(entry);
      else if (entry.fieldname === "attachments" || /^attachments\[\d+\]$/.test(entry.fieldname)) {
        grouped.attachments.push(entry);
      }
    }
    req.files = grouped as unknown as Express.Multer.File[];
    next();
  });
};

// Specialized upload for import preview
const importUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }, // 26214400 = 25 MB (raised from 10 MB for vendor guides) // 10MB
  fileFilter: (req, file, cb) => {
    const allowedMimeTypes = [
      "application/pdf",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];
    const name = (file.originalname || "").toLowerCase();
    const extensionAllowed = name.endsWith(".pdf") || name.endsWith(".docx");
    // Some clients (drag/drop bridges, older browsers, curl) send a generic
    // binary type for a perfectly valid document. Trust the extension then,
    // instead of rejecting the file as the wrong type.
    const genericMime = !file.mimetype || file.mimetype === "application/octet-stream";
    if (allowedMimeTypes.includes(file.mimetype) || (genericMime && extensionAllowed)) {
      cb(null, true);
    } else {
      cb(new Error("Invalid file type. Only PDF and DOCX are allowed."));
    }
  },
});

// Media upload for images/videos
const mediaUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB
  fileFilter: (req, file, cb) => {
    const allowedImageTypes = ["image/png", "image/jpg", "image/jpeg", "image/gif", "image/webp"];
    const allowedVideoTypes = ["video/mp4", "video/webm"];
    const allowedTypes = [...allowedImageTypes, ...allowedVideoTypes];
    
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Invalid file type. Only PNG, JPG, JPEG, GIF, WEBP (images) and MP4, WEBM (videos) are allowed."));
    }
  },
});

// Article status vocabulary — owned by one workspace (Manage Docs)
router.get(
  "/workspaces/:workspaceId/article-statuses",
  validateParams(workspaceIdParamSchema),
  KnowledgeController.listArticleStatuses
);
router.post(
  "/workspaces/:workspaceId/article-statuses",
  validateParams(workspaceIdParamSchema),
  validateBody(createArticleStatusSchema),
  KnowledgeController.createArticleStatus
);
router.put(
  "/workspaces/:workspaceId/article-statuses/:statusCode",
  validateParams(workspaceArticleStatusParamsSchema),
  validateBody(updateArticleStatusSchema),
  KnowledgeController.updateArticleStatusDefinition
);
router.delete(
  "/workspaces/:workspaceId/article-statuses/:statusCode",
  validateParams(workspaceArticleStatusParamsSchema),
  validateBody(deleteArticleStatusSchema),
  KnowledgeController.deleteArticleStatusDefinition
);

// Category Routes
router.post(
  "/categories",
  validateBody(createCategorySchema),
  KnowledgeController.createCategory
);

router.put(
  "/categories/:categoryId",
  validateParams(categoryIdParamSchema),
  validateBody(updateCategorySchema),
  KnowledgeController.updateCategory
);
router.put(
  "/categories/:categoryId/publish",
  validateParams(categoryIdParamSchema),
  validateBody(publishSchema),
  KnowledgeController.publishCategory
);
router.put(
  "/categories/:categoryId/visibility",
  validateParams(categoryIdParamSchema),
  validateBody(visibilitySchema),
  KnowledgeController.setCategoryVisibility
);
router.put(
  "/categories/:categoryId/pin",
  validateParams(categoryIdParamSchema),
  validateBody(pinSchema),
  KnowledgeController.setCategoryPinned
);
router.get(
  "/categories/:categoryId/versions",
  validateParams(categoryIdParamSchema),
  KnowledgeController.getCategoryVersions
);
router.post(
  "/categories/:categoryId/restore",
  validateParams(categoryIdParamSchema),
  validateBody(restoreVersionSchema),
  KnowledgeController.restoreCategoryVersion
);
router.post(
  "/categories/:categoryId/clone",
  validateParams(categoryIdParamSchema),
  validateBody(cloneNodeSchema),
  KnowledgeController.cloneCategory
);
router.get(
  "/categories/root/:productId/:workspaceId",
  validateParams(productWorkspaceParamsSchema),
  validateQuery(rootNodeStatusSchema),
  KnowledgeController.getRootNodes
);

// Article Routes
router.post(
  "/articles",
  validateBody(createArticleSchema),
  KnowledgeController.createArticle
);
router.post(
  "/articles/:articleId/clone",
  validateParams(articleIdParamSchema),
  validateBody(cloneNodeSchema),
  KnowledgeController.cloneArticle
);
router.post(
  "/articles/import-preview",
  importUpload.single("file"),
  validateBody(importPreviewSchema),
  KnowledgeController.importPreview
);
router.put(
  "/articles/content",
  normalizeArticleUpload,
  validateBody(updateArticleContentSchema),
  KnowledgeController.updateArticleContent
);
router.get(
  "/articles/:articleId",
  validateParams(articleIdParamSchema),
  validateQuery(articleDetailsQuerySchema),
  KnowledgeController.getArticleDetails
);
router.get(
  "/articles/:articleId/media",
  validateParams(articleIdParamSchema),
  KnowledgeController.getArticleMedia
);

// Export (PDF / DOCX). Declared next to the read route so the same
// authorization/status semantics apply; the :format segment is validated
// instead of the response being sniffed from an Accept header.
router.get(
  "/articles/:articleId/export/:format",
  validateParams(exportFormatParamSchema),
  validateQuery(exportQuerySchema),
  KnowledgeController.exportArticle
);

router.get(
  "/categories/:categoryId/export/:format",
  validateParams(categoryExportFormatParamSchema),
  validateQuery(exportQuerySchema),
  KnowledgeController.exportCategory
);

// Activity trail (node / subtree / workspace scopes) and derived article health.
router.get(
  "/audit",
  validateQuery(auditQuerySchema),
  KnowledgeController.getAuditLog
);

router.get(
  "/articles/:articleId/health",
  validateParams(articleIdParamSchema),
  KnowledgeController.getArticleHealth
);

// Article metadata (tags, labels, SEO). Declared beside the health route so all
// article-scoped reads sit together.
router.get(
  "/articles/:articleId/metadata",
  validateParams(articleIdParamSchema),
  validateQuery(articleMetadataQuerySchema),
  KnowledgeController.getArticleMetadata
);

router.put(
  "/articles/:articleId/metadata",
  validateParams(articleIdParamSchema),
  validateBody(articleMetadataPatchSchema),
  KnowledgeController.updateArticleMetadata
);

router.get(
  "/metadata/facets",
  validateQuery(metadataFacetsQuerySchema),
  KnowledgeController.getMetadataFacets
);

// Phase 2C: related content, engagement, feedback and scheduled publishing.
router.get(
  "/relations/:type/:id",
  validateParams(nodeTypeParamSchema),
  KnowledgeController.getNodeRelations
);
router.put(
  "/relations/:type/:id",
  validateParams(nodeTypeParamSchema),
  validateBody(relationsBodySchema),
  KnowledgeController.setNodeRelations
);
router.get(
  "/articles/:articleId/engagement",
  validateParams(articleIdParamSchema),
  validateQuery(engagementQuerySchema),
  KnowledgeController.getArticleEngagement
);
router.put(
  "/articles/:articleId/engagement",
  validateParams(articleIdParamSchema),
  validateBody(engagementBodySchema),
  KnowledgeController.updateArticleEngagement
);
router.post(
  "/articles/:articleId/feedback",
  validateParams(articleIdParamSchema),
  validateBody(feedbackBodySchema),
  KnowledgeController.addArticleFeedback
);
router.put(
  "/articles/:articleId/schedule",
  validateParams(articleIdParamSchema),
  validateBody(scheduleBodySchema),
  KnowledgeController.setArticleSchedule
);

// Article Version Routes
router.get(
  "/articles/:articleId/versions",
  validateParams(articleIdParamSchema),
  validateQuery(articleVersionQuerySchema),
  KnowledgeController.getArticleVersions
);
router.get(
  "/articles/:articleId/version/:versionId",
  validateParams(versionIdParamSchema),
  validateQuery(articleVersionQuerySchema),
  KnowledgeController.getArticleVersionContent
);
router.post(
  "/articles/:articleId/restore/:versionId",
  validateParams(versionIdParamSchema),
  validateBody(restoreArticleVersionSchema),
  KnowledgeController.restoreArticleVersionById
);

router.post(
  "/articles/:articleId/restore",
  validateParams(articleIdParamSchema),
  validateBody(restoreVersionSchema),
  KnowledgeController.restoreArticleVersion
);
router.put(
  "/articles/:articleId/publish",
  validateParams(articleIdParamSchema),
  validateBody(publishSchema),
  KnowledgeController.publishArticle
);

// Hierarchy & Movement Routes
router.get(
  "/hierarchy/:productId/:workspaceId",
  validateParams(productWorkspaceParamsSchema),
  validateQuery(rootNodeStatusSchema),
  KnowledgeController.getFullHierarchy
);
router.put(
  "/reorder",
  validateBody(reorderNodesSchema),
  KnowledgeController.reorderNodes
);
router.put(
  "/move",
  validateBody(moveNodeSchema),
  KnowledgeController.moveNode
);

router.delete(
  "/categories/:categoryId",
  validateParams(categoryIdParamSchema),
  KnowledgeController.deleteCategory
);
router.delete(
  "/articles/:articleId",
  validateParams(articleIdParamSchema),
  KnowledgeController.deleteArticle
);
router.put(
  "/articles/:articleId",
  validateParams(articleIdParamSchema),
  validateBody(updateArticleMetaSchema),
  KnowledgeController.updateArticleMeta
);
router.put(
  "/articles/:articleId/visibility",
  validateParams(articleIdParamSchema),
  validateBody(visibilitySchema),
  KnowledgeController.setArticleVisibility
);
router.put(
  "/articles/:articleId/lock",
  validateParams(articleIdParamSchema),
  validateBody(lockSchema),
  KnowledgeController.setArticleLock
);
router.put(
  "/articles/:articleId/pin",
  validateParams(articleIdParamSchema),
  validateBody(pinSchema),
  KnowledgeController.setArticlePinned
);
router.get(
  "/pinned",
  validateQuery(pinnedQuerySchema),
  KnowledgeController.getPinned
);

// Quick Access workspace views. The counts route is declared first so the
// literal "counts" can never be parsed as a :view name.
router.get(
  "/views/counts/:productId/:workspaceId",
  validateParams(productWorkspaceParamsSchema),
  validateQuery(workspaceViewsQuerySchema),
  KnowledgeController.getWorkspaceViewCounts
);
router.get(
  "/views/:view/:productId/:workspaceId",
  validateParams(workspaceViewParamsSchema),
  validateQuery(workspaceViewsQuerySchema),
  KnowledgeController.getWorkspaceView
);

// Existing Helpers
router.get(
  "/nodes/:parentId",
  validateParams(parentIdParamSchema),
  validateQuery(childNodesQuerySchema),
  KnowledgeController.getChildNodes
);

router.get(
  "/workspaces/:productId/:workspaceId/export/:format",
  validateParams(workspaceExportFormatParamSchema),
  validateQuery(exportQuerySchema),
  KnowledgeController.exportWorkspace
);

// Recycle bin (Phase 6). Deletes above move nodes here instead of destroying
// them; these routes list, restore, purge one batch or empty the workspace bin.
router.get(
  "/recycle/:productId/:workspaceId",
  validateParams(recycleScopeParamsSchema),
  KnowledgeController.listRecycleBin
);
router.post(
  "/recycle/:recycleId/restore",
  validateParams(recycleItemParamSchema),
  validateBody(recycleActionBodySchema),
  KnowledgeController.restoreRecycleItem
);
router.delete(
  "/recycle/:recycleId",
  validateParams(recycleItemParamSchema),
  validateBody(recycleActionBodySchema),
  KnowledgeController.purgeRecycleItem
);
router.delete(
  "/recycle/:productId/:workspaceId",
  validateParams(recycleScopeParamsSchema),
  validateBody(recycleActionBodySchema),
  KnowledgeController.emptyRecycleBin
);
router.post(
  "/media/upload",
  mediaUpload.single("file"),
  KnowledgeController.uploadMediaDirect
);

export default router;
