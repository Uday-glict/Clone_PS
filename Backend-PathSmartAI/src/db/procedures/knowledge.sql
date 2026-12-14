-- Tables for Knowledge Hub

CREATE TABLE IF NOT EXISTS tbl_knowledge_categories (
    category_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL,
    category_name TEXT NOT NULL,
    parent_id UUID REFERENCES tbl_knowledge_categories(category_id) ON DELETE CASCADE,
    category_type TEXT NOT NULL,
    status TEXT DEFAULT 'draft',
    version INTEGER DEFAULT 1,
    is_locked BOOLEAN DEFAULT FALSE,
    is_hidden BOOLEAN DEFAULT FALSE,
    order_index INTEGER DEFAULT 0,
    slug TEXT NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tbl_articles_details (
    article_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id UUID NOT NULL REFERENCES tbl_knowledge_categories(category_id) ON DELETE CASCADE,
    product_id UUID NOT NULL,
    articles_name TEXT NOT NULL,
    parent_id UUID REFERENCES tbl_articles_details(article_id) ON DELETE CASCADE,
    status TEXT DEFAULT 'draft',
    version INTEGER DEFAULT 1,
    is_locked BOOLEAN DEFAULT FALSE,
    is_hidden BOOLEAN DEFAULT FALSE,
    order_index INTEGER DEFAULT 0,
    slug TEXT NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tbl_article_versions (
    version_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    article_id UUID NOT NULL REFERENCES tbl_articles_details(article_id) ON DELETE CASCADE,
    content TEXT,
    content_type TEXT,
    version_number INTEGER NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tbl_category_versions (
    version_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id UUID NOT NULL REFERENCES tbl_knowledge_categories(category_id) ON DELETE CASCADE,
    category_name TEXT NOT NULL,
    version_number INTEGER NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Audit Logs: if table exists with different columns, rename to match SP expectations
CREATE TABLE IF NOT EXISTS tbl_audit_logs (
    log_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_type TEXT,
    entity_id UUID,
    action TEXT NOT NULL,
    details TEXT,
    user_id UUID NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Helper function to generate slug
CREATE OR REPLACE FUNCTION fn_generate_slug(title TEXT) RETURNS TEXT AS $$
BEGIN
    RETURN LOWER(REGEXP_REPLACE(REGEXP_REPLACE(title, '[^a-zA-Z0-9\s]', '', 'g'), '\s+', '-', 'g'));
END;
$$ LANGUAGE plpgsql;

-- 1. sp_create_category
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
BEGIN
    v_slug := fn_generate_slug(p_category_name);
    
    INSERT INTO tbl_knowledge_categories (
        product_id, category_name, parent_id, category_type, created_by, slug, order_index
    ) VALUES (
        p_product_id, p_category_name, p_parent_id, p_category_type, p_created_by, v_slug,
        COALESCE((
            SELECT MAX(order_index) + 1
            FROM tbl_knowledge_categories
            WHERE product_id = p_product_id
              AND parent_id IS NOT DISTINCT FROM p_parent_id
        ), 0)
    );

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('CREATE_CATEGORY', 'Created category: ' || p_category_name, p_user_id);
END;
$$;

-- 2. sp_update_category
CREATE OR REPLACE PROCEDURE sp_update_category(
    p_category_id UUID,
    p_category_name TEXT,
    p_user_id UUID
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_old_name TEXT;
    v_current_version INTEGER;
BEGIN
    SELECT category_name, version INTO v_old_name, v_current_version FROM tbl_knowledge_categories WHERE category_id = p_category_id;
    
    -- Create a version before updating
    INSERT INTO tbl_category_versions (category_id, category_name, version_number, created_by)
    VALUES (p_category_id, v_old_name, v_current_version, p_user_id);

    UPDATE tbl_knowledge_categories
    SET category_name = p_category_name,
        version = version + 1,
        slug = fn_generate_slug(p_category_name),
        updated_at = NOW()
    WHERE category_id = p_category_id;

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('UPDATE_CATEGORY', 'Updated category from ' || v_old_name || ' to ' || p_category_name, p_user_id);
END;
$$;

-- 3. sp_publish_category (recursive: category subtree + eligible articles)
--    Live definition lives in knowledge_publish_recursive.sql. Kept here so a
--    fresh database that applies knowledge.sql first gets the same behaviour.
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
    IF fn_workspace_reader_status((SELECT workspace_id FROM tbl_knowledge_categories WHERE category_id = p_category_id)) IS NULL THEN
        RAISE EXCEPTION 'This workspace has no Reader Site status yet. Add one in Manage Docs > Manage statuses before publishing.';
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

-- 4. sp_get_category_versions
CREATE OR REPLACE PROCEDURE sp_get_category_versions(
    p_category_id UUID,
    INOUT o_result JSONB DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
BEGIN
    SELECT jsonb_agg(t) INTO o_result
    FROM (
        SELECT * FROM tbl_category_versions 
        WHERE category_id = p_category_id 
        ORDER BY version_number DESC
    ) t;
END;
$$;

-- 5. sp_restore_category_version
CREATE OR REPLACE PROCEDURE sp_restore_category_version(
    p_category_id UUID,
    p_version_number INTEGER,
    p_user_id UUID
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_restored_name TEXT;
BEGIN
    SELECT category_name INTO v_restored_name 
    FROM tbl_category_versions 
    WHERE category_id = p_category_id AND version_number = p_version_number;

    IF v_restored_name IS NOT NULL THEN
        UPDATE tbl_knowledge_categories
        SET category_name = v_restored_name,
            version = version + 1,
            slug = fn_generate_slug(v_restored_name),
            updated_at = NOW()
        WHERE category_id = p_category_id;

        INSERT INTO tbl_audit_logs (action, details, user_id)
        VALUES ('RESTORE_CATEGORY', 'Restored category version: ' || p_version_number, p_user_id);
    END IF;
END;
$$;

-- 6. sp_create_article (supports article-to-article nesting via parent_article_id)
-- Returns the new article id via INOUT p_article_id (CALL result row)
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
DECLARE v_slug TEXT;
BEGIN
    v_slug := fn_generate_slug(p_article_name);

    -- parent_article_id may only reference an existing article; clear it otherwise
    -- (NULL-safe: SELECT INTO leaves NULL when no row matches, so use NOT EXISTS)
    IF p_parent_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM tbl_articles_details WHERE article_id = p_parent_id
    ) THEN
        p_parent_id := NULL;
    END IF;

    INSERT INTO tbl_articles_details (
        category_id, product_id, articles_name, parent_article_id, created_by, slug, article_status, order_index
    ) VALUES (
        p_category_id, p_product_id, p_article_name, p_parent_id, p_created_by, v_slug,
        fn_workspace_working_status((SELECT workspace_id FROM tbl_knowledge_categories WHERE category_id = p_category_id)),
        COALESCE((
            SELECT MAX(order_index) + 1
            FROM tbl_articles_details
            WHERE product_id = p_product_id
              AND category_id IS NOT DISTINCT FROM p_category_id
              AND parent_article_id IS NOT DISTINCT FROM p_parent_id
        ), 0)
    ) RETURNING article_id INTO p_article_id;

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('CREATE_ARTICLE', 'Created article: ' || p_article_name, p_user_id);
END;
$$;

-- 7. sp_update_article_content
CREATE OR REPLACE PROCEDURE sp_update_article_content(
    p_article_id UUID,
    p_article_name TEXT,
    p_content TEXT,
    p_content_type TEXT,
    p_user_id UUID,
    p_source_pdf_url TEXT DEFAULT NULL,
    p_source_pdf_name TEXT DEFAULT NULL,
    p_page_count INTEGER DEFAULT NULL,
    p_pdf_headings TEXT DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_version_number INTEGER;
    v_new_version_id UUID;
BEGIN
    SELECT COALESCE(MAX(version_number), 0) + 1 INTO v_version_number
    FROM tbl_article_versions WHERE article_id = p_article_id;

    INSERT INTO tbl_article_versions (
        article_id, articles_name, article_content, article_content_type, version_number, created_by
    ) VALUES (
        p_article_id, p_article_name, p_content, p_content_type, v_version_number, p_user_id
    )
    RETURNING version_id INTO v_new_version_id;

    -- COALESCE keeps a previously imported source PDF when the caller omits the
    -- fields (normal content edits must never wipe the PDF reference).
    UPDATE tbl_articles_details
    SET articles_name = p_article_name,
        slug = fn_generate_slug(p_article_name),
        draft_version_id = v_new_version_id,
        source_pdf_url  = COALESCE(p_source_pdf_url, source_pdf_url),
        source_pdf_name = COALESCE(p_source_pdf_name, source_pdf_name),
        page_count      = COALESCE(p_page_count, page_count),
        pdf_headings    = COALESCE(p_pdf_headings, pdf_headings),
        modified_by = p_user_id,
        modified_date = NOW(),
        last_saved_at = NOW()
    WHERE article_id = p_article_id;

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('UPDATE_ARTICLE', 'Updated article content for: ' || p_article_name, p_user_id);
END;
$$;

-- 8. sp_get_article_details
-- p_status='published' returns the published version snapshot (Reader View);
-- any other value returns the draft version (editor default).
CREATE OR REPLACE PROCEDURE sp_get_article_details(
    p_article_id UUID,
    p_status TEXT DEFAULT 'draft',
    INOUT o_result JSONB DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
BEGIN
    SELECT row_to_json(t)::jsonb INTO o_result
    FROM (
        SELECT a.*, v.article_content as content, v.article_content_type as content_type
        FROM tbl_articles_details a
        LEFT JOIN tbl_article_versions v ON a.article_id = v.article_id
          AND v.version_id = CASE WHEN p_status = 'published'
                                  THEN COALESCE(a.published_version_id, a.draft_version_id)
                                  ELSE a.draft_version_id END
        WHERE a.article_id = p_article_id
    ) t;
END;
$$;

-- 8b. sp_get_article_versions
CREATE OR REPLACE PROCEDURE sp_get_article_versions(
    p_article_id UUID,
    p_status TEXT DEFAULT NULL,
    INOUT o_result JSONB DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
BEGIN
    SELECT jsonb_agg(t) INTO o_result
    FROM (
        SELECT version_id, article_id, version_number, article_content_type as content_type, created_by, created_date as created_at
        FROM tbl_article_versions
        WHERE article_id = p_article_id
          -- Versions are history records, not hierarchy nodes. Draft and
          -- published editor requests must both see the article history.
          AND (p_status IS NULL OR p_status IN ('all', 'draft', 'published'))
        ORDER BY version_number DESC
    ) t;
    IF o_result IS NULL THEN o_result := '[]'::jsonb; END IF;
END;
$$;

-- 8c. sp_get_article_version_content
CREATE OR REPLACE PROCEDURE sp_get_article_version_content(
    p_article_id UUID,
    p_version_id UUID,
    INOUT o_result JSONB DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
BEGIN
    SELECT row_to_json(t)::jsonb INTO o_result
    FROM (
        SELECT version_id, article_id, version_number, article_content as content, article_content_type as content_type, created_by, created_date as created_at
        FROM tbl_article_versions
        WHERE article_id = p_article_id AND version_id = p_version_id
    ) t;
END;
$$;

-- 9. sp_restore_article_version (by version_number)
CREATE OR REPLACE PROCEDURE sp_restore_article_version(
    p_article_id UUID,
    p_version_number INTEGER,
    p_user_id UUID
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_restored_content TEXT;
    v_restored_type TEXT;
    v_new_version_id UUID;
    v_next_version INTEGER;
BEGIN
    SELECT article_content, article_content_type INTO v_restored_content, v_restored_type
    FROM tbl_article_versions
    WHERE article_id = p_article_id AND version_number = p_version_number;

    IF v_restored_content IS NOT NULL THEN
        SELECT COALESCE(MAX(version_number), 0) + 1 INTO v_next_version
        FROM tbl_article_versions WHERE article_id = p_article_id;
        INSERT INTO tbl_article_versions (article_id, articles_name, article_content, article_content_type, version_number, created_by)
        SELECT p_article_id, articles_name, v_restored_content, v_restored_type, v_next_version, p_user_id
        FROM tbl_articles_details WHERE article_id = p_article_id
        RETURNING version_id INTO v_new_version_id;

        UPDATE tbl_articles_details
        SET draft_version_id = v_new_version_id,
            article_status = fn_workspace_working_status((SELECT workspace_id FROM tbl_articles_details WHERE article_id = p_article_id)),
            last_saved_at = NOW(),
            modified_by = p_user_id,
            modified_date = NOW()
        WHERE article_id = p_article_id;

        INSERT INTO tbl_audit_logs (action, details, user_id)
        VALUES ('RESTORE_ARTICLE', 'Restored article version: ' || p_version_number, p_user_id);
    END IF;
END;
$$;

-- 9b. sp_restore_article_version (by version_id UUID)
CREATE OR REPLACE PROCEDURE sp_restore_article_version(
    p_article_id UUID,
    p_version_id UUID,
    p_user_id UUID,
    INOUT o_result JSONB DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_restored_content TEXT;
    v_restored_type TEXT;
    v_version_number INTEGER;
    v_new_version_id UUID;
    v_next_version INTEGER;
BEGIN
    SELECT article_content, article_content_type, version_number INTO v_restored_content, v_restored_type, v_version_number
    FROM tbl_article_versions
    WHERE article_id = p_article_id AND version_id = p_version_id;

    IF v_restored_content IS NOT NULL THEN
        SELECT COALESCE(MAX(version_number), 0) + 1 INTO v_next_version
        FROM tbl_article_versions WHERE article_id = p_article_id;
        INSERT INTO tbl_article_versions (article_id, articles_name, article_content, article_content_type, version_number, created_by)
        SELECT p_article_id, articles_name, v_restored_content, v_restored_type, v_next_version, p_user_id
        FROM tbl_articles_details WHERE article_id = p_article_id
        RETURNING version_id INTO v_new_version_id;

        UPDATE tbl_articles_details
        SET draft_version_id = v_new_version_id,
            article_status = fn_workspace_working_status((SELECT workspace_id FROM tbl_articles_details WHERE article_id = p_article_id)),
            last_saved_at = NOW(),
            modified_by = p_user_id,
            modified_date = NOW()
        WHERE article_id = p_article_id;

        INSERT INTO tbl_audit_logs (action, details, user_id)
        VALUES ('RESTORE_ARTICLE', 'Restored article version: ' || v_version_number, p_user_id);

        o_result := jsonb_build_object('success', true, 'message', 'Version restored');
    ELSE
        o_result := jsonb_build_object('success', false, 'message', 'Version not found');
    END IF;
END;
$$;

-- 10. sp_publish_article
CREATE OR REPLACE PROCEDURE sp_publish_article(
    p_article_id UUID,
    p_user_id UUID
)
LANGUAGE plpgsql
AS $$
BEGIN
    IF fn_workspace_reader_status((SELECT workspace_id FROM tbl_articles_details WHERE article_id = p_article_id)) IS NULL THEN
        RAISE EXCEPTION 'This workspace has no Reader Site status yet. Add one in Manage Docs > Manage statuses before publishing.';
    END IF;
    UPDATE tbl_articles_details
    SET article_status = fn_workspace_reader_status(workspace_id),
        published_version_id = draft_version_id,
        published_by = p_user_id,
        published_date = NOW(),
        modified_date = NOW()
    WHERE article_id = p_article_id;

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('PUBLISH_ARTICLE', 'Published article ID: ' || p_article_id, p_user_id);
END;
$$;

-- 11. sp_get_category_root_nodes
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
        SELECT category_id as id, category_name as name, 'category' as type, order_index, status, version, is_locked, is_hidden, is_pinned, slug, NULL::text as source_pdf_url
        FROM tbl_knowledge_categories
        WHERE product_id = p_product_id AND parent_id IS NULL
          AND (p_status IS NULL OR p_status = 'all' OR status = p_status)
        UNION ALL
        SELECT article_id as id, articles_name as name, 'article' as type, order_index, article_status as status, 1 as version, is_locked, (NOT article_hide_show) as is_hidden, is_pinned, slug, source_pdf_url
        FROM tbl_articles_details
        WHERE product_id = p_product_id AND category_id IS NULL
          AND (p_status IS NULL OR p_status = 'all' OR article_status = p_status)
        ORDER BY order_index ASC
    ) t;
END;
$$;

-- 12. sp_get_full_hierarchy
CREATE OR REPLACE PROCEDURE sp_get_full_hierarchy(
    p_product_id UUID,
    INOUT o_result JSONB DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
BEGIN
    WITH RECURSIVE category_hierarchy AS (
        -- Root categories
        SELECT category_id as id, category_name as name, 'category' as type, parent_id, order_index, status, slug, NULL::text as source_pdf_url
        FROM tbl_knowledge_categories
        WHERE product_id = p_product_id AND parent_id IS NULL
        UNION ALL
        -- Category children
        SELECT c.category_id, c.category_name, 'category', c.parent_id, c.order_index, c.status, c.slug, NULL::text
        FROM tbl_knowledge_categories c
        JOIN category_hierarchy h ON c.parent_id = h.id
    )
    SELECT jsonb_agg(t ORDER BY t.order_index ASC, t.type ASC, t.id ASC) INTO o_result FROM (
        -- All categories in hierarchy
        SELECT * FROM category_hierarchy
        -- Articles under categories (parent = category_id)
        UNION ALL
        SELECT a.article_id as id, a.articles_name as name, 'article' as type, a.category_id as parent_id, a.order_index, a.article_status as status, a.slug, a.source_pdf_url
        FROM tbl_articles_details a
        WHERE a.product_id = p_product_id AND a.parent_article_id IS NULL
        -- Articles under articles (parent_article_id nesting)
        UNION ALL
        SELECT a.article_id as id, a.articles_name as name, 'article' as type, a.parent_article_id as parent_id, a.order_index, a.article_status as status, a.slug, a.source_pdf_url
        FROM tbl_articles_details a
        WHERE a.product_id = p_product_id AND a.parent_article_id IS NOT NULL
    ) t;
    IF o_result IS NULL THEN o_result := '[]'::jsonb; END IF;
END;
$$;

-- 13. sp_reorder_nodes lives in knowledge_visibility_lock_pin.sql.
-- (A duplicate definition here used unquoted v_node.orderIndex, which folds to
-- lowercase and fails at runtime. Keep this single source of truth only.)

-- 14. sp_move_node (supports article-to-article nesting)
CREATE OR REPLACE PROCEDURE sp_move_node(
    p_id UUID,
    p_type TEXT,
    p_new_parent_id UUID,
    p_user_id UUID
)
LANGUAGE plpgsql
AS $$
BEGIN
    IF p_type = 'category' THEN
        -- Prevent circular reference
        IF p_new_parent_id IS NOT NULL AND p_id = p_new_parent_id THEN
            RAISE EXCEPTION 'Cannot move category to itself';
        END IF;
        
        UPDATE tbl_knowledge_categories
        SET parent_id = p_new_parent_id,
            updated_at = NOW()
        WHERE category_id = p_id;
    ELSE
        -- Check if new parent is a category or article
        IF p_new_parent_id IS NOT NULL AND EXISTS (SELECT 1 FROM tbl_articles_details WHERE article_id = p_new_parent_id) THEN
            UPDATE tbl_articles_details
            SET parent_article_id = p_new_parent_id,
                modified_date = NOW(),
                modified_by = p_user_id
            WHERE article_id = p_id;
        ELSE
            UPDATE tbl_articles_details
            SET category_id = p_new_parent_id,
                parent_article_id = NULL,
                modified_date = NOW(),
                modified_by = p_user_id
            WHERE article_id = p_id;
        END IF;
    END IF;

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('MOVE_NODE', 'Moved ' || p_type || ' ID: ' || p_id || ' to parent: ' || COALESCE(p_new_parent_id::text, 'root'), p_user_id);
END;
$$;

-- Additional: sp_get_child_nodes (referenced in existing code)
-- Supports both category children (by parent_id) and article children (by parent_article_id for article-to-article,
-- or by category_id for articles under categories)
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
        SELECT category_id as id, category_name as name, 'category' as type, order_index, status, version, is_locked, is_hidden, is_pinned, slug, NULL::text as source_pdf_url
        FROM tbl_knowledge_categories
        WHERE parent_id = p_parent_id
        UNION ALL
        -- Article children (by parent_article_id - article-to-article nesting)
        SELECT article_id as id, articles_name as name, 'article' as type, order_index, article_status as status, 1 as version, is_locked, (NOT article_hide_show) as is_hidden, is_pinned, slug, source_pdf_url
        FROM tbl_articles_details
        WHERE parent_article_id = p_parent_id
        UNION ALL
        -- Article children (by category_id - articles under categories)
        SELECT article_id as id, articles_name as name, 'article' as type, order_index, article_status as status, 1 as version, is_locked, (NOT article_hide_show) as is_hidden, is_pinned, slug, source_pdf_url
        FROM tbl_articles_details
        WHERE category_id = p_parent_id AND parent_article_id IS NULL
        ORDER BY order_index ASC
    ) t;
    IF o_result IS NULL THEN o_result := '[]'::jsonb; END IF;
END;
$$;

-- 15. sp_delete_category
CREATE OR REPLACE PROCEDURE sp_delete_category(
    p_category_id UUID,
    p_user_id UUID
)
LANGUAGE plpgsql
AS $$
BEGIN
    DELETE FROM tbl_knowledge_categories WHERE category_id = p_category_id;
    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('DELETE_CATEGORY', 'Deleted category ID: ' || p_category_id, p_user_id);
END;
$$;

-- 16. sp_delete_article
CREATE OR REPLACE PROCEDURE sp_delete_article(
    p_article_id UUID,
    p_user_id UUID
)
LANGUAGE plpgsql
AS $$
BEGIN
    DELETE FROM tbl_articles_details WHERE article_id = p_article_id;
    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('DELETE_ARTICLE', 'Deleted article ID: ' || p_article_id, p_user_id);
END;
$$;

-- Audit Log procedure
CREATE OR REPLACE PROCEDURE sp_audit_log(
    p_action TEXT,
    p_details TEXT,
    p_user_id UUID
)
LANGUAGE plpgsql
AS $$
BEGIN
    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES (p_action, p_details, p_user_id);
END;
$$;
