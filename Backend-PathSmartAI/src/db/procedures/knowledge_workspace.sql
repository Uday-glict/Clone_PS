-- Knowledge workspace context migration.
-- Expand -> backfill -> enforce. Safe to re-run.

CREATE TABLE IF NOT EXISTS tbl_knowledge_workspaces (
    workspace_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES tbl_products(id) ON DELETE CASCADE,
    workspace_name TEXT NOT NULL,
    workspace_status TEXT NOT NULL DEFAULT 'active',
    created_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (product_id, workspace_id)
);

ALTER TABLE tbl_knowledge_categories
    ADD COLUMN IF NOT EXISTS workspace_id UUID;

ALTER TABLE tbl_articles_details
    ADD COLUMN IF NOT EXISTS workspace_id UUID;

-- Existing content receives one backend-owned workspace per product.
INSERT INTO tbl_knowledge_workspaces (product_id, workspace_name)
SELECT p.id, COALESCE(NULLIF(p.product_name, ''), 'Product') || ' Workspace'
FROM tbl_products p
WHERE NOT EXISTS (
    SELECT 1 FROM tbl_knowledge_workspaces w WHERE w.product_id = p.id
);

UPDATE tbl_knowledge_categories c
SET workspace_id = w.workspace_id
FROM tbl_knowledge_workspaces w
WHERE c.workspace_id IS NULL AND c.product_id = w.product_id;

UPDATE tbl_articles_details a
SET workspace_id = w.workspace_id
FROM tbl_knowledge_workspaces w
WHERE a.workspace_id IS NULL AND a.product_id = w.product_id;

-- Existing imports may contain references to deleted parents. Promote those
-- nodes to roots so the API can always return a complete navigable tree.
UPDATE tbl_knowledge_categories c
SET parent_id = NULL
WHERE c.parent_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM tbl_knowledge_categories p
    WHERE p.category_id = c.parent_id
      AND p.product_id = c.product_id
      AND p.workspace_id = c.workspace_id
  );

UPDATE tbl_articles_details a
SET parent_article_id = NULL
WHERE a.parent_article_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM tbl_articles_details p
    WHERE p.article_id = a.parent_article_id
      AND p.product_id = a.product_id
      AND p.workspace_id = a.workspace_id
  );

UPDATE tbl_articles_details a
SET category_id = NULL
WHERE a.category_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM tbl_knowledge_categories c
    WHERE c.category_id = a.category_id
      AND c.product_id = a.product_id
      AND c.workspace_id = a.workspace_id
  );

ALTER TABLE tbl_knowledge_categories
    ALTER COLUMN workspace_id SET NOT NULL;

ALTER TABLE tbl_articles_details
    ALTER COLUMN workspace_id SET NOT NULL;

ALTER TABLE tbl_knowledge_categories
    DROP CONSTRAINT IF EXISTS tbl_knowledge_categories_workspace_fk;

ALTER TABLE tbl_knowledge_categories
    ADD CONSTRAINT tbl_knowledge_categories_workspace_fk
    FOREIGN KEY (product_id, workspace_id)
    REFERENCES tbl_knowledge_workspaces (product_id, workspace_id)
    ON DELETE CASCADE;

ALTER TABLE tbl_articles_details
    DROP CONSTRAINT IF EXISTS tbl_articles_details_workspace_fk;

ALTER TABLE tbl_articles_details
    ADD CONSTRAINT tbl_articles_details_workspace_fk
    FOREIGN KEY (product_id, workspace_id)
    REFERENCES tbl_knowledge_workspaces (product_id, workspace_id)
    ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_knowledge_categories_scope
    ON tbl_knowledge_categories (product_id, workspace_id, parent_id, order_index);

CREATE INDEX IF NOT EXISTS idx_articles_scope
    ON tbl_articles_details (product_id, workspace_id, category_id, parent_article_id, order_index);

CREATE OR REPLACE PROCEDURE sp_list_knowledge_workspaces(
    p_product_id UUID,
    INOUT o_result JSONB DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
BEGIN
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', workspace_id,
        'productId', product_id,
        'name', workspace_name,
        'status', workspace_status
    ) ORDER BY workspace_name, workspace_id), '[]'::jsonb)
    INTO o_result
    FROM tbl_knowledge_workspaces
    WHERE product_id = p_product_id AND workspace_status = 'active';
END;
$$;

CREATE OR REPLACE PROCEDURE sp_create_category_in_workspace(
    p_user_id UUID,
    p_product_id UUID,
    p_workspace_id UUID,
    p_category_name TEXT,
    p_parent_id UUID,
    p_category_type TEXT,
    p_created_by UUID
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_order_index INTEGER;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM tbl_knowledge_workspaces WHERE product_id = p_product_id AND workspace_id = p_workspace_id AND workspace_status = 'active') THEN
        RAISE EXCEPTION 'Workspace does not belong to this product';
    END IF;
    IF p_parent_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM tbl_knowledge_categories WHERE category_id = p_parent_id AND product_id = p_product_id AND workspace_id = p_workspace_id) THEN
        RAISE EXCEPTION 'Parent category does not belong to this workspace';
    END IF;
    SELECT COALESCE(MAX(order_index) + 1, 0) INTO v_order_index
    FROM tbl_knowledge_categories
    WHERE product_id = p_product_id AND workspace_id = p_workspace_id AND parent_id IS NOT DISTINCT FROM p_parent_id;
    INSERT INTO tbl_knowledge_categories(product_id, workspace_id, category_name, parent_id, category_type, created_by, slug, order_index, language_code, translation_group_id)
    VALUES (p_product_id, p_workspace_id, p_category_name, p_parent_id, p_category_type, p_created_by, fn_generate_slug(p_category_name), v_order_index,
            COALESCE((SELECT default_language_code FROM tbl_knowledge_workspaces WHERE workspace_id = p_workspace_id), 'en'),
            gen_random_uuid());
    INSERT INTO tbl_audit_logs(action, details, user_id) VALUES ('CREATE_CATEGORY', 'Created category: ' || p_category_name, p_user_id);
END;
$$;

CREATE OR REPLACE PROCEDURE sp_create_article_in_workspace(
    p_user_id UUID,
    p_product_id UUID,
    p_workspace_id UUID,
    p_category_id UUID,
    p_parent_id UUID,
    p_article_name TEXT,
    p_created_by UUID,
    INOUT p_article_id UUID DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_order_index INTEGER;
    v_parent_category_id UUID;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM tbl_knowledge_workspaces WHERE product_id = p_product_id AND workspace_id = p_workspace_id AND workspace_status = 'active') THEN
        RAISE EXCEPTION 'Workspace does not belong to this product';
    END IF;
    IF p_category_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM tbl_knowledge_categories WHERE category_id = p_category_id AND product_id = p_product_id AND workspace_id = p_workspace_id) THEN
        RAISE EXCEPTION 'Parent category does not belong to this workspace';
    END IF;
    IF p_parent_id IS NOT NULL THEN
        SELECT category_id INTO v_parent_category_id FROM tbl_articles_details
        WHERE article_id = p_parent_id AND product_id = p_product_id AND workspace_id = p_workspace_id;
        IF NOT FOUND THEN RAISE EXCEPTION 'Parent article does not belong to this workspace'; END IF;
        IF p_category_id IS DISTINCT FROM v_parent_category_id THEN RAISE EXCEPTION 'Sub-article category must match its parent article category'; END IF;
    END IF;
    SELECT COALESCE(MAX(order_index) + 1, 0) INTO v_order_index
    FROM tbl_articles_details
    WHERE product_id = p_product_id AND workspace_id = p_workspace_id
      AND category_id IS NOT DISTINCT FROM p_category_id
      AND parent_article_id IS NOT DISTINCT FROM p_parent_id;
    INSERT INTO tbl_articles_details(category_id, product_id, workspace_id, articles_name, parent_article_id, created_by, slug, article_status, order_index)
    VALUES (p_category_id, p_product_id, p_workspace_id, p_article_name, p_parent_id, p_created_by, fn_generate_slug(p_article_name), fn_workspace_working_status(p_workspace_id), v_order_index)
    RETURNING article_id INTO p_article_id;
    INSERT INTO tbl_audit_logs(action, details, user_id) VALUES ('CREATE_ARTICLE', 'Created article: ' || p_article_name, p_user_id);
END;
$$;
