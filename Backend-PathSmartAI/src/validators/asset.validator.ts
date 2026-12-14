import { z } from "zod";

export const uuidField = z.string().uuid();

export const driveIdParam = z.object({
  driveId: z.string().uuid("Invalid drive ID"),
});

export const folderIdParam = z.object({
  folderId: z.string().uuid("Invalid folder ID"),
});

export const assetIdParam = z.object({
  assetId: z.string().uuid("Invalid asset ID"),
});

export const createDriveSchema = z.object({
  workspaceId: z.string().uuid("Invalid workspace ID"),
  productId: z.string().uuid("Invalid product ID").optional().nullable(),
  driveName: z.string().min(1, "Drive name is required").max(255).trim(),
  driveDescription: z.string().optional().nullable(),
  driveIcon: z.string().max(255).optional().nullable(),
  orderNo: z.coerce.number().int().optional().default(0),
  createdBy: z.string().uuid("Invalid user ID"),
});

export const updateDriveSchema = z.object({
  driveName: z.string().min(1, "Drive name is required").max(255).trim(),
  driveDescription: z.string().optional().nullable(),
  driveIcon: z.string().max(255).optional().nullable(),
  orderNo: z.coerce.number().int().optional(),
  modifiedBy: z.string().uuid("Invalid user ID"),
});

export const deleteDriveSchema = z.object({
  modifiedBy: z.string().uuid("Invalid user ID"),
});

export const driveQuerySchema = z.object({
  workspaceId: z.string().uuid("Invalid workspace ID").optional(),
  productId: z.string().uuid("Invalid product ID").optional(),
  search: z.string().max(255).optional(),
  sortBy: z.enum(["driveName", "createdDate", "modifiedDate", "orderNo"]).optional().default("createdDate"),
  sortOrder: z.enum(["ASC", "DESC", "asc", "desc"]).optional().default("DESC"),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

export const createFolderSchema = z.object({
  workspaceId: z.string().uuid("Invalid workspace ID"),
  productId: z.string().uuid("Invalid product ID").optional().nullable(),
  driveId: z.string().uuid("Invalid drive ID").optional().nullable(),
  parentFolderId: z.string().uuid("Invalid parent folder ID").optional().nullable(),
  folderName: z.string().min(1, "Folder name is required").max(255).trim(),
  folderDescription: z.string().optional().nullable(),
  createdBy: z.string().uuid("Invalid user ID"),
});

export const updateFolderSchema = z.object({
  folderName: z.string().min(1, "Folder name is required").max(255).trim(),
  folderDescription: z.string().optional().nullable(),
  orderNo: z.coerce.number().int().optional(),
  modifiedBy: z.string().uuid("Invalid user ID"),
});

export const deleteFolderSchema = z.object({
  modifiedBy: z.string().uuid("Invalid user ID"),
});

export const folderQuerySchema = z.object({
  workspaceId: z.string().uuid("Invalid workspace ID"),
  productId: z.string().uuid("Invalid product ID").optional(),
  driveId: z.string().uuid("Invalid drive ID").optional(),
  parentFolderId: z.string().uuid("Invalid parent folder ID").optional().nullable(),
  search: z.string().max(255).optional(),
  sortBy: z.enum(["folderName", "createdDate", "modifiedDate", "orderNo", "folderLevel"]).optional().default("folderName"),
  sortOrder: z.enum(["ASC", "DESC", "asc", "desc"]).optional().default("ASC"),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

export const uploadAssetSchema = z.object({
  workspaceId: z.string().uuid("Invalid workspace ID"),
  productId: z.string().uuid("Invalid product ID").optional().nullable(),
  driveId: z.string().uuid("Invalid drive ID").optional().nullable(),
  folderId: z.string().uuid("Invalid folder ID").optional().nullable(),
  assetName: z.string().min(1, "Asset name is required").max(255).trim(),
  assetDescription: z.string().optional().nullable(),
  createdBy: z.string().uuid("Invalid user ID"),
}).superRefine((data, ctx) => {
  if (data.driveId && !data.folderId) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["folderId"],
      message: "Folder is required when uploading into a drive",
    });
  }
});

export const updateAssetSchema = z.object({
  assetName: z.string().min(1, "Asset name is required").max(255).trim(),
  assetDescription: z.string().optional().nullable(),
  modifiedBy: z.string().uuid("Invalid user ID"),
});

export const deleteAssetSchema = z.object({
  modifiedBy: z.string().uuid("Invalid user ID"),
});

export const assetQuerySchema = z.object({
  workspaceId: z.string().uuid("Invalid workspace ID").optional(),
  productId: z.string().uuid("Invalid product ID").optional(),
  driveId: z.string().uuid("Invalid drive ID").optional(),
  folderId: z.string().uuid("Invalid folder ID").optional(),
  assetType: z.string().max(50).optional(),
  mimeType: z.string().max(150).optional(),
  search: z.string().max(255).optional(),
  rootOnly: z.enum(["true", "false"]).optional(),
  sortBy: z.enum(["assetName", "fileSize", "assetType", "createdDate", "modifiedDate"]).optional().default("createdDate"),
  sortOrder: z.enum(["ASC", "DESC", "asc", "desc"]).optional().default("DESC"),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

export const rootAssetQuerySchema = z.object({
  workspaceId: z.string().uuid("Invalid workspace ID").optional(),
  productId: z.string().uuid("Invalid product ID").optional(),
  assetType: z.string().max(50).optional(),
  mimeType: z.string().max(150).optional(),
  search: z.string().max(255).optional(),
  sortBy: z.enum(["assetName", "fileSize", "assetType", "createdDate", "modifiedDate"]).optional().default("createdDate"),
  sortOrder: z.enum(["ASC", "DESC", "asc", "desc"]).optional().default("DESC"),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

export const rootFolderQuerySchema = z.object({
  workspaceId: z.string().uuid("Invalid workspace ID").optional(),
  productId: z.string().uuid("Invalid product ID").optional(),
  search: z.string().max(255).optional(),
  sortBy: z.enum(["folderName", "createdDate", "modifiedDate", "orderNo", "folderLevel"]).optional().default("folderName"),
  sortOrder: z.enum(["ASC", "DESC", "asc", "desc"]).optional().default("ASC"),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});
