-- 2026-09-27 — Hide/Show, Lock, Pin, Category publish snapshot
-- Applied manually: psql -U postgres -d pathsmart_ai -f knowledge_visibility_lock_pin.sql

-- 1. Pin columns (Featured on Dashboard) for articles AND categories
ALTER TABLE tbl_articles_details
  ADD COLUMN IF NOT EXISTS order_index INTEGER NOT NULL DEFAULT 0;

ALTER TABLE tbl_articles_details
  ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE tbl_knowledge_categories
  ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN NOT NULL DEFAULT false;

-- Backfill stable initial article order without changing category order.
WITH ranked_articles AS (
  SELECT article_id,
         ROW_NUMBER() OVER (
           PARTITION BY product_id, category_id, parent_article_id
           ORDER BY created_date NULLS LAST, article_id
         ) - 1 AS new_order_index
  FROM tbl_articles_details
)
UPDATE tbl_articles_details a
SET order_index = r.new_order_index
FROM ranked_articles r
WHERE r.article_id = a.article_id;

-- 2. sp_publish_category — recursive category publish.
--    Live definition lives in knowledge_publish_recursive.sql. Kept here so a
--    database that applies this file after knowledge.sql gets the recursive
--    behaviour too.
CREATE OR REPLACE PROCEDURE sp_publish_category(
    p_category_id UUID,
    p_user_id UUID
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_category_count INTEGER := 0;
    v_article_count INTEGER := 0;
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM tbl_knowledge_categories WHERE category_id = p_category_id
    ) THEN
        RAISE EXCEPTION 'Category % not found', p_category_id;
    END IF;

    WITH RECURSIVE subtree AS (
        SELECT category_id
          FROM tbl_knowledge_categories
         WHERE category_id = p_category_id
        UNION
        SELECT c.category_id
          FROM tbl_knowledge_categories c
          JOIN subtree s ON c.parent_id = s.category_id
         WHERE c.status <> 'archived'
    )
    INSERT INTO tbl_category_versions
        (category_version_id, category_id, category_name, category_type,
         category_hide_show, version_number, version_status, created_by, created_date)
    SELECT gen_random_uuid(), c.category_id, c.category_name, c.category_type,
           NOT c.is_hidden, COALESCE(c.version, 0), 'published', p_user_id, NOW()
      FROM tbl_knowledge_categories c
      JOIN subtree s ON s.category_id = c.category_id;

    GET DIAGNOSTICS v_category_count = ROW_COUNT;

    WITH RECURSIVE subtree AS (
        SELECT category_id
          FROM tbl_knowledge_categories
         WHERE category_id = p_category_id
        UNION
        SELECT c.category_id
          FROM tbl_knowledge_categories c
          JOIN subtree s ON c.parent_id = s.category_id
         WHERE c.status <> 'archived'
    )
    UPDATE tbl_knowledge_categories c
       SET status = 'published',
           version = COALESCE(c.version, 0) + 1,
           updated_at = NOW()
     WHERE c.category_id IN (SELECT category_id FROM subtree);

    WITH RECURSIVE subtree AS (
        SELECT category_id
          FROM tbl_knowledge_categories
         WHERE category_id = p_category_id
        UNION
        SELECT c.category_id
          FROM tbl_knowledge_categories c
          JOIN subtree s ON c.parent_id = s.category_id
         WHERE c.status <> 'archived'
    ),
    article_tree AS (
        SELECT a.article_id
          FROM tbl_articles_details a
         WHERE a.category_id IN (SELECT category_id FROM subtree)
           AND a.parent_article_id IS NULL
           AND a.is_active = true
           AND NOT EXISTS (SELECT 1 FROM tbl_article_statuses s WHERE s.workspace_id = a.workspace_id AND s.status_code = a.article_status AND s.is_archived)
        UNION
        SELECT child.article_id
          FROM tbl_articles_details child
          JOIN article_tree parent ON child.parent_article_id = parent.article_id
         WHERE child.is_active = true
           AND NOT EXISTS (SELECT 1 FROM tbl_article_statuses s WHERE s.workspace_id = child.workspace_id AND s.status_code = child.article_status AND s.is_archived)
    ),
    published_articles AS (
        UPDATE tbl_articles_details a
           SET article_status = fn_workspace_reader_status(a.workspace_id),
               published_version_id = a.draft_version_id,
               published_by = p_user_id,
               published_date = NOW(),
               modified_date = NOW()
         WHERE a.article_id IN (SELECT article_id FROM article_tree)
           AND a.draft_version_id IS NOT NULL
        RETURNING a.article_id
    )
    INSERT INTO tbl_audit_logs (action, details, user_id)
    SELECT 'PUBLISH_ARTICLE', 'Published article ID: ' || article_id, p_user_id
      FROM published_articles;

    GET DIAGNOSTICS v_article_count = ROW_COUNT;

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES (
        'PUBLISH_CATEGORY',
        'Published category ID: ' || p_category_id ||
        ' (' || v_category_count || ' categories, ' || v_article_count || ' articles)',
        p_user_id
    );
END;
$$;

-- 3. sp_get_category_root_nodes — expose is_pinned (live definition + pin column)
CREATE OR REPLACE PROCEDURE sp_get_category_root_nodes(
    p_product_id UUID,
    p_status TEXT DEFAULT NULL,
    INOUT o_result JSONB DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
BEGIN
    SELECT jsonb_agg(t ORDER BY t.order_index ASC, t.type ASC, t.id ASC) INTO o_result
    FROM (
        SELECT category_id as id, category_name as name, 'category' as type, order_index, status, version, is_locked, is_hidden, is_pinned, slug
        FROM tbl_knowledge_categories
        WHERE product_id = p_product_id AND parent_id IS NULL
          AND (p_status IS NULL OR p_status = 'all' OR status = p_status)
        UNION ALL
        SELECT article_id as id, articles_name as name, 'article' as type, order_index, article_status as status, 1 as version, is_locked, (NOT article_hide_show) as is_hidden, is_pinned, slug
        FROM tbl_articles_details
        WHERE product_id = p_product_id AND category_id IS NULL
          AND (p_status IS NULL OR p_status = 'all' OR article_status = p_status)
        ORDER BY order_index ASC, type ASC, id ASC
    ) t;
END;
$$;

-- 4. sp_get_child_nodes — expose is_pinned (live definition + pin column)
CREATE OR REPLACE PROCEDURE sp_get_child_nodes(
    p_parent_id UUID,
    INOUT o_result JSONB DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
BEGIN
    SELECT jsonb_agg(t ORDER BY t.order_index ASC, t.type ASC, t.id ASC) INTO o_result
    FROM (
        -- Category children (by parent_id)
        SELECT category_id as id, category_name as name, 'category' as type, order_index, status, version, is_locked, is_hidden, is_pinned, slug
        FROM tbl_knowledge_categories
        WHERE parent_id = p_parent_id
        UNION ALL
        -- Article children (by parent_article_id - article-to-article nesting)
        SELECT article_id as id, articles_name as name, 'article' as type, order_index, article_status as status, 1 as version, is_locked, (NOT article_hide_show) as is_hidden, is_pinned, slug
        FROM tbl_articles_details
        WHERE parent_article_id = p_parent_id
        UNION ALL
        -- Article children (by category_id - articles under categories)
        SELECT article_id as id, articles_name as name, 'article' as type, order_index, article_status as status, 1 as version, is_locked, (NOT article_hide_show) as is_hidden, is_pinned, slug
        FROM tbl_articles_details
        WHERE category_id = p_parent_id AND parent_article_id IS NULL
        ORDER BY order_index ASC, type ASC, id ASC
    ) t;
    IF o_result IS NULL THEN o_result := '[]'::jsonb; END IF;
END;
$$;

-- 5. sp_reorder_nodes — preserve the camelCase API field name from JSON.
CREATE OR REPLACE PROCEDURE sp_reorder_nodes(
    p_nodes JSONB,
    p_user_id UUID
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_node RECORD;
BEGIN
    FOR v_node IN
        SELECT * FROM jsonb_to_recordset(p_nodes) AS x(id UUID, type TEXT, "orderIndex" INTEGER)
    LOOP
        IF v_node.type = 'category' THEN
            UPDATE tbl_knowledge_categories
            SET order_index = v_node."orderIndex"
            WHERE category_id = v_node.id;
        ELSE
            UPDATE tbl_articles_details
            SET order_index = v_node."orderIndex"
            WHERE article_id = v_node.id;
        END IF;
    END LOOP;

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('REORDER_NODES', 'Reordered nodes', p_user_id);
END;
$$;

-- 6. Create nodes at the end of their sibling list.
CREATE OR REPLACE PROCEDURE sp_create_category(
    p_user_id UUID,
    p_product_id UUID,
    p_category_name TEXT,
    p_parent_id UUID,
    p_category_type TEXT,
    p_created_by UUID
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_slug TEXT;
    v_order_index INTEGER;
BEGIN
    IF p_parent_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM tbl_knowledge_categories
        WHERE category_id = p_parent_id AND product_id = p_product_id
    ) THEN
        RAISE EXCEPTION 'Parent category does not belong to this product';
    END IF;

    SELECT COALESCE(MAX(order_index) + 1, 0) INTO v_order_index
    FROM tbl_knowledge_categories
    WHERE product_id = p_product_id
      AND parent_id IS NOT DISTINCT FROM p_parent_id;

    v_slug := fn_generate_slug(p_category_name);
    INSERT INTO tbl_knowledge_categories
      (product_id, category_name, parent_id, category_type, created_by, slug, order_index)
    VALUES
      (p_product_id, p_category_name, p_parent_id, p_category_type, p_created_by, v_slug, v_order_index);

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('CREATE_CATEGORY', 'Created category: ' || p_category_name, p_user_id);
END;
$$;

CREATE OR REPLACE PROCEDURE sp_create_article(
    p_user_id UUID,
    p_product_id UUID,
    p_category_id UUID,
    p_parent_id UUID,
    p_article_name TEXT,
    p_created_by UUID,
    INOUT p_article_id UUID DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_slug TEXT;
    v_order_index INTEGER;
    v_parent_category_id UUID;
BEGIN
    IF p_category_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM tbl_knowledge_categories
        WHERE category_id = p_category_id AND product_id = p_product_id
    ) THEN
        RAISE EXCEPTION 'Parent category does not belong to this product';
    END IF;

    IF p_parent_id IS NOT NULL THEN
        SELECT category_id INTO v_parent_category_id
        FROM tbl_articles_details
        WHERE article_id = p_parent_id AND product_id = p_product_id;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'Parent article does not belong to this product';
        END IF;
        IF p_category_id IS DISTINCT FROM v_parent_category_id THEN
            RAISE EXCEPTION 'Sub-article category must match its parent article category';
        END IF;
    END IF;

    SELECT COALESCE(MAX(order_index) + 1, 0) INTO v_order_index
    FROM tbl_articles_details
    WHERE product_id = p_product_id
      AND category_id IS NOT DISTINCT FROM p_category_id
      AND parent_article_id IS NOT DISTINCT FROM p_parent_id;

    v_slug := fn_generate_slug(p_article_name);
    INSERT INTO tbl_articles_details
      (category_id, product_id, articles_name, parent_article_id, created_by, slug, article_status, order_index)
    VALUES
      (p_category_id, p_product_id, p_article_name, p_parent_id, p_created_by, v_slug, 'draft', v_order_index)
    RETURNING article_id INTO p_article_id;

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('CREATE_ARTICLE', 'Created article: ' || p_article_name, p_user_id);
END;
$$;

-- 7. Move nodes only within a valid product hierarchy and reject cycles.
CREATE OR REPLACE PROCEDURE sp_move_node(
    p_id UUID,
    p_type TEXT,
    p_new_parent_id UUID,
    p_user_id UUID
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_product_id UUID;
    v_parent_product_id UUID;
    v_parent_category_id UUID;
BEGIN
    IF p_type = 'category' THEN
        SELECT product_id INTO v_product_id
        FROM tbl_knowledge_categories WHERE category_id = p_id;
        IF NOT FOUND THEN RAISE EXCEPTION 'Category not found'; END IF;

        IF p_new_parent_id IS NOT NULL THEN
            SELECT product_id INTO v_parent_product_id
            FROM tbl_knowledge_categories WHERE category_id = p_new_parent_id;
            IF NOT FOUND OR v_parent_product_id IS DISTINCT FROM v_product_id THEN
                RAISE EXCEPTION 'Destination parent category is invalid';
            END IF;
            IF p_id = p_new_parent_id THEN
                RAISE EXCEPTION 'Cannot move category to itself';
            END IF;
            IF EXISTS (
                WITH RECURSIVE descendants AS (
                    SELECT category_id FROM tbl_knowledge_categories WHERE category_id = p_id
                    UNION ALL
                    SELECT c.category_id
                    FROM tbl_knowledge_categories c
                    JOIN descendants d ON c.parent_id = d.category_id
                )
                SELECT 1 FROM descendants WHERE category_id = p_new_parent_id
            ) THEN
                RAISE EXCEPTION 'Cannot move category into its descendant';
            END IF;
        END IF;

        UPDATE tbl_knowledge_categories
        SET parent_id = p_new_parent_id, updated_at = NOW()
        WHERE category_id = p_id;
    ELSIF p_type = 'article' THEN
        SELECT product_id INTO v_product_id
        FROM tbl_articles_details WHERE article_id = p_id;
        IF NOT FOUND THEN RAISE EXCEPTION 'Article not found'; END IF;

        IF p_new_parent_id IS NULL THEN
            UPDATE tbl_articles_details
            SET category_id = NULL, parent_article_id = NULL, modified_date = NOW(), modified_by = p_user_id
            WHERE article_id = p_id;
            WITH RECURSIVE descendants AS (
                SELECT article_id FROM tbl_articles_details WHERE parent_article_id = p_id
                UNION ALL
                SELECT a.article_id FROM tbl_articles_details a
                JOIN descendants d ON a.parent_article_id = d.article_id
            )
            UPDATE tbl_articles_details a SET category_id = NULL, modified_date = NOW(), modified_by = p_user_id
            FROM descendants d WHERE a.article_id = d.article_id;
        ELSIF EXISTS (SELECT 1 FROM tbl_articles_details WHERE article_id = p_new_parent_id) THEN
            SELECT product_id, category_id INTO v_parent_product_id, v_parent_category_id
            FROM tbl_articles_details WHERE article_id = p_new_parent_id;
            IF v_parent_product_id IS DISTINCT FROM v_product_id THEN
                RAISE EXCEPTION 'Destination parent article is invalid';
            END IF;
            IF p_id = p_new_parent_id THEN
                RAISE EXCEPTION 'Cannot move article to itself';
            END IF;
            IF EXISTS (
                WITH RECURSIVE descendants AS (
                    SELECT article_id FROM tbl_articles_details WHERE article_id = p_id
                    UNION ALL
                    SELECT a.article_id
                    FROM tbl_articles_details a
                    JOIN descendants d ON a.parent_article_id = d.article_id
                )
                SELECT 1 FROM descendants WHERE article_id = p_new_parent_id
            ) THEN
                RAISE EXCEPTION 'Cannot move article into its descendant';
            END IF;
            UPDATE tbl_articles_details
            SET category_id = v_parent_category_id, parent_article_id = p_new_parent_id,
                modified_date = NOW(), modified_by = p_user_id
            WHERE article_id = p_id;
            WITH RECURSIVE descendants AS (
                SELECT article_id FROM tbl_articles_details WHERE parent_article_id = p_id
                UNION ALL
                SELECT a.article_id FROM tbl_articles_details a
                JOIN descendants d ON a.parent_article_id = d.article_id
            )
            UPDATE tbl_articles_details a SET category_id = v_parent_category_id, modified_date = NOW(), modified_by = p_user_id
            FROM descendants d WHERE a.article_id = d.article_id;
        ELSE
            SELECT product_id INTO v_parent_product_id
            FROM tbl_knowledge_categories WHERE category_id = p_new_parent_id;
            IF NOT FOUND OR v_parent_product_id IS DISTINCT FROM v_product_id THEN
                RAISE EXCEPTION 'Destination category is invalid';
            END IF;
            UPDATE tbl_articles_details
            SET category_id = p_new_parent_id, parent_article_id = NULL,
                modified_date = NOW(), modified_by = p_user_id
            WHERE article_id = p_id;
            WITH RECURSIVE descendants AS (
                SELECT article_id FROM tbl_articles_details WHERE parent_article_id = p_id
                UNION ALL
                SELECT a.article_id FROM tbl_articles_details a
                JOIN descendants d ON a.parent_article_id = d.article_id
            )
            UPDATE tbl_articles_details a SET category_id = p_new_parent_id, modified_date = NOW(), modified_by = p_user_id
            FROM descendants d WHERE a.article_id = d.article_id;
        END IF;
    ELSE
        RAISE EXCEPTION 'Unsupported node type';
    END IF;

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('MOVE_NODE', 'Moved ' || p_type || ' ID: ' || p_id, p_user_id);
END;
$$;
