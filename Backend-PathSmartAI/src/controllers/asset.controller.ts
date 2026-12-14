import { Request, Response, NextFunction } from "express";
import { AssetService } from "../services/asset.service";

export class AssetController {
  static async createDrive(req: Request, res: Response, next: NextFunction) {
    try {
      console.log(req.body,"body");
      const result = await AssetService.createDrive(req.body);
      console.log(result,"result repository createDrive");
      res.status(201).json({ success: true, message: "Drive created successfully", data: result });
    } catch (error) {
      next(error);
    }
  }

  static async getDrives(req: Request, res: Response, next: NextFunction) {
    try {
      console.log(req.query,"query get drives");
      const result = await AssetService.getDrives(req.query as any);
      console.log(result,"result repository getDrives");
      res.status(200).json({ success: true, message: "Drives fetched successfully", data: result });
    } catch (error) {
      next(error);
    }
  }

  static async getDriveById(req: Request, res: Response, next: NextFunction) {
    try {
      console.log(req.params.driveId,"params get drive by id");
      const result = await AssetService.getDriveById(req.params.driveId);
      res.status(200).json({ success: true, message: "Drive fetched successfully", data: result });
    } catch (error) {
      next(error);
    }
  }

  static async updateDrive(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await AssetService.updateDrive({ ...req.body, driveId: req.params.driveId });
      res.status(200).json({ success: true, message: "Drive updated successfully", data: result });
    } catch (error) {
      next(error);
    }
  }

  static async deleteDrive(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await AssetService.deleteDrive(req.params.driveId, req.body.modifiedBy);
      res.status(200).json({ success: true, message: "Drive deleted successfully", data: result });
    } catch (error) {
      next(error);
    }
  }

  static async createFolder(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await AssetService.createFolder(req.body);
      res.status(201).json({ success: true, message: "Folder created successfully", data: result });
    } catch (error) {
      next(error);
    }
  }

  static async getFolders(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await AssetService.getFolders({ ...req.query, driveId: req.params.driveId } as any);
      res.status(200).json({ success: true, message: "Folders fetched successfully", data: result });
    } catch (error) {
      next(error);
    }
  }

  static async getFolderById(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await AssetService.getFolderById(req.params.folderId);
      res.status(200).json({ success: true, message: "Folder fetched successfully", data: result });
    } catch (error) {
      next(error);
    }
  }

  static async updateFolder(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await AssetService.updateFolder({ ...req.body, folderId: req.params.folderId });
      res.status(200).json({ success: true, message: "Folder updated successfully", data: result });
    } catch (error) {
      next(error);
    }
  }

  static async deleteFolder(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await AssetService.deleteFolder(req.params.folderId, req.body.modifiedBy);
      res.status(200).json({ success: true, message: "Folder deleted successfully", data: result });
    } catch (error) {
      next(error);
    }
  }

  static async uploadAsset(req: Request, res: Response, next: NextFunction) {
    try {
      const files = req.files as Express.Multer.File[] | undefined;
      if (!files || files.length === 0) {
        return res.status(400).json({ success: false, message: "No files uploaded", error: "At least one file is required" });
      }

      const baseParams = {
        workspaceId: req.body.workspaceId,
        productId: req.body.productId || null,
        driveId: req.body.driveId || null,
        folderId: req.body.folderId || null,
        assetDescription: req.body.assetDescription || null,
        createdBy: req.body.createdBy,
      };
      console.log(baseParams,"baseParams");
      if (files.length === 1) {
        const assetName = req.body.assetName || files[0].originalname.replace(/\.[^/.]+$/, "");
        const result = await AssetService.uploadAsset({ ...baseParams, assetName }, files[0]);
        return res.status(201).json({ success: true, message: "Asset uploaded successfully", data: result });
      }

      const results: { assetName: string }[] = [];
      for (const file of files) {
        const assetName = file.originalname.replace(/\.[^/.]+$/, "");
        try {
          const result = await AssetService.uploadAsset({ ...baseParams, assetName }, file);
          results.push(result);
        } catch (error: any) {
          results.push({ assetName: file.originalname } as any);
        }
      }

      res.status(201).json({ success: true, message: "Assets uploaded successfully", data: results });
    } catch (error) {
      next(error);
    }
  }

  static async getAssets(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await AssetService.getAssets(req.query as any);
      res.status(200).json({ success: true, message: "Assets fetched successfully", data: result });
    } catch (error) {
      next(error);
    }
  }

  static async getRootAssets(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await AssetService.getRootAssets(req.query as any);
      res.status(200).json({ success: true, message: "Root assets fetched successfully", data: result });
    } catch (error) {
      next(error);
    }
  }

  static async getRootFolders(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await AssetService.getRootFolders(req.query as any);
      res.status(200).json({ success: true, message: "Root folders fetched successfully", data: result });
    } catch (error) {
      next(error);
    }
  }

  static async getAssetById(req: Request, res: Response, next: NextFunction) {
    try {
      console.log(req.params.assetId, "req.params.assetId");
      const result = await AssetService.getAssetById(req.params.assetId);
      res.status(200).json({ success: true, message: "Asset fetched successfully", data: result });
    } catch (error) {
      next(error);
    }
  }

  static async updateAsset(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await AssetService.updateAsset({ ...req.body, assetId: req.params.assetId });
      res.status(200).json({ success: true, message: "Asset updated successfully", data: result });
    } catch (error) {
      next(error);
    }
  }

  static async deleteAsset(req: Request, res: Response, next: NextFunction) {
    try {
      console.log(req.params.assetId, "req.params.assetId");
      console.log(req.body.modifiedBy, "req.body.modifiedBy");
      const result = await AssetService.deleteAsset(req.params.assetId, req.body.modifiedBy);
      res.status(200).json({ success: true, message: "Asset deleted successfully", data: result });
    } catch (error) {
      next(error);
    }
  }

  static async getAssetPreview(req: Request, res: Response, next: NextFunction) {
    try {
      const { stream, mimeType } = await AssetService.getAssetPreview(req.params.assetId);
      console.log(stream, "stream check");
      console.log(mimeType, "mimeType check");
      res.setHeader("Content-Type", mimeType);
      res.setHeader("Content-Disposition", "inline");
      stream.pipe(res);
    } catch (error) {
      next(error);
    }
  }

  static async getAssetDownload(req: Request, res: Response, next: NextFunction) {
    try {
      const { stream, mimeType, fileName } = await AssetService.getAssetDownload(req.params.assetId);
      console.log(stream, "stream check");
      console.log(mimeType, "mimeType check");
      console.log(fileName, "fileName check");
      res.setHeader("Content-Type", mimeType);
      res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(fileName)}"`);
      stream.pipe(res);
    } catch (error) {
      next(error);
    }
  }
}
