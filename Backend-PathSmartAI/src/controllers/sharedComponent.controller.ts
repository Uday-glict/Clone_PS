import { Request, Response, NextFunction } from "express";
import { SharedComponentService } from "../services/sharedComponent.service";
import { SharedComponentRepository } from "../repositories/sharedComponent.repository";

const service = new SharedComponentService();
const repository = new SharedComponentRepository();

// Placeholder aliases accepted by GET /by-slug/:type/:slug, mapped to DB types.
const BY_SLUG_TYPE_ALIASES: Record<string, string> = {
  component: "custom-component",
  page: "custom-page",
};

export class SharedComponentController {
  // POST /shared-components
  static async create(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await service.create(req.body);
      res.status(201).json({
        success: true,
        message: "Shared component created successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // POST /shared-components/import-preview
  // Same document pipeline used by Knowledge Hub articles: the PDF is stored so
  // the template can be previewed pixel-exactly, and its text/headings/images
  // are extracted into the editable content.
  static async importPreview(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: "No file uploaded",
          error: "Please upload a PDF or DOCX file",
        });
      }
      const result = await service.importDocumentPreview({
        file: req.file,
        productId: req.body?.productId,
        userId: req.body?.userId,
      });
      res.status(200).json({
        success: true,
        message: "Content extracted successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // GET /shared-components
  static async list(req: Request, res: Response, next: NextFunction) {
    try {
      const { productId, type, status, search, page, limit } = req.query as unknown as {
        productId: string;
        type?: string;
        status: string;
        search?: string;
        page: number;
        limit: number;
      };
      const result = await service.list({ productId, type, status, search, page, limit });
      res.status(200).json({
        success: true,
        message: "Shared components retrieved successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // GET /shared-components/:componentId
  static async get(req: Request, res: Response, next: NextFunction) {
    try {
      const { componentId } = req.params;
      const result = await service.get(componentId);
      res.status(200).json({
        success: true,
        message: "Shared component retrieved successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // GET /shared-components/by-slug/:type/:slug?productId=&status=
  static async getBySlug(req: Request, res: Response, next: NextFunction) {
    try {
      const { type, slug } = req.params;
      const { productId, status } = req.query as unknown as {
        productId: string;
        status: string;
      };
      const dbType = BY_SLUG_TYPE_ALIASES[type] ?? type;
      const result = await repository.getBySlug(productId, dbType, slug, status ?? "published");
      res.status(200).json({
        success: true,
        message: "Shared component retrieved successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // PUT /shared-components/:componentId
  static async update(req: Request, res: Response, next: NextFunction) {
    try {
      const { componentId } = req.params;
      const result = await service.update(componentId, req.body);
      res.status(200).json({
        success: true,
        message: "Shared component updated successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // POST /shared-components/:componentId/publish
  static async publish(req: Request, res: Response, next: NextFunction) {
    try {
      const { componentId } = req.params;
      const { userId } = req.body;
      const result = await service.publish(componentId, userId);
      res.status(200).json({
        success: true,
        message: "Shared component published successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // POST /shared-components/:componentId/unpublish
  static async unpublish(req: Request, res: Response, next: NextFunction) {
    try {
      const { componentId } = req.params;
      const { userId } = req.body;
      const result = await service.unpublish(componentId, userId);
      res.status(200).json({
        success: true,
        message: "Shared component unpublished successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // POST /shared-components/:componentId/archive
  static async archive(req: Request, res: Response, next: NextFunction) {
    try {
      const { componentId } = req.params;
      const { userId } = req.body;
      const result = await service.archive(componentId, userId);
      res.status(200).json({
        success: true,
        message: "Shared component archived successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // DELETE /shared-components/:componentId
  static async remove(req: Request, res: Response, next: NextFunction) {
    try {
      const { componentId } = req.params;
      const { userId } = (req.body ?? {}) as { userId: string };
      const result = await service.remove(componentId, userId);
      res.status(200).json({
        success: true,
        message: "Component deleted",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // GET /shared-components/:componentId/versions
  static async versions(req: Request, res: Response, next: NextFunction) {
    try {
      const { componentId } = req.params;
      const result = await service.versions(componentId);
      res.status(200).json({
        success: true,
        message: "Shared component versions retrieved successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // POST /shared-components/:componentId/restore
  static async restore(req: Request, res: Response, next: NextFunction) {
    try {
      const { componentId } = req.params;
      const { versionNumber, userId } = req.body;
      const result = await service.restore(componentId, versionNumber, userId);
      res.status(200).json({
        success: true,
        message: "Shared component version restored successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // POST /shared-components/upload
  static async upload(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: "No file uploaded",
          error: "Please upload an HTML, MD, TXT, PNG, JPG, WEBP or GIF file",
        });
      }
      const { productId } = req.body;
      if (!productId) {
        return res.status(400).json({
          success: false,
          message: "productId is required",
          error: "Please provide a productId",
        });
      }
      const result = await service.upload(productId, req.file);
      res.status(200).json({
        success: true,
        message: "File uploaded successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // POST /shared-components/resolve
  static async resolve(req: Request, res: Response, next: NextFunction) {
    try {
      const { content, productId } = req.body;
      const html = await service.resolveContent(content, productId);
      res.status(200).json({
        success: true,
        message: "Content resolved successfully",
        data: { html },
      });
    } catch (error) {
      next(error);
    }
  }

  // GET /shared-components/:componentId/usage
  static async getUsage(req: Request, res: Response, next: NextFunction) {
    try {
      const { componentId } = req.params;
      const result = await service.usage(componentId);
      res.status(200).json({
        success: true,
        message: "Shared component usage retrieved successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // POST /shared-components/:componentId/usage
  static async recordUsage(req: Request, res: Response, next: NextFunction) {
    try {
      const { componentId } = req.params;
      const { articleId, userId } = req.body;
      const result = await service.recordUsage(componentId, articleId, userId);
      res.status(200).json({
        success: true,
        message: "Shared component usage recorded successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
}
