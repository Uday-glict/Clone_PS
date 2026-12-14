import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { SharedComponentController } from "../controllers/sharedComponent.controller";
import { validateBody, validateParams, validateQuery } from "../middleware/validator";
import { requireAuth } from "../middleware/authHandler";
import {
  createSharedComponentSchema,
  updateSharedComponentSchema,
  componentIdParamSchema,
  listSharedComponentsQuerySchema,
  publishSharedSchema,
  restoreSharedSchema,
  resolveContentSchema,
  recordUsageSchema,
} from "../validators/sharedComponent.validation";

const router = Router();
router.use(requireAuth);

// Multer memoryStorage upload. HTML/MD/TXT/images keep their original 5MB
// limit; imported PDF/DOCX documents go through /import-preview (25MB).
const DOCUMENT_MIME_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

const documentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB, matches the article import
  fileFilter: (req, file, cb) => {
    if (DOCUMENT_MIME_TYPES.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Invalid file type. Only PDF and DOCX are allowed."));
    }
  },
});

// Multer memoryStorage upload: 5 MB max, mirror of service MIME allowlist.
const sharedUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (req, file, cb) => {
    const allowedMimeTypes = [
      "text/html",
      "text/markdown",
      "text/plain",
      "image/png",
      "image/jpeg",
      "image/webp",
      "image/gif",
      ...DOCUMENT_MIME_TYPES,
    ];
    if (allowedMimeTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Invalid file type. Only HTML, MD, TXT, PNG, JPG, WEBP, GIF are allowed."));
    }
  },
});

// GET /by-slug/:type/:slug — accepts DB types plus [[...]] placeholder aliases.
const bySlugParamSchema = z.object({
  type: z.enum([
    "template",
    "snippet",
    "variable",
    "glossary",
    "custom-page",
    "custom-component",
    "component",
    "page",
  ]),
  slug: z.string().min(1, "Slug is required"),
});
const bySlugQuerySchema = z.object({
  productId: z.string().uuid("Invalid productId"),
  status: z.enum(["all", "draft", "published", "archived"]).default("published"),
});

// POST / — create draft (201)
router.post(
"/",
   validateBody(createSharedComponentSchema),
   SharedComponentController.create
   );

// POST /shared-components/import-preview  (PDF / DOCX -> editable content +
// stored source PDF for pixel-exact preview)
router.post(
   "/import-preview",
   documentUpload.single("file"),
   SharedComponentController.importPreview
   );

// GET / — list
router.get(
  "/",
  validateQuery(listSharedComponentsQuerySchema),
  SharedComponentController.list
);

// IMPORTANT: /by-slug BEFORE /:componentId so Express does not swallow it.
router.get(
  "/by-slug/:type/:slug",
  validateParams(bySlugParamSchema),
  validateQuery(bySlugQuerySchema),
  SharedComponentController.getBySlug
);

// GET /:componentId — detail
router.get(
  "/:componentId",
  validateParams(componentIdParamSchema),
  SharedComponentController.get
);

// DELETE /:componentId — hard delete
router.delete(
  "/:componentId",
  validateParams(componentIdParamSchema),
  SharedComponentController.remove
);

// PUT /:componentId — edit (snapshot + version+1)
router.put(
  "/:componentId",
  validateParams(componentIdParamSchema),
  validateBody(updateSharedComponentSchema),
  SharedComponentController.update
);

// POST /:componentId/publish
router.post(
  "/:componentId/publish",
  validateParams(componentIdParamSchema),
  validateBody(publishSharedSchema),
  SharedComponentController.publish
);

// POST /:componentId/unpublish
router.post(
  "/:componentId/unpublish",
  validateParams(componentIdParamSchema),
  validateBody(publishSharedSchema),
  SharedComponentController.unpublish
);

// POST /:componentId/archive
router.post(
  "/:componentId/archive",
  validateParams(componentIdParamSchema),
  validateBody(publishSharedSchema),
  SharedComponentController.archive
);

// GET /:componentId/versions
router.get(
  "/:componentId/versions",
  validateParams(componentIdParamSchema),
  SharedComponentController.versions
);

// POST /:componentId/restore
router.post(
  "/:componentId/restore",
  validateParams(componentIdParamSchema),
  validateBody(restoreSharedSchema),
  SharedComponentController.restore
);

// POST /upload (multipart `file`, 5 MB)
router.post(
  "/upload",
  sharedUpload.single("file"),
  SharedComponentController.upload
);

// POST /resolve
router.post(
  "/resolve",
  validateBody(resolveContentSchema),
  SharedComponentController.resolve
);

// GET /:componentId/usage — used-in list
router.get(
  "/:componentId/usage",
  validateParams(componentIdParamSchema),
  SharedComponentController.getUsage
);

// POST /:componentId/usage — record usage on insert
router.post(
  "/:componentId/usage",
  validateParams(componentIdParamSchema),
  validateBody(recordUsageSchema),
  SharedComponentController.recordUsage
);

export default router;
