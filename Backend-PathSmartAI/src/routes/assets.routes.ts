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

const router = Router();
router.use(requireAuth);
const upload = multer({ storage: multer.memoryStorage() });

// ── Drive Routes ──────────────────────────────────
router.post("/drives", validateBody(createDriveSchema), AssetController.createDrive);
router.get("/drives", validateQuery(driveQuerySchema), AssetController.getDrives);
router.get("/drives/:driveId", validateParams(driveIdParam), AssetController.getDriveById);
router.put("/drives/:driveId", validateParams(driveIdParam), validateBody(updateDriveSchema), AssetController.updateDrive);
router.delete("/drives/:driveId", validateParams(driveIdParam), validateBody(deleteDriveSchema), AssetController.deleteDrive);

// ── Folder Routes ─────────────────────────────────
router.post("/folders", validateBody(createFolderSchema), AssetController.createFolder);
router.get("/drives/:driveId/folders", validateParams(driveIdParam), validateQuery(folderQuerySchema), AssetController.getFolders);
router.get("/folders/:folderId", validateParams(folderIdParam), AssetController.getFolderById);
router.put("/folders/:folderId", validateParams(folderIdParam), validateBody(updateFolderSchema), AssetController.updateFolder);
router.delete("/folders/:folderId", validateParams(folderIdParam), validateBody(deleteFolderSchema), AssetController.deleteFolder);

// ── Asset Routes ──────────────────────────────────
router.post("/upload", upload.any(), validateBody(uploadAssetSchema), AssetController.uploadAsset);
router.get("/", validateQuery(assetQuerySchema), AssetController.getAssets);
// Root routes must be registered before the /:assetId catch-all
router.get("/root", validateQuery(rootAssetQuerySchema), AssetController.getRootAssets);
router.get("/root-folders", validateQuery(rootFolderQuerySchema), AssetController.getRootFolders);
router.get("/:assetId", validateParams(assetIdParam), AssetController.getAssetById);
router.put("/:assetId", validateParams(assetIdParam), validateBody(updateAssetSchema), AssetController.updateAsset);
router.get("/:assetId/preview", validateParams(assetIdParam), AssetController.getAssetPreview);
router.get("/:assetId/download", validateParams(assetIdParam), AssetController.getAssetDownload);
router.delete("/:assetId", validateParams(assetIdParam), validateBody(deleteAssetSchema), AssetController.deleteAsset);

export default router;
