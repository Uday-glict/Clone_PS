-- Reader View: sp_get_article_details returns the published version snapshot
-- when p_status='published', the draft version otherwise (default 'draft').
-- Legacy callers passing only (p_article_id, o_result) positionally now bind
-- NULL to p_status, which falls back to the draft version — same behavior.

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
