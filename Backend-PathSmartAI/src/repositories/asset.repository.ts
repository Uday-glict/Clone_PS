import { any } from "zod";
import { pool } from "../db";
import { DatabaseError } from "../errors/DatabaseError";

export class AssetRepository {
  static async createDrive(data: {
    workspaceId: string;
    productId: string | null;
    driveName: string;
    driveDescription: string | null;
    driveIcon: string | null;
    orderNo: number;
    createdBy: string;
  }): Promise<any> {
    try {
      console.log(data, "data repository");
      const result = await pool.query(
        `
      CALL public.sp_create_asset_drive(
        $1::uuid,
        $2::uuid,
        $3::varchar,
        $4::text,
        $5::varchar,
        $6::integer,
        $7::uuid,
        NULL
      )
      `,
        [
          data.workspaceId,
          data.productId,
          data.driveName,
          data.driveDescription,
          data.driveIcon,
          data.orderNo ?? 0,
          data.createdBy,
        ]
      );
      console.log(result.rows[0], "result repository createDrive");

      return result.rows[0]?.o_drive_id ?? "";

    } catch (error: any) {
      console.log(error.message, "error repository createDrive");
      throw new DatabaseError(error.message);
    }
  }
  static async getDrives(data: {
    workspaceId?: string;
    productId: string | null;
    search: string | null;
    sortBy: string;
    sortOrder: string;
    page: number;
    limit: number;
  }): Promise<{
    items: any[];
    pagination: {
      page: number;
      limit: number;
      totalRecords: number;
      totalPages: number;
      hasNextPage: boolean;
      hasPreviousPage: boolean;
    };
  }> {
    try {
      const result = await pool.query(
        `
      CALL public.sp_get_asset_drives(
        $1::uuid,
        $2::uuid,
        $3::text,
        $4::varchar,
        $5::varchar,
        $6::integer,
        $7::integer,
        NULL::jsonb
      )
      `,
        [
          data.workspaceId,
          data.productId,
          data.search || null,
          data.sortBy || "createdDate",
          data.sortOrder || "DESC",
          data.page || 1,
          data.limit || 20,
        ]
      );

      const spResult = result.rows[0]?.p_result ?? {
        items: [],
        pagination: {
          page: data.page || 1,
          limit: data.limit || 20,
          totalRecords: 0,
          totalPages: 0,
          hasNextPage: false,
          hasPreviousPage: false,
        },
      };

      return spResult;

    } catch (error: any) {
      throw new DatabaseError(error.message);
    }
  }


  static async getDriveById(driveId: string): Promise<any> {
    console.log(driveId, "driveId");
    try {
      const result = await pool.query(
        `CALL sp_get_asset_drive_by_id($1::uuid, NULL)`,
        [driveId]
      );

      console.log(result.rows[0], " row result repository getDriveById");
      console.log(result.rows[0]?.p_result, "result repository getDriveById");
      return result.rows[0]?.p_result ?? result.rows[0]?.o_result ?? null;
    } catch (error: any) {
      console.log(error.message, "error repository getDriveById");
      throw new DatabaseError(error.message);
    }
  }

  static async updateDrive(data: {
    driveId: string;
    driveName: string;
    driveDescription: string | null;
    driveIcon: string | null;
    orderNo: number | null;
    modifiedBy: string;
  }): Promise<any> {
    try {
      console.log(data, "data repository updateDrive");

      await pool.query(
        `
      CALL public.sp_update_asset_drive(
        $1::uuid,
        $2::varchar,
        $3::text,
        $4::varchar,
        $5::integer,
        $6::uuid
      )
      `,
        [
          data.driveId,
          data.driveName,
          data.driveDescription,
          data.driveIcon,
          data.orderNo ?? 0,
          data.modifiedBy,
        ]
      );

      return null;

    } catch (error: any) {
      throw new DatabaseError(error.message);
    }
  }

  static async deleteDrive(driveId: string, modifiedBy: string): Promise<void> {
    try {
      await pool.query(
        `CALL sp_delete_asset_drive($1::uuid, $2::uuid)`,
        [driveId, modifiedBy]
      );
    } catch (error: any) {
      throw new DatabaseError(error.message);
    }
  }

  static async createFolder(data: {
    workspaceId: string;
    productId: string | null;
    driveId: string | null;
    parentFolderId: string | null;
    folderName: string;
    folderDescription: string | null;
    createdBy: string;
  }): Promise<string> {
    try {
      console.log(data, "data repository createFolder");
      const result = await pool.query(
        `CALL sp_create_asset_folder($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::varchar, $6::text, $7::uuid, NULL)`,
        [data.workspaceId, data.productId, data.driveId, data.parentFolderId, data.folderName, data.folderDescription, data.createdBy]
      );
      console.log(result.rows[0], "result repository createFolder");
      return result.rows[0]?.o_folder_id ?? result.rows[0]?.p_result?.folderId ?? "";
    } catch (error: any) {
      throw new DatabaseError(error.message);
    }
  }
  static async getFolders(data: {
    workspaceId: string;
    productId: string | null;
    driveId: string | null;
    parentFolderId: string | null;
    folderLevel: number | null;
    search: string | null;
    sortBy: string;
    sortOrder: string;
    page: number;
    limit: number;
  }): Promise<{
    items: any[];
    pagination: {
      page: number;
      limit: number;
      totalRecords: number;
      totalPages: number;
      hasNextPage: boolean;
      hasPreviousPage: boolean;
    };
  }> {
    try {
      const sortFieldMap: Record<string, string> = {
        folderName: "folder_name",
        createdDate: "created_date",
        modifiedDate: "modified_date",
        orderNo: "order_no",
        folderLevel: "folder_level",
      };
      const result = await pool.query(
        `
      CALL public.sp_get_asset_folders(
        $1::uuid,
        $2::uuid,
        $3::text,
        $4::varchar,
        $5::varchar,
        NULL
      )
      `,
        [
          data.driveId,
          data.parentFolderId,
          data.search,
          sortFieldMap[data.sortBy] || "folder_name",
          data.sortOrder,
        ]
      );

      const items = Array.isArray(result.rows[0]?.o_result)
        ? result.rows[0].o_result
        : [];
      const totalPages = Math.max(1, Math.ceil(items.length / (data.limit || 20)));

      return {
        items,
        pagination: {
          page: data.page,
          limit: data.limit,
          totalRecords: items.length,
          totalPages,
          hasNextPage: data.page < totalPages,
          hasPreviousPage: data.page > 1,
        },
      };
    } catch (error: any) {
      throw new DatabaseError(error.message);
    }
  }


  static async getFolderById(folderId: string): Promise<any> {
    try {
      const result = await pool.query(
        `CALL sp_get_asset_folder_by_id($1::uuid, NULL)`,
        [folderId]
      );
      console.log(result.rows[0], "result repository getFolderById");

      return result.rows[0]?.p_result ?? result.rows[0]?.o_result ?? null;
    } catch (error: any) {
      throw new DatabaseError(error.message);
    }
  }

  static async updateFolder(data: {
    folderId: string;
    folderName: string;
    folderDescription: string | null;
    orderNo: number | null;
    modifiedBy: string;
  }): Promise<any> {
    try {
      await pool.query(
        `
      CALL public.sp_update_asset_folder(
        $1::uuid,
        $2::varchar,
        $3::text,
        $4::integer,
        $5::uuid
      )
      `,
        [
          data.folderId,
          data.folderName,
          data.folderDescription,
          data.orderNo ?? 0,
          data.modifiedBy,
        ]
      );

      return null;

    } catch (error: any) {
      throw new DatabaseError(error.message);
    }
  }

  static async deleteFolder(folderId: string, modifiedBy: string): Promise<void> {
    try {
      await pool.query(
        `CALL sp_delete_asset_folder($1::uuid, $2::uuid)`,
        [folderId, modifiedBy]
      );
    } catch (error: any) {
      throw new DatabaseError(error.message);
    }
  }

  static async createAsset(data: {
    workspaceId: string;
    productId: string | null;
    driveId: string | null;
    folderId: string | null;
    assetName: string;
    assetDescription: string | null;
    originalFileName: string;
    storedFileName: string;
    assetType: string;
    mimeType: string;
    fileExtension: string | null;
    fileSize: number;
    storagePath: string;
    fileUrl: string | null;
    thumbnailPath: string | null;
    checksum: string | null;
    metadata: Record<string, unknown> | null;
    createdBy: string;
  }): Promise<string> {
    try {
      console.log(data, "data repository createAsset data");
      const result = await pool.query(
        `CALL sp_create_asset($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::varchar, $6::text, $7::varchar, $8::varchar, $9::varchar, $10::varchar, $11::varchar, $12::bigint, $13::text, $14::text, $15::text, $16::varchar, $17::jsonb, $18::uuid, NULL)`,
        [
          data.workspaceId, data.productId, data.driveId, data.folderId,
          data.assetName, data.assetDescription, data.originalFileName, data.storedFileName,
          data.assetType, data.mimeType, data.fileExtension, data.fileSize,
          data.storagePath, data.fileUrl, data.thumbnailPath, data.checksum,
          data.metadata ? JSON.stringify(data.metadata) : null,
          data.createdBy,
        ]
      );
      console.log(result.rows[0], "result repository createAsset id");
      return result.rows[0]?.o_asset_id ?? result.rows[0]?.p_result ?? "";
    } catch (error: any) {
      throw new DatabaseError(error.message);
    }
  }

 static async getAssets(data: {
  workspaceId?: string;
  productId: string | null;
  driveId: string | null;
  folderId: string | null;
  assetType: string | null;
  mimeType: string | null;
  fileExtension: string | null;
  createdBy: string | null;
  createdFrom: Date | null;
  createdTo: Date | null;
  search: string | null;
  sortBy: string;
  sortOrder: string;
  page: number;
  limit: number;
}): Promise<any> {
  try {
    const result = await pool.query(
      `
      CALL public.sp_get_assets(
        $1::uuid,
        $2::uuid,
        $3::uuid,
        $4::uuid,
        $5::varchar,
        $6::varchar,
        $7::varchar,
        $8::uuid,
        $9::timestamptz,
        $10::timestamptz,
        $11::text,
        $12::varchar,
        $13::varchar,
        $14::integer,
        $15::integer,
        NULL::jsonb
      )
      `,
        [
          data.workspaceId || null,
        data.productId,
        data.driveId,
        data.folderId,
        data.assetType,
        data.mimeType,
        data.fileExtension,
        data.createdBy,
        data.createdFrom,
        data.createdTo,
        data.search,
        data.sortBy,
        data.sortOrder,
        data.page,
        data.limit,
      ]
    );

    return result.rows[0]?.p_result ?? {
      items: [],
      pagination: {
        page: data.page,
        limit: data.limit,
        totalRecords: 0,
        totalPages: 0,
        hasNextPage: false,
        hasPreviousPage: false,
      },
    };
  } catch (error: any) {
    throw new DatabaseError(error.message);
  }
}

  static async getRootAssets(data: {
    workspaceId?: string;
    productId: string | null;
    assetType: string | null;
    mimeType: string | null;
    search: string | null;
    sortBy: string;
    sortOrder: string;
    page: number;
    limit: number;
  }): Promise<{
    items: any[];
    pagination: {
      page: number;
      limit: number;
      totalRecords: number;
      totalPages: number;
      hasNextPage: boolean;
      hasPreviousPage: boolean;
    };
  }> {
    try {
      const result = await pool.query(
        `
      CALL public.sp_get_root_assets(
        $1::uuid,
        $2::uuid,
        $3::varchar,
        $4::varchar,
        $5::text,
        $6::varchar,
        $7::varchar,
        $8::integer,
        $9::integer,
        NULL::jsonb
      )
      `,
        [
          data.workspaceId || null,
          data.productId,
          data.assetType || "",
          data.mimeType || "",
          data.search || "",
          data.sortBy || "createdDate",
          data.sortOrder || "DESC",
          data.page || 1,
          data.limit || 20,
        ]
      );

      return result.rows[0]?.p_result ?? {
        items: [],
        pagination: {
          page: data.page || 1,
          limit: data.limit || 20,
          totalRecords: 0,
          totalPages: 0,
          hasNextPage: false,
          hasPreviousPage: false,
        },
      };
    } catch (error: any) {
      throw new DatabaseError(error.message);
    }
  }

  static async getRootFolders(data: {
    workspaceId?: string;
    productId: string | null;
    search: string | null;
    sortBy: string;
    sortOrder: string;
    page: number;
    limit: number;
  }): Promise<{
    items: any[];
    pagination: {
      page: number;
      limit: number;
      totalRecords: number;
      totalPages: number;
      hasNextPage: boolean;
      hasPreviousPage: boolean;
    };
  }> {
    try {
      const result = await pool.query(
        `
      CALL public.sp_get_root_folders(
        $1::uuid,
        $2::uuid,
        $3::text,
        $4::varchar,
        $5::varchar,
        $6::integer,
        $7::integer,
        NULL::jsonb
      )
      `,
        [
          data.workspaceId || null,
          data.productId,
          data.search || "",
          data.sortBy || "folderName",
          data.sortOrder || "ASC",
          data.page || 1,
          data.limit || 20,
        ]
      );

      return result.rows[0]?.p_result ?? {
        items: [],
        pagination: {
          page: data.page || 1,
          limit: data.limit || 20,
          totalRecords: 0,
          totalPages: 0,
          hasNextPage: false,
          hasPreviousPage: false,
        },
      };
    } catch (error: any) {
      throw new DatabaseError(error.message);
    }
  }

  static async getAssetById(assetId: any): Promise<any> {
    try {
      const id = typeof assetId === "string" ? assetId : assetId?.assetId;
      console.log(id, "assetId data check ididididi");
      const result = await pool.query(
        `CALL sp_get_asset_by_id($1::uuid, NULL)`,
        [id]
      );
      console.log(result.rows[0], "result  get details repository getAssetById");
      return result.rows[0]?.p_result ?? result.rows[0]?.o_result ?? null;
    } catch (error: any) {
      throw new DatabaseError(error.message);
    }
  }

  static async updateAsset(data: {
    assetId: string;
    assetName: string;
    assetDescription: string | null;
    modifiedBy: string;
  }): Promise<void> {
    try {
      await pool.query(
        `CALL sp_update_asset($1::uuid, $2::varchar, $3::text, $4::uuid)`,
        [data.assetId, data.assetName, data.assetDescription, data.modifiedBy]
      );
    } catch (error: any) {
      throw new DatabaseError(error.message);
    }
  }

  static async deleteAsset(assetId: string, modifiedBy: string): Promise<void> {
    try {
      console.log(assetId, "assetId check delete");
      await pool.query(
        `CALL sp_delete_asset($1::uuid, $2::uuid)`,
        [assetId, modifiedBy]
      );
    } catch (error: any) {
      throw new DatabaseError(error.message);
    }
  }

  static async getAssetFileInfo(assetId: string): Promise<any> {
    try {
      const result = await pool.query(
        `CALL sp_get_asset_file_info($1::uuid, NULL)`,
        [assetId]
      );
      console.log(result.rows[0], "result  get details repository getAssetFileInfo");
      return result.rows[0]?.p_result ?? result.rows[0]?.o_result ?? null;
    } catch (error: any) {
      throw new DatabaseError(error.message);
    }
  }
}
