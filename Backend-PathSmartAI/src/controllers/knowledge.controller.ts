import { randomUUID } from "node:crypto";
import pino from "pino";
import { Request, Response, NextFunction } from "express";
import { KnowledgeService } from "../services/knowledge.service";
import { KnowledgeExportService } from "../services/knowledgeExport.service";
import { MediaService } from "../services/media.service";
import { RESPONSE_MESSAGES } from "../common/responseMessages";
const importLogger = pino();

export class KnowledgeController {
  // --- dynamic article statuses ------------------------------------------

  static async listArticleStatuses(req: Request, res: Response, next: NextFunction) {
    try {
      const includeInactive = String(req.query.includeInactive) === "true";
      const data = await KnowledgeService.listArticleStatuses(
        req.params.workspaceId,
        includeInactive
      );
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  static async createArticleStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await KnowledgeService.createArticleStatus(req.params.workspaceId, req.body);
      res.status(201).json({ success: true, message: "Article status created", data });
    } catch (error) {
      next(error);
    }
  }

  static async updateArticleStatusDefinition(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await KnowledgeService.updateArticleStatusDefinition(
        req.params.workspaceId,
        req.params.statusCode,
        req.body
      );
      res.status(200).json({ success: true, message: "Article status updated", data });
    } catch (error) {
      next(error);
    }
  }

  static async deleteArticleStatusDefinition(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await KnowledgeService.deleteArticleStatusDefinition(
        req.params.workspaceId,
        req.params.statusCode,
        req.body.userId
      );
      res.status(200).json({ success: true, message: "Article status deleted", data });
    } catch (error) {
      next(error);
    }
  }

  // 1. POST /knowledge/categories
  static async createCategory(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await KnowledgeService.createCategory(req.body);
      res.status(201).json({
        success: true,
        message: "Category created successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // 2. PUT /knowledge/categories/:categoryId
  static async updateCategory(req: Request, res: Response, next: NextFunction) {
    try {
      const { categoryId } = req.params;
      const result = await KnowledgeService.updateCategory({ ...req.body, categoryId });
      res.status(200).json({
        success: true,
        message: "Category updated successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // 2b. POST /knowledge/categories/:categoryId/clone
  static async cloneCategory(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await KnowledgeService.cloneCategory(req.params.categoryId, req.body);
      res.status(201).json({
        success: true,
        message: "Category cloned successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // 2c. POST /knowledge/articles/:articleId/clone
  static async cloneArticle(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await KnowledgeService.cloneArticle(req.params.articleId, req.body);
      res.status(201).json({
        success: true,
        message: "Article cloned successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // 3. PUT /knowledge/categories/:categoryId/publish
  static async publishCategory(req: Request, res: Response, next: NextFunction) {
    try {
      const { categoryId } = req.params;
      const { userId } = req.body;
      const result = await KnowledgeService.publishCategory(categoryId, userId);
      res.status(200).json({
        success: true,
        message: "Category published successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // 4. GET /knowledge/categories/:categoryId/versions
  static async getCategoryVersions(req: Request, res: Response, next: NextFunction) {
    try {
      const { categoryId } = req.params;
      const result = await KnowledgeService.getCategoryVersions(categoryId);
      res.status(200).json({
        success: true,
        message: "Versions retrieved successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // 5. POST /knowledge/categories/:categoryId/restore
  static async restoreCategoryVersion(req: Request, res: Response, next: NextFunction) {
    try {
      const { categoryId } = req.params;
      const { versionNumber, userId } = req.body;
      const result = await KnowledgeService.restoreCategoryVersion(categoryId, versionNumber, userId);
      res.status(200).json({
        success: true,
        message: "Category version restored successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // 6. POST /knowledge/articles
  static async createArticle(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await KnowledgeService.createArticle(req.body);
      res.status(201).json({
        success: true,
        message: RESPONSE_MESSAGES.SUCCESS.ARTICLE_CREATED,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // 7. PUT /knowledge/articles/content
  static async updateArticleContent(req: Request, res: Response, next: NextFunction) {
    try {
      const files = req.files as { [fieldname: string]: Express.Multer.File[] } | undefined;
      const file = files?.file?.[0];
      const attachments = files?.attachments || [];

      const result = await KnowledgeService.updateArticleContent({
        ...req.body,
        file,
        attachments
      });

      res.status(200).json({
        success: true,
        message: RESPONSE_MESSAGES.SUCCESS.ARTICLE_UPDATED,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // 8. GET /knowledge/articles/:articleId?status=draft|published
  static async getArticleDetails(req: Request, res: Response, next: NextFunction) {
    try {
      const { articleId } = req.params;
      const status = (req.query.status as "draft" | "published") || "draft";
      const result = await KnowledgeService.getArticleDetails(articleId, status);
      // Reading an article is what feeds the "Recently opened" view. The id is
      // optional so Reader View / exports stay untracked.
      await KnowledgeService.recordArticleOpen(articleId, (req.query.userId as string) || null);
      res.status(200).json({
        success: true,
        message: "Article details retrieved successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  /** GET /knowledge/articles/:articleId/media — attachments and uploads. */
  static async getArticleMedia(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await KnowledgeService.getArticleMedia(req.params.articleId, !req.user);
      res.status(200).json({
        success: true,
        message: "Article media retrieved successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // 9. POST /knowledge/articles/:articleId/restore
  static async restoreArticleVersion(req: Request, res: Response, next: NextFunction) {
    try {
      const { articleId } = req.params;
      const { versionNumber, userId } = req.body;
      const result = await KnowledgeService.restoreArticleVersion(articleId, versionNumber, userId);
      res.status(200).json({
        success: true,
        message: "Article version restored successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // 10. PUT /knowledge/articles/:articleId/publish
  static async publishArticle(req: Request, res: Response, next: NextFunction) {
    try {
      const { articleId } = req.params;
      const { userId } = req.body;
      const result = await KnowledgeService.publishArticle(articleId, userId);
      res.status(200).json({
        success: true,
        message: "Article published successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // 11. GET /knowledge/categories/root/:productId
  static async getRootNodes(req: Request, res: Response, next: NextFunction) {
    try {
      const { productId, workspaceId } = req.params;
      const { status, languageCode } = req.query as { status?: string; languageCode?: string };
      const result = await KnowledgeService.getRootNodes(
        productId,
        workspaceId,
        status as string,
        languageCode
      );
      res.status(200).json({
        success: true,
        message: "Root nodes retrieved successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // 12. GET /knowledge/hierarchy/:productId
  static async getFullHierarchy(req: Request, res: Response, next: NextFunction) {
    try {
      const { productId, workspaceId } = req.params;
      const { status, languageCode } = req.query as { status?: string; languageCode?: string };
      const result = await KnowledgeService.getFullHierarchy(
        productId,
        workspaceId,
        status as string,
        languageCode
      );
      res.status(200).json({
        success: true,
        message: "Hierarchy retrieved successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // 13. PUT /knowledge/reorder
  static async reorderNodes(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await KnowledgeService.reorderNodes(req.body);
      res.status(200).json({
        success: true,
        message: "Nodes reordered successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // 14. PUT /knowledge/move
  static async moveNode(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await KnowledgeService.moveNode(req.body);
      res.status(200).json({
        success: true,
        message: "Node moved successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  static async deleteCategory(req: Request, res: Response, next: NextFunction) {
    try {
      const { categoryId } = req.params;
      const { userId } = req.body;
      const result = await KnowledgeService.deleteCategory(categoryId, userId);
      res.status(200).json({ success: true, message: "Category deleted successfully", data: result });
    } catch (error) { next(error); }
  }

  static async deleteArticle(req: Request, res: Response, next: NextFunction) {
    try {
      const { articleId } = req.params;
      const { userId } = req.body;
      const result = await KnowledgeService.deleteArticle(articleId, userId);
      res.status(200).json({ success: true, message: "Article deleted successfully", data: result });
    } catch (error) { next(error); }
  }

  static async listRecycleBin(req: Request, res: Response, next: NextFunction) {
    try {
      const { productId, workspaceId } = req.params;
      const result = await KnowledgeService.listRecycleBin(productId, workspaceId);
      res.status(200).json({
        success: true,
        message: "Recycle bin retrieved successfully",
        data: result,
      });
    } catch (error) { next(error); }
  }

  static async restoreRecycleItem(req: Request, res: Response, next: NextFunction) {
    try {
      const { recycleId } = req.params;
      const { userId } = req.body;
      const result = await KnowledgeService.restoreRecycleItem(recycleId, userId);
      res.status(200).json({
        success: true,
        message: "Restored from recycle bin",
        data: result,
      });
    } catch (error) { next(error); }
  }

  static async purgeRecycleItem(req: Request, res: Response, next: NextFunction) {
    try {
      const { recycleId } = req.params;
      const { userId } = req.body;
      const result = await KnowledgeService.purgeRecycleItem(recycleId, userId);
      res.status(200).json({
        success: true,
        message: "Deleted permanently",
        data: result,
      });
    } catch (error) { next(error); }
  }

  static async emptyRecycleBin(req: Request, res: Response, next: NextFunction) {
    try {
      const { productId, workspaceId } = req.params;
      const { userId } = req.body;
      const result = await KnowledgeService.emptyRecycleBin(productId, workspaceId, userId);
      res.status(200).json({
        success: true,
        message: "Recycle bin emptied",
        data: result,
      });
    } catch (error) { next(error); }
  }

  static async updateArticleMeta(req: Request, res: Response, next: NextFunction) {
    try {
      const { articleId } = req.params;
      const result = await KnowledgeService.updateArticleMeta(articleId, req.body);
      res.status(200).json({ success: true, message: "Article updated successfully", data: result });
    } catch (error) { next(error); }
  }

  static async setArticleVisibility(req: Request, res: Response, next: NextFunction) {
    try {
      const { articleId } = req.params;
      const { isVisible, userId } = req.body;
      const result = await KnowledgeService.setArticleVisibility(articleId, isVisible, userId);
      res.status(200).json({
        success: true,
        message: isVisible ? "Article is now visible" : "Article hidden",
        data: result,
      });
    } catch (error) { next(error); }
  }

  static async setCategoryVisibility(req: Request, res: Response, next: NextFunction) {
    try {
      const { categoryId } = req.params;
      const { isVisible, userId } = req.body;
      const result = await KnowledgeService.setCategoryVisibility(categoryId, isVisible, userId);
      res.status(200).json({
        success: true,
        message: isVisible ? "Category is now visible" : "Category hidden",
        data: result,
      });
    } catch (error) { next(error); }
  }

  static async setArticleLock(req: Request, res: Response, next: NextFunction) {
    try {
      const { articleId } = req.params;
      const { locked, userId } = req.body;
      const result = await KnowledgeService.setArticleLock(articleId, locked, userId);
      res.status(200).json({
        success: true,
        message: locked ? "Article locked" : "Article unlocked",
        data: result,
      });
    } catch (error) { next(error); }
  }

  static async setArticlePinned(req: Request, res: Response, next: NextFunction) {
    try {
      const { articleId } = req.params;
      const { isPinned, userId } = req.body;
      const result = await KnowledgeService.setArticlePinned(articleId, isPinned, userId);
      res.status(200).json({
        success: true,
        message: isPinned ? "Article added to Featured" : "Article removed from Featured",
        data: result,
      });
    } catch (error) { next(error); }
  }

  static async setCategoryPinned(req: Request, res: Response, next: NextFunction) {
    try {
      const { categoryId } = req.params;
      const { isPinned, userId } = req.body;
      const result = await KnowledgeService.setCategoryPinned(categoryId, isPinned, userId);
      res.status(200).json({
        success: true,
        message: isPinned ? "Category added to Featured" : "Category removed from Featured",
        data: result,
      });
    } catch (error) { next(error); }
  }

  static async getPinned(req: Request, res: Response, next: NextFunction) {
    try {
      const productId = req.query.productId as string | undefined;
      const result = await KnowledgeService.getPinned(productId);
      res.status(200).json({ success: true, message: "Pinned items retrieved", data: result });
    } catch (error) { next(error); }
  }

  // Existing helper
  static async getChildNodes(req: Request, res: Response, next: NextFunction) {
    try {
      const { parentId } = req.params;
      const { productId, workspaceId, status, languageCode } = req.query as {
        productId: string;
        workspaceId: string;
        status: string;
        languageCode?: string;
      };
      const result = await KnowledgeService.getChildNodes(
        parentId,
        productId,
        workspaceId,
        status,
        languageCode
      );
      res.status(200).json({
        success: true,
        message: "Child nodes retrieved successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  static async getWorkspaceView(req: Request, res: Response, next: NextFunction) {
    try {
      const { view, productId, workspaceId } = req.params as {
        view: string;
        productId: string;
        workspaceId: string;
      };
      const { userId, search, limit } = req.query as {
        userId?: string;
        search?: string;
        limit?: string;
      };
      const result = await KnowledgeService.getWorkspaceView({
        view,
        productId,
        workspaceId,
        userId: userId || null,
        search: search || null,
        limit: limit ? Number(limit) : undefined,
      });
      res.status(200).json({
        success: true,
        message: "Workspace view retrieved successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  static async getWorkspaceViewCounts(req: Request, res: Response, next: NextFunction) {
    try {
      const { productId, workspaceId } = req.params as {
        productId: string;
        workspaceId: string;
      };
      const { userId } = req.query as { userId?: string };
      const result = await KnowledgeService.getWorkspaceViewCounts({
        productId,
        workspaceId,
        userId: userId || null,
      });
      res.status(200).json({
        success: true,
        message: "Workspace view counts retrieved successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  static async updateWorkspace(req: Request, res: Response, next: NextFunction) {
    try {
      const { workspaceId } = req.params;
      const { workspaceName, userId } = req.body;
      const result = await KnowledgeService.updateWorkspace(workspaceId, { workspaceName, userId });
      res.status(200).json({
        success: true,
        message: "Workspace updated successfully",
        data: result,
      });
    } catch (error) { next(error); }
  }

  static async deleteWorkspace(req: Request, res: Response, next: NextFunction) {
    try {
      const { workspaceId } = req.params;
      const result = await KnowledgeService.deleteWorkspace(workspaceId);
      res.status(200).json({
        success: true,
        message: "Workspace deleted successfully",
        data: result,
      });
    } catch (error) { next(error); }
  }

  // GET /knowledge/workspaces/:productId/:workspaceId/export/:format
  static async exportWorkspace(req: Request, res: Response, next: NextFunction) {
    try {
      const { productId, workspaceId, format } = req.params as {
        productId: string;
        workspaceId: string;
        format: "pdf" | "docx";
      };
      const rawStatus = req.query.status as string | undefined;
      const status = rawStatus === "published" || rawStatus === "draft" ? rawStatus : "all";
      const file = await KnowledgeExportService.exportWorkspace(
        productId,
        workspaceId,
        status,
        format
      );
      KnowledgeController.sendFile(res, file);
    } catch (error) {
      next(error);
    }
  }

  static async uploadMedia(req: Request, res: Response, next: NextFunction) {
    try {
      const { fileData, productId, userId, fileName } = req.body;
      const fileUrl = await MediaService.uploadMedia(
        fileData,
        productId,
        userId,
        fileName
      );

      res.status(200).json({
        success: true,
        message: "Media uploaded successfully",
        data: { fileUrl },
      });
    } catch (error) {
      next(error);
    }
  }

  static async uploadMediaDirect(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: "No file uploaded",
          error: "Please upload an image or video file"
        });
      }

      const { productId, userId } = req.body;

      const fileUrl = await MediaService.uploadMedia(
        req.file.buffer,
        productId,
        userId,
        req.file.originalname
      );

      res.status(200).json({
        success: true,
        message: "Media uploaded successfully",
        data: { fileUrl },
      });
    } catch (error) {
      next(error);
    }
  }

  // 15. GET /knowledge/articles/:articleId/versions
  static async getArticleVersions(req: Request, res: Response, next: NextFunction) {
    try {
      const { articleId } = req.params;
      const { status } = req.query;
      const result = await KnowledgeService.getArticleVersions(articleId, status as string);
      res.status(200).json({
        success: true,
        message: "Article versions retrieved successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // 16. GET /knowledge/articles/:articleId/version/:versionId
  static async getArticleVersionContent(req: Request, res: Response, next: NextFunction) {
    try {
      const { articleId, versionId } = req.params;
      const { status } = req.query;
      const result = await KnowledgeService.getArticleVersionContent(articleId, versionId, status as string);
      res.status(200).json({
        success: true,
        message: "Article version content retrieved successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // 17. POST /knowledge/articles/:articleId/restore/:versionId
  static async restoreArticleVersionById(req: Request, res: Response, next: NextFunction) {
    try {
      const { articleId, versionId } = req.params;
      const result = await KnowledgeService.restoreArticleVersionById(articleId, versionId, req.body);
      res.status(200).json({
        success: true,
        message: "Article version restored successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // 18. POST /knowledge/articles/import-preview
  static async importPreview(req: Request, res: Response, next: NextFunction) {
    const started = Date.now();
    const importId = randomUUID();
    const log = importLogger.child({ importId });
    res.setHeader("X-Import-Id", importId);
    res.once("finish", () => log.info({ elapsedMs: Date.now() - started, status: res.statusCode }, "Import response finished"));
    res.once("close", () => {
      if (!res.writableFinished) log.warn({ elapsedMs: Date.now() - started }, "Import connection closed before response finished");
    });
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: "No file uploaded",
          error: "Please upload a PDF or DOCX file"
        });
      }

      const result = await KnowledgeService.importPreview({
        file: req.file,
        userId: req.body.userId,
        productId: req.body.productId,
        articleId: req.body.articleId,
      }, log);

      res.status(200).json({
        success: true,
        message: "Content extracted successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // 19. GET /knowledge/articles/:articleId/export/:format
  static async exportArticle(req: Request, res: Response, next: NextFunction) {
    try {
      const { articleId, format } = req.params as { articleId: string; format: "pdf" | "docx" };
      const status = req.query.status === "published" ? "published" : "draft";
      const file = await KnowledgeExportService.exportArticle(articleId, status, format);
      KnowledgeController.sendFile(res, file);
    } catch (error) {
      next(error);
    }
  }

  // 20. GET /knowledge/categories/:categoryId/export/:format
  static async exportCategory(req: Request, res: Response, next: NextFunction) {
    try {
      const { categoryId, format } = req.params as { categoryId: string; format: "pdf" | "docx" };
      const rawStatus = req.query.status as string | undefined;
      const status = rawStatus === "published" || rawStatus === "draft" ? rawStatus : "all";
      const file = await KnowledgeExportService.exportCategory(categoryId, status, format);
      KnowledgeController.sendFile(res, file);
    } catch (error) {
      next(error);
    }
  }

  // 21. GET /knowledge/audit
  static async getAuditLog(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await KnowledgeService.getAuditLog(req.query as any);
      res.status(200).json({
        success: true,
        message: "Activity retrieved successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // 22. GET /knowledge/articles/:articleId/health
  static async getArticleHealth(req: Request, res: Response, next: NextFunction) {
    try {
      const { articleId } = req.params;
      const result = await KnowledgeService.getArticleHealth(articleId);
      res.status(200).json({
        success: true,
        message: "Article health retrieved successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // 23. GET /knowledge/articles/:articleId/metadata
  static async getArticleMetadata(req: Request, res: Response, next: NextFunction) {
    try {
      const { articleId } = req.params;
      const { productId, workspaceId } = req.query as { productId?: string; workspaceId?: string };
      const result = await KnowledgeService.getArticleMetadata(articleId, { productId, workspaceId });
      res.status(200).json({
        success: true,
        message: "Article metadata retrieved successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // 24. PUT /knowledge/articles/:articleId/metadata
  static async updateArticleMetadata(req: Request, res: Response, next: NextFunction) {
    try {
      const { articleId } = req.params;
      const result = await KnowledgeService.updateArticleMetadata(articleId, req.body);
      res.status(200).json({
        success: true,
        message: "Article metadata updated successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // 25. GET /knowledge/metadata/facets
  static async getMetadataFacets(req: Request, res: Response, next: NextFunction) {
    try {
      const { productId, workspaceId } = req.query as { productId: string; workspaceId: string };
      const result = await KnowledgeService.getMetadataFacets(productId, workspaceId);
      res.status(200).json({
        success: true,
        message: "Metadata facets retrieved successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // 26. GET /knowledge/relations/:type/:id
  static async getNodeRelations(req: Request, res: Response, next: NextFunction) {
    try {
      const { type, id } = req.params as { type: "article" | "category"; id: string };
      const result = await KnowledgeService.getNodeRelations(type, id);
      res.status(200).json({
        success: true,
        message: "Related content retrieved successfully",
        data: { sourceId: id, sourceType: type, related: result },
      });
    } catch (error) {
      next(error);
    }
  }

  // 27. PUT /knowledge/relations/:type/:id
  static async setNodeRelations(req: Request, res: Response, next: NextFunction) {
    try {
      const { type, id } = req.params as { type: "article" | "category"; id: string };
      const result = await KnowledgeService.setNodeRelations(type, id, req.body);
      res.status(200).json({
        success: true,
        message: "Related content updated successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // 28. GET /knowledge/articles/:articleId/engagement
  static async getArticleEngagement(req: Request, res: Response, next: NextFunction) {
    try {
      const { articleId } = req.params;
      const { userId } = req.query as { userId?: string };
      const result = await KnowledgeService.getArticleEngagement(articleId, userId);
      res.status(200).json({
        success: true,
        message: "Engagement retrieved successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // 29. PUT /knowledge/articles/:articleId/engagement
  static async updateArticleEngagement(req: Request, res: Response, next: NextFunction) {
    try {
      const { articleId } = req.params;
      const result = await KnowledgeService.updateArticleEngagement(articleId, req.body);
      res.status(200).json({
        success: true,
        message: "Engagement updated successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // 30. POST /knowledge/articles/:articleId/feedback
  static async addArticleFeedback(req: Request, res: Response, next: NextFunction) {
    try {
      const { articleId } = req.params;
      const result = await KnowledgeService.addArticleFeedback(articleId, req.body);
      res.status(201).json({
        success: true,
        message: "Feedback saved successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // 31. PUT /knowledge/articles/:articleId/schedule
  static async setArticleSchedule(req: Request, res: Response, next: NextFunction) {
    try {
      const { articleId } = req.params;
      const result = await KnowledgeService.setArticleSchedule(articleId, req.body);
      res.status(200).json({
        success: true,
        message: result.scheduledAt ? "Publication scheduled" : "Schedule cancelled",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  private static sendFile(
    res: Response,
    file: { buffer: Buffer; filename: string; contentType: string }
  ) {
    res.setHeader("Content-Type", file.contentType);
    res.setHeader("Content-Disposition", `attachment; filename="${file.filename}"`);
    // The SPA reads the name from Content-Disposition; without this header the
    // browser hides it from cross-origin JavaScript.
    res.setHeader("Access-Control-Expose-Headers", "Content-Disposition");
    res.setHeader("Cache-Control", "no-store");
    res.status(200).send(file.buffer);
  }
}
