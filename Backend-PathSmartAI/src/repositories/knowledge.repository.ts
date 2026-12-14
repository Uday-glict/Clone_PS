import { pool } from "../db";
import type { PoolClient } from "pg";
import {
  CreateCategoryDTO,
  UpdateCategoryDTO,
  CreateArticleDTO,
  UpdateArticleContentDTO,
  ReorderNodesDTO,
  MoveNodeDTO,
  CloneNodeDTO
} from "../dto/knowledge.dto";
import { DatabaseError } from "../errors/DatabaseError";
import { AppError } from "../errors/AppError";

export class KnowledgeRepository {
  // 1. sp_create_category
  // --- article statuses (per workspace, fully user-managed) --------------

  static async listArticleStatuses(workspaceId: string, includeInactive = false) {
    const result = await pool.query(`CALL sp_list_article_statuses($1::uuid, $2::boolean)`, [
      workspaceId,
      includeInactive,
    ]);
    return result.rows[0]?.o_result ?? [];
  }

  static async createArticleStatus(
    workspaceId: string,
    data: {
      statusCode: string;
      displayName: string;
      description?: string | null;
      badgeColor?: string | null;
      isReaderVisible?: boolean;
      isArchived?: boolean;
      orderIndex?: number | null;
      userId: string;
    }
  ) {
    const result = await pool.query(
      `CALL sp_create_article_status(
          $1::uuid, $2::text, $3::text, $4::text, $5::text, $6::boolean, $7::boolean, $8::integer, $9::uuid
       )`,
      [
        workspaceId,
        data.statusCode,
        data.displayName,
        data.description ?? null,
        data.badgeColor ?? null,
        data.isReaderVisible ?? false,
        data.isArchived ?? false,
        data.orderIndex ?? null,
        data.userId,
      ]
    );
    return result.rows[0]?.o_result ?? null;
  }

  static async updateArticleStatusDefinition(
    workspaceId: string,
    statusCode: string,
    data: {
      displayName?: string | null;
      description?: string | null;
      badgeColor?: string | null;
      isReaderVisible?: boolean | null;
      isArchived?: boolean | null;
      isActive?: boolean | null;
      orderIndex?: number | null;
      userId: string;
    }
  ) {
    const result = await pool.query(
      `CALL sp_update_article_status_definition(
          $1::uuid, $2::text, $3::text, $4::text, $5::text, $6::boolean, $7::boolean, $8::boolean, $9::integer, $10::uuid
       )`,
      [
        workspaceId,
        statusCode,
        data.displayName ?? null,
        data.description ?? null,
        data.badgeColor ?? null,
        data.isReaderVisible ?? null,
        data.isArchived ?? null,
        data.isActive ?? null,
        data.orderIndex ?? null,
        data.userId,
      ]
    );
    return result.rows[0]?.o_result ?? null;
  }

  static async deleteArticleStatusDefinition(
    workspaceId: string,
    statusCode: string,
    userId: string
  ) {
    const result = await pool.query(
      `CALL sp_delete_article_status_definition($1::uuid, $2::text, $3::uuid)`,
      [workspaceId, statusCode, userId]
    );
    return result.rows[0]?.o_result ?? null;
  }

  static async createCategory(data: CreateCategoryDTO) {
    try {
      await pool.query(
        "CALL sp_create_category_in_workspace($1, $2, $3, $4, $5, $6, $7)",
        [data.userId, data.productId, data.workspaceId, data.categoryName, data.parentId || null, data.categoryType, data.createdBy]
      );
      // The procedure has no OUT parameter, so resolve the row it just
      // inserted. Without this clients get {success:true} and cannot address
      // the category they created (article creation already returns its id).
      const created = await pool.query(
        `SELECT category_id
         FROM tbl_knowledge_categories
         WHERE product_id = $1 AND workspace_id = $2 AND category_name = $3
           AND parent_id IS NOT DISTINCT FROM $4::uuid
         ORDER BY created_at DESC, ctid DESC
         LIMIT 1`,
        [data.productId, data.workspaceId, data.categoryName, data.parentId || null]
      );
      const categoryId = created.rows[0]?.category_id ?? null;
      return { success: true, categoryId, id: categoryId };
    } catch (error: any) {
      throw new DatabaseError(error);
    }
  }

  // 2. sp_update_category
  static async updateCategory(data: UpdateCategoryDTO) {
    try {
      // Rename goes through the stored procedure (keeps version/audit history).
      if (data.categoryName) {
        await pool.query(
          "CALL sp_update_category($1, $2, $3)",
          [data.categoryId, data.categoryName, data.userId]
        );
      }
      // Status changes (archive / restore / review) are a plain column update —
      // the SP has no status parameter.
      if (data.status) {
        await pool.query(
          "UPDATE tbl_knowledge_categories SET status = $1, updated_at = NOW() WHERE category_id = $2",
          [data.status, data.categoryId]
        );
        await this.auditLog("UPDATE_CATEGORY_STATUS", `Category ${data.categoryId} -> ${data.status}`, data.userId);
      }
      return { success: true };
    } catch (error: any) {
      throw new DatabaseError(error);
    }
  }

  // 3. sp_publish_category
  // The procedure publishes the category, every eligible descendant category
  // and every eligible article in that subtree in a single transaction.
  static async publishCategory(categoryId: string, userId: string) {
    try {
      const exists = await pool.query(
        `SELECT 1 FROM tbl_knowledge_categories WHERE category_id = $1`,
        [categoryId]
      );
      if (exists.rowCount === 0) {
        throw new AppError("Category not found", 404);
      }
      await pool.query(
        "CALL sp_publish_category($1, $2)",
        [categoryId, userId]
      );
      return { success: true };
    } catch (error: any) {
      if (error instanceof AppError) throw error;
      throw new DatabaseError(error);
    }
  }

  // 4. sp_get_category_versions
  static async getCategoryVersions(categoryId: string) {
    try {
      const result = await pool.query(
        "CALL sp_get_category_versions($1, NULL)",
        [categoryId]
      );
      return result.rows[0]?.o_result || [];
    } catch (error: any) {
      throw new DatabaseError(error);
    }
  }

  // 5. sp_restore_category_version
  static async restoreCategoryVersion(categoryId: string, versionNumber: number, userId: string) {
    try {
      await pool.query(
        "CALL sp_restore_category_version($1, $2, $3)",
        [categoryId, versionNumber, userId]
      );
      return { success: true };
    } catch (error: any) {
      throw new DatabaseError(error);
    }
  }

  // 6. sp_create_article
  static async createArticle(data: CreateArticleDTO) {
    try {
      const result = await pool.query(
        "CALL sp_create_article_in_workspace($1, $2, $3, $4, $5, $6, $7, $8)",
        [data.userId, data.productId, data.workspaceId, data.categoryId ?? null, data.parentId ?? null, data.articleName, data.createdBy, null]
      );
      const articleId = result.rows?.[0]?.p_article_id ?? null;
      return { success: true, articleId };
    } catch (error: any) {
      throw new DatabaseError(error);
    }
  }

  // 7. sp_update_article_content
  static async updateArticleContent(data: {
    articleId: string;
    articleName: string;
    content: string;
    contentType: string;
    userId: string;
    sourcePdfUrl?: string | null;
    sourcePdfName?: string | null;
    pageCount?: number | null;
    pdfHeadings?: string | null;
  }) {
    try {
      await pool.query(
        "CALL sp_update_article_content($1, $2, $3, $4, $5, $6, $7, $8, $9)",
        [
          data.articleId,
          data.articleName,
          data.content,
          data.contentType,
          data.userId,
          data.sourcePdfUrl ?? null,
          data.sourcePdfName ?? null,
          data.pageCount ?? null,
          data.pdfHeadings ?? null,
        ]
      );
      return { success: true };
    } catch (error: any) {
      throw new DatabaseError(error);
    }
  }

  // 7b. Phase 7A: persist the canonical content blocks derived from the
  // saved HTML. Kept separate from sp_update_article_content so ordinary
  // saves never change their behaviour.
  static async setArticleContentBlocks(
    articleId: string,
    data: {
      blocks: unknown[] | null;
      report?: unknown;
      summary?: string | null;
      wordCount?: number | null;
    }
  ) {
    try {
      await pool.query("SELECT sp_set_article_content_blocks($1, $2, $3, $4, $5)", [
        articleId,
        data.blocks ? JSON.stringify(data.blocks) : null,
        data.report === undefined || data.report === null ? null : JSON.stringify(data.report),
        data.summary ?? null,
        data.wordCount ?? null,
      ]);
      return { success: true };
    } catch (error: any) {
      throw new DatabaseError(error);
    }
  }

  // 8.0.1 "Recently opened" is a per-user read signal, recorded on the same
  // engagement row the favorite/follow actions already use.
  static async recordArticleOpen(articleId: string, userId: string) {
    try {
      await pool.query(
        `INSERT INTO tbl_article_engagement (article_id, user_id, last_opened_at, updated_at)
         VALUES ($1, $2, NOW(), NOW())
         ON CONFLICT (article_id, user_id)
         DO UPDATE SET last_opened_at = NOW(), updated_at = NOW()`,
        [articleId, userId]
      );
      return { success: true };
    } catch (error: any) {
      throw new DatabaseError(error);
    }
  }

  /**
   * Reader visibility guard for direct links.
   *
   * A published article is only public when every ancestor is published and
   * visible too. The hierarchy endpoint already hides descendants of a draft or
   * hidden parent from the nav, but a direct `?status=published` link bypasses
   * that tree walk. This checks the real ancestor chain (article-to-article
   * nesting first, then the category chain) so unpublishing a category cannot
   * leak its descendants.
   */
  static async isPublishedPathVisible(articleId: string) {
    try {
      const result = await pool.query(
        `WITH RECURSIVE article_chain AS (
           SELECT article_id, parent_article_id, category_id, article_status, article_hide_show, workspace_id
             FROM tbl_articles_details
            WHERE article_id = $1
           UNION
           SELECT a.article_id, a.parent_article_id, a.category_id, a.article_status, a.article_hide_show, a.workspace_id
             FROM tbl_articles_details a
             JOIN article_chain c ON a.article_id = c.parent_article_id
         ),
         category_chain AS (
           SELECT c.category_id, c.parent_id, c.status, c.is_hidden
             FROM tbl_knowledge_categories c
            WHERE c.category_id IN (SELECT category_id FROM article_chain)
           UNION
           SELECT c.category_id, c.parent_id, c.status, c.is_hidden
             FROM tbl_knowledge_categories c
             JOIN category_chain cc ON c.category_id = cc.parent_id
         )
         SELECT
           COALESCE((SELECT bool_and(article_hide_show AND EXISTS (
                              SELECT 1 FROM tbl_article_statuses s
                               WHERE s.workspace_id = article_chain.workspace_id
                                 AND s.status_code = article_chain.article_status
                                 AND s.is_reader_visible AND s.is_active))
                       FROM article_chain), true) AS articles_ok,
           COALESCE((SELECT bool_and(status = 'published' AND NOT is_hidden)
                       FROM category_chain), true) AS categories_ok`,
        [articleId]
      );
      const row = result.rows[0];
      return Boolean(row?.articles_ok) && Boolean(row?.categories_ok);
    } catch (error: any) {
      throw new DatabaseError(error);
    }
  }

  // 8. sp_get_article_details (status='published' → published version snapshot)
  static async getArticleDetails(articleId: string, status: "draft" | "published" = "draft") {
    try {
      const result = await pool.query(
        "CALL sp_get_article_details($1, $2, NULL)",
        [articleId, status]
      );
      return result.rows[0]?.o_result || null;
    } catch (error: any) {
      throw new DatabaseError(error);
    }
  }

  // 8.0 Lightweight article metadata (title + version anchors), used to shape
  // article/version responses into the frontend's camelCase contract
  static async getArticleMeta(articleId: string) {
    try {
      const result = await pool.query(
        `SELECT articles_name, draft_version_id, published_version_id
         FROM tbl_articles_details
         WHERE article_id = $1`,
        [articleId]
      );
      const row = result.rows[0];
      if (!row) return null;
      return {
        articleName: row.articles_name,
        draftVersionId: row.draft_version_id,
        publishedVersionId: row.published_version_id,
      };
    } catch (error: any) {
      throw new DatabaseError(error);
    }
  }

  /**
   * Publish preconditions. `sp_publish_article` copies `draft_version_id` into
   * `published_version_id` without checking it, so the caller must verify a
   * draft exists before invoking it.
   */
  static async getArticlePublishState(articleId: string) {
    try {
      const result = await pool.query(
        `SELECT draft_version_id, published_version_id, article_status
           FROM tbl_articles_details
          WHERE article_id = $1`,
        [articleId]
      );
      const row = result.rows[0];
      if (!row) return null;
      return {
        draftVersionId: row.draft_version_id ?? null,
        publishedVersionId: row.published_version_id ?? null,
        status: row.article_status ?? null,
      };
    } catch (error: any) {
      throw new DatabaseError(error);
    }
  }

  /**
   * Draft/published anchors + save timestamps for one article. Used by the
   * save path for optimistic concurrency and to hand the new draft id back to
   * the editor.
   */
  static async getArticleContentState(articleId: string) {
    try {
      const result = await pool.query(
        `SELECT draft_version_id, published_version_id, modified_date, last_saved_at
           FROM tbl_articles_details
          WHERE article_id = $1`,
        [articleId]
      );
      const row = result.rows[0];
      if (!row) return null;
      return {
        draftVersionId: row.draft_version_id ?? null,
        publishedVersionId: row.published_version_id ?? null,
        modifiedDate: row.modified_date ?? null,
        lastSavedAt: row.last_saved_at ?? null,
      };
    } catch (error: any) {
      throw new DatabaseError(error);
    }
  }

  /**
   * Assets linked to one article (attachments, imported source files, inline
   * uploads). The article detail response used to hardcode `media: []`.
   */  static async getArticleMedia(articleId: string) {
    try {
      const result = await pool.query(
        `SELECT media_id, media_name, media_url, media_type, created_date
           FROM tbl_media_details
          WHERE article_id = $1 AND is_active = true
          ORDER BY created_date DESC`,
        [articleId]
      );
      return result.rows.map((row: any) => ({
        mediaId: row.media_id,
        name: row.media_name,
        url: row.media_url,
        mediaType: row.media_type ?? null,
        createdDate: row.created_date ?? null,
      }));
    } catch (error: any) {
      throw new DatabaseError(error);
    }
  }

  // 8.0.2 Phase 7A: structured content blocks + import report for one article.
  // Read separately from sp_get_article_details so the procedure (and every
  // existing caller) keeps its shape.
  static async getArticleContentBlocks(articleId: string) {
    try {
      const result = await pool.query(
        `SELECT content_blocks, import_report, summary, word_count
           FROM tbl_articles_details
          WHERE article_id = $1`,
        [articleId]
      );
      const row = result.rows[0];
      if (!row) return null;
      return {
        contentBlocks: row.content_blocks ?? null,
        importReport: row.import_report ?? null,
        summary: row.summary ?? null,
        wordCount: row.word_count ?? null,
      };
    } catch (error: any) {
      throw new DatabaseError(error);
    }
  }

  // 8.1 Category metadata (name + scope), used by export routes that receive
  // only a category id and must resolve its product/workspace themselves.
  static async getCategoryMeta(categoryId: string) {
    try {
      const result = await pool.query(
        `SELECT category_name, product_id, workspace_id, parent_id, status
         FROM tbl_knowledge_categories
         WHERE category_id = $1`,
        [categoryId]
      );
      const row = result.rows[0];
      if (!row) return null;
      return {
        categoryName: row.category_name,
        productId: row.product_id,
        workspaceId: row.workspace_id,
        parentId: row.parent_id,
        status: row.status,
      };
    } catch (error: any) {
      throw new DatabaseError(error);
    }
  }

  // 9. sp_restore_article_version (by version_number)
  static async restoreArticleVersion(articleId: string, versionNumber: number, userId: string) {
    try {
      await pool.query(
        "CALL sp_restore_article_version($1, $2::INTEGER, $3)",
        [articleId, versionNumber, userId]
      );
      return { success: true };
    } catch (error: any) {
      throw new DatabaseError(error);
    }
  }

  // 10. sp_publish_article
  static async publishArticle(articleId: string, userId: string) {
    try {
      // The procedure copies draft_version_id into published_version_id without
      // validating it. Guarding here covers every caller, including the
      // scheduled-publish worker that bypasses the service layer.
      const state = await pool.query(
        `SELECT draft_version_id FROM tbl_articles_details WHERE article_id = $1`,
        [articleId]
      );
      const row = state.rows[0];
      if (!row) {
        throw new AppError("Article not found", 404);
      }
      if (!row.draft_version_id) {
        throw new AppError(
          "This article has no saved draft to publish. Save the article first, then publish.",
          409
        );
      }
      await pool.query(
        "CALL sp_publish_article($1, $2)",
        [articleId, userId]
      );
      return { success: true };
    } catch (error: any) {
      if (error instanceof AppError) throw error;
      throw new DatabaseError(error);
    }
  }

  // 11. sp_get_category_root_nodes
  static async getRootNodes(
    productId: string,
    workspaceId: string,
    status?: string,
    languageCode?: string | null
  ) {
    try {
      // Status is workspace data, not a fixed enum: any code the workspace
      // defines is a valid filter. 'published' is the Reader Site request and
      // maps to that workspace's reader-visible status in the query below.
      const normalizedStatus =
        status?.trim()?.toLowerCase() || "all";

      const result = await pool.query(
        `SELECT COALESCE(jsonb_agg(node ORDER BY (node->>'orderIndex')::int, node->>'type', node->>'id'), '[]'::jsonb) AS nodes
         FROM (
           SELECT jsonb_build_object('id', c.category_id, 'name', c.category_name, 'type', 'category',
             'parentId', c.parent_id, 'productId', c.product_id, 'workspaceId', c.workspace_id,
             'status', c.status, 'orderIndex', c.order_index, 'is_hidden', c.is_hidden,
             'is_locked', c.is_locked, 'is_pinned', c.is_pinned, 'slug', c.slug) AS node
           FROM tbl_knowledge_categories c
           WHERE c.product_id = $1 AND c.workspace_id = $2 AND c.parent_id IS NULL
             AND ($3 = 'all' OR c.status = $3)
             AND ($3 <> 'published' OR c.is_hidden = FALSE)
             AND ($4::text IS NULL OR c.language_code = $4)
           UNION ALL
           SELECT jsonb_build_object('id', a.article_id, 'name', a.articles_name, 'type', 'article',
             'parentId', NULL, 'categoryId', a.category_id, 'productId', a.product_id, 'workspaceId', a.workspace_id,
             'status', a.article_status, 'orderIndex', a.order_index, 'is_hidden', NOT a.article_hide_show,
             'is_locked', a.is_locked, 'is_pinned', a.is_pinned, 'slug', a.slug, 'source_pdf_url', a.source_pdf_url) AS node
           FROM tbl_articles_details a
           WHERE a.product_id = $1 AND a.workspace_id = $2 AND a.category_id IS NULL AND a.parent_article_id IS NULL
             AND ($3 = 'all' OR a.article_status = $3
                  OR ($3 = 'published' AND EXISTS (
                        SELECT 1 FROM tbl_article_statuses s
                         WHERE s.workspace_id = a.workspace_id
                           AND s.status_code = a.article_status
                           AND s.is_reader_visible AND s.is_active)))
             AND ($3 <> 'published' OR a.article_hide_show = TRUE)
             AND ($4::text IS NULL OR a.language_code = $4)
         ) roots`,
        [productId, workspaceId, normalizedStatus, languageCode ?? null]
      );
      return result.rows?.[0]?.nodes || [];

    } catch (error: any) {

      throw new DatabaseError(
        error?.message || "Failed to fetch root nodes"
      );
    }
  }

  // 12. sp_get_full_hierarchy
  static async getFullHierarchy(
    productId: string,
    workspaceId: string,
    status = "all",
    languageCode?: string | null
  ) {
    try {
      const result = await pool.query(
        `SELECT id, name, type, parent_id AS "parentId", order_index AS "orderIndex", status, is_hidden, slug, source_pdf_url,
                summary, published_date AS "publishedDate", modified_date AS "modifiedDate", created_date AS "createdDate"
         FROM (
           SELECT c.category_id AS id, c.category_name AS name, 'category' AS type, c.parent_id, c.order_index, c.status,
                  c.is_hidden, c.slug, NULL::text AS source_pdf_url,
                  NULL::text AS summary,
                  NULL::timestamptz AS published_date,
                  c.updated_at AS modified_date,
                  c.created_at AS created_date
           FROM tbl_knowledge_categories c
           WHERE c.product_id = $1 AND c.workspace_id = $2
             AND ($3 = 'all' OR c.status = $3)
             AND ($3 <> 'published' OR c.is_hidden = FALSE)
             AND ($4::text IS NULL OR c.language_code = $4)
           UNION ALL
           SELECT a.article_id, a.articles_name, 'article', COALESCE(a.parent_article_id, a.category_id), a.order_index,
                  CASE WHEN $3 = 'published' THEN 'published' ELSE a.article_status END,
                  NOT a.article_hide_show, a.slug, a.source_pdf_url,
                  a.summary,
                  a.published_date::timestamptz,
                  a.modified_date::timestamptz,
                  a.created_date::timestamptz
           FROM tbl_articles_details a
           WHERE a.product_id = $1 AND a.workspace_id = $2
             AND ($3 = 'all' OR a.article_status = $3
                  OR ($3 = 'published' AND EXISTS (
                        SELECT 1 FROM tbl_article_statuses s
                         WHERE s.workspace_id = a.workspace_id
                           AND s.status_code = a.article_status
                           AND s.is_reader_visible AND s.is_active)))
             AND ($3 <> 'published' OR a.article_hide_show = TRUE)
             AND ($4::text IS NULL OR a.language_code = $4)
         ) nodes
         ORDER BY order_index, name, id`,
        [productId, workspaceId, status, languageCode ?? null]
      );
      const rows = result.rows || [];
      // The SQL filter keeps only published/visible rows, but a published
      // descendant of a draft or hidden ancestor is still in that set. Reader
      // View asks for `published`, so return only nodes reachable from a
      // published visible root — the same rule the nav tree applies, enforced
      // once at the API boundary.
      if (status === "published") {
        const byParent = new Map<string | null, any[]>();
        for (const row of rows) {
          const key = row.parentId ? String(row.parentId) : null;
          const siblings = byParent.get(key) ?? [];
          siblings.push(row);
          byParent.set(key, siblings);
        }
        const reachable: any[] = [];
        const visited = new Set<string>();
        const walk = (parentId: string | null) => {
          for (const row of byParent.get(parentId) ?? []) {
            const id = String(row.id);
            if (visited.has(id)) continue;
            visited.add(id);
            reachable.push(row);
            walk(id);
          }
        };
        walk(null);
        return reachable;
      }
      return rows;
    } catch (error: any) {
      throw new DatabaseError(error);
    }
  }

  // 13. sp_reorder_nodes
  static async reorderNodes(data: ReorderNodesDTO) {
    try {
      const nodeIds = data.nodes.map((node) => node.id);
      if (nodeIds.length > 0) {
        const check = await pool.query(
          `SELECT COUNT(*)::int AS count FROM (
             SELECT category_id AS id FROM tbl_knowledge_categories WHERE product_id = $1 AND workspace_id = $2
             UNION ALL SELECT article_id AS id FROM tbl_articles_details WHERE product_id = $1 AND workspace_id = $2
           ) scoped WHERE id = ANY($3::uuid[])`,
          [data.productId, data.workspaceId, nodeIds]
        );
        if (check.rows[0].count !== nodeIds.length) throw new DatabaseError("Nodes do not belong to this product workspace");
      }
      await pool.query(
        "CALL sp_reorder_nodes($1, $2)",
        [JSON.stringify(data.nodes), data.userId]
      );
      return { success: true };
    } catch (error: any) {
      throw new DatabaseError(error);
    }
  }

  // 14. sp_move_node
  static async moveNode(data: MoveNodeDTO) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const current = await client.query(
        `SELECT 1 FROM (
           SELECT category_id AS id, product_id, workspace_id FROM tbl_knowledge_categories
           UNION ALL SELECT article_id AS id, product_id, workspace_id FROM tbl_articles_details
         ) scoped WHERE id = $1 AND product_id = $2 AND workspace_id = $3`,
        [data.id, data.productId, data.workspaceId]
      );
      if (current.rowCount !== 1) throw new DatabaseError("Node does not belong to this product workspace");
      if (data.newParentId) {
        const parent = await client.query(
          `SELECT 1 FROM (
             SELECT category_id AS id, 'category' AS type, product_id, workspace_id FROM tbl_knowledge_categories
             UNION ALL
             SELECT article_id AS id, 'article' AS type, product_id, workspace_id FROM tbl_articles_details
           ) scoped
           WHERE id = $1 AND product_id = $2 AND workspace_id = $3
             AND ($4 = 'article' OR type = 'category')`,
          [data.newParentId, data.productId, data.workspaceId, data.type]
        );
        if (parent.rowCount !== 1) throw new DatabaseError("Target parent does not belong to this product workspace");
      }
      // Defense in depth: sp_move_node in the live DB already rejects this, but
      // older procedure definitions do not, so keep the invariant in app code.
      if (data.type === "category" && data.newParentId) {
        const cycle = await client.query(
          `WITH RECURSIVE ancestors AS (
             SELECT category_id, parent_id FROM tbl_knowledge_categories WHERE category_id = $2
             UNION ALL
             SELECT c.category_id, c.parent_id
             FROM tbl_knowledge_categories c
             JOIN ancestors a ON c.category_id = a.parent_id
           )
           SELECT 1 FROM ancestors WHERE category_id = $1`,
          [data.id, data.newParentId]
        );
        if (cycle.rowCount && cycle.rowCount > 0) {
          // "P0001" is the handler's pass-through branch, so this surfaces as 400 with our message.
          throw new DatabaseError("Cannot move a category into itself or its own descendant", "P0001");
        }
      }
      await client.query(
        "CALL sp_move_node($1, $2, $3, $4)",
        [data.id, data.type, data.newParentId || null, data.userId]
      );

      // Keep source and destination sibling order persisted after a cross-parent move.
      const reorderGroups = [data.sourceNodes, data.destinationNodes].filter(
        (group): group is NonNullable<MoveNodeDTO["sourceNodes"]> => Array.isArray(group) && group.length > 0
      );
      for (const nodes of reorderGroups) {
        await client.query(
          "CALL sp_reorder_nodes($1, $2)",
          [JSON.stringify(nodes), data.userId]
        );
      }
      await client.query("COMMIT");
      return { success: true };
    } catch (error: any) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw new DatabaseError(error);
    } finally {
      client.release();
    }
  }

  // 15. Clone a category subtree (categories + articles + draft versions)
  static async cloneCategoryTree(categoryId: string, data: CloneNodeDTO) {
    const MAX_NODES = 500;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const source = await client.query(
        `SELECT category_id, category_name, parent_id, category_type, is_hidden
         FROM tbl_knowledge_categories
         WHERE category_id = $1 AND product_id = $2 AND workspace_id = $3`,
        [categoryId, data.productId, data.workspaceId]
      );
      if (source.rowCount !== 1) {
        throw new DatabaseError("Category does not belong to this product workspace");
      }
      const root = source.rows[0];

      const tree = await client.query(
        `WITH RECURSIVE descendants AS (
           SELECT category_id, category_name, parent_id, category_type, is_hidden, order_index, 0 AS depth
           FROM tbl_knowledge_categories WHERE category_id = $1
           UNION ALL
           SELECT c.category_id, c.category_name, c.parent_id, c.category_type, c.is_hidden, c.order_index, d.depth + 1
           FROM tbl_knowledge_categories c
           JOIN descendants d ON c.parent_id = d.category_id
         )
         SELECT * FROM descendants ORDER BY depth ASC, order_index ASC`,
        [categoryId]
      );
      const sourceIds = tree.rows.map((r) => r.category_id);

      const articleCount = await client.query(
        `SELECT COUNT(*)::int AS count FROM tbl_articles_details WHERE category_id = ANY($1::uuid[])`,
        [sourceIds]
      );
      const categoryCount = tree.rows.length;
      const articlesTotal = articleCount.rows[0].count as number;
      if (categoryCount + articlesTotal > MAX_NODES) {
        throw new DatabaseError(
          `Clone would create ${categoryCount + articlesTotal} nodes, above the ${MAX_NODES} node limit`
        );
      }

      const cloneName = (data.name && data.name.trim()) || `${root.category_name} (Copy)`;
      const catMap = new Map<string, string>();

      // Root clone is appended after its existing siblings.
      const rootOrder = await client.query(
        `SELECT COALESCE(MAX(order_index) + 1, 0) AS next
         FROM tbl_knowledge_categories
         WHERE product_id = $1 AND workspace_id = $2 AND parent_id IS NOT DISTINCT FROM $3`,
        [data.productId, data.workspaceId, root.parent_id]
      );
      const rootInsert = await client.query(
        `INSERT INTO tbl_knowledge_categories
           (product_id, workspace_id, category_name, parent_id, category_type, status, is_hidden, slug, order_index, created_by)
         VALUES ($1, $2, $3, $4, $5, 'draft', $6,
                 fn_generate_slug($3) || '-' || substr(gen_random_uuid()::text, 1, 6), $7, $8)
         RETURNING category_id`,
        [
          data.productId, data.workspaceId, cloneName, root.parent_id, root.category_type,
          root.is_hidden, rootOrder.rows[0].next, data.userId,
        ]
      );
      const newRootId = rootInsert.rows[0].category_id as string;
      catMap.set(root.category_id, newRootId);

      // Descendants keep source relative order and are appended after the new parent's existing children.
      const nextOrder = new Map<string, number>();
      for (const row of tree.rows) {
        if (row.category_id === root.category_id) continue;
        const newParentId = catMap.get(row.parent_id);
        if (!newParentId) throw new DatabaseError("Category hierarchy could not be cloned");

        if (!nextOrder.has(newParentId)) {
          const res = await client.query(
            `SELECT COALESCE(MAX(order_index) + 1, 0) AS next
             FROM tbl_knowledge_categories
             WHERE product_id = $1 AND workspace_id = $2 AND parent_id = $3`,
            [data.productId, data.workspaceId, newParentId]
          );
          nextOrder.set(newParentId, res.rows[0].next as number);
        }
        const orderIndex = nextOrder.get(newParentId) as number;
        nextOrder.set(newParentId, orderIndex + 1);

        const insert = await client.query(
          `INSERT INTO tbl_knowledge_categories
             (product_id, workspace_id, category_name, parent_id, category_type, status, is_hidden, slug, order_index, created_by)
           VALUES ($1, $2, $3, $4, $5, 'draft', $6,
                   fn_generate_slug($3) || '-' || substr(gen_random_uuid()::text, 1, 6), $7, $8)
           RETURNING category_id`,
          [
            data.productId, data.workspaceId, row.category_name, newParentId, row.category_type,
            row.is_hidden, orderIndex, data.userId,
          ]
        );
        catMap.set(row.category_id, insert.rows[0].category_id);
      }

      const articles = await client.query(
        `SELECT article_id, category_id, parent_article_id, articles_name, order_index,
                article_hide_show, source_pdf_url, source_pdf_name, page_count, pdf_headings, draft_version_id
         FROM tbl_articles_details
         WHERE category_id = ANY($1::uuid[])`,
        [sourceIds]
      );
      const articlesCloned = (await this.copyArticleRows(
        client,
        articles.rows,
        (old) => (old ? catMap.get(old) ?? null : null),
        data
      )).count;

      await client.query(
        `INSERT INTO tbl_audit_logs (action, details, user_id) VALUES ('CLONE_CATEGORY', $1, $2)`,
        [
          `Cloned category ${categoryId} as ${newRootId} (${categoryCount} categories, ${articlesCloned} articles)`,
          data.userId,
        ]
      );

      await client.query("COMMIT");
      return { categoryId: newRootId, name: cloneName, categoriesCloned: categoryCount, articlesCloned };
    } catch (error: any) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw new DatabaseError(error);
    } finally {
      client.release();
    }
  }

  // 16. Clone an article subtree (article + sub-articles + draft versions)
  static async cloneArticleSubtree(articleId: string, data: CloneNodeDTO) {
    const MAX_NODES = 500;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const source = await client.query(
        `SELECT article_id, category_id, parent_article_id, articles_name
         FROM tbl_articles_details
         WHERE article_id = $1 AND product_id = $2 AND workspace_id = $3`,
        [articleId, data.productId, data.workspaceId]
      );
      if (source.rowCount !== 1) {
        throw new DatabaseError("Article does not belong to this product workspace");
      }
      const root = source.rows[0];

      const tree = await client.query(
        `WITH RECURSIVE descendants AS (
           SELECT article_id, category_id, parent_article_id, articles_name, order_index,
                  article_hide_show, source_pdf_url, source_pdf_name, page_count, pdf_headings,
                  draft_version_id, 0 AS depth
           FROM tbl_articles_details WHERE article_id = $1
           UNION ALL
           SELECT a.article_id, a.category_id, a.parent_article_id, a.articles_name, a.order_index,
                  a.article_hide_show, a.source_pdf_url, a.source_pdf_name, a.page_count, a.pdf_headings,
                  a.draft_version_id, d.depth + 1
           FROM tbl_articles_details a
           JOIN descendants d ON a.parent_article_id = d.article_id
         )
         SELECT * FROM descendants ORDER BY depth ASC, order_index ASC`,
        [articleId]
      );

      if (tree.rows.length > MAX_NODES) {
        throw new DatabaseError(
          `Clone would create ${tree.rows.length} nodes, above the ${MAX_NODES} node limit`
        );
      }

      const cloneName = (data.name && data.name.trim()) || `${root.articles_name} (Copy)`;
      // Only the root is renamed; sub-articles keep their names.
      const rows = tree.rows.map((row) =>
        row.article_id === articleId ? { ...row, articles_name: cloneName } : row
      );

      const copy = await this.copyArticleRows(client, rows, (old) => old, data);
      const newRootId = copy.idMap.get(articleId);
      if (!newRootId) throw new DatabaseError("Article clone could not be created");

      await client.query(
        `INSERT INTO tbl_audit_logs (action, details, user_id) VALUES ('CLONE_ARTICLE', $1, $2)`,
        [`Cloned article ${articleId} as ${newRootId} (${copy.count} articles)`, data.userId]
      );

      await client.query("COMMIT");
      return { articleId: newRootId, name: cloneName, articlesCloned: copy.count };
    } catch (error: any) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw new DatabaseError(error);
    } finally {
      client.release();
    }
  }

  /**
   * Copy article rows (and their draft versions) inside an open transaction.
   * Parents are inserted before children, regardless of nesting depth.
   */
  private static async copyArticleRows(
    client: PoolClient,
    rows: any[],
    categoryIdFor: (oldCategoryId: string | null) => string | null,
    data: CloneNodeDTO
  ): Promise<{ count: number; idMap: Map<string, string> }> {
    if (rows.length === 0) return { count: 0, idMap: new Map() };

    const artMap = new Map<string, string>();
    let pending = [...rows];

    while (pending.length > 0) {
      const ready = pending.filter(
        (row) => !row.parent_article_id || artMap.has(row.parent_article_id)
      );
      if (ready.length === 0) {
        throw new DatabaseError("Article hierarchy could not be cloned");
      }

      for (const row of ready) {
        const newParentArticleId = row.parent_article_id
          ? artMap.get(row.parent_article_id) ?? null
          : null;

        const insert = await client.query(
          `INSERT INTO tbl_articles_details
             (product_id, workspace_id, category_id, parent_article_id, articles_name, slug,
              article_status, order_index, article_hide_show, source_pdf_url, source_pdf_name,
              page_count, pdf_headings, created_by)
           VALUES ($1, $2, $3, $4, $5::text,
                   fn_generate_slug($5::text) || '-' || substr(gen_random_uuid()::text, 1, 6),
                   'draft', $6, $7, $8, $9, $10, $11, $12)
           RETURNING article_id`,
          [
            data.productId, data.workspaceId, categoryIdFor(row.category_id), newParentArticleId,
            row.articles_name, row.order_index, row.article_hide_show, row.source_pdf_url,
            row.source_pdf_name, row.page_count, row.pdf_headings, data.userId,
          ]
        );
        const newArticleId = insert.rows[0].article_id as string;
        artMap.set(row.article_id, newArticleId);

        if (row.draft_version_id) {
          const version = await client.query(
            `INSERT INTO tbl_article_versions
               (article_id, articles_name, article_content, article_content_type, version_number, version_status, created_by)
             SELECT $1, articles_name, article_content, article_content_type, 1, 'draft', $2
             FROM tbl_article_versions WHERE version_id = $3
             RETURNING version_id`,
            [newArticleId, data.userId, row.draft_version_id]
          );
          const newVersionId = version.rows[0]?.version_id as string | undefined;
          if (newVersionId) {
            await client.query(
              `UPDATE tbl_articles_details
               SET draft_version_id = $1, current_version_id = $1
               WHERE article_id = $2`,
              [newVersionId, newArticleId]
            );
          }
        }
      }

      const readyIds = new Set(ready.map((r) => r.article_id));
      pending = pending.filter((row) => !readyIds.has(row.article_id));
    }

    return { count: artMap.size, idMap: artMap };
  }

  // Existing helper used in routes
  static async getChildNodes(
    parentId: string,
    productId: string,
    workspaceId: string,
    status = "draft",
    languageCode?: string | null
  ) {
    try {
      const result = await pool.query(
        `SELECT COALESCE(jsonb_agg(node ORDER BY (node->>'orderIndex')::int, node->>'type', node->>'id'), '[]'::jsonb) AS nodes
         FROM (
           SELECT jsonb_build_object('id', c.category_id, 'name', c.category_name, 'type', 'category',
             'parentId', c.parent_id, 'productId', c.product_id, 'workspaceId', c.workspace_id,
             'status', c.status, 'orderIndex', c.order_index, 'is_hidden', c.is_hidden,
             'is_locked', c.is_locked, 'is_pinned', c.is_pinned, 'slug', c.slug) AS node
           FROM tbl_knowledge_categories c
           WHERE c.product_id = $1 AND c.workspace_id = $2 AND c.parent_id = $3
             AND ($4 = 'all' OR c.status = $4)
             AND ($4 <> 'published' OR c.is_hidden = FALSE)
             AND ($5::text IS NULL OR c.language_code = $5)
           UNION ALL
           SELECT jsonb_build_object('id', a.article_id, 'name', a.articles_name, 'type', 'article',
             'parentId', a.category_id, 'categoryId', a.category_id, 'productId', a.product_id, 'workspaceId', a.workspace_id,
             'status', a.article_status, 'orderIndex', a.order_index, 'is_hidden', NOT a.article_hide_show,
             'is_locked', a.is_locked, 'is_pinned', a.is_pinned, 'slug', a.slug) AS node
           FROM tbl_articles_details a
           WHERE a.product_id = $1 AND a.workspace_id = $2 AND a.category_id = $3 AND a.parent_article_id IS NULL
             AND ($4 = 'all' OR a.article_status = $4
                  OR ($4 = 'published' AND EXISTS (
                        SELECT 1 FROM tbl_article_statuses s
                         WHERE s.workspace_id = a.workspace_id
                           AND s.status_code = a.article_status
                           AND s.is_reader_visible AND s.is_active)))
             AND ($4 <> 'published' OR a.article_hide_show = TRUE)
             AND ($5::text IS NULL OR a.language_code = $5)
           UNION ALL
           SELECT jsonb_build_object('id', a.article_id, 'name', a.articles_name, 'type', 'article',
             'parentId', a.parent_article_id, 'categoryId', a.category_id, 'productId', a.product_id, 'workspaceId', a.workspace_id,
             'status', a.article_status, 'orderIndex', a.order_index, 'is_hidden', NOT a.article_hide_show,
             'is_locked', a.is_locked, 'is_pinned', a.is_pinned, 'slug', a.slug) AS node
           FROM tbl_articles_details a
           WHERE a.product_id = $1 AND a.workspace_id = $2 AND a.parent_article_id = $3
             AND ($4 = 'all' OR a.article_status = $4
                  OR ($4 = 'published' AND EXISTS (
                        SELECT 1 FROM tbl_article_statuses s
                         WHERE s.workspace_id = a.workspace_id
                           AND s.status_code = a.article_status
                           AND s.is_reader_visible AND s.is_active)))
             AND ($4 <> 'published' OR a.article_hide_show = TRUE)
             AND ($5::text IS NULL OR a.language_code = $5)
         ) children`,
        [productId, workspaceId, parentId, status, languageCode ?? null]
      );
      return result.rows?.[0]?.nodes || [];
    } catch (error: any) {
      throw new DatabaseError(error);
    }
  }

  static async getWorkspaceMeta(workspaceId: string) {
    try {
      const result = await pool.query(
        `SELECT workspace_id, product_id, workspace_name, workspace_status
         FROM tbl_knowledge_workspaces
         WHERE workspace_id = $1`,
        [workspaceId]
      );
      const row = result.rows[0];
      if (!row) return null;
      return {
        workspaceId: row.workspace_id,
        productId: row.product_id,
        name: row.workspace_name,
        status: row.workspace_status,
      };
    } catch (error: any) {
      throw new DatabaseError(error);
    }
  }


  static async updateWorkspace(
    workspaceId: string,
    data: { workspaceName?: string; workspaceStatus?: string }
  ) {
    try {
      const updates: string[] = [];
      const values: any[] = [];
      let idx = 1;

      if (data.workspaceName !== undefined) {
        updates.push(`workspace_name = $${idx++}`);
        values.push(data.workspaceName);
      }
      if (data.workspaceStatus !== undefined) {
        updates.push(`workspace_status = $${idx++}`);
        values.push(data.workspaceStatus);
      }
      if (!updates.length) return { success: true };

      if (data.workspaceName !== undefined) {
        const duplicate = await pool.query(
          `SELECT 1 FROM tbl_knowledge_workspaces w
           WHERE EXISTS (
                 SELECT 1 FROM tbl_workspace_statuses s
                  WHERE s.project_id = w.project_id
                    AND s.status_code = w.workspace_status AND s.is_active
             )
             AND w.workspace_id <> $1
             AND lower(w.workspace_name) = lower($2)
             AND w.product_id = (SELECT product_id FROM tbl_knowledge_workspaces WHERE workspace_id = $1)
           LIMIT 1`,
          [workspaceId, data.workspaceName]
        );
        if (duplicate.rowCount) {
          throw new DatabaseError("A workspace with that name already exists", "P0001");
        }
      }

      values.push(workspaceId);
      const result = await pool.query(
        `UPDATE tbl_knowledge_workspaces
         SET ${updates.join(", ")}, updated_at = NOW()
         WHERE workspace_id = $${idx}
         RETURNING workspace_id`,
        values
      );
      if (!result.rowCount) {
        throw new DatabaseError("Workspace not found", "P0001");
      }
      return { success: true };
    } catch (error: any) {
      if (error instanceof DatabaseError) throw error;
      if (error?.code === "23505") {
        throw new DatabaseError("A workspace with that name already exists", "P0001");
      }
      throw new DatabaseError(error);
    }
  }

  /** Deleting a workspace cascades into its categories and articles, so the
   *  repository refuses unless the caller emptied it first. */
  static async deleteWorkspace(workspaceId: string) {
    try {
      const counts = await pool.query(
        `SELECT
           (SELECT COUNT(*)::int FROM tbl_knowledge_categories WHERE workspace_id = $1) AS categories,
           (SELECT COUNT(*)::int FROM tbl_articles_details WHERE workspace_id = $1) AS articles`,
        [workspaceId]
      );
      const { categories, articles } = counts.rows[0];
      if (categories > 0 || articles > 0) {
        throw new DatabaseError(
          `Workspace is not empty (${categories} categories, ${articles} articles). Move or delete its content first.`,
          "P0001"
        );
      }
      // The last active workspace of a product cannot be removed: the module
      // has nothing to open without one.
      const remaining = await pool.query(
        `SELECT COUNT(*)::int AS count
         FROM tbl_knowledge_workspaces w
         WHERE w.product_id = (SELECT product_id FROM tbl_knowledge_workspaces WHERE workspace_id = $1)
           AND EXISTS (
               SELECT 1 FROM tbl_workspace_statuses s
                WHERE s.project_id = w.project_id
                  AND s.status_code = w.workspace_status AND s.is_active
           )
           AND w.workspace_id <> $1`,
        [workspaceId]
      );
      if (!remaining.rows[0].count) {
        throw new DatabaseError("A product must keep at least one workspace", "P0001");
      }
      const result = await pool.query(
        `DELETE FROM tbl_knowledge_workspaces WHERE workspace_id = $1`,
        [workspaceId]
      );
      if (!result.rowCount) {
        throw new DatabaseError("Workspace not found", "P0001");
      }
      return { success: true };
    } catch (error: any) {
      if (error instanceof DatabaseError) throw error;
      throw new DatabaseError(error);
    }
  }

  // Deleting now moves the node into the recycle bin instead of destroying it.
  // A category snapshot includes its whole subtree (and versions), so a restore
  // brings the tree back exactly as it was.
  static async deleteCategory(categoryId: string, userId: string) {
    try {
      await pool.query("CALL sp_trash_category($1, $2)", [categoryId, userId]);
      return { success: true, recycled: true };
    } catch (error: any) {
      if (error instanceof DatabaseError) throw error;
      throw new DatabaseError(error);
    }
  }

  static async deleteArticle(articleId: string, userId: string) {
    try {
      await pool.query("CALL sp_trash_article($1, $2)", [articleId, userId]);
      return { success: true, recycled: true };
    } catch (error: any) {
      if (error instanceof DatabaseError) throw error;
      throw new DatabaseError(error);
    }
  }

  // Recycle bin -----------------------------------------------------------
  static readonly RECYCLE_RETENTION_DAYS = 30;

  /** Bin contents grouped by delete operation (newest first). Expired batches
   *  are purged lazily on every read, so retention needs no extra job. */
  static async listRecycleBin(productId: string, workspaceId: string) {
    try {
      await pool.query("CALL sp_purge_expired_recycle($1)", [
        KnowledgeRepository.RECYCLE_RETENTION_DAYS,
      ]);

      const result = await pool.query(
        `SELECT delete_batch AS "batchId",
                MIN(deleted_at) AS "deletedAt",
                jsonb_agg(
                  jsonb_build_object(
                    'recycleId', recycle_id,
                    'entityType', entity_type,
                    'entityId', entity_id,
                    'name', entity_name,
                    'status', entity_status
                  )
                  ORDER BY entity_type DESC, entity_name
                ) AS items
         FROM tbl_knowledge_recycle_bin
         WHERE product_id = $1 AND workspace_id = $2
         GROUP BY delete_batch
         ORDER BY MIN(deleted_at) DESC`,
        [productId, workspaceId]
      );

      const retentionDays = KnowledgeRepository.RECYCLE_RETENTION_DAYS;
      const batches = (result.rows || []).map((row: any) => {
        const deletedAt = new Date(row.deletedAt);
        const expiresAt = new Date(
          deletedAt.getTime() + retentionDays * 24 * 60 * 60 * 1000
        );
        const items = Array.isArray(row.items) ? row.items : [];
        return {
          batchId: row.batchId,
          deletedAt: deletedAt.toISOString(),
          expiresAt: expiresAt.toISOString(),
          daysLeft: Math.max(
            0,
            Math.ceil((expiresAt.getTime() - Date.now()) / (24 * 60 * 60 * 1000))
          ),
          categories: items.filter((i: any) => i.entityType === 'category').length,
          articles: items.filter((i: any) => i.entityType === 'article').length,
          items: items.map((i: any) => ({
            recycleId: i.recycleId,
            entityType: i.entityType,
            entityId: i.entityId,
            name: i.name,
            status: i.status,
          })),
        };
      });

      return { retentionDays, batches };
    } catch (error: any) {
      if (error instanceof DatabaseError) throw error;
      throw new DatabaseError(error);
    }
  }

  /** Restore the delete operation that contains `recycleId`. */
  static async restoreRecycleItem(recycleId: string, userId: string) {
    try {
      await pool.query("CALL sp_restore_recycle($1, $2)", [recycleId, userId]);
      return { success: true };
    } catch (error: any) {
      if (error instanceof DatabaseError) throw error;
      throw new DatabaseError(error);
    }
  }

  /** Permanently drop one delete operation (and everything it holds). */
  static async purgeRecycleItem(recycleId: string, userId: string) {
    try {
      await pool.query("CALL sp_purge_recycle($1, $2)", [recycleId, userId]);
      return { success: true };
    } catch (error: any) {
      if (error instanceof DatabaseError) throw error;
      throw new DatabaseError(error);
    }
  }

  static async emptyRecycleBin(productId: string, workspaceId: string, userId: string) {
    try {
      await pool.query("CALL sp_empty_recycle($1, $2, $3)", [
        productId,
        workspaceId,
        userId,
      ]);
      return { success: true };
    } catch (error: any) {
      if (error instanceof DatabaseError) throw error;
      throw new DatabaseError(error);
    }
  }

  static async updateArticleMeta(articleId: string, data: any) {
    try {
      const updates: string[] = [];
      const values: any[] = [];
      let idx = 1;

      if (data.articleName) {
        updates.push(`articles_name = $${idx}`);
        values.push(data.articleName);
        idx++;
      }
      if (data.status !== undefined) {
        updates.push(`article_status = $${idx}`);
        values.push(data.status);
        idx++;
      }
      if (updates.length === 0) return { success: true };

      values.push(articleId);
      await pool.query(
        `UPDATE tbl_articles_details SET ${updates.join(", ")}, modified_date = NOW() WHERE article_id = $${idx}`,
        values
      );

      // Update slug separately to avoid parameter conflict in REGEXP_REPLACE
      if (data.articleName) {
        await pool.query(
          "UPDATE tbl_articles_details SET slug = LOWER(REGEXP_REPLACE(articles_name, '[^a-zA-Z0-9]+', '-', 'g')) WHERE article_id = $1",
          [articleId]
        );
      }
      return { success: true };
    } catch (error: any) {
      throw new DatabaseError(error);
    }
  }

  static async auditLog(action: string, details: string, userId: string) {
    try {
      await pool.query("CALL sp_audit_log($1, $2, $3)", [action, details, userId]);
    } catch (error: any) {
      console.error("Audit log failed", error.message);
    }
  }

  // --- Visibility (hide/show) -------------------------------------------------
  // NOTE: tbl_articles_details.article_hide_show is INVERTED (TRUE = visible);
  // tbl_knowledge_categories.is_hidden is normal (TRUE = hidden).

  static async setArticleVisibility(articleId: string, isVisible: boolean, userId: string) {
    try {
      const result = await pool.query(
        `UPDATE tbl_articles_details SET article_hide_show = $1, modified_date = NOW()
         WHERE article_id = $2 RETURNING article_id`,
        [isVisible, articleId]
      );
      if (result.rowCount === 0) return { found: false };
      await this.auditLog(
        isVisible ? "SHOW_ARTICLE" : "HIDE_ARTICLE",
        `${isVisible ? "Shown" : "Hidden"} article ID: ${articleId}`,
        userId
      );
      return { found: true, isVisible };
    } catch (error: any) {
      throw new DatabaseError(error);
    }
  }

  static async setCategoryVisibility(categoryId: string, isVisible: boolean, userId: string) {
    try {
      const result = await pool.query(
        `UPDATE tbl_knowledge_categories SET is_hidden = NOT $1, updated_at = NOW()
         WHERE category_id = $2 RETURNING category_id`,
        [isVisible, categoryId]
      );
      if (result.rowCount === 0) return { found: false };
      await this.auditLog(
        isVisible ? "SHOW_CATEGORY" : "HIDE_CATEGORY",
        `${isVisible ? "Shown" : "Hidden"} category ID: ${categoryId}`,
        userId
      );
      return { found: true, isVisible };
    } catch (error: any) {
      throw new DatabaseError(error);
    }
  }

  // --- Lock (per-user, articles only) ---------------------------------------

  static async getArticleLockState(articleId: string) {
    try {
      const result = await pool.query(
        `SELECT is_locked, locked_by, locked_at FROM tbl_articles_details WHERE article_id = $1`,
        [articleId]
      );
      return result.rows[0] || null;
    } catch (error: any) {
      throw new DatabaseError(error);
    }
  }

  static async setArticleLockState(articleId: string, locked: boolean, userId: string) {
    try {
      if (locked) {
        await pool.query(
          `UPDATE tbl_articles_details
           SET is_locked = true, locked_by = $1, locked_at = NOW(), modified_date = NOW()
           WHERE article_id = $2`,
          [userId, articleId]
        );
      } else {
        await pool.query(
          `UPDATE tbl_articles_details
           SET is_locked = false, locked_by = NULL, locked_at = NULL, modified_date = NOW()
           WHERE article_id = $1`,
          [articleId]
        );
      }
      await this.auditLog(
        locked ? "LOCK_ARTICLE" : "UNLOCK_ARTICLE",
        `${locked ? "Locked" : "Unlocked"} article ID: ${articleId}`,
        userId
      );
      return { success: true };
    } catch (error: any) {
      throw new DatabaseError(error);
    }
  }

  // --- Pin (Featured on Dashboard) ------------------------------------------

  static async setArticlePinned(articleId: string, isPinned: boolean, userId: string) {
    try {
      const result = await pool.query(
        `UPDATE tbl_articles_details SET is_pinned = $1, modified_date = NOW()
         WHERE article_id = $2 RETURNING article_id`,
        [isPinned, articleId]
      );
      if (result.rowCount === 0) return { found: false };
      await this.auditLog(
        isPinned ? "PIN_ARTICLE" : "UNPIN_ARTICLE",
        `${isPinned ? "Pinned" : "Unpinned"} article ID: ${articleId}`,
        userId
      );
      return { found: true, isPinned };
    } catch (error: any) {
      throw new DatabaseError(error);
    }
  }

  static async setCategoryPinned(categoryId: string, isPinned: boolean, userId: string) {
    try {
      const result = await pool.query(
        `UPDATE tbl_knowledge_categories SET is_pinned = $1, updated_at = NOW()
         WHERE category_id = $2 RETURNING category_id`,
        [isPinned, categoryId]
      );
      if (result.rowCount === 0) return { found: false };
      await this.auditLog(
        isPinned ? "PIN_CATEGORY" : "UNPIN_CATEGORY",
        `${isPinned ? "Pinned" : "Unpinned"} category ID: ${categoryId}`,
        userId
      );
      return { found: true, isPinned };
    } catch (error: any) {
      throw new DatabaseError(error);
    }
  }

  static async getPinned(productId?: string) {
    try {
      const articleValues: any[] = [];
      let articleWhere = `WHERE a.is_pinned = true AND a.article_hide_show = true
        AND EXISTS (SELECT 1 FROM tbl_article_statuses s
                     WHERE s.workspace_id = a.workspace_id
                       AND s.status_code = a.article_status
                       AND s.is_reader_visible AND s.is_active)`;
      if (productId) {
        articleValues.push(productId);
        articleWhere += ` AND a.product_id = $1`;
      }
      const articles = await pool.query(
        `SELECT a.article_id AS id, a.articles_name AS name, a.category_id, a.slug,
                a.modified_date, a.product_id, c.category_name
         FROM tbl_articles_details a
         LEFT JOIN tbl_knowledge_categories c ON c.category_id = a.category_id
         ${articleWhere}
         ORDER BY a.modified_date DESC
         LIMIT 24`,
        articleValues
      );

      const categoryValues: any[] = [];
      let categoryWhere = `WHERE k.is_pinned = true AND k.status = 'published' AND k.is_hidden = false`;
      if (productId) {
        categoryValues.push(productId);
        categoryWhere += ` AND k.product_id = $1`;
      }
      const categories = await pool.query(
        `SELECT k.category_id AS id, k.category_name AS name, k.parent_id, k.slug,
                k.category_type, k.updated_at, k.product_id
         FROM tbl_knowledge_categories k
         ${categoryWhere}
         ORDER BY k.updated_at DESC
         LIMIT 24`,
        categoryValues
      );

      return { articles: articles.rows, categories: categories.rows };
    } catch (error: any) {
      throw new DatabaseError(error);
    }
  }

  // 11.1 Workspace views (Quick Access). `view` is validated by the route, so
  // it can only ever be one of the names in this CASE.
  static async getWorkspaceView(params: {
    view: string;
    productId: string;
    workspaceId: string;
    userId?: string | null;
    search?: string | null;
    limit?: number;
  }) {
    try {
      const limit = Math.min(Math.max(params.limit ?? 100, 1), 200);
      const result = await pool.query(
        `SELECT a.article_id AS id,
                a.articles_name AS "name",
                a.article_status AS "status",
                a.category_id AS "categoryId",
                c.category_name AS "categoryName",
                a.last_saved_at AS "lastSavedAt",
                a.modified_date AS "modifiedAt",
                a.published_date AS "publishedAt",
                a.scheduled_at AS "scheduledAt",
                a.is_pinned AS "isPinned",
                a.article_hide_show AS "isVisible",
                a.order_index AS "orderIndex",
                COALESCE(e.is_favorite, FALSE) AS "isFavorite",
                e.last_opened_at AS "lastOpenedAt"
         FROM tbl_articles_details a
         LEFT JOIN tbl_knowledge_categories c ON c.category_id = a.category_id
         LEFT JOIN tbl_article_engagement e
                ON e.article_id = a.article_id AND e.user_id = $3::uuid
         WHERE a.product_id = $1 AND a.workspace_id = $2
           AND ($5::text IS NULL OR a.articles_name ILIKE '%' || $5::text || '%')
           AND CASE $4::text
                 WHEN 'favorites' THEN COALESCE(e.is_favorite, FALSE)
                 WHEN 'recently-opened' THEN e.last_opened_at IS NOT NULL
                 WHEN 'recently-edited' THEN COALESCE(a.last_saved_at, a.modified_date) IS NOT NULL
                 WHEN 'drafts' THEN a.article_status = 'draft'
                 WHEN 'review' THEN a.article_status = 'review'
                 WHEN 'scheduled' THEN a.scheduled_at IS NOT NULL
                 WHEN 'hidden' THEN a.article_hide_show = FALSE
                 WHEN 'pinned' THEN a.is_pinned = TRUE
                 WHEN 'all' THEN TRUE
                 ELSE FALSE
               END
         ORDER BY
           CASE WHEN $4::text = 'recently-opened' THEN e.last_opened_at END DESC NULLS LAST,
           CASE WHEN $4::text = 'recently-edited' THEN COALESCE(a.last_saved_at, a.modified_date) END DESC NULLS LAST,
           CASE WHEN $4::text = 'scheduled' THEN a.scheduled_at END ASC NULLS LAST,
           a.modified_date DESC NULLS LAST,
           a.articles_name ASC
         LIMIT $6`,
        [
          params.productId,
          params.workspaceId,
          params.userId ?? null,
          params.view,
          params.search?.trim() || null,
          limit,
        ]
      );
      return { view: params.view, items: result.rows, total: result.rows.length };
    } catch (error: any) {
      throw new DatabaseError(error);
    }
  }

  // Counts for the Quick Access badges. One scoped scan instead of six calls.
  static async getWorkspaceViewCounts(params: {
    productId: string;
    workspaceId: string;
    userId?: string | null;
  }) {
    try {
      const result = await pool.query(
        `SELECT
           COUNT(*) FILTER (WHERE COALESCE(e.is_favorite, FALSE))::int AS "favorites",
           COUNT(*) FILTER (WHERE e.last_opened_at IS NOT NULL)::int AS "recentlyOpened",
           COUNT(*) FILTER (WHERE COALESCE(a.last_saved_at, a.modified_date) IS NOT NULL)::int AS "recentlyEdited",
           COUNT(*) FILTER (WHERE a.article_status = 'draft')::int AS "drafts",
           COUNT(*) FILTER (WHERE a.article_status = 'review')::int AS "review",
           COUNT(*) FILTER (WHERE a.scheduled_at IS NOT NULL)::int AS "scheduled",
           COUNT(*) FILTER (WHERE a.article_hide_show = FALSE)::int AS "hidden",
           COUNT(*) FILTER (WHERE a.is_pinned)::int AS "pinned",
           COUNT(*)::int AS "all"
         FROM tbl_articles_details a
         LEFT JOIN tbl_article_engagement e
                ON e.article_id = a.article_id AND e.user_id = $3::uuid
         WHERE a.product_id = $1 AND a.workspace_id = $2`,
        [params.productId, params.workspaceId, params.userId ?? null]
      );
      return result.rows[0];
    } catch (error: any) {
      throw new DatabaseError(error);
    }
  }

  // 15. sp_get_article_versions
  static async getArticleVersions(
    articleId: string,
    status: string
  ) {

    try {

      const query = `
      CALL sp_get_article_versions($1, $2, NULL)
    `;

      const values = [
        articleId,
        status || "all"
      ];

      const result = await pool.query(
        query,
        values
      );

      return result.rows?.[0]?.o_result || {};

    } catch (error: any) {

      console.error(
        "getArticleVersions failed",
        error
      );

      throw new DatabaseError(
        error.message
      );

    }

  }

  // 16. sp_get_article_version_content

  static async getArticleVersionContent(
    articleId: string,
    versionId: string,
    status: string
  ) {

    try {

      const query = `
      CALL sp_get_article_version_content(
        $1,
        $2,
        NULL
      )
    `;

      const values = [
        articleId,
        versionId
      ];

      const result = await pool.query(
        query,
        values
      );

      return result.rows?.[0]?.o_result || null;

    } catch (error: any) {

      console.error(
        "getArticleVersionContent failed",
        error
      );

      throw new DatabaseError(
        error.message
      );

    }

  }

  // 17. sp_restore_article_version (New by ID)
  static async restoreArticleVersionById(
    articleId: string,
    versionId: string,
    status: string,
    userId: string
  ) {

    try {

      const query = `
      CALL sp_restore_article_version(
        $1,
        $2,
        $3,
        NULL
      )
    `;

      const values = [
        articleId,
        versionId,
        userId
      ];

      const result = await pool.query(
        query,
        values
      );

      return result.rows?.[0]?.o_result || {
        success: true
      };

    } catch (error: any) {

      console.error(
        "restoreArticleVersionById failed",
        error
      );

      throw new DatabaseError(
        error.message
      );

    }

  }

  // --- Phase 2B: activity trail -----------------------------------------

  /** Every node in the workspace, with the parent used to walk the tree. */
  private static async getWorkspaceNodes(productId: string, workspaceId: string) {
    const result = await pool.query(
      `SELECT 'category'::text AS type, c.category_id AS id, c.category_name AS name,
              c.parent_id AS parent_id
       FROM tbl_knowledge_categories c
       WHERE c.product_id = $1 AND c.workspace_id = $2
       UNION ALL
       SELECT 'article'::text, a.article_id, a.articles_name,
              COALESCE(a.parent_article_id, a.category_id)
       FROM tbl_articles_details a
       WHERE a.product_id = $1 AND a.workspace_id = $2`,
      [productId, workspaceId]
    );
    return result.rows as Array<{
      type: "article" | "category";
      id: string;
      name: string;
      parent_id: string | null;
    }>;
  }

  /**
   * Audit rows for a node, its subtree, or the whole workspace.
   *
   * Only the newest rows carry `entity_id`; the rest store the node reference
   * inside `details` (e.g. "Created article: Foo"). Both shapes are matched so
   * the older history is not silently invisible.
   */
  static async getAuditLog(params: {
    productId: string;
    workspaceId: string;
    scope: "node" | "subtree" | "workspace";
    nodeId?: string | null;
    action?: string | null;
    limit: number;
    offset: number;
  }) {
    try {
      const nodes = await KnowledgeRepository.getWorkspaceNodes(
        params.productId,
        params.workspaceId
      );
      const byId = new Map(nodes.map((node) => [node.id, node]));
      const children = new Map<string, string[]>();
      for (const node of nodes) {
        if (!node.parent_id) continue;
        const list = children.get(node.parent_id) ?? [];
        list.push(node.id);
        children.set(node.parent_id, list);
      }

      const targetIds = new Set<string>();
      if (params.scope === "workspace") {
        nodes.forEach((node) => targetIds.add(node.id));
      } else {
        if (!params.nodeId || !byId.has(params.nodeId)) {
          throw new DatabaseError("Node does not belong to this product workspace");
        }
        targetIds.add(params.nodeId);
        if (params.scope === "subtree") {
          const stack = [...(children.get(params.nodeId) ?? [])];
          while (stack.length > 0) {
            const next = stack.pop() as string;
            if (targetIds.has(next)) continue;
            targetIds.add(next);
            stack.push(...(children.get(next) ?? []));
          }
        }
      }

      const ids = [...targetIds];
      const names = ids
        .map((id) => byId.get(id)?.name)
        .filter((name): name is string => Boolean(name));
      const patterns = [...new Set(names.map((name) => `%${escapeLikePattern(name)}%`))];

      const result = await pool.query(
        `SELECT a.audit_log_id, a.action, a.entity_type, a.entity_id, a.details, a.created_at,
                u.full_name AS actor_name, u.email AS actor_email,
                COUNT(*) OVER() AS total
         FROM tbl_audit_logs a
         LEFT JOIN tbl_users u ON u.id = a.user_id
         WHERE ($1::text IS NULL OR UPPER(a.action) = UPPER($1::text))
           AND (
             a.entity_id = ANY($2::uuid[])
             OR (a.entity_id IS NULL AND a.details ILIKE ANY($3::text[]))
           )
         ORDER BY a.created_at DESC, a.audit_log_id DESC
         LIMIT $4 OFFSET $5`,
        [params.action || null, ids, patterns, params.limit, params.offset]
      );

      const rows = result.rows.map((row) => {
        const entity = KnowledgeRepository.resolveAuditEntity(row, byId, names);
        return {
          auditLogId: row.audit_log_id,
          action: row.action,
          details: row.details,
          createdAt: row.created_at,
          entityId: entity?.id ?? row.entity_id ?? null,
          entityType: entity?.type ?? row.entity_type ?? null,
          entityName: entity?.name ?? null,
          actor: row.actor_name || row.actor_email
            ? { name: row.actor_name, email: row.actor_email }
            : null,
        };
      });

      return {
        rows,
        total: result.rows.length > 0 ? Number(result.rows[0].total) : 0,
        scope: params.scope,
        nodeId: params.nodeId ?? null,
        limit: params.limit,
        offset: params.offset,
      };
    } catch (error: any) {
      if (error instanceof DatabaseError) throw error;
      throw new DatabaseError(error?.message || "Failed to fetch activity log");
    }
  }

  /** Attach a node to an audit row that only knows it by name. */
  private static resolveAuditEntity(
    row: any,
    byId: Map<string, { type: "article" | "category"; id: string; name: string }>,
    names: string[]
  ) {
    if (row.entity_id) {
      const direct = byId.get(row.entity_id);
      if (direct) return direct;
    }
    if (!row.details) return null;
    const details = String(row.details).toLowerCase();
    // Longest name first so "Release Notes" wins over "Release".
    const match = [...names]
      .sort((a, b) => b.length - a.length)
      .find((name) => name && details.includes(name.toLowerCase()));
    return match ? byId.get([...byId.entries()].find(([, node]) => node.name === match)?.[0] ?? "") ?? null : null;
  }

  /** Article row plus the HTML that health analysis reads. */
  static async getArticleHealthSource(articleId: string) {
    try {
      const result = await pool.query(
        `SELECT a.article_id AS "articleId", a.articles_name AS "articleName",
                a.article_status AS status, a.article_hide_show AS "isVisible",
                a.is_locked AS "isLocked", a.created_date AS "createdAt",
                a.modified_date AS "modifiedAt", a.published_date AS "publishedAt",
                a.last_saved_at AS "lastSavedAt", a.source_pdf_name AS "sourcePdfName",
                a.category_id AS "categoryId", a.parent_article_id AS "parentArticleId",
                CASE
                  WHEN a.draft_version_id IS NOT NULL THEN 'draft'
                  WHEN a.current_version_id IS NOT NULL THEN 'current'
                  WHEN a.published_version_id IS NOT NULL THEN 'published'
                  ELSE 'latest'
                END AS "versionKind",
                COALESCE(v.article_content, latest.article_content) AS content
         FROM tbl_articles_details a
         LEFT JOIN tbl_article_versions v
           ON v.version_id = COALESCE(a.draft_version_id, a.current_version_id, a.published_version_id)
         LEFT JOIN LATERAL (
           SELECT av.article_content
           FROM tbl_article_versions av
           WHERE av.article_id = a.article_id
           ORDER BY av.version_number DESC
           LIMIT 1
         ) latest ON TRUE
         WHERE a.article_id = $1`,
        [articleId]
      );
      return result.rows[0] ?? null;
    } catch (error: any) {
      throw new DatabaseError(error?.message || "Failed to load article health");
    }
  }

  // --- Group C: article metadata (tags, labels, SEO) ---------------------

  /** Article row plus normalized metadata; the scope columns drive access checks. */
  static async getArticleMetadata(articleId: string) {
    try {
      const result = await pool.query(
                 `SELECT article_id AS "articleId", articles_name AS "articleName",
                product_id AS "productId", workspace_id AS "workspaceId",
                metadata, scheduled_at AS "scheduledAt"
         FROM tbl_articles_details
         WHERE article_id = $1`,
        [articleId]
      );
      const row = result.rows[0];
      if (!row) return null;
      return {
        articleId: row.articleId,
        articleName: row.articleName,
        productId: row.productId,
        workspaceId: row.workspaceId,
        metadata: normalizeArticleMetadata(row.metadata),
        scheduledAt: row.scheduledAt ?? null,
      };
    } catch (error: any) {
      throw new DatabaseError(error?.message || "Failed to load article metadata");
    }
  }

  /**
   * Merge a metadata patch into the stored JSONB. `tags`/`labels` replace their
   * list and `seo` merges key-by-key, so saving only the description keeps the
   * title (the dialog saves one tab at a time).
   */
  static async updateArticleMetadata(
    articleId: string,
    patch: ArticleMetadataPatch,
    userId?: string
  ) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const current = await client.query(
        `SELECT articles_name, metadata
         FROM tbl_articles_details
         WHERE article_id = $1
         FOR UPDATE`,
        [articleId]
      );
      const row = current.rows[0];
      if (!row) {
        await client.query("ROLLBACK");
        return null;
      }

      const existing = normalizeArticleMetadata(row.metadata);
      const requestedSeo = patch.seo ?? {};
      const seo: ArticleSeo = {
        title: requestedSeo.title !== undefined ? requestedSeo.title.trim() : existing.seo.title,
        description:
          requestedSeo.description !== undefined
            ? requestedSeo.description.trim()
            : existing.seo.description,
        keywords:
          requestedSeo.keywords !== undefined
            ? normalizeStringList(requestedSeo.keywords, 10)
            : existing.seo.keywords,
        canonicalUrl:
          requestedSeo.canonicalUrl !== undefined
            ? requestedSeo.canonicalUrl
              ? requestedSeo.canonicalUrl.trim() || null
              : null
            : existing.seo.canonicalUrl,
        ogImageUrl:
          requestedSeo.ogImageUrl !== undefined
            ? requestedSeo.ogImageUrl
              ? requestedSeo.ogImageUrl.trim() || null
              : null
            : existing.seo.ogImageUrl,
        noIndex:
          requestedSeo.noIndex !== undefined ? Boolean(requestedSeo.noIndex) : existing.seo.noIndex,
      };

      const next: ArticleMetadata = {
        summary: patch.summary !== undefined ? patch.summary.trim() : existing.summary,
        tags: patch.tags !== undefined ? normalizeStringList(patch.tags) : existing.tags,
        labels: patch.labels !== undefined ? normalizeStringList(patch.labels) : existing.labels,
        seo,
      };

      await client.query(
        `UPDATE tbl_articles_details
            SET metadata = $2::jsonb,
                -- Keep the scalar column in sync with metadata.summary: the
                -- reader/detail payload reads the column, while the metadata
                -- dialog reads the JSON. Writing only one of them made the
                -- editor's summary vanish after a reload.
                summary = COALESCE($4, summary),
                modified_date = NOW(),
                modified_by = COALESCE($3::uuid, modified_by)
          WHERE article_id = $1`,
        [
          articleId,
          JSON.stringify(next),
          userId ?? null,
          patch.summary !== undefined ? next.summary : null,
        ]
      );

      const changed = [
        patch.summary !== undefined ? "summary" : null,
        patch.tags !== undefined ? "tags" : null,
        patch.labels !== undefined ? "labels" : null,
        patch.seo !== undefined ? "seo" : null,
      ].filter(Boolean) as string[];

      if (userId) {
        // Write entity_id so the activity drawer can match this row by id
        // instead of falling back to the legacy name-in-details heuristic.
        await client.query(
          `INSERT INTO tbl_audit_logs (entity_type, entity_id, action, details, user_id)
           VALUES ('article', $1, 'UPDATE_ARTICLE_METADATA', $2, $3)`,
          [
            articleId,
            `Updated article metadata (${changed.join(", ")}) for \"${row.articles_name}\"`,
            userId,
          ]
        );
      }

      await client.query("COMMIT");
      return {
        articleId,
        articleName: row.articles_name,
        metadata: next,
        changed,
      };
    } catch (error: any) {
      try {
        await client.query("ROLLBACK");
      } catch {
        /* rollback is best effort */
      }
      if (error instanceof DatabaseError) throw error;
      throw new DatabaseError(error?.message || "Failed to update article metadata");
    } finally {
      client.release();
    }
  }

  /** Distinct tags/labels with usage counts inside one workspace. */
  static async getMetadataFacets(productId: string, workspaceId: string) {
    try {
      const result = await pool.query(
        `SELECT f.kind, f.value, COUNT(*)::int AS count
         FROM (
           SELECT 'tag' AS kind, tag AS value
           FROM tbl_articles_details a,
                LATERAL jsonb_array_elements_text(COALESCE(a.metadata->'tags', '[]'::jsonb)) AS tag
           WHERE a.product_id = $1 AND a.workspace_id = $2 AND COALESCE(a.is_active, TRUE)
           UNION ALL
           SELECT 'label' AS kind, label AS value
           FROM tbl_articles_details a,
                LATERAL jsonb_array_elements_text(COALESCE(a.metadata->'labels', '[]'::jsonb)) AS label
           WHERE a.product_id = $1 AND a.workspace_id = $2 AND COALESCE(a.is_active, TRUE)
         ) f
         GROUP BY f.kind, f.value
         ORDER BY f.kind, count DESC, f.value`,
        [productId, workspaceId]
      );
      const tags: { value: string; count: number }[] = [];
      const labels: { value: string; count: number }[] = [];
      for (const row of result.rows) {
        const entry = { value: row.value as string, count: Number(row.count) };
        if (row.kind === "tag") tags.push(entry);
        else labels.push(entry);
      }
      return { tags, labels };
    } catch (error: any) {
      throw new DatabaseError(error?.message || "Failed to load metadata facets");
    }
  }

  // --- Phase 2C / D2: related articles & categories ----------------------

  static async getNodeRelations(nodeId: string) {
    try {
      const result = await pool.query(
        `SELECT r.target_id AS "id", r.target_type AS "type",
                COALESCE(a.articles_name, c.category_name) AS "name",
                COALESCE(a.article_status, c.status) AS "status",
                COALESCE(a.slug, c.slug) AS "slug"
         FROM tbl_knowledge_relations r
         LEFT JOIN tbl_articles_details a
           ON r.target_type = 'article' AND a.article_id = r.target_id
         LEFT JOIN tbl_knowledge_categories c
           ON r.target_type = 'category' AND c.category_id = r.target_id
         WHERE r.source_id = $1
           AND COALESCE(a.articles_name, c.category_name) IS NOT NULL
         ORDER BY 2, 3`,
        [nodeId]
      );
      return result.rows.map((row) => ({
        id: row.id,
        type: row.type,
        name: row.name,
        status: row.status,
        slug: row.slug,
      }));
    } catch (error: any) {
      throw new DatabaseError(error?.message || "Failed to load related content");
    }
  }

  /** Replace the full relation set for one node. */
  static async setNodeRelations(
    sourceId: string,
    sourceType: "article" | "category",
    data: {
      productId: string;
      workspaceId: string;
      userId: string;
      related: { id: string; type: "article" | "category" }[];
    }
  ) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const source = await client.query(
        `SELECT 1 FROM (
           SELECT category_id AS id, product_id, workspace_id FROM tbl_knowledge_categories
           UNION ALL SELECT article_id AS id, product_id, workspace_id FROM tbl_articles_details
         ) s WHERE s.id = $1 AND s.product_id = $2 AND s.workspace_id = $3`,
        [sourceId, data.productId, data.workspaceId]
      );
      if (source.rowCount !== 1) {
        throw new DatabaseError("Node does not belong to this product workspace");
      }

      const related = data.related.filter((entry) => entry.id !== sourceId);
      const uniqueIds = [...new Set(related.map((entry) => entry.id))];
      if (uniqueIds.length > 0) {
        const found = await client.query(
          `SELECT COUNT(*)::int AS n FROM (
             SELECT category_id AS id, product_id, workspace_id FROM tbl_knowledge_categories
             UNION ALL SELECT article_id AS id, product_id, workspace_id FROM tbl_articles_details
           ) s WHERE s.id = ANY($3::uuid[]) AND s.product_id = $1 AND s.workspace_id = $2`,
          [data.productId, data.workspaceId, uniqueIds]
        );
        if (Number(found.rows[0]?.n) !== uniqueIds.length) {
          throw new DatabaseError(
            "One or more related nodes do not belong to this product workspace"
          );
        }
      }

      await client.query(`DELETE FROM tbl_knowledge_relations WHERE source_id = $1`, [sourceId]);
      const seen = new Set<string>();
      for (const entry of related) {
        if (seen.has(entry.id)) continue;
        seen.add(entry.id);
        await client.query(
          `INSERT INTO tbl_knowledge_relations
             (product_id, workspace_id, source_id, source_type, target_id, target_type, created_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [data.productId, data.workspaceId, sourceId, sourceType, entry.id, entry.type, data.userId]
        );
      }

      await client.query(
        `INSERT INTO tbl_audit_logs (entity_type, entity_id, action, details, user_id)
         VALUES ($1, $2, 'UPDATE_RELATIONS', $3, $4)`,
        [
          sourceType,
          sourceId,
          `Updated related content (${seen.size} item${seen.size === 1 ? "" : "s"})`,
          data.userId,
        ]
      );

      await client.query("COMMIT");
      return await KnowledgeRepository.getNodeRelations(sourceId);
    } catch (error: any) {
      try {
        await client.query("ROLLBACK");
      } catch {
        /* rollback is best effort */
      }
      if (error instanceof DatabaseError) throw error;
      throw new DatabaseError(error?.message || "Failed to update related content");
    } finally {
      client.release();
    }
  }

  // --- Reader View: author byline ----------------------------------------

  /** Display name for the Reader byline. Null when the user is unknown. */
  static async getUserDisplayName(userId: string): Promise<string | null> {
    try {
      const result = await pool.query('SELECT full_name FROM tbl_users WHERE id = $1', [userId]);
      const name = result.rows[0]?.full_name;
      return typeof name === 'string' && name.trim() ? name.trim() : null;
    } catch {
      return null;
    }
  }

  // --- Phase 2C / D3: engagement & feedback ------------------------------
  static async getArticleEngagement(articleId: string, userId?: string) {
    try {
      const summary = await pool.query(
        `SELECT
           (SELECT COUNT(*)::int FROM tbl_article_engagement WHERE article_id = $1 AND is_favorite) AS favorites,
           (SELECT COUNT(*)::int FROM tbl_article_engagement WHERE article_id = $1 AND is_following) AS followers,
           (SELECT COUNT(*)::int FROM tbl_article_engagement WHERE article_id = $1 AND rating IS NOT NULL) AS "ratingCount",
           (SELECT ROUND(AVG(rating)::numeric, 1) FROM tbl_article_engagement WHERE article_id = $1 AND rating IS NOT NULL) AS "avgRating",
           (SELECT COUNT(*)::int FROM tbl_article_feedback WHERE article_id = $1) AS "feedbackCount"`,
        [articleId]
      );

      let mine: { isFavorite: boolean; isFollowing: boolean; rating: number | null } = {
        isFavorite: false,
        isFollowing: false,
        rating: null,
      };
      if (userId) {
        const row = await pool.query(
          `SELECT is_favorite, is_following, rating
           FROM tbl_article_engagement WHERE article_id = $1 AND user_id = $2`,
          [articleId, userId]
        );
        if (row.rows[0]) {
          mine = {
            isFavorite: Boolean(row.rows[0].is_favorite),
            isFollowing: Boolean(row.rows[0].is_following),
            rating: row.rows[0].rating ?? null,
          };
        }
      }

      const feedback = await pool.query(
        `SELECT f.feedback_id AS "feedbackId", f.user_id AS "userId",
                u.full_name AS "userName", f.rating, f.comment,
                f.created_at AS "createdAt"
         FROM tbl_article_feedback f
         LEFT JOIN tbl_users u ON u.id = f.user_id
         WHERE f.article_id = $1
         ORDER BY f.created_at DESC
         LIMIT 50`,
        [articleId]
      );

      const row = summary.rows[0] ?? {};
      return {
        articleId,
        favorites: Number(row.favorites ?? 0),
        followers: Number(row.followers ?? 0),
        ratingCount: Number(row.ratingCount ?? 0),
        avgRating: row.avgRating === null || row.avgRating === undefined ? null : Number(row.avgRating),
        feedbackCount: Number(row.feedbackCount ?? 0),
        mine,
        feedback: feedback.rows,
      };
    } catch (error: any) {
      throw new DatabaseError(error?.message || "Failed to load engagement");
    }
  }

  /** Partial upsert; omitted fields keep their stored value. */
  static async upsertArticleEngagement(
    articleId: string,
    userId: string,
    patch: { isFavorite?: boolean; isFollowing?: boolean; rating?: number | null }
  ) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const existing = await client.query(
        `SELECT is_favorite, is_following, rating FROM tbl_article_engagement
         WHERE article_id = $1 AND user_id = $2 FOR UPDATE`,
        [articleId, userId]
      );
      const current = existing.rows[0] ?? {
        is_favorite: false,
        is_following: false,
        rating: null,
      };
      const next = {
        isFavorite: patch.isFavorite !== undefined ? patch.isFavorite : current.is_favorite,
        isFollowing: patch.isFollowing !== undefined ? patch.isFollowing : current.is_following,
        rating: patch.rating !== undefined ? patch.rating : current.rating,
      };

      await client.query(
        `INSERT INTO tbl_article_engagement
           (article_id, user_id, is_favorite, is_following, rating, updated_at)
         VALUES ($1, $2, $3, $4, $5, NOW())
         ON CONFLICT (article_id, user_id) DO UPDATE SET
           is_favorite = EXCLUDED.is_favorite,
           is_following = EXCLUDED.is_following,
           rating = EXCLUDED.rating,
           updated_at = NOW()`,
        [articleId, userId, next.isFavorite, next.isFollowing, next.rating]
      );
      await client.query("COMMIT");
      return next;
    } catch (error: any) {
      try {
        await client.query("ROLLBACK");
      } catch {
        /* rollback is best effort */
      }
      throw new DatabaseError(error?.message || "Failed to update engagement");
    } finally {
      client.release();
    }
  }

  static async addArticleFeedback(
    articleId: string,
    userId: string,
    data: { rating?: number | null; comment?: string | null }
  ) {
    try {
      const result = await pool.query(
        `INSERT INTO tbl_article_feedback (article_id, user_id, rating, comment)
         VALUES ($1, $2, $3, $4)
         RETURNING feedback_id AS "feedbackId", rating, comment, created_at AS "createdAt"`,
        [articleId, userId, data.rating ?? null, data.comment?.trim() || null]
      );
      if (data.rating != null) {
        await KnowledgeRepository.upsertArticleEngagement(articleId, userId, {
          rating: data.rating,
        });
      }
      await KnowledgeRepository.auditLog(
        "ARTICLE_FEEDBACK",
        `Feedback submitted for article ID: ${articleId}`,
        userId
      );
      return result.rows[0];
    } catch (error: any) {
      throw new DatabaseError(error?.message || "Failed to save feedback");
    }
  }

  // --- Phase 2C / D4: scheduled publishing -------------------------------

  static async setArticleSchedule(
    articleId: string,
    scheduledAt: string | null,
    userId?: string
  ) {
    try {
      const result = await pool.query(
        `UPDATE tbl_articles_details
            SET scheduled_at = $2::timestamptz,
                modified_date = NOW(),
                modified_by = COALESCE($3::uuid, modified_by)
          WHERE article_id = $1
          RETURNING articles_name, scheduled_at AS "scheduledAt"`,
        [articleId, scheduledAt, userId ?? null]
      );
      const row = result.rows[0];
      if (!row) return null;
      if (userId) {
        await pool.query(
          `INSERT INTO tbl_audit_logs (entity_type, entity_id, action, details, user_id)
           VALUES ('article', $1, $2, $3, $4)`,
          [
            articleId,
            scheduledAt ? "SCHEDULE_ARTICLE" : "CANCEL_SCHEDULE",
            scheduledAt
              ? `Scheduled publication of "${row.articles_name}" for ${new Date(scheduledAt).toISOString()}`
              : `Cancelled scheduled publication of "${row.articles_name}"`,
            userId,
          ]
        );
      }
      return {
        articleId,
        scheduledAt: row.scheduledAt,
        articleName: row.articles_name,
      };
    } catch (error: any) {
      throw new DatabaseError(error?.message || "Failed to schedule publication");
    }
  }

  /** Articles whose schedule is due and which are still not published. */
  static async getDueScheduledArticles(limit = 20) {
    try {
      const result = await pool.query(
        `SELECT article_id AS "articleId", articles_name AS "articleName",
                created_by AS "createdBy", scheduled_at AS "scheduledAt"
         FROM tbl_articles_details
         WHERE scheduled_at IS NOT NULL
           AND scheduled_at <= NOW()
           AND NOT EXISTS (SELECT 1 FROM tbl_article_statuses s
                            WHERE s.workspace_id = tbl_articles_details.workspace_id
                              AND s.status_code = tbl_articles_details.article_status
                              AND s.is_reader_visible AND s.is_active)
           AND COALESCE(is_active, TRUE)
         ORDER BY scheduled_at
         LIMIT $1`,
        [limit]
      );
      return result.rows;
    } catch (error: any) {
      throw new DatabaseError(error?.message || "Failed to load scheduled articles");
    }
  }

  static async clearArticleSchedule(articleId: string) {
    try {
      await pool.query(
        `UPDATE tbl_articles_details SET scheduled_at = NULL WHERE article_id = $1`,
        [articleId]
      );
    } catch (error: any) {
      throw new DatabaseError(error?.message || "Failed to clear schedule");
    }
  }
}

export interface ArticleSeo {
  title: string;
  description: string;
  keywords: string[];
  canonicalUrl: string | null;
  ogImageUrl: string | null;
  noIndex: boolean;
}

export interface ArticleMetadata {
  summary: string;
  tags: string[];
  labels: string[];
  seo: ArticleSeo;
}

export type ArticleMetadataPatch = Partial<Omit<ArticleMetadata, "seo">> & {
  seo?: Partial<ArticleSeo>;
};

/** Trim, lowercase, de-duplicate and cap a tag/label/keyword list. */
function normalizeStringList(value: unknown, max = 20): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of value) {
    if (typeof entry !== "string") continue;
    const normalized = entry.trim().replace(/\s+/g, " ").toLowerCase();
    if (!normalized || normalized.length > 40 || seen.has(normalized)) continue;
    seen.add(normalized);
    out.push(normalized);
    if (out.length >= max) break;
  }
  return out;
}

/** Coerce whatever JSONB is stored into the documented metadata shape. */
function normalizeArticleMetadata(raw: any): ArticleMetadata {
  const source = raw && typeof raw === "object" ? raw : {};
  const seo = source.seo && typeof source.seo === "object" ? source.seo : {};
  return {
    summary: typeof source.summary === "string" ? source.summary.trim() : "",
    tags: normalizeStringList(source.tags),
    labels: normalizeStringList(source.labels),
    seo: {
      title: typeof seo.title === "string" ? seo.title.trim() : "",
      description: typeof seo.description === "string" ? seo.description.trim() : "",
      keywords: normalizeStringList(seo.keywords, 10),
      canonicalUrl:
        typeof seo.canonicalUrl === "string" && seo.canonicalUrl.trim()
          ? seo.canonicalUrl.trim()
          : null,
      ogImageUrl:
        typeof seo.ogImageUrl === "string" && seo.ogImageUrl.trim() ? seo.ogImageUrl.trim() : null,
      noIndex: seo.noIndex === true,
    },
  };
}

/** Escape LIKE metacharacters so a node name is matched literally. */
function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}
