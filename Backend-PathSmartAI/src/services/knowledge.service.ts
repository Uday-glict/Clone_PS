import { KnowledgeRepository } from "../repositories/knowledge.repository";
import { ProjectRepository } from "../repositories/project.repository";
import { MediaExtractorUtil } from "../utils/mediaExtractor.util";
import { FileExtractorUtil, ExtractedDocument } from "../utils/fileExtractor.util";
import {
  extractPdfStructure,
  ExtractedStructure,
} from "../utils/pdfStructureExtractor.util";
import { HtmlFormatterUtil } from "../utils/htmlFormatter.util";
import { ContentBlocksUtil } from "../utils/contentBlocks.util";
import { CleanupUtil } from "../utils/cleanup.util";
import { analyzeArticleContent } from "../utils/contentHealth.util";
import { sanitizeArticleHtml } from "../utils/contentSanitizer.util";
import { MediaService } from "./media.service";
import { AppError } from "../errors/AppError";
import { AppError as HttpAppError } from "../common/errorHandler";
import { 
  CreateCategoryDTO, 
  UpdateCategoryDTO, 
  CreateArticleDTO, 
  UpdateArticleContentDTO,
  ReorderNodesDTO,
  MoveNodeDTO,
  CloneNodeDTO,
  RestoreArticleVersionDTO,
  ImportPreviewDTO
} from "../dto/knowledge.dto";
import { v4 as uuidv4 } from "uuid";
import path from "path";
import fs from "fs";
import pino from "pino";

const logger = pino();

export class KnowledgeService {
  private static async requireWorkspaceRole(userId: string, workspaceId: string, allowed: string[]) {
    const access = await ProjectRepository.getProjectRoleForWorkspace(userId, workspaceId);
    if (!access) throw new AppError("You do not have access to this workspace", 403, "WORKSPACE_FORBIDDEN");
    if (!allowed.includes(access.role)) throw new AppError("Insufficient workspace permission", 403, "WORKSPACE_ROLE_FORBIDDEN");
    return access;
  }

  private static async requireNodeRole(userId: string, nodeType: "category" | "article", nodeId: string, allowed: string[]) {
    const node = await ProjectRepository.getNodeProjectId(nodeType, nodeId);
    if (!node) throw new AppError(`${nodeType} not found`, 404);
    return this.requireWorkspaceRole(userId, node.workspaceId, allowed);
  }

  // --- dynamic article statuses ------------------------------------------

  static async listArticleStatuses(workspaceId: string, includeInactive = false) {
    return await KnowledgeRepository.listArticleStatuses(workspaceId, includeInactive);
  }

  static async createArticleStatus(
    workspaceId: string,
    data: Parameters<typeof KnowledgeRepository.createArticleStatus>[1]
  ) {
    await this.requireWorkspaceRole(data.userId, workspaceId, ["owner", "admin", "editor"]);
    return await KnowledgeRepository.createArticleStatus(workspaceId, data);
  }

  static async updateArticleStatusDefinition(
    workspaceId: string,
    statusCode: string,
    data: Parameters<typeof KnowledgeRepository.updateArticleStatusDefinition>[2]
  ) {
    await this.requireWorkspaceRole(data.userId, workspaceId, ["owner", "admin", "editor"]);
    return await KnowledgeRepository.updateArticleStatusDefinition(workspaceId, statusCode, data);
  }

  static async deleteArticleStatusDefinition(
    workspaceId: string,
    statusCode: string,
    userId: string
  ) {
    await this.requireWorkspaceRole(userId, workspaceId, ["owner", "admin"]);
    return await KnowledgeRepository.deleteArticleStatusDefinition(workspaceId, statusCode, userId);
  }

  // 1. POST /knowledge/categories
  static async createCategory(data: CreateCategoryDTO) {
    await this.requireWorkspaceRole(data.userId, data.workspaceId, ["owner", "admin", "editor"]);
    return await KnowledgeRepository.createCategory(data);
  }

  // 2. PUT /knowledge/categories/:categoryId
  static async updateCategory(data: UpdateCategoryDTO) {
    await this.requireNodeRole(data.userId, "category", data.categoryId, ["owner", "admin", "editor"]);
    return await KnowledgeRepository.updateCategory(data);
  }

  // 2b. POST /knowledge/categories/:categoryId/clone
  static async cloneCategory(categoryId: string, data: CloneNodeDTO) {
    await this.requireWorkspaceRole(data.userId, data.workspaceId, ["owner", "admin", "editor"]);
    return await KnowledgeRepository.cloneCategoryTree(categoryId, data);
  }

  // 2c. POST /knowledge/articles/:articleId/clone
  static async cloneArticle(articleId: string, data: CloneNodeDTO) {
    await this.requireWorkspaceRole(data.userId, data.workspaceId, ["owner", "admin", "editor"]);
    return await KnowledgeRepository.cloneArticleSubtree(articleId, data);
  }

  // 3. PUT /knowledge/categories/:categoryId/publish
  static async publishCategory(categoryId: string, userId: string) {
    await this.requireNodeRole(userId, "category", categoryId, ["owner", "admin", "editor", "reviewer"]);
    return await KnowledgeRepository.publishCategory(categoryId, userId);
  }

  // 4. GET /knowledge/categories/:categoryId/versions
  static async getCategoryVersions(categoryId: string) {
    const rows = await KnowledgeRepository.getCategoryVersions(categoryId);
    return (Array.isArray(rows) ? rows : []).map((r: any) => this.mapCategoryVersionRow(r));
  }

  // snake_case tbl_category_versions row -> camelCase contract for the FE modal
  private static mapCategoryVersionRow(row: any) {
    return {
      versionId: row.category_version_id,
      versionNumber: row.version_number,
      versionStatus: row.version_status ?? "draft",
      categoryId: row.category_id,
      categoryName: row.category_name,
      categoryLevel: row.category_level,
      categoryLevelId: row.category_level_id,
      categoryType: row.category_type,
      isVisible: row.category_hide_show,
      createdBy: row.created_by,
      createdDate: row.created_date,
    };
  }

  // 5. POST /knowledge/categories/:categoryId/restore
  static async restoreCategoryVersion(categoryId: string, versionNumber: number, userId: string) {
    await this.requireNodeRole(userId, "category", categoryId, ["owner", "admin", "editor"]);
    return await KnowledgeRepository.restoreCategoryVersion(categoryId, versionNumber, userId);
  }

  // --- Visibility / Lock / Pin ------------------------------------------------

  static async setArticleVisibility(articleId: string, isVisible: boolean, userId: string) {
    await this.requireNodeRole(userId, "article", articleId, ["owner", "admin", "editor"]);
    const result = await KnowledgeRepository.setArticleVisibility(articleId, isVisible, userId);
    if (!result.found) throw new HttpAppError("Article not found", 404);
    return { articleId, isVisible };
  }

  static async setCategoryVisibility(categoryId: string, isVisible: boolean, userId: string) {
    await this.requireNodeRole(userId, "category", categoryId, ["owner", "admin", "editor"]);
    const result = await KnowledgeRepository.setCategoryVisibility(categoryId, isVisible, userId);
    if (!result.found) throw new HttpAppError("Category not found", 404);
    return { categoryId, isVisible };
  }

  static async setArticleLock(articleId: string, locked: boolean, userId: string) {
    await this.requireNodeRole(userId, "article", articleId, ["owner", "admin", "editor"]);
    const state = await KnowledgeRepository.getArticleLockState(articleId);
    if (!state) throw new HttpAppError("Article not found", 404);

    if (locked) {
      if (state.is_locked && state.locked_by && state.locked_by !== userId) {
        throw new HttpAppError("This article is already locked by another user.", 403);
      }
    } else {
      if (state.is_locked && state.locked_by && state.locked_by !== userId) {
        throw new HttpAppError("Only the user who locked this article can unlock it.", 403);
      }
      if (!state.is_locked) {
        // Idempotent unlock
        return { articleId, isLocked: false };
      }
    }

    await KnowledgeRepository.setArticleLockState(articleId, locked, userId);
    return { articleId, isLocked: locked, lockedBy: locked ? userId : null };
  }

  static async setArticlePinned(articleId: string, isPinned: boolean, userId: string) {
    await this.requireNodeRole(userId, "article", articleId, ["owner", "admin", "editor"]);
    const result = await KnowledgeRepository.setArticlePinned(articleId, isPinned, userId);
    if (!result.found) throw new HttpAppError("Article not found", 404);
    return { articleId, isPinned };
  }

  static async setCategoryPinned(categoryId: string, isPinned: boolean, userId: string) {
    await this.requireNodeRole(userId, "category", categoryId, ["owner", "admin", "editor"]);
    const result = await KnowledgeRepository.setCategoryPinned(categoryId, isPinned, userId);
    if (!result.found) throw new HttpAppError("Category not found", 404);
    return { categoryId, isPinned };
  }

  static async getPinned(productId?: string) {
    return await KnowledgeRepository.getPinned(productId);
  }

  static async getWorkspaceView(params: {
    view: string;
    productId: string;
    workspaceId: string;
    userId?: string | null;
    search?: string | null;
    limit?: number;
  }) {
    return await KnowledgeRepository.getWorkspaceView(params);
  }

  static async getWorkspaceViewCounts(params: {
    productId: string;
    workspaceId: string;
    userId?: string | null;
  }) {
    return await KnowledgeRepository.getWorkspaceViewCounts(params);
  }

  // Read tracking is best-effort: opening an article must never fail because
  // the timestamp could not be written.
  static async recordArticleOpen(articleId: string, userId?: string | null) {
    if (!userId) return { success: false };
    try {
      return await KnowledgeRepository.recordArticleOpen(articleId, userId);
    } catch {
      return { success: false };
    }
  }

  // 6. POST /knowledge/articles
  static async createArticle(data: CreateArticleDTO) {
    await this.requireWorkspaceRole(data.userId, data.workspaceId, ["owner", "admin", "editor"]);
    return await KnowledgeRepository.createArticle(data);
  }

  // 7. PUT /knowledge/articles/content
  static async updateArticleContent(data: UpdateArticleContentDTO) {
    await this.requireNodeRole(data.userId, "article", data.articleId, ["owner", "admin", "editor"]);
    // 0. Per-user lock enforcement: a locked article can only be saved by its locker
    const lockState = await KnowledgeRepository.getArticleLockState(data.articleId);
    if (lockState?.is_locked && lockState.locked_by && lockState.locked_by !== data.userId) {
      throw new HttpAppError("This article is locked by another user. Ask them to unlock it.", 403);
    }

    // 0b. Optimistic concurrency. `sp_update_article_content` appends a new
    // version unconditionally, so without a compare-and-set a stale tab (or an
    // autosave fired after someone else published) silently replaces newer
    // work. The client sends the draft version it loaded; if the server's draft
    // has moved on, the save is refused instead of clobbering it.
    if (data.baseVersionId !== undefined) {
      const state = await KnowledgeRepository.getArticleContentState(data.articleId);
      if (!state) {
        throw new AppError("Article not found", 404);
      }
      const currentDraft = state.draftVersionId ?? null;
      const base = data.baseVersionId || null;
      if (currentDraft !== base) {
        throw new AppError(
          "This article was saved in another session. Reload it before saving again — your current changes are still in this tab.",
          409
        );
      }
    }

    let finalContent = data.content || "";
    let extractedMedia: any[] = [];

    // 1. Extract content if file is provided (Import Mode)
    if (data.file) {
      try {
        const extracted = await FileExtractorUtil.extractFileContent(data.file, {
          userId: data.userId,
          productId: data.productId,
          articleId: data.articleId
        });
        finalContent = extracted.html;
        extractedMedia = extracted.media;
      } catch (err) {
        console.error("Content processing error:", err);
        throw new AppError("CONTENT_PROCESS_FAILED", 400);
      }
    }

    if (!finalContent && !data.file) {
      throw new AppError("EMPTY_CONTENT", 400);
    }

    // 2. Extract and process inline media
    let processedContent = finalContent;
    try {
      processedContent = await MediaExtractorUtil.processContentMedia(
        finalContent,
        data.productId,
        data.userId,
        data.articleId
      );
    } catch (err) {
      console.error("Media processing failed", err);
    }

    // 2b. Server-side sanitization. The editor sanitizes too, but the API is
    // reachable by any client, so storage must not depend on that. Anything
    // removed is reported so the author is never silently losing content.
    const sanitized = sanitizeArticleHtml(processedContent);
    processedContent = sanitized.html;
    const warnings = sanitized.warnings;
    if (warnings.length > 0) {
      logger.warn(
        { articleId: data.articleId, warnings },
        "Article content was sanitized before saving"
      );
    }

    const updateData = {
      articleId: data.articleId,
      articleName: data.articleName,
      content: processedContent,
      contentType: data.contentType,
      userId: data.userId,
      // Persisted with COALESCE semantics: omitting them keeps whatever the
      // import stored, so ordinary content edits never wipe the source PDF.
      sourcePdfUrl: data.sourcePdfUrl ?? null,
      sourcePdfName: data.sourcePdfName ?? null,
      pageCount: data.pageCount ?? null,
      pdfHeadings: data.pdfHeadings ?? null,
    };

    // 3. Call repository for versioned update
    await KnowledgeRepository.updateArticleContent(updateData);

    // 3b. Phase 7A: derive the canonical block document from the HTML that was
    // just saved, so the editor, the preview and the reader share one shape.
    // Derivation is an enhancement: a failure must never break a save.
    try {
      const derived = ContentBlocksUtil.fromHtml(processedContent, {
        source: data.contentType === "pdf" ? "pdf" : data.contentType === "docx" ? "docx" : "html",
      });
      await KnowledgeRepository.setArticleContentBlocks(data.articleId, {
        blocks: derived.blocks,
        report: derived.report,
        wordCount: derived.report.wordCount,
      });
    } catch (err) {
      logger.warn({ err, articleId: data.articleId }, "Content block derivation failed");
    }

    // 4. Save source file if provided (Import Mode). The PDF is normally
    // stored once at import time; this only runs for legacy clients that
    // still push the file on every save.
    if (data.file && !data.sourcePdfUrl) {
      try {
        await MediaService.uploadMedia(
          data.file.buffer,
          data.productId,
          data.userId,
          data.file.originalname,
          "source",
          data.articleId
        );
      } catch (err) {
        console.error("Failed to upload source file", err);
      }
    }

    // 5. Save attachments if any
    if (data.attachments && data.attachments.length > 0) {
      for (const attachment of data.attachments) {
        try {
          await MediaService.uploadMedia(
            attachment.buffer,
            data.productId,
            data.userId,
            attachment.originalname,
            "attachment",
            data.articleId
          );
        } catch (err) {
          console.error("Failed to upload attachment", err);
        }
      }
    }

    // 6. Summary is a metadata field, not article content: persist it through
    // the metadata patch so it survives saves and is returned by the reader.
    if (typeof data.summary === "string") {
      try {
        await KnowledgeRepository.updateArticleMetadata(
          data.articleId,
          { summary: data.summary },
          data.userId
        );
      } catch (err) {
        logger.warn({ err, articleId: data.articleId }, "Summary persistence failed");
      }
    }

    // The save just created a new draft version. Hand it back so the editor can
    // use it as the base for its next save (autosave/CAS) without a refetch.
    const savedState = await KnowledgeRepository.getArticleContentState(data.articleId).catch(
      () => null
    );

    return { success: true, warnings, draftVersionId: savedState?.draftVersionId ?? null };
  }

  // 8. GET /knowledge/articles/:articleId
  // ---------------------------------------------------------------------------
  // Response shaping: snake_case rows from the SPs -> the camelCase contract
  // the frontend (DocArticle / DocVersion) is written against. Without this,
  // article title/content/status and the versions UI read undefined fields.
  // ---------------------------------------------------------------------------
  private static mapArticleRow(row: any) {
    return {
      articleId: row.article_id,
      articleName: row.articles_name,
      slug: row.slug,
      productId: row.product_id,
      workspaceId: row.workspace_id ?? null,
      userId: row.user_id,
      categoryId: row.category_id,
      articleLevel: row.category_article_level ?? null,
      articleStatus: row.article_status,
      isActive: row.is_active,
      isLocked: row.is_locked,
      lockedBy: row.locked_by ?? null,
      lockedAt: row.locked_at ?? null,
      // article_hide_show is TRUE when the article is visible (tree exposes it
      // as NOT article_hide_show)
      articleHideShow: row.article_hide_show,
      currentVersionId: row.current_version_id,
      draftVersionId: row.draft_version_id,
      publishedVersionId: row.published_version_id ?? null,
      versionId: row.draft_version_id ?? null,
      content: row.content ?? null,
      contentType: row.content_type ?? row.article_content_type ?? null,
    // Source PDF (exact-fidelity view). NULL for non-PDF articles.
    sourcePdfUrl: row.source_pdf_url ?? null,
    sourcePdfName: row.source_pdf_name ?? null,
    pageCount: row.page_count ?? null,
    headings: (() => {
      if (!row.pdf_headings) return [];
      try {
        const parsed = JSON.parse(row.pdf_headings);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    })(),
      createdDate: row.created_date,
      lastSavedAt: row.last_saved_at ?? null,
      publishedDate: row.published_date ?? null,
      category: {
        categoryId: row.category_id,
        categoryName: "",
        categoryType: "",
        categoryLevel: row.category_article_level ?? "",
      },
      ordering: {
        parentId: row.parent_article_id ?? null,
        orderNumber: 0,
        nodeType: "article",
      },
      media: [],
      lockDetails: {
        lockStatus: !!row.is_locked,
        lockBy: row.locked_by ?? null,
        unlockBy: "",
      },
      visibilityDetails: {
        visibilityStatus: !!row.article_hide_show,
        hideBy: "",
        showBy: "",
      },
      versionHistory: [],
    };
  }

  private static mapVersionRow(
    row: any,
    meta: { articleName: string; draftVersionId: string; publishedVersionId: string | null } | null
  ) {
    const versionId = row.version_id;
    // Only 'draft' | 'published' are accepted by the restore endpoint's
    // validation schema; superseded history versions restore into the draft slot
    const versionStatus =
      meta && versionId === meta.publishedVersionId
        ? "published"
        : "draft";
    return {
      versionId,
      articleId: row.article_id,
      versionNumber: row.version_number,
      contentType: row.content_type ?? null,
      createdBy: row.created_by,
      createdDate: row.created_at,
      versionStatus,
      articleName: meta?.articleName ?? "",
      content: row.content ?? row.article_content ?? null,
    };
  }

  static async getArticleDetails(articleId: string, status: "draft" | "published" = "draft") {
    const meta = await KnowledgeRepository.getArticleMeta(articleId);
    if (!meta) {
      throw new AppError("Article not found", 404);
    }
    // sp_get_article_details historically fell back to the draft version when
    // published_version_id was NULL, so ?status=published could return draft
    // content the reader must never see. A never-published article is simply
    // not published: 404, no body.
    if (status === "published" && !meta.publishedVersionId) {
      throw new AppError("Article not found", 404);
    }
    // A published article whose parent category/article was unpublished (or
    // hidden) must not be reachable by direct link either. The Reader tree
    // already hides it; this closes the URL path.
    if (status === "published") {
      const visible = await KnowledgeRepository.isPublishedPathVisible(articleId);
      if (!visible) {
        throw new AppError("Article not found", 404);
      }
    }
    const article = await KnowledgeRepository.getArticleDetails(articleId, status);
    if (!article) {
      throw new AppError("Article not found", 404);
    }
    const mapped = KnowledgeService.mapArticleRow(article);
    // Reader View byline. The owner column (`user_id`) is unset on legacy
    // imports, so fall back to who published, then who created the article.
    // A lookup failure must never block the article itself.
    const authorId = article.user_id ?? article.published_by ?? article.created_by ?? null;
    const authorName = authorId
      ? await KnowledgeRepository.getUserDisplayName(authorId).catch(() => null)
      : null;
    // Phase 7A: the structured projection of the article, consumed by the
    // editor preview and the reader. A lookup failure must never block the
    // article itself, and legacy rows simply have null blocks.
    const contentMeta = await KnowledgeRepository.getArticleContentBlocks(articleId).catch(() => null);
    // Media is the article's asset list (attachments, source PDF, inline
    // uploads). A failure must not block reading the article.
    const media = await KnowledgeRepository.getArticleMedia(articleId).catch(() => []);
    // content_blocks is stored on the article row, not on the version row. When
    // the draft has moved past the published anchor, those blocks describe
    // unpublished edits; do not return them from the published endpoint.
    const blocksMatchPublished =
      !!contentMeta &&
      !!article.draft_version_id &&
      !!article.published_version_id &&
      String(article.draft_version_id) === String(article.published_version_id);
    const publishedProjection =
      status === "published" && contentMeta && !blocksMatchPublished
        ? { contentBlocks: null, wordCount: null }
        : {};
    return { ...mapped, authorName, media, ...(contentMeta ?? {}), ...publishedProjection };
  }

  // 9. POST /knowledge/articles/:articleId/restore
  static async restoreArticleVersion(articleId: string, versionNumber: number, userId: string) {
    await this.requireNodeRole(userId, "article", articleId, ["owner", "admin", "editor"]);
    return await KnowledgeRepository.restoreArticleVersion(articleId, versionNumber, userId);
  }

  /** Assets (attachments, source files, inline uploads) for one article. */
  static async getArticleMedia(articleId: string, publicRead = false) {
    if (publicRead && !(await KnowledgeRepository.isPublishedPathVisible(articleId))) {
      throw new AppError("Article not found", 404);
    }
    return await KnowledgeRepository.getArticleMedia(articleId);
  }

  // 10. PUT /knowledge/articles/:articleId/publish
  static async publishArticle(articleId: string, userId: string) {
    await this.requireNodeRole(userId, "article", articleId, ["owner", "admin", "editor", "reviewer"]);
    // sp_publish_article copies draft_version_id into published_version_id
    // unconditionally. With a NULL draft that published an article pointing at
    // no version, so the reader 404'd. Refuse instead of producing that state.
    const state = await KnowledgeRepository.getArticlePublishState(articleId);
    if (!state) {
      throw new AppError("Article not found", 404);
    }
    if (!state.draftVersionId) {
      throw new AppError(
        "This article has no saved draft to publish. Save the article first, then publish.",
        409
      );
    }
    return await KnowledgeRepository.publishArticle(articleId, userId);
  }

  // 11. GET /knowledge/categories/root/:productId
  static async getRootNodes(
    productId: string,
    workspaceId: string,
    status?: string,
    languageCode?: string
  ) {
    return await KnowledgeRepository.getRootNodes(productId, workspaceId, status, languageCode ?? null);
  }

  // 12. GET /knowledge/hierarchy/:productId
  static async getFullHierarchy(
    productId: string,
    workspaceId: string,
    status?: string,
    languageCode?: string
  ) {
    const nodes = await KnowledgeRepository.getFullHierarchy(
      productId,
      workspaceId,
      status || "all",
      languageCode ?? null
    );
    // Transform flat list to hierarchy if needed, but the procedure returns flat list for now.
    // If the frontend expects a tree, we can transform it here.
    return nodes;
  }

  // 13. PUT /knowledge/reorder
  static async reorderNodes(data: ReorderNodesDTO) {
    await this.requireWorkspaceRole(data.userId, data.workspaceId, ["owner", "admin", "editor"]);
    return await KnowledgeRepository.reorderNodes(data);
  }

  // 14. PUT /knowledge/move
  static async moveNode(data: MoveNodeDTO) {
    await this.requireWorkspaceRole(data.userId, data.workspaceId, ["owner", "admin", "editor"]);
    return await KnowledgeRepository.moveNode(data);
  }

  static async deleteCategory(categoryId: string, userId: string) {
    await this.requireNodeRole(userId, "category", categoryId, ["owner", "admin", "editor"]);
    return await KnowledgeRepository.deleteCategory(categoryId, userId);
  }

  static async deleteArticle(articleId: string, userId: string) {
    await this.requireNodeRole(userId, "article", articleId, ["owner", "admin", "editor"]);
    return await KnowledgeRepository.deleteArticle(articleId, userId);
  }

  static async listRecycleBin(productId: string, workspaceId: string) {
    return await KnowledgeRepository.listRecycleBin(productId, workspaceId);
  }

  static async restoreRecycleItem(recycleId: string, userId: string) {
    return await KnowledgeRepository.restoreRecycleItem(recycleId, userId);
  }

  static async purgeRecycleItem(recycleId: string, userId: string) {
    return await KnowledgeRepository.purgeRecycleItem(recycleId, userId);
  }

  static async emptyRecycleBin(productId: string, workspaceId: string, userId: string) {
    return await KnowledgeRepository.emptyRecycleBin(productId, workspaceId, userId);
  }

  static async updateArticleMeta(articleId: string, data: any) {
    await this.requireNodeRole(data.userId, "article", articleId, ["owner", "admin", "editor"]);
    // Publishing is a version transition, not a metadata edit. Route all
    // status-dropdown publish actions through the same procedure so the
    // published_version_id, published_by and published_date stay consistent.
    if (data.status === "published") {
      return await KnowledgeRepository.publishArticle(articleId, data.userId);
    }
    return await KnowledgeRepository.updateArticleMeta(articleId, data);
  }

  // Existing helper
  static async getChildNodes(
    parentId: string,
    productId: string,
    workspaceId: string,
    status?: string,
    languageCode?: string
  ) {
    return await KnowledgeRepository.getChildNodes(
      parentId,
      productId,
      workspaceId,
      status,
      languageCode ?? null
    );
  }

  static async updateWorkspace(
    workspaceId: string,
    data: { workspaceName?: string; workspaceStatus?: string; userId: string }
  ) {
    const result = await KnowledgeRepository.updateWorkspace(workspaceId, {
      workspaceName: data.workspaceName?.trim(),
      workspaceStatus: data.workspaceStatus,
    });
    return result;
  }

  static async deleteWorkspace(workspaceId: string) {
    return await KnowledgeRepository.deleteWorkspace(workspaceId);
  }

  // 15. GET /knowledge/articles/:articleId/versions
  static async getArticleVersions(articleId: string, status: string) {
    const rows = await KnowledgeRepository.getArticleVersions(articleId, status);
    const meta = await KnowledgeRepository.getArticleMeta(articleId);
    const list = Array.isArray(rows) ? rows : [];
    return list.map((row: any) => KnowledgeService.mapVersionRow(row, meta));
  }

  // 16. GET /knowledge/articles/:articleId/version/:versionId
  static async getArticleVersionContent(articleId: string, versionId: string, status: string) {
    const content = await KnowledgeRepository.getArticleVersionContent(articleId, versionId, status);
    if (!content) {
      throw new AppError("Article version not found", 404);
    }
    const meta = await KnowledgeRepository.getArticleMeta(articleId);
    return KnowledgeService.mapVersionRow(content, meta);
  }

  // 17. POST /knowledge/articles/:articleId/restore/:versionId
  static async restoreArticleVersionById(articleId: string, versionId: string, data: RestoreArticleVersionDTO) {
    const result = await KnowledgeRepository.restoreArticleVersionById(
      articleId,
      versionId,
      data.status,
      data.userId
    );
    return result;
  }

  /** Headings (text + level) from extracted DOCX HTML, in document order. */
  private static extractHeadingsFromHtml(html: string) {
    const out: { text: string; level: 1 | 2 | 3; page: number }[] = [];
    const re = /<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(html)) !== null) {
      const text = match[2]
        .replace(/<[^>]*>/g, "")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/\s+/g, " ")
        .trim();
      if (!text) continue;
      const level = Math.min(Number(match[1]), 3) as 1 | 2 | 3;
      out.push({ text, level, page: 1 });
    }
    return out;
  }

  // 18. POST /knowledge/articles/import-preview
  //
  // PDFs: the uploaded file is stored as the article's "source" media and the
  // frontend renders those exact pages (pixel-perfect: backgrounds, images,
  // spacing). Alongside it we extract text/structure for the editable sidecar.
  // DOCX: unchanged path (mammoth -> HTML, images uploaded as extracted media).
  static async importPreview(data: ImportPreviewDTO, log = logger) {
    const file = data.file;
    const started = Date.now();
    let stage = "validation";
    log.info({ size: file?.size, mime: file?.mimetype }, "Import preview request started");

    try {
      if (!file || !file.buffer || file.buffer.length === 0) {
        throw new AppError("Uploaded file is empty.", 400);
      }

      const isPdf =
        file.mimetype === "application/pdf" ||
        file.originalname.toLowerCase().endsWith(".pdf");

      // 1. Extract structure / content (in memory - no temp files on disk)
      stage = "extraction";
      let structure: ExtractedStructure | null = null;
      let extracted: ExtractedDocument | null = null;

      if (isPdf) {
        // Embedded images are extracted too, so the editable sidecar shows the
        // document's pictures (not just its text).
        structure = await extractPdfStructure(file.buffer, {
          productId: data.productId,
          userId: data.userId,
          articleId: data.articleId,
        });
      } else {
        extracted = await FileExtractorUtil.extractFileContent(file, {
          userId: data.userId,
        });
      }

      // 2. Store the source PDF so it can be rendered exactly as-is
      const extractedAt = Date.now();
      log.info({ extractionMs: extractedAt - started, pdfImages: structure?.meta.imageCount, pages: structure?.meta.pageCount }, "Document extraction finished");
      stage = "sourceStorage";
      let sourcePdfUrl: string | null = null;
      let sourcePdfName: string | null = null;

      if (isPdf) {
        // MediaService.uploadMedia resolves to the stored URL string.
        sourcePdfUrl = await MediaService.uploadMedia(
          file.buffer,
          data.productId,
          data.userId,
          file.originalname,
          "source",
          data.articleId
        );
        sourcePdfName = file.originalname;
        log.info({ storageMs: Date.now() - extractedAt }, "Source PDF stored");
      }

      // 3. Meta
      stage = "metadata";
      const text = structure ? structure.text : (extracted?.text ?? "");
      const media = [...(structure?.videos ?? []), ...(extracted?.media ?? [])];
      const wordCount = structure
        ? structure.meta.wordCount
        : HtmlFormatterUtil.getWordCount(text);
      const estimatedReadTime = structure
        ? structure.meta.readMinutes
        : HtmlFormatterUtil.getEstimatedReadTime(wordCount);
      const imageCount = media.filter((m) => m.mediaType === "image").length;
      const videoCount = media.filter((m) => m.mediaType === "video").length;

      // A scanned PDF legitimately has no text layer: keep the PDF as the
      // content (it renders exactly) instead of failing the import.
      const scannedPdf = structure ? structure.meta.scannedPdf : false;
      if (!structure && !extracted?.html) {
        throw new AppError("Content extraction returned an empty document.", 400);
      }

      // DOCX has no page numbers, but it does have real headings. Reader View
      // builds its table of contents from this list, so derive it from the HTML
      // mammoth produced instead of reporting zero headings for every Word file.
      const docxHeadings = structure
        ? []
        : KnowledgeService.extractHeadingsFromHtml(extracted?.html ?? "");

      stage = "blocks";

      // Phase 7A: the structured projection of the same extraction. The editor
      // and the reader render these instead of re-parsing the HTML.
      const derivedBlocks = ContentBlocksUtil.fromHtml(
        structure ? structure.html : extracted?.html ?? "",
        { source: isPdf ? "pdf" : "docx" }
      );
      log.info({ elapsedMs: Date.now() - started, wordCount, imageCount: imageCount + (structure?.meta.imageCount ?? 0), videoCount, scannedPdf }, "Import preview ready");

      return {
        articleName: file.originalname.replace(/\.[^.]+$/, ""),
        contentType: "html",
        // Temp-file fields are kept in the response for backwards compatibility
        // but nothing is written to disk any more.
        tempFileId: null,
        tempFilePath: null,
        tempFileUrl: null,
        sourcePdfUrl,
        sourcePdfName,
        pageCount: structure ? structure.meta.pageCount : null,
        headings: structure ? structure.headings : docxHeadings,
        content: structure ? structure.html : (extracted?.html ?? ""),
        blocks: derivedBlocks.blocks,
        importReport: derivedBlocks.report,
        text,
        media,
        meta: {
          wordCount,
          estimatedReadTime,
          totalMediaCount: media.length,
          // DOCX images come from mammoth; PDF images are extracted from the
          // document itself.
          imageCount:
            imageCount + (structure ? structure.meta.imageCount : 0),
          videoCount,
          // Videos the exact PDF can play but the editable article cannot embed.
          videoAnnotations: structure ? structure.meta.videoAnnotations : 0,
          pageCount: structure ? structure.meta.pageCount : null,
          headingCount: structure ? structure.meta.headingCount : docxHeadings.length,
          scannedPdf,
        },
      };
    } catch (error: any) {
      log.error({ stage, elapsedMs: Date.now() - started, name: error.name, code: error.code, status: error.statusCode }, "Import preview failed");
      if (error instanceof AppError) throw error;
      throw new AppError(error.message || "Content extraction failed", 400);
    }
  }

  // --- Phase 2B: activity trail & derived content health -----------------

  static async getAuditLog(params: {
    productId: string;
    workspaceId: string;
    scope: "node" | "subtree" | "workspace";
    nodeId?: string;
    action?: string;
    limit: number;
    offset: number;
  }) {
    return await KnowledgeRepository.getAuditLog(params);
  }

  static async getArticleHealth(articleId: string) {
    const source = await KnowledgeRepository.getArticleHealthSource(articleId);
    if (!source) {
      throw new AppError("Article not found", 404);
    }

    const analysis = analyzeArticleContent(source.content || "", source.modifiedAt);
    return {
      articleId: source.articleId,
      articleName: source.articleName,
      status: source.status,
      isVisible: source.isVisible,
      isLocked: source.isLocked,
      categoryId: source.categoryId,
      parentArticleId: source.parentArticleId,
      createdAt: source.createdAt,
      modifiedAt: source.modifiedAt,
      publishedAt: source.publishedAt,
      lastSavedAt: source.lastSavedAt,
      sourcePdfName: source.sourcePdfName,
      contentSource: source.versionKind,
      ...analysis,
    };
  }

  // --- Group C: article metadata (tags, labels, SEO) ---------------------

  static async getArticleMetadata(
    articleId: string,
    scope: { productId?: string; workspaceId?: string } = {}
  ) {
    const row = await KnowledgeRepository.getArticleMetadata(articleId);
    if (!row) {
      throw new AppError("Article not found", 404);
    }
    if (scope.productId && row.productId !== scope.productId) {
      throw new AppError("Article does not belong to this product workspace", 400);
    }
    if (scope.workspaceId && row.workspaceId !== scope.workspaceId) {
      throw new AppError("Article does not belong to this product workspace", 400);
    }
    return {
      articleId: row.articleId,
      articleName: row.articleName,
      metadata: row.metadata,
      scheduledAt: row.scheduledAt ?? null,
    };
  }

  static async updateArticleMetadata(
    articleId: string,
    data: {
      summary?: string;
      tags?: string[];
      labels?: string[];
      seo?: Record<string, unknown>;
      userId?: string;
      productId?: string;
      workspaceId?: string;
    }
  ) {
    const { userId, productId, workspaceId, ...patch } = data;
    if (productId || workspaceId) {
      // Reuse the read path so a cross-workspace write fails before the update.
      await KnowledgeService.getArticleMetadata(articleId, { productId, workspaceId });
    }
    const result = await KnowledgeRepository.updateArticleMetadata(articleId, patch, userId);
    if (!result) {
      throw new AppError("Article not found", 404);
    }
    return result;
  }

  static async getMetadataFacets(productId: string, workspaceId: string) {
    return await KnowledgeRepository.getMetadataFacets(productId, workspaceId);
  }

  // --- Phase 2C / D2: related content ------------------------------------

  private static async assertNodeExists(type: "article" | "category", id: string) {
    const meta =
      type === "article"
        ? await KnowledgeRepository.getArticleMeta(id)
        : await KnowledgeRepository.getCategoryMeta(id);
    if (!meta) {
      throw new AppError(type === "article" ? "Article not found" : "Category not found", 404);
    }
  }

  static async getNodeRelations(type: "article" | "category", id: string) {
    await KnowledgeService.assertNodeExists(type, id);
    return await KnowledgeRepository.getNodeRelations(id);
  }

  static async setNodeRelations(
    type: "article" | "category",
    id: string,
    data: {
      productId: string;
      workspaceId: string;
      userId: string;
      related: { id: string; type: "article" | "category" }[];
    }
  ) {
    await KnowledgeService.assertNodeExists(type, id);
    const rows = await KnowledgeRepository.setNodeRelations(id, type, data);
    return { sourceId: id, sourceType: type, related: rows };
  }

  // --- Phase 2C / D3: engagement & feedback ------------------------------

  static async getArticleEngagement(articleId: string, userId?: string) {
    const meta = await KnowledgeRepository.getArticleMeta(articleId);
    if (!meta) throw new AppError("Article not found", 404);
    return await KnowledgeRepository.getArticleEngagement(articleId, userId);
  }

  static async updateArticleEngagement(
    articleId: string,
    data: { userId: string; isFavorite?: boolean; isFollowing?: boolean; rating?: number | null }
  ) {
    const meta = await KnowledgeRepository.getArticleMeta(articleId);
    if (!meta) throw new AppError("Article not found", 404);
    const { userId, ...patch } = data;
    const mine = await KnowledgeRepository.upsertArticleEngagement(articleId, userId, patch);
    const aggregate = await KnowledgeRepository.getArticleEngagement(articleId, userId);
    return { ...aggregate, mine };
  }

  static async addArticleFeedback(
    articleId: string,
    data: { userId: string; rating?: number | null; comment?: string | null }
  ) {
    const meta = await KnowledgeRepository.getArticleMeta(articleId);
    if (!meta) throw new AppError("Article not found", 404);
    const created = await KnowledgeRepository.addArticleFeedback(articleId, data.userId, data);
    const aggregate = await KnowledgeRepository.getArticleEngagement(articleId, data.userId);
    return { ...aggregate, created };
  }

  // --- Phase 2C / D4: scheduled publishing -------------------------------

  static async setArticleSchedule(
    articleId: string,
    data: { userId: string; scheduledAt: string | null }
  ) {
    const meta = await KnowledgeRepository.getArticleMeta(articleId);
    if (!meta) throw new AppError("Article not found", 404);
    if (data.scheduledAt) {
      const when = new Date(data.scheduledAt);
      if (Number.isNaN(when.getTime())) {
        throw new AppError("Invalid schedule date", 400);
      }
      if (when.getTime() <= Date.now()) {
        throw new AppError("Schedule must be in the future", 400);
      }
    }
    const result = await KnowledgeRepository.setArticleSchedule(
      articleId,
      data.scheduledAt,
      data.userId
    );
    if (!result) throw new AppError("Article not found", 404);
    return result;
  }
}
