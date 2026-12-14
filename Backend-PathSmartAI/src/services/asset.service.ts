import path from "path";
import crypto from "crypto";
import { AssetRepository } from "../repositories/asset.repository";
import { StorageService } from "./storage.service";
import { AppError } from "../errors/AppError";
import { NotFoundError } from "../errors/NotFoundError";
import { PaginatedResult } from "../models/asset.model";

const DENIED_EXTENSIONS = new Set([".exe", ".bat", ".cmd", ".com", ".msi", ".scr", ".pif", ".sh", ".bin", ".dll", ".sys"]);
const DENIED_MIME_PREFIXES = ["application/x-", "application/octet-stream"];

const MIME_TO_TYPE: Record<string, string> = {
  "image/jpeg": "image",
  "image/jpg": "image",
  "image/png": "image",
  "image/gif": "image",
  "image/webp": "image",
  "image/svg+xml": "image",
  "image/bmp": "image",
  "image/tiff": "image",
  "video/mp4": "video",
  "video/webm": "video",
  "video/ogg": "video",
  "video/quicktime": "video",
  "video/x-msvideo": "video",
  "video/x-matroska": "video",
  "audio/mpeg": "audio",
  "audio/ogg": "audio",
  "audio/wav": "audio",
  "audio/webm": "audio",
  "audio/aac": "audio",
  "audio/flac": "audio",
  "application/pdf": "document",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "document",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "document",
  "application/msword": "document",
  "application/vnd.ms-excel": "document",
  "application/vnd.ms-powerpoint": "document",
  "text/plain": "text",
  "text/html": "text",
  "text/csv": "text",
  "application/json": "text",
  "application/xml": "text",
};

const ALLOWED_MIME_TYPES = new Set(Object.keys(MIME_TO_TYPE));

function getAssetType(mimeType: string): string {
  return MIME_TO_TYPE[mimeType] || "other";
}

function sanitizeFileName(name: string): string {
  return name.replace(/\.\.\//g, "").replace(/\.\.\\/g, "").replace(/[<>:"/\\|?*]/g, "_").substring(0, 250);
}

function getExtension(fileName: string): string {
  const ext = path.extname(fileName).toLowerCase();
  return ext || ".bin";
}

export class AssetService {

  static async createDrive(data: {
    workspaceId: string;
    productId: string | null;
    driveName: string;
    driveDescription: string | null;
    driveIcon: string | null;
    orderNo: number;
    createdBy: string;
  }) {
    console.log(data, "data services");
    const driveId = await AssetRepository.createDrive(data);
    console.log(driveId, "driveId");
    if (!driveId) throw new AppError("Failed to create drive service", 500);
    const getDetails = await AssetRepository.getDriveById(driveId);
    console.log(getDetails, "getDetails");
    return getDetails;
  }

  static async getDrives(params: {
    workspaceId?: string;
    productId?: string;
    search?: string;
    sortBy: string;
    sortOrder: string;
    page: number;
    limit: number;
  }): Promise<PaginatedResult<any>> {

    // These values must exactly match the values supported by the SP
    const allowedSortFields = [
      "driveName",
      "createdDate",
      "modifiedDate",
      "orderNo",
    ];

    const sortBy = allowedSortFields.includes(params.sortBy)
      ? params.sortBy
      : "createdDate";

    const sortOrder =
      params.sortOrder?.toUpperCase() === "ASC"
        ? "ASC"
        : "DESC";

    const result = await AssetRepository.getDrives({
      workspaceId: params.workspaceId,
      productId: params.productId ?? null,
      search: params.search?.trim() || null,
      sortBy,
      sortOrder,
      page: params.page || 1,
      limit: params.limit || 20,
    });

    return result;
  }

  static async getDriveById(driveId: string) {
    const drive = await AssetRepository.getDriveById(driveId);
    if (!drive) throw new NotFoundError("Drive not found");
    return drive;
  }

  static async updateDrive(data: {
    driveId: string;
    driveName: string;
    driveDescription: string | null;
    driveIcon: string | null;
    orderNo: number | null;
    modifiedBy: string;
  }) {
    await AssetRepository.updateDrive(data);
    return AssetRepository.getDriveById(data.driveId);
  }

  static async deleteDrive(driveId: string, modifiedBy: string) {
    const drive = await AssetRepository.getDriveById(driveId);
    console.log(drive, "drive delete");
    if (!drive) throw new NotFoundError("Drive not found");
    await AssetRepository.deleteDrive(driveId, modifiedBy);
    return { success: true };
  }

  static async createFolder(data: {
    workspaceId: string;
    productId: string | null;
    driveId: string | null;
    parentFolderId: string | null;
    folderName: string;
    folderDescription: string | null;
    createdBy: string;
  }) {
    const folderId = await AssetRepository.createFolder(data);
    console.log(folderId, "folderId");
    if (!folderId) throw new AppError("Failed to create folder", 500);
    return AssetRepository.getFolderById(folderId);
  }
  static async getFolders(params: {
    workspaceId: string;
    productId?: string | null;
    driveId?: string | null;
    parentFolderId?: string | null;
    folderLevel?: number | null;
    search?: string;
    sortBy?: string;
    sortOrder?: string;
    page?: number;
    limit?: number;
  }) {
    // Must exactly match values supported by sp_get_asset_folders
    const allowedSortFields = [
      "folderName",
      "createdDate",
      "modifiedDate",
      "orderNo",
      "folderLevel",
    ];

    const sortBy =
      params.sortBy && allowedSortFields.includes(params.sortBy)
        ? params.sortBy
        : "orderNo";

    const sortOrder =
      params.sortOrder?.toUpperCase() === "DESC"
        ? "DESC"
        : "ASC";

    return await AssetRepository.getFolders({
      workspaceId: params.workspaceId,
      productId: params.productId ?? null,
      driveId: params.driveId ?? null,
      parentFolderId: params.parentFolderId ?? null,
      folderLevel: params.folderLevel ?? null,
      search: params.search?.trim() || null,
      sortBy,
      sortOrder,
      page: params.page ?? 1,
      limit: params.limit ?? 20,
    });
  }


  static async getFolderById(folderId: string) {
    const folder = await AssetRepository.getFolderById(folderId);
    if (!folder) throw new NotFoundError("Folder not found");
    return folder;
  }

  static async updateFolder(data: {
    folderId: string;
    folderName: string;
    folderDescription: string | null;
    orderNo: number | null;
    modifiedBy: string;
  }) {
    await AssetRepository.updateFolder(data);
    return AssetRepository.getFolderById(data.folderId);
  }

  static async deleteFolder(folderId: string, modifiedBy: string) {
    const folder = await AssetRepository.getFolderById(folderId);
    if (!folder) throw new NotFoundError("Folder not found");
    await AssetRepository.deleteFolder(folderId, modifiedBy);
    return { success: true };
  }

  static async uploadAsset(params: {
    workspaceId: string;
    productId: string | null;
    driveId: string | null;
    folderId: string | null;
    assetName: string;
    assetDescription: string | null;
    createdBy: string;
  }, file: Express.Multer.File) {
    if (!file) throw new AppError("No file provided", 400);
    console.log(file, "file");
    const extension = getExtension(file.originalname);
    if (DENIED_EXTENSIONS.has(extension)) {
      throw new AppError(`File type ${extension} is not allowed`, 415);
    }

    let mimeType = file.mimetype;
    if (DENIED_MIME_PREFIXES.some(p => mimeType.startsWith(p))) {
      throw new AppError(`MIME type ${mimeType} is not allowed`, 415);
    }

    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      mimeType = "application/octet-stream";
    }

    const assetType = getAssetType(mimeType);
    const cleanOriginalName = sanitizeFileName(file.originalname);
    const subDir = params.folderId || params.driveId || "root";

    let storageResult;
    try {
      storageResult = await StorageService.saveFile(file.buffer, params.workspaceId, subDir, extension);
      console.log(storageResult, "storageResult assest");
    } catch {
      throw new AppError("Failed to store file", 500);
    }

    const checksum = crypto.createHash("sha256").update(file.buffer).digest("hex");

    try {
      const assetId = await AssetRepository.createAsset({
        workspaceId: params.workspaceId,
        productId: params.productId,
        driveId: params.driveId,
        folderId: params.folderId,
        assetName: params.assetName,
        assetDescription: params.assetDescription,
        originalFileName: cleanOriginalName,
        storedFileName: storageResult.storedFileName,
        assetType,
        mimeType,
        fileExtension: extension,
        fileSize: file.buffer.length,
        storagePath: storageResult.storagePath,
        fileUrl: storageResult.fileUrl,
        thumbnailPath: null,
        checksum,
        metadata: null,
        createdBy: params.createdBy,
      });
      console.log(assetId, "assetId data check");
      if (!assetId) {
        await StorageService.deleteFile(storageResult.storagePath);
        throw new AppError("Failed to record asset in database", 500);
      }
      const getAssest = await AssetRepository.getAssetById(assetId) as any;
      console.log(getAssest, "getAssest");
      if (!getAssest) throw new NotFoundError("Asset not found");
      return getAssest;
    } catch (error) {
      await StorageService.deleteFile(storageResult.storagePath);
      throw error;
    }
  }

  static async uploadMultiple(params: {
    workspaceId: string;
    productId: string | null;
    driveId: string | null;
    folderId: string | null;
    assetName: string;
    assetDescription: string | null;
    createdBy: string;
  }, files: Express.Multer.File[]) {
    const results: { success: boolean; data?: any; error?: string }[] = [];

    for (const file of files) {
      try {
        const assetName = file.originalname.replace(/\.[^/.]+$/, "");
        const result = await AssetService.uploadAsset({ ...params, assetName }, file);
        results.push({ success: true, data: result });
      } catch (error: any) {
        results.push({ success: false, error: error.message });
      }
    }

    return results;
  }

  static async getAssets(params: {
    workspaceId?: string;
    productId?: string;
    driveId?: string;
    folderId?: string;
    assetType?: string;
    mimeType?: string;
    fileExtension?: string;
    createdBy?: string;
    createdFrom?: Date | null;
    createdTo?: Date | null;
    search?: string;
    sortBy?: string;
    sortOrder?: string;
    page?: number;
    limit?: number;
    rootOnly?: boolean | string;
  }): Promise<PaginatedResult<any>> {

    const allowedSortFields = [
      "assetName",
      "fileSize",
      "assetType",
      "createdDate",
      "modifiedDate",
    ];

    const sortBy =
      params.sortBy && allowedSortFields.includes(params.sortBy)
        ? params.sortBy
        : "createdDate";

    const sortOrder =
      params.sortOrder?.toUpperCase() === "ASC"
        ? "ASC"
        : "DESC";

    const isRootOnly =
      params.rootOnly === true ||
      params.rootOnly === "true";

    if (isRootOnly) {
      return await AssetService.getRootAssets({
        workspaceId: params.workspaceId,
        productId: params.productId,
        assetType: params.assetType,
        mimeType: params.mimeType,
        search: params.search,
        sortBy,
        sortOrder,
        page: params.page ?? 1,
        limit: params.limit ?? 20,
      });
    }

    return await AssetRepository.getAssets({
      workspaceId: params.workspaceId,
      productId: params.productId ?? null,

      driveId: params.driveId ?? null,
      folderId: params.folderId ?? null,

      assetType: params.assetType ?? null,
      mimeType: params.mimeType ?? null,
      fileExtension: params.fileExtension ?? null,

      createdBy: params.createdBy ?? null,
      createdFrom: params.createdFrom ?? null,
      createdTo: params.createdTo ?? null,

      search: params.search?.trim() || null,

      sortBy,
      sortOrder,

      page: params.page ?? 1,
      limit: params.limit ?? 20,
    });
  }

  static async getRootAssets(params: {
    workspaceId?: string;
    productId?: string | null;
    assetType?: string;
    mimeType?: string;
    search?: string;
    sortBy?: string;
    sortOrder?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedResult<any>> {
    const allowedSortFields = [
      "assetName",
      "fileSize",
      "assetType",
      "createdDate",
      "modifiedDate",
    ];

    const sortBy =
      params.sortBy && allowedSortFields.includes(params.sortBy)
        ? params.sortBy
        : "createdDate";

    const sortOrder =
      params.sortOrder?.toUpperCase() === "ASC"
        ? "ASC"
        : "DESC";

    return await AssetRepository.getRootAssets({
      workspaceId: params.workspaceId,
      productId: params.productId ?? null,
      assetType: params.assetType ?? null,
      mimeType: params.mimeType ?? null,
      search: params.search?.trim() || null,
      sortBy,
      sortOrder,
      page: params.page ?? 1,
      limit: params.limit ?? 20,
    });
  }

  static async getRootFolders(params: {
    workspaceId?: string;
    productId?: string | null;
    search?: string;
    sortBy?: string;
    sortOrder?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedResult<any>> {
    const allowedSortFields = [
      "folderName",
      "createdDate",
      "modifiedDate",
      "orderNo",
      "folderLevel",
    ];

    const sortBy =
      params.sortBy && allowedSortFields.includes(params.sortBy)
        ? params.sortBy
        : "folderName";

    const sortOrder =
      params.sortOrder?.toUpperCase() === "DESC"
        ? "DESC"
        : "ASC";

    return await AssetRepository.getRootFolders({
      workspaceId: params.workspaceId,
      productId: params.productId ?? null,
      search: params.search?.trim() || null,
      sortBy,
      sortOrder,
      page: params.page ?? 1,
      limit: params.limit ?? 20,
    });
  }

  static async getAssetById(assetId: string) {
    console.log(assetId, "assetId check");
    const assestId = { assetId: assetId };
    const asset = await AssetRepository.getAssetById(assestId);
    console.log(asset, "asset");
    if (!asset) throw new NotFoundError("Asset not found");
    return asset;
  }

  static async updateAsset(data: {
    assetId: string;
    assetName: string;
    assetDescription: string | null;
    modifiedBy: string;
  }) {
    await AssetRepository.updateAsset(data);
    return AssetRepository.getAssetById(data.assetId);
  }

  static async deleteAsset(assetId: string, modifiedBy: string) {
    console.log(assetId, "assetId check delete");
    const assestId = { assetId: assetId };
    const asset = await AssetRepository.getAssetById(assestId);
    if (!asset) throw new NotFoundError("Asset not found");
    await AssetRepository.deleteAsset(assetId, modifiedBy);
    return { success: true };
  }

  static async getAssetFileInfo(assetId: string) {
    const info = await AssetRepository.getAssetFileInfo(assetId);
    console.log(info, "info");
    if (!info) throw new NotFoundError("Asset not found");
    return info;
  }

  static async getAssetPreview(assetId: string) {
    const info = await AssetService.getAssetFileInfo(assetId);
    const previewableTypes = ["image", "video", "audio", "document", "text"];
    console.log(info, "info");
    const assetType = getAssetType(info.mimeType);
    console.log(assetType, "assetType");
    console.log(info.storagePath, "info.storage_path");
    const stream = await StorageService.getFileStream(info.storagePath);
    console.log(stream, "stream check");
    if (!stream) throw new NotFoundError("File not found on disk");
    return { stream, mimeType: info.mimeType };
  }

  static async getAssetDownload(assetId: string) {
    const info = await AssetService.getAssetFileInfo(assetId);
    const stream = await StorageService.getFileStream(info.storagePath);
    if (!stream) throw new NotFoundError("File not found on disk");
    return { stream, mimeType: info.mimeType, fileName: info.original_file_name };
  }

  private static paginate(items: any[], total: number, page: number, limit: number): PaginatedResult<any> {
    return {
      items,
      pagination: {
        page,
        limit,
        totalRecords: total,
        totalPages: Math.ceil(total / limit) || 1,
        hasNextPage: page * limit < total,
        hasPreviousPage: page > 1,
      },
    };
  }
}
