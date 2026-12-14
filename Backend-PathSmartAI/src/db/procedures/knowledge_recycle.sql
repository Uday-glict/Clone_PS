-- Recycle bin for Knowledge Hub (Phase 6)
--
-- Deleting a category cascades its whole subtree (FK ON DELETE CASCADE), so the
-- bin stores a full JSON snapshot of every row that is about to disappear
-- (categories, articles and their versions). A single delete operation is one
-- "batch": restoring any item restores the whole batch.

CREATE TABLE IF NOT EXISTS tbl_knowledge_recycle_bin (
    recycle_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL,
    workspace_id UUID,
    delete_batch UUID NOT NULL DEFAULT gen_random_uuid(),
    entity_type TEXT NOT NULL CHECK (entity_type IN ('category', 'article')),
    entity_id UUID NOT NULL,
    entity_name TEXT NOT NULL,
    entity_status TEXT,
    parent_id UUID,
    payload JSONB NOT NULL,
    deleted_by UUID,
    deleted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_recycle_scope
    ON tbl_knowledge_recycle_bin (product_id, workspace_id, deleted_at DESC);
CREATE INDEX IF NOT EXISTS idx_recycle_batch
    ON tbl_knowledge_recycle_bin (delete_batch);

-- 1. sp_trash_category ------------------------------------------------------
CREATE OR REPLACE PROCEDURE sp_trash_category(
    p_category_id UUID,
    p_user_id UUID
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_batch UUID := gen_random_uuid();
    v_product UUID;
    v_workspace UUID;
    v_name TEXT;
BEGIN
    SELECT product_id, workspace_id, category_name
      INTO v_product, v_workspace, v_name
      FROM tbl_knowledge_categories
     WHERE category_id = p_category_id;

    IF v_product IS NULL THEN
        RAISE EXCEPTION 'Category not found';
    END IF;

    -- Categories in the subtree, root first.
    INSERT INTO tbl_knowledge_recycle_bin
        (product_id, workspace_id, delete_batch, entity_type, entity_id,
         entity_name, entity_status, parent_id, payload, deleted_by)
    WITH RECURSIVE cats AS (
        SELECT category_id
          FROM tbl_knowledge_categories
         WHERE category_id = p_category_id
        UNION ALL
        SELECT c.category_id
          FROM tbl_knowledge_categories c
          JOIN cats ON c.parent_id = cats.category_id
    )
    SELECT c.product_id, c.workspace_id, v_batch, 'category', c.category_id,
           c.category_name, c.status, c.parent_id,
           to_jsonb(c) || jsonb_build_object(
               'categoryVersions',
               COALESCE(
                   (SELECT jsonb_agg(to_jsonb(v))
                      FROM tbl_category_versions v
                     WHERE v.category_id = c.category_id),
                   '[]'::jsonb
               )
           ),
           p_user_id
      FROM tbl_knowledge_categories c
     WHERE c.category_id IN (SELECT category_id FROM cats);

    -- Articles inside those categories (plus article-to-article descendants).
    INSERT INTO tbl_knowledge_recycle_bin
        (product_id, workspace_id, delete_batch, entity_type, entity_id,
         entity_name, entity_status, parent_id, payload, deleted_by)
    WITH RECURSIVE cats AS (
        SELECT category_id
          FROM tbl_knowledge_categories
         WHERE category_id = p_category_id
        UNION ALL
        SELECT c.category_id
          FROM tbl_knowledge_categories c
          JOIN cats ON c.parent_id = cats.category_id
    ), arts AS (
        SELECT a.article_id
          FROM tbl_articles_details a
         WHERE a.category_id IN (SELECT category_id FROM cats)
        UNION ALL
        SELECT a.article_id
          FROM tbl_articles_details a
          JOIN arts ON a.parent_article_id = arts.article_id
    )
    SELECT a.product_id, a.workspace_id, v_batch, 'article', a.article_id,
           a.articles_name, a.article_status,
           COALESCE(a.parent_article_id, a.category_id),
           to_jsonb(a) || jsonb_build_object(
               'articleVersions',
               COALESCE(
                   (SELECT jsonb_agg(to_jsonb(v))
                      FROM tbl_article_versions v
                     WHERE v.article_id = a.article_id),
                   '[]'::jsonb
               )
           ),
           p_user_id
      FROM tbl_articles_details a
     WHERE a.article_id IN (SELECT article_id FROM arts);

    -- Articles do not have an FK back to categories in this schema, so they are
    -- removed explicitly instead of relying on a cascade.
    DELETE FROM tbl_articles_details
     WHERE article_id IN (
         WITH RECURSIVE cats AS (
             SELECT category_id
               FROM tbl_knowledge_categories
              WHERE category_id = p_category_id
             UNION ALL
             SELECT c.category_id
               FROM tbl_knowledge_categories c
               JOIN cats ON c.parent_id = cats.category_id
         ), arts AS (
             SELECT a.article_id
               FROM tbl_articles_details a
              WHERE a.category_id IN (SELECT category_id FROM cats)
             UNION ALL
             SELECT a.article_id
               FROM tbl_articles_details a
               JOIN arts ON a.parent_article_id = arts.article_id
         )
         SELECT article_id FROM arts
     );

    DELETE FROM tbl_knowledge_categories WHERE category_id = p_category_id;

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('TRASH_CATEGORY', 'Moved category to recycle bin: ' || v_name, p_user_id);
END;
$$;

-- 2. sp_trash_article -------------------------------------------------------
CREATE OR REPLACE PROCEDURE sp_trash_article(
    p_article_id UUID,
    p_user_id UUID
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_batch UUID := gen_random_uuid();
    v_product UUID;
    v_workspace UUID;
    v_name TEXT;
BEGIN
    SELECT product_id, workspace_id, articles_name
      INTO v_product, v_workspace, v_name
      FROM tbl_articles_details
     WHERE article_id = p_article_id;

    IF v_product IS NULL THEN
        RAISE EXCEPTION 'Article not found';
    END IF;

    INSERT INTO tbl_knowledge_recycle_bin
        (product_id, workspace_id, delete_batch, entity_type, entity_id,
         entity_name, entity_status, parent_id, payload, deleted_by)
    WITH RECURSIVE arts AS (
        SELECT article_id
          FROM tbl_articles_details
         WHERE article_id = p_article_id
        UNION ALL
        SELECT a.article_id
          FROM tbl_articles_details a
          JOIN arts ON a.parent_article_id = arts.article_id
    )
    SELECT a.product_id, a.workspace_id, v_batch, 'article', a.article_id,
           a.articles_name, a.article_status,
           COALESCE(a.parent_article_id, a.category_id),
           to_jsonb(a) || jsonb_build_object(
               'articleVersions',
               COALESCE(
                   (SELECT jsonb_agg(to_jsonb(v))
                      FROM tbl_article_versions v
                     WHERE v.article_id = a.article_id),
                   '[]'::jsonb
               )
           ),
           p_user_id
      FROM tbl_articles_details a
     WHERE a.article_id IN (SELECT article_id FROM arts);

    DELETE FROM tbl_articles_details WHERE article_id = p_article_id;

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('TRASH_ARTICLE', 'Moved article to recycle bin: ' || v_name, p_user_id);
END;
$$;

-- 3. sp_restore_recycle -----------------------------------------------------
-- Restores the whole delete batch. Parents that are not part of the batch (and
-- no longer exist) fall back to the workspace root instead of blocking the
-- restore, and version rows are re-inserted alongside their entity.
CREATE OR REPLACE PROCEDURE sp_restore_recycle(
    p_recycle_id UUID,
    p_user_id UUID
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_batch UUID;
    v_categories INT := 0;
    v_articles INT := 0;
    v_json JSONB;
BEGIN
    SELECT delete_batch INTO v_batch
      FROM tbl_knowledge_recycle_bin
     WHERE recycle_id = p_recycle_id;

    IF v_batch IS NULL THEN
        RAISE EXCEPTION 'Recycle bin item not found';
    END IF;

    -- Categories (parent links are re-added after every row exists).
    SELECT COALESCE(jsonb_agg((payload - 'categoryVersions') || jsonb_build_object('parent_id', NULL)), '[]'::jsonb)
      INTO v_json
      FROM tbl_knowledge_recycle_bin
     WHERE delete_batch = v_batch AND entity_type = 'category';

    INSERT INTO tbl_knowledge_categories
    SELECT * FROM jsonb_populate_recordset(NULL::tbl_knowledge_categories, v_json)
    ON CONFLICT (category_id) DO NOTHING;
    GET DIAGNOSTICS v_categories = ROW_COUNT;

    UPDATE tbl_knowledge_categories c
       SET parent_id = b.parent_id
      FROM tbl_knowledge_recycle_bin b
     WHERE b.delete_batch = v_batch
       AND b.entity_type = 'category'
       AND c.category_id = b.entity_id
       AND b.parent_id IS NOT NULL
       AND EXISTS (SELECT 1 FROM tbl_knowledge_categories p WHERE p.category_id = b.parent_id);

    -- Articles (category link dropped when that category is gone for good).
    SELECT COALESCE(jsonb_agg(
               (payload - 'articleVersions')
               || jsonb_build_object(
                      'parent_article_id', NULL,
                      'category_id',
                      CASE
                          WHEN payload->>'category_id' IS NULL THEN NULL
                          WHEN EXISTS (
                              SELECT 1 FROM tbl_knowledge_categories c
                               WHERE c.category_id = (payload->>'category_id')::uuid
                          ) THEN payload->'category_id'
                          ELSE NULL
                      END
                  )
           ), '[]'::jsonb)
      INTO v_json
      FROM tbl_knowledge_recycle_bin
     WHERE delete_batch = v_batch AND entity_type = 'article';

    INSERT INTO tbl_articles_details
    SELECT * FROM jsonb_populate_recordset(NULL::tbl_articles_details, v_json)
    ON CONFLICT (article_id) DO NOTHING;
    GET DIAGNOSTICS v_articles = ROW_COUNT;

    UPDATE tbl_articles_details a
       SET parent_article_id = (b.payload->>'parent_article_id')::uuid
      FROM tbl_knowledge_recycle_bin b
     WHERE b.delete_batch = v_batch
       AND b.entity_type = 'article'
       AND a.article_id = b.entity_id
       AND b.payload->>'parent_article_id' IS NOT NULL
       AND EXISTS (
           SELECT 1 FROM tbl_articles_details p
            WHERE p.article_id = (b.payload->>'parent_article_id')::uuid
       );

    -- Versions.
    INSERT INTO tbl_category_versions
    SELECT * FROM jsonb_populate_recordset(
        NULL::tbl_category_versions,
        COALESCE((
            SELECT jsonb_agg(v)
              FROM tbl_knowledge_recycle_bin b,
                   LATERAL jsonb_array_elements(b.payload->'categoryVersions') v
             WHERE b.delete_batch = v_batch AND b.entity_type = 'category'
        ), '[]'::jsonb)
    )
    ON CONFLICT (category_version_id) DO NOTHING;

    INSERT INTO tbl_article_versions
    SELECT * FROM jsonb_populate_recordset(
        NULL::tbl_article_versions,
        COALESCE((
            SELECT jsonb_agg(v)
              FROM tbl_knowledge_recycle_bin b,
                   LATERAL jsonb_array_elements(b.payload->'articleVersions') v
             WHERE b.delete_batch = v_batch AND b.entity_type = 'article'
        ), '[]'::jsonb)
    )
    ON CONFLICT (version_id) DO NOTHING;

    DELETE FROM tbl_knowledge_recycle_bin WHERE delete_batch = v_batch;

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('RESTORE_RECYCLE',
            'Restored from recycle bin: ' || v_categories || ' categories, ' || v_articles || ' articles',
            p_user_id);
END;
$$;

-- 4. sp_purge_recycle (permanent delete of one batch) -----------------------
CREATE OR REPLACE PROCEDURE sp_purge_recycle(
    p_recycle_id UUID,
    p_user_id UUID
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_batch UUID;
    v_count INT;
BEGIN
    SELECT delete_batch INTO v_batch
      FROM tbl_knowledge_recycle_bin
     WHERE recycle_id = p_recycle_id;

    IF v_batch IS NULL THEN
        RAISE EXCEPTION 'Recycle bin item not found';
    END IF;

    DELETE FROM tbl_knowledge_recycle_bin WHERE delete_batch = v_batch;
    GET DIAGNOSTICS v_count = ROW_COUNT;

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('PURGE_RECYCLE', 'Permanently deleted ' || v_count || ' recycled items', p_user_id);
END;
$$;

-- 5. sp_empty_recycle -------------------------------------------------------
CREATE OR REPLACE PROCEDURE sp_empty_recycle(
    p_product_id UUID,
    p_workspace_id UUID,
    p_user_id UUID
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_count INT;
BEGIN
    DELETE FROM tbl_knowledge_recycle_bin
     WHERE product_id = p_product_id
       AND workspace_id IS NOT DISTINCT FROM p_workspace_id;
    GET DIAGNOSTICS v_count = ROW_COUNT;

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('EMPTY_RECYCLE', 'Emptied recycle bin: ' || v_count || ' items', p_user_id);
END;
$$;

-- 6. sp_purge_expired_recycle (retention) -----------------------------------
CREATE OR REPLACE PROCEDURE sp_purge_expired_recycle(
    p_retention_days INT
)
LANGUAGE plpgsql
AS $$
BEGIN
    DELETE FROM tbl_knowledge_recycle_bin
     WHERE deleted_at < now() - (p_retention_days || ' days')::interval;
END;
$$;
