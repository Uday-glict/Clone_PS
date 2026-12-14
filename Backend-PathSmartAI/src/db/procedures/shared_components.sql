-- Shared Components module: tables + procedures
-- Style mirrors knowledge.sql (CALL + INOUT o_result JSONB for reads).

CREATE TABLE IF NOT EXISTS tbl_shared_components (
  component_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('template','snippet','variable','glossary','custom-page','custom-component')),
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'custom',
  language TEXT NOT NULL DEFAULT 'html',
  editor_mode TEXT NOT NULL DEFAULT 'basic' CHECK (editor_mode IN ('basic','advanced')),
  content_source TEXT NOT NULL DEFAULT 'manual' CHECK (content_source IN ('manual','upload')),
  content_text TEXT,
  content_html TEXT,
  term TEXT,
  definition TEXT,
  value_text VARCHAR(100),
  props_schema JSONB NOT NULL DEFAULT '{}',
  refs JSONB NOT NULL DEFAULT '[]',
  file_url TEXT,
  storage_path TEXT,
  mime_type TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  version INTEGER NOT NULL DEFAULT 1,
  usage_count INTEGER NOT NULL DEFAULT 0,
  tags TEXT[] NOT NULL DEFAULT '{}',
  visibility TEXT NOT NULL DEFAULT 'team',
  created_by UUID NOT NULL,
  updated_by UUID,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  -- Source document (PDF) rendered pixel-exactly by the frontend viewer;
  -- content_html holds the editable text extracted from it.
  source_pdf_url TEXT,
  page_count INTEGER,
  pdf_headings TEXT,
  UNIQUE (product_id, type, slug)
);
-- Existing deployments: add the columns when they predate this change.
ALTER TABLE tbl_shared_components
  ADD COLUMN IF NOT EXISTS source_pdf_url TEXT,
  ADD COLUMN IF NOT EXISTS page_count INTEGER,
  ADD COLUMN IF NOT EXISTS pdf_headings TEXT;
CREATE INDEX IF NOT EXISTS idx_shared_comp_lookup ON tbl_shared_components (product_id, type, status);
CREATE INDEX IF NOT EXISTS idx_shared_comp_search ON tbl_shared_components USING GIN (to_tsvector('english', name || ' ' || COALESCE(content_text, '')));

CREATE TABLE IF NOT EXISTS tbl_shared_component_versions (
  version_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  component_id UUID NOT NULL REFERENCES tbl_shared_components(component_id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  content_text TEXT,
  content_html TEXT,
  props_schema JSONB,
  refs JSONB,
  value_text VARCHAR(100),
  status TEXT NOT NULL,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (component_id, version_number)
);

CREATE TABLE IF NOT EXISTS tbl_shared_component_usage (
  usage_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  component_id UUID NOT NULL REFERENCES tbl_shared_components(component_id) ON DELETE CASCADE,
  article_id UUID NOT NULL,
  inserted_by UUID,
  inserted_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (component_id, article_id)
);

-- 1. sp_create_shared_component
CREATE OR REPLACE PROCEDURE sp_create_shared_component(
    p_product_id UUID,
    p_type TEXT,
    p_name TEXT,
    p_category TEXT,
    p_language TEXT,
    p_editor_mode TEXT,
    p_content_text TEXT,
    p_content_html TEXT,
    p_term TEXT,
    p_definition TEXT,
    p_value_text VARCHAR(100),
    p_props_schema JSONB,
    p_refs JSONB,
    p_file_url TEXT,
    p_storage_path TEXT,
    p_mime_type TEXT,
    p_tags TEXT[],
    p_visibility TEXT,
    p_created_by UUID,
    INOUT o_result JSONB DEFAULT NULL,
    p_source_pdf_url TEXT DEFAULT NULL,
    p_page_count INTEGER DEFAULT NULL,
    p_pdf_headings TEXT DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_slug TEXT;
    v_id UUID;
BEGIN
    IF p_type NOT IN ('template','snippet','variable','glossary','custom-page','custom-component') THEN
        RAISE EXCEPTION 'Invalid component type: %', p_type;
    END IF;

    IF p_type = 'variable' AND p_value_text IS NOT NULL AND char_length(p_value_text) > 100 THEN
        RAISE EXCEPTION 'Variable value max 100 chars';
    END IF;

    IF p_type = 'variable' AND (p_value_text IS NULL AND p_file_url IS NULL) THEN
        RAISE EXCEPTION 'Variable needs valueText or fileUrl';
    END IF;

    IF p_type IN ('template','snippet') AND p_content_text IS NULL AND p_content_html IS NULL AND p_file_url IS NULL THEN
        RAISE EXCEPTION 'Content is required for template/snippet';
    END IF;

    IF p_type = 'glossary' AND (p_term IS NULL OR p_definition IS NULL) THEN
        RAISE EXCEPTION 'Glossary needs term and definition';
    END IF;

    v_slug := SUBSTRING(fn_generate_slug(p_name), 1, 50);
    IF v_slug IS NULL OR v_slug = '' THEN
        RAISE EXCEPTION 'Could not generate slug from name';
    END IF;
    IF v_slug !~ '^[a-z0-9_-]+$' THEN
        RAISE EXCEPTION 'Invalid slug generated: %', v_slug;
    END IF;

    INSERT INTO tbl_shared_components (
        product_id, type, name, slug, category, language, editor_mode,
        content_text, content_html, term, definition, value_text,
        props_schema, refs, file_url, storage_path, mime_type, tags, visibility, created_by,
        source_pdf_url, page_count, pdf_headings
    ) VALUES (
        p_product_id, p_type, p_name, v_slug,
        COALESCE(p_category, 'custom'), COALESCE(p_language, 'html'), COALESCE(p_editor_mode, 'basic'),
        p_content_text, p_content_html, p_term, p_definition, p_value_text,
        COALESCE(p_props_schema, '{}'::jsonb), COALESCE(p_refs, '[]'::jsonb),
        p_file_url, p_storage_path, p_mime_type,
        COALESCE(p_tags, '{}'), COALESCE(p_visibility, 'team'), p_created_by,
        p_source_pdf_url, p_page_count, p_pdf_headings
    ) RETURNING component_id INTO v_id;

    SELECT row_to_json(t)::jsonb INTO o_result
    FROM (SELECT * FROM tbl_shared_components WHERE component_id = v_id) t;
END;
$$;

-- 2. sp_update_shared_component (snapshot-first, version+1, keeps status, never changes name/slug)
-- R2: drop stale overloads left by the earlier fileUrl fix (CREATE OR REPLACE
-- with an appended DEFAULT arg creates a new overload instead of replacing),
-- so exactly one update overload remains.
DROP PROCEDURE IF EXISTS sp_update_shared_component(UUID, TEXT, TEXT, JSONB, JSONB, VARCHAR, TEXT, TEXT, UUID);
DROP PROCEDURE IF EXISTS sp_update_shared_component(UUID, TEXT, TEXT, JSONB, JSONB, VARCHAR, TEXT, TEXT, UUID, TEXT, TEXT, TEXT);
CREATE OR REPLACE PROCEDURE sp_update_shared_component(
    p_component_id UUID,
    p_content_text TEXT,
    p_content_html TEXT,
    p_props_schema JSONB,
    p_refs JSONB,
    p_value_text VARCHAR(100),
    p_term TEXT,
    p_definition TEXT,
    p_user_id UUID,
    p_file_url TEXT DEFAULT NULL,
    p_storage_path TEXT DEFAULT NULL,
    p_mime_type TEXT DEFAULT NULL,
    p_tags TEXT[] DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_type TEXT;
BEGIN
    SELECT type INTO v_type
    FROM tbl_shared_components WHERE component_id = p_component_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Shared component not found: %', p_component_id;
    END IF;

    IF v_type = 'variable' AND p_value_text IS NOT NULL AND char_length(p_value_text) > 100 THEN
        RAISE EXCEPTION 'Variable value max 100 chars';
    END IF;

    -- Version rule: edits NEVER bump the version and never snapshot.
    -- Draft edits stay on the same version; only publish creates versions.
    UPDATE tbl_shared_components
    SET content_text = COALESCE(p_content_text, content_text),
        content_html = COALESCE(p_content_html, content_html),
        props_schema = COALESCE(p_props_schema, props_schema),
        refs = COALESCE(p_refs, refs),
        value_text = COALESCE(p_value_text, value_text),
        term = COALESCE(p_term, term),
        definition = COALESCE(p_definition, definition),
        file_url = COALESCE(p_file_url, file_url),
        storage_path = COALESCE(p_storage_path, storage_path),
        mime_type = COALESCE(p_mime_type, mime_type),
        tags = COALESCE(p_tags, tags),
        updated_by = p_user_id,
        updated_at = NOW()
    WHERE component_id = p_component_id;
END;
$$;

-- 3. sp_publish_shared_component
-- Version rule: ONLY publish bumps the version. Snapshot the current row
-- under its current version number first, then go published at version + 1.
CREATE OR REPLACE PROCEDURE sp_publish_shared_component(
    p_component_id UUID,
    p_user_id UUID
)
LANGUAGE plpgsql
AS $$
BEGIN
    INSERT INTO tbl_shared_component_versions (
        component_id, version_number, content_text, content_html,
        props_schema, refs, value_text, status, created_by
    )
    SELECT component_id, version, content_text, content_html,
        props_schema, refs, value_text, status, p_user_id
    FROM tbl_shared_components WHERE component_id = p_component_id;

    UPDATE tbl_shared_components
    SET status = 'published',
        version = version + 1,
        updated_by = p_user_id,
        updated_at = NOW()
    WHERE component_id = p_component_id;
END;
$$;

-- 4. sp_unpublish_shared_component
CREATE OR REPLACE PROCEDURE sp_unpublish_shared_component(
    p_component_id UUID,
    p_user_id UUID
)
LANGUAGE plpgsql
AS $$
BEGIN
    UPDATE tbl_shared_components
    SET status = 'draft',
        updated_by = p_user_id,
        updated_at = NOW()
    WHERE component_id = p_component_id;
END;
$$;

-- 5. sp_archive_shared_component
CREATE OR REPLACE PROCEDURE sp_archive_shared_component(
    p_component_id UUID,
    p_user_id UUID
)
LANGUAGE plpgsql
AS $$
BEGIN
    UPDATE tbl_shared_components
    SET status = 'archived',
        updated_by = p_user_id,
        updated_at = NOW()
    WHERE component_id = p_component_id;
END;
$$;

-- 6. sp_get_shared_components (filtered + paginated {items, pagination})
CREATE OR REPLACE PROCEDURE sp_get_shared_components(
    p_product_id UUID,
    p_type TEXT,
    p_status TEXT,
    p_search TEXT,
    p_page INTEGER,
    p_limit INTEGER,
    INOUT o_result JSONB DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_offset INTEGER;
    v_total INTEGER;
BEGIN
    v_offset := (GREATEST(COALESCE(p_page, 1), 1) - 1) * GREATEST(COALESCE(p_limit, 20), 1);

    SELECT COUNT(*) INTO v_total
    FROM tbl_shared_components c
    WHERE c.product_id = p_product_id
      AND (p_type IS NULL OR c.type = p_type)
      AND (p_status IS NULL OR p_status = 'all' OR c.status = p_status)
      AND (p_search IS NULL OR p_search = ''
           OR c.name ILIKE '%' || p_search || '%'
           OR COALESCE(c.content_text, '') ILIKE '%' || p_search || '%');

    SELECT jsonb_build_object(
        'items', COALESCE(jsonb_agg(t), '[]'::jsonb),
        'pagination', jsonb_build_object(
            'page', GREATEST(COALESCE(p_page, 1), 1),
            'limit', GREATEST(COALESCE(p_limit, 20), 1),
            'total', v_total
        )
    ) INTO o_result
    FROM (
        SELECT *
        FROM tbl_shared_components c
        WHERE c.product_id = p_product_id
          AND (p_type IS NULL OR c.type = p_type)
          AND (p_status IS NULL OR p_status = 'all' OR c.status = p_status)
          AND (p_search IS NULL OR p_search = ''
               OR c.name ILIKE '%' || p_search || '%'
               OR COALESCE(c.content_text, '') ILIKE '%' || p_search || '%')
        ORDER BY c.created_at DESC
        LIMIT GREATEST(COALESCE(p_limit, 20), 1) OFFSET v_offset
    ) t;
END;
$$;

-- 7. sp_get_shared_component
CREATE OR REPLACE PROCEDURE sp_get_shared_component(
    p_component_id UUID,
    INOUT o_result JSONB DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
BEGIN
    SELECT row_to_json(t)::jsonb INTO o_result
    FROM (
        SELECT * FROM tbl_shared_components WHERE component_id = p_component_id
    ) t;
END;
$$;

-- 8. sp_get_shared_component_by_slug (resolver dependency; published-only when p_status='published')
CREATE OR REPLACE PROCEDURE sp_get_shared_component_by_slug(
    p_product_id UUID,
    p_type TEXT,
    p_slug TEXT,
    p_status TEXT,
    INOUT o_result JSONB DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
BEGIN
    SELECT row_to_json(t)::jsonb INTO o_result
    FROM (
        SELECT * FROM tbl_shared_components
        WHERE product_id = p_product_id
          AND type = p_type
          AND slug = p_slug
          AND (p_status IS NULL OR p_status = 'all' OR status = p_status)
    ) t;
END;
$$;

-- 9. sp_get_shared_component_versions (DESC)
CREATE OR REPLACE PROCEDURE sp_get_shared_component_versions(
    p_component_id UUID,
    INOUT o_result JSONB DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
BEGIN
    SELECT COALESCE(jsonb_agg(t), '[]'::jsonb) INTO o_result
    FROM (
        SELECT * FROM tbl_shared_component_versions
        WHERE component_id = p_component_id
        ORDER BY version_number DESC
    ) t;
END;
$$;

-- 10. sp_restore_shared_component (snapshot current, copy version content, version+1)
CREATE OR REPLACE PROCEDURE sp_restore_shared_component(
    p_component_id UUID,
    p_version_number INTEGER,
    p_user_id UUID
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_content_text TEXT;
    v_content_html TEXT;
    v_props_schema JSONB;
    v_refs JSONB;
    v_value_text VARCHAR(100);
BEGIN
    SELECT content_text, content_html, props_schema, refs, value_text
    INTO v_content_text, v_content_html, v_props_schema, v_refs, v_value_text
    FROM tbl_shared_component_versions
    WHERE component_id = p_component_id AND version_number = p_version_number;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Shared component version not found: % v%', p_component_id, p_version_number;
    END IF;

    -- Version rule: restore swaps content only — version and status unchanged.
    UPDATE tbl_shared_components
    SET content_text = v_content_text,
        content_html = v_content_html,
        props_schema = COALESCE(v_props_schema, props_schema),
        refs = COALESCE(v_refs, refs),
        value_text = v_value_text,
        updated_by = p_user_id,
        updated_at = NOW()
    WHERE component_id = p_component_id;
END;
$$;

-- 11. sp_record_shared_usage (upsert)
CREATE OR REPLACE PROCEDURE sp_record_shared_usage(
    p_component_id UUID,
    p_article_id UUID,
    p_inserted_by UUID
)
LANGUAGE plpgsql
AS $$
BEGIN
    INSERT INTO tbl_shared_component_usage (component_id, article_id, inserted_by)
    VALUES (p_component_id, p_article_id, p_inserted_by)
    ON CONFLICT (component_id, article_id) DO NOTHING;

    UPDATE tbl_shared_components
    SET usage_count = (SELECT COUNT(*) FROM tbl_shared_component_usage WHERE component_id = p_component_id),
        updated_at = NOW()
    WHERE component_id = p_component_id;
END;
$$;

-- 12. sp_get_shared_usage
CREATE OR REPLACE PROCEDURE sp_get_shared_usage(
    p_component_id UUID,
    INOUT o_result JSONB DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
BEGIN
    SELECT COALESCE(jsonb_agg(t), '[]'::jsonb) INTO o_result
    FROM (
        SELECT * FROM tbl_shared_component_usage
        WHERE component_id = p_component_id
        ORDER BY inserted_at DESC
    ) t;
END;
$$;

-- 13. sp_delete_shared_component (hard delete; versions/usage cascade)
CREATE OR REPLACE PROCEDURE sp_delete_shared_component(p_component_id UUID, p_user_id UUID)
LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM tbl_shared_components WHERE component_id = p_component_id;
END; $$;
