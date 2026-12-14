-- Recursive category publishing (Reader View).
--
-- Publishing a category must publish the category, every eligible descendant
-- category, and every eligible article in that subtree. The whole procedure
-- runs inside the caller's transaction: either the complete subtree becomes
-- published or nothing changes.
--
-- Eligibility (existing publication rules preserved):
--   * categories: the target itself, plus descendants that are not archived.
--   * articles: active, not archived, and carrying a saved draft version
--     (`draft_version_id`). An article without a draft cannot be published —
--     the same rule the single-article publish endpoint enforces — so it is
--     skipped rather than published pointing at no content.
--
-- Version/audit behaviour matches the previous single-category procedure:
-- snapshot the pre-publish row into tbl_category_versions, then bump version.
--
-- Apply manually:
--   psql -U postgres -d pathsmart_ai -f knowledge_publish_recursive.sql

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

    -- 1. Snapshot every category in the subtree at its pre-publish version.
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

    -- 2. Publish the whole category subtree.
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

    -- 3. Publish eligible articles in the subtree. Seeds are articles whose
    --    effective parent is a category in the subtree; nested articles follow
    --    their parent_article_id chain. UNION (not UNION ALL) keeps the walk
    --    cycle-safe.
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
