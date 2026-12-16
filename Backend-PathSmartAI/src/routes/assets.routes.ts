import { Router } from "express";
import multer from "multer";
import { AssetController } from "../controllers/asset.controller";
import { requireAuth } from "../middleware/authHandler";
import { validateBody, validateParams, validateQuery } from "../middleware/validator";
import {
  createDriveSchema,
  updateDriveSchema,
  deleteDriveSchema,
  driveQuerySchema,
  driveIdParam,
  createFolderSchema,
  updateFolderSchema,
  deleteFolderSchema,
  folderQuerySchema,
  folderIdParam,
  uploadAssetSchema,
  updateAssetSchema,
  deleteAssetSchema,
  assetQuerySchema,
  rootAssetQuerySchema,
  rootFolderQuerySchema,
  assetIdParam,
} from "../validators/asset.validator";

import { z } from "zod";
import { assetOverview, assetScope } from "../middleware/assetScope";

const router = Router();
router.use(requireAuth);
router.get("/overview", validateQuery(z.object({ workspaceId: z.string().uuid() })), assetOverview);
const upload = multer({ storage: multer.memoryStorage() });

// ── Drive Routes ──────────────────────────────────
router.post("/drives", validateBody(createDriveSchema), assetScope, AssetController.createDrive);
router.get("/drives", validateQuery(driveQuerySchema), assetScope, AssetController.getDrives);
router.get("/drives/:driveId", validateParams(driveIdParam), assetScope, AssetController.getDriveById);
router.put("/drives/:driveId", validateParams(driveIdParam), validateBody(updateDriveSchema), assetScope, AssetController.updateDrive);
router.delete("/drives/:driveId", validateParams(driveIdParam), validateBody(deleteDriveSchema), assetScope, AssetController.deleteDrive);

// ── Folder Routes ─────────────────────────────────
router.post("/folders", validateBody(createFolderSchema), assetScope, AssetController.createFolder);
router.get("/drives/:driveId/folders", validateParams(driveIdParam), validateQuery(folderQuerySchema), assetScope, AssetController.getFolders);
router.get("/folders/:folderId", validateParams(folderIdParam), assetScope, AssetController.getFolderById);
router.put("/folders/:folderId", validateParams(folderIdParam), validateBody(updateFolderSchema), assetScope, AssetController.updateFolder);
router.delete("/folders/:folderId", validateParams(folderIdParam), validateBody(deleteFolderSchema), assetScope, AssetController.deleteFolder);

// ── Asset Routes ──────────────────────────────────
router.post("/upload", upload.any(), validateBody(uploadAssetSchema), assetScope, AssetController.uploadAsset);
router.get("/", validateQuery(assetQuerySchema), assetScope, AssetController.getAssets);
// Root routes must be registered before the /:assetId catch-all
router.get("/root", validateQuery(rootAssetQuerySchema), assetScope, AssetController.getRootAssets);
router.get("/root-folders", validateQuery(rootFolderQuerySchema), assetScope, AssetController.getRootFolders);
router.get("/:assetId", validateParams(assetIdParam), assetScope, AssetController.getAssetById);
router.put("/:assetId", validateParams(assetIdParam), validateBody(updateAssetSchema), assetScope, AssetController.updateAsset);
router.get("/:assetId/preview", validateParams(assetIdParam), assetScope, AssetController.getAssetPreview);
router.get("/:assetId/download", validateParams(assetIdParam), assetScope, AssetController.getAssetDownload);
router.delete("/:assetId", validateParams(assetIdParam), validateBody(deleteAssetSchema), assetScope, AssetController.deleteAsset);

export default router;
