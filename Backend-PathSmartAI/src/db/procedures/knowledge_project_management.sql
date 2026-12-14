-- =============================================================================
-- Project / Workspace / Language management procedures
--
-- Stored-procedure-first, matching the existing sp_* conventions. Every
-- business rule that protects data integrity lives here rather than in the
-- frontend:
--   * a project always has exactly one Main + Public workspace,
--   * Main can only be a Public workspace,
--   * a Deprecated workspace can never be Main,
--   * a workspace can only be deleted when empty, non-Main and not the last,
--   * Main changes are transactional and never touch article status,
--   * cloning reads the source only and assigns fresh ids + translation groups.
--
-- Idempotent: CREATE OR REPLACE only. Safe to re-run.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Projects
-- -----------------------------------------------------------------------------
CREATE OR REPLACE PROCEDURE sp_list_projects(
    p_organization_id uuid,
    INOUT o_result jsonb DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
BEGIN
    SELECT COALESCE(jsonb_agg(t ORDER BY t."projectName"), '[]'::jsonb) INTO o_result
    FROM (
        SELECT d.project_id AS "id",
               d.organization_id AS "organizationId",
               d.project_name AS "projectName",
               d.project_slug AS "projectSlug",
               d.description,
               d.product_id AS "productId",
               d.default_language_code AS "defaultLanguageCode",
               d.project_status AS "projectStatus",
               d.branding,
               d.reader_settings AS "readerSettings",
               d.created_at AS "createdAt",
               d.updated_at AS "updatedAt",
               COALESCE((
                   SELECT jsonb_agg(jsonb_build_object('id', pp.product_id, 'name', pr.product_name))
                     FROM tbl_documentation_project_products pp
                     JOIN tbl_products pr ON pr.id = pp.product_id
                    WHERE pp.project_id = d.project_id
               ), '[]'::jsonb) AS "products",
               (SELECT COUNT(*)::int FROM tbl_knowledge_workspaces w WHERE w.project_id = d.project_id) AS "workspaceCount"
          FROM tbl_documentation_projects d
         WHERE p_organization_id IS NULL OR d.organization_id = p_organization_id
    ) t;
END;
$$;

CREATE OR REPLACE PROCEDURE sp_get_project(
    p_project_id uuid,
    INOUT o_result jsonb DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
BEGIN
    SELECT row_to_json(t)::jsonb INTO o_result
    FROM (
        SELECT d.project_id AS "id",
               d.organization_id AS "organizationId",
               d.project_name AS "projectName",
               d.project_slug AS "projectSlug",
               d.description,
               d.product_id AS "productId",
               d.default_language_code AS "defaultLanguageCode",
               d.project_status AS "projectStatus",
               d.branding,
               d.reader_settings AS "readerSettings",
               d.created_by AS "createdBy",
               d.created_at AS "createdAt",
               d.updated_at AS "updatedAt",
               COALESCE((
                   SELECT jsonb_agg(jsonb_build_object('id', pp.product_id, 'name', pr.product_name))
                     FROM tbl_documentation_project_products pp
                     JOIN tbl_products pr ON pr.id = pp.product_id
                    WHERE pp.project_id = d.project_id
               ), '[]'::jsonb) AS "products"
          FROM tbl_documentation_projects d
         WHERE d.project_id = p_project_id
    ) t;
END;
$$;

-- Creates the project, its default language and its Main "V1" workspace in one
-- transaction. At least one product is required because
-- tbl_knowledge_workspaces.product_id is NOT NULL and part of a composite FK.
CREATE OR REPLACE PROCEDURE sp_create_project(
    p_organization_id uuid,
    p_project_name text,
    p_project_slug text,
    p_description text,
    p_product_ids uuid[],
    p_default_language_code text,
    p_default_language_name text,
    p_branding jsonb,
    p_reader_settings jsonb,
    p_user_id uuid,
    INOUT o_result jsonb DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_project_id uuid;
    v_workspace_id uuid;
    v_primary_product uuid;
    v_slug text;
    v_language text := COALESCE(NULLIF(trim(p_default_language_code), ''), 'en');
    v_language_name text := COALESCE(NULLIF(trim(p_default_language_name), ''), 'English');
    -- First active status that can be Main, so a custom vocabulary still gets a
    -- valid Main workspace. The seeded 'public' status always matches.
    v_main_status text;
BEGIN
    IF p_project_name IS NULL OR trim(p_project_name) = '' THEN
        RAISE EXCEPTION 'Project name is required';
    END IF;
    IF p_organization_id IS NULL OR NOT EXISTS (
        SELECT 1 FROM tbl_organizations WHERE organization_id = p_organization_id
    ) THEN
        RAISE EXCEPTION 'Organization not found';
    END IF;
    IF p_product_ids IS NULL OR array_length(p_product_ids, 1) IS NULL THEN
        RAISE EXCEPTION 'At least one product is required for a documentation project';
    END IF;

    -- Every requested product must exist.
    IF EXISTS (
        SELECT 1 FROM unnest(p_product_ids) AS pid
         WHERE NOT EXISTS (SELECT 1 FROM tbl_products p WHERE p.id = pid)
    ) THEN
        RAISE EXCEPTION 'One or more products do not exist';
    END IF;

    SELECT pid INTO v_primary_product FROM unnest(p_product_ids) AS pid LIMIT 1;

    v_slug := COALESCE(NULLIF(fn_generate_slug(p_project_slug), ''), fn_generate_slug(p_project_name));
    IF v_slug IS NULL OR v_slug = '' THEN
        v_slug := 'project-' || left(gen_random_uuid()::text, 8);
    END IF;
    IF EXISTS (
        SELECT 1 FROM tbl_documentation_projects
         WHERE organization_id = p_organization_id AND project_slug = v_slug
    ) THEN
        RAISE EXCEPTION 'A project with that slug already exists in this organization';
    END IF;

    INSERT INTO tbl_documentation_projects (
        organization_id, project_name, project_slug, description, product_id,
        default_language_code, project_status, branding, reader_settings, created_by
    ) VALUES (
        p_organization_id, trim(p_project_name), v_slug, p_description, v_primary_product,
        v_language, 'active', COALESCE(p_branding, '{}'::jsonb),
        COALESCE(p_reader_settings, '{}'::jsonb), p_user_id
    ) RETURNING project_id INTO v_project_id;

    INSERT INTO tbl_documentation_project_products (project_id, product_id)
    SELECT v_project_id, pid FROM unnest(p_product_ids) AS pid
    ON CONFLICT (project_id, product_id) DO NOTHING;

    INSERT INTO tbl_knowledge_languages (project_id, language_code, language_name, is_default, order_index)
    VALUES (v_project_id, v_language, v_language_name, true, 0)
    ON CONFLICT (project_id, language_code) DO NOTHING;

    -- Each project owns its status vocabulary. Main is a workspace flag;
    -- Public/Draft/Beta/Deprecated are workspace lifecycle statuses and remain
    -- separate from article publication status.
    INSERT INTO tbl_workspace_statuses (
        project_id, status_code, display_name, description, badge_color,
        is_reader_visible, allows_main, is_active, order_index
    ) VALUES (
        v_project_id, 'public', 'Public', 'Published documentation served by the Reader Site.',
        'green', true, true, true, 0
    ), (
        v_project_id, 'draft', 'Draft', 'Work in progress, hidden from the Reader Site.',
        'zinc', false, false, true, 1
    ), (
        v_project_id, 'beta', 'Beta', 'Preview workspace for controlled validation.',
        'amber', false, false, true, 2
    ), (
        v_project_id, 'deprecated', 'Deprecated', 'Retired workspace kept for reference.',
        'red', false, false, true, 3
    );

    SELECT status_code INTO v_main_status
      FROM tbl_workspace_statuses
     WHERE project_id = v_project_id AND is_active AND allows_main
     ORDER BY order_index, status_code
     LIMIT 1;
    IF v_main_status IS NULL THEN
        RAISE EXCEPTION 'No active workspace status allows Main; configure one first';
    END IF;

    -- Default workspace: V1, Main, using the first Main-eligible status.
    INSERT INTO tbl_knowledge_workspaces (
        product_id, project_id, workspace_name, workspace_slug, description,
        workspace_status, is_main, display_order, default_language_code, created_by
    ) VALUES (
        v_primary_product, v_project_id, 'V1', 'v1', 'Default workspace',
        v_main_status, true, 0, v_language, p_user_id
    ) RETURNING workspace_id INTO v_workspace_id;

    PERFORM fn_seed_demo_article_statuses(v_workspace_id);

    INSERT INTO tbl_project_members (project_id, user_id, project_role)
    VALUES (v_project_id, p_user_id, 'owner')
    ON CONFLICT (project_id, user_id) DO NOTHING;

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('CREATE_PROJECT', 'Created project: ' || p_project_name || ' (' || v_slug || ')', p_user_id);

    o_result := jsonb_build_object(
        'id', v_project_id,
        'organizationId', p_organization_id,
        'projectName', p_project_name,
        'projectSlug', v_slug,
        'defaultLanguageCode', v_language,
        'projectStatus', 'active',
        'workspaceId', v_workspace_id,
        'workspaceName', 'V1'
    );
END;
$$;

CREATE OR REPLACE PROCEDURE sp_update_project(
    p_project_id uuid,
    p_project_name text,
    p_description text,
    p_default_language_code text,
    p_branding jsonb,
    p_reader_settings jsonb,
    p_user_id uuid,
    INOUT o_result jsonb DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_old_name text;
BEGIN
    SELECT project_name INTO v_old_name FROM tbl_documentation_projects WHERE project_id = p_project_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Project not found';
    END IF;

    UPDATE tbl_documentation_projects
       SET project_name = COALESCE(NULLIF(trim(p_project_name), ''), project_name),
           description = COALESCE(p_description, description),
           default_language_code = COALESCE(NULLIF(trim(p_default_language_code), ''), default_language_code),
           branding = COALESCE(p_branding, branding),
           reader_settings = COALESCE(p_reader_settings, reader_settings),
           updated_at = NOW()
     WHERE project_id = p_project_id;

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('UPDATE_PROJECT', 'Updated project ' || v_old_name || ' -> ' || COALESCE(p_project_name, v_old_name), p_user_id);

    o_result := jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE PROCEDURE sp_set_project_status(
    p_project_id uuid,
    p_status text,
    p_user_id uuid,
    INOUT o_result jsonb DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
BEGIN
    IF p_status NOT IN ('active', 'draft', 'archived') THEN
        RAISE EXCEPTION 'Invalid project status: %', p_status;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM tbl_documentation_projects WHERE project_id = p_project_id) THEN
        RAISE EXCEPTION 'Project not found';
    END IF;

    UPDATE tbl_documentation_projects
       SET project_status = p_status, updated_at = NOW()
     WHERE project_id = p_project_id;

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('PROJECT_STATUS', 'Project ' || p_project_id || ' -> ' || p_status, p_user_id);

    o_result := jsonb_build_object('success', true, 'projectStatus', p_status);
END;
$$;

-- -----------------------------------------------------------------------------
-- Workspaces
-- -----------------------------------------------------------------------------
CREATE OR REPLACE PROCEDURE sp_list_project_workspaces(
    p_project_id uuid,
    INOUT o_result jsonb DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
BEGIN
    SELECT COALESCE(jsonb_agg(t ORDER BY t."displayOrder", t."workspaceName"), '[]'::jsonb) INTO o_result
    FROM (
        SELECT w.workspace_id AS "id",
               w.project_id AS "projectId",
               w.product_id AS "productId",
               w.workspace_name AS "workspaceName",
               w.workspace_slug AS "workspaceSlug",
               w.description,
               w.workspace_status AS "workspaceStatus",
               w.is_main AS "isMain",
               w.display_order AS "displayOrder",
               w.default_language_code AS "defaultLanguageCode",
               w.created_at AS "createdAt",
               w.updated_at AS "updatedAt",
               (SELECT COUNT(*)::int FROM tbl_knowledge_categories c WHERE c.workspace_id = w.workspace_id) AS "categoryCount",
               (SELECT COUNT(*)::int FROM tbl_articles_details a WHERE a.workspace_id = w.workspace_id) AS "articleCount"
          FROM tbl_knowledge_workspaces w
         WHERE w.project_id = p_project_id
    ) t;
END;
$$;

CREATE OR REPLACE PROCEDURE sp_create_workspace(
    p_project_id uuid,
    p_workspace_name text,
    p_workspace_slug text,
    p_description text,
    p_status text,
    p_default_language_code text,
    p_user_id uuid,
    INOUT o_result jsonb DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_product_id uuid;
    v_project_language text;
    v_slug text;
    v_status text;
    v_order integer;
    v_workspace_id uuid;
BEGIN
    IF p_workspace_name IS NULL OR trim(p_workspace_name) = '' THEN
        RAISE EXCEPTION 'Workspace name is required';
    END IF;

    -- Serialize creates and clones for this project. The transaction-level
    -- advisory lock closes the count-then-insert race under concurrent calls.
    PERFORM pg_advisory_xact_lock(hashtextextended(p_project_id::text, 0));
    SELECT product_id, default_language_code
      INTO v_product_id, v_project_language
      FROM tbl_documentation_projects
     WHERE project_id = p_project_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Project not found';
    END IF;
    IF v_product_id IS NULL THEN
        RAISE EXCEPTION 'Project has no product binding; cannot create a workspace';
    END IF;

    -- A workspace can only use its own project's statuses. No default code:
    -- the first status of this project is the starting point.
    v_status := COALESCE(NULLIF(trim(p_status), ''),
        (SELECT status_code FROM tbl_workspace_statuses
          WHERE project_id = p_project_id AND is_active
          ORDER BY order_index, status_code LIMIT 1));
    IF v_status IS NULL OR NOT EXISTS (
        SELECT 1 FROM tbl_workspace_statuses
         WHERE project_id = p_project_id AND status_code = v_status AND is_active
    ) THEN
        RAISE EXCEPTION 'Invalid or inactive workspace status: %', COALESCE(v_status, '(none)');
    END IF;

    -- Hard cap: a project supports four workspaces in total (V1 + three more).
    -- Enforced here so it holds for every caller, not just the UI.
    IF (SELECT COUNT(*) FROM tbl_knowledge_workspaces WHERE project_id = p_project_id) >= 4 THEN
        RAISE EXCEPTION 'This project already has 4 workspaces (the maximum). Delete an unused workspace before creating another.';
    END IF;

    v_slug := COALESCE(NULLIF(fn_generate_slug(p_workspace_slug), ''), fn_generate_slug(p_workspace_name));
    IF v_slug IS NULL OR v_slug = '' THEN
        v_slug := 'workspace-' || left(gen_random_uuid()::text, 8);
    END IF;
    IF EXISTS (
        SELECT 1 FROM tbl_knowledge_workspaces
         WHERE project_id = p_project_id AND workspace_slug = v_slug
    ) THEN
        RAISE EXCEPTION 'A workspace with that slug already exists in this project';
    END IF;

    SELECT COALESCE(MAX(display_order) + 1, 0) INTO v_order
      FROM tbl_knowledge_workspaces WHERE project_id = p_project_id;

    INSERT INTO tbl_knowledge_workspaces (
        product_id, project_id, workspace_name, workspace_slug, description,
        workspace_status, is_main, display_order, default_language_code, created_by
    ) VALUES (
        v_product_id, p_project_id, trim(p_workspace_name), v_slug, p_description,
        v_status, false, v_order,
        COALESCE(NULLIF(trim(p_default_language_code), ''), v_project_language, 'en'),
        p_user_id
    ) RETURNING workspace_id INTO v_workspace_id;

    PERFORM fn_seed_demo_article_statuses(v_workspace_id);

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('CREATE_WORKSPACE', 'Created workspace ' || p_workspace_name || ' (' || v_status || ') in project ' || p_project_id, p_user_id);

    o_result := jsonb_build_object(
        'id', v_workspace_id,
        'projectId', p_project_id,
        'workspaceName', trim(p_workspace_name),
        'workspaceSlug', v_slug,
        'workspaceStatus', v_status,
        'isMain', false,
        'displayOrder', v_order
    );
END;
$$;

CREATE OR REPLACE PROCEDURE sp_update_workspace(
    p_workspace_id uuid,
    p_workspace_name text,
    p_description text,
    p_status text,
    INOUT o_result jsonb DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_is_main boolean;
    v_current_status text;
    v_project_id uuid;
BEGIN
    SELECT is_main, workspace_status, project_id INTO v_is_main, v_current_status, v_project_id
      FROM tbl_knowledge_workspaces WHERE workspace_id = p_workspace_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Workspace not found';
    END IF;

    IF p_status IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM tbl_workspace_statuses
         WHERE project_id = v_project_id AND status_code = p_status AND is_active
    ) THEN
        RAISE EXCEPTION 'Invalid or inactive workspace status: %', p_status;
    END IF;
    -- Main eligibility comes from the status definition, not a hard-coded name.
    IF p_status IS NOT NULL AND v_is_main AND NOT EXISTS (
        SELECT 1 FROM tbl_workspace_statuses
         WHERE project_id = v_project_id AND status_code = p_status AND allows_main
    ) THEN
        RAISE EXCEPTION 'The Main workspace needs a status that allows Main (%). Choose another status or make another workspace Main first.', p_status;
    END IF;

    UPDATE tbl_knowledge_workspaces
       SET workspace_name = COALESCE(NULLIF(trim(p_workspace_name), ''), workspace_name),
           description = COALESCE(p_description, description),
           workspace_status = COALESCE(p_status, workspace_status),
           updated_at = NOW()
     WHERE workspace_id = p_workspace_id;

    o_result := jsonb_build_object('success', true, 'workspaceStatus', COALESCE(p_status, v_current_status));
END;
$$;

CREATE OR REPLACE PROCEDURE sp_set_workspace_status(
    p_workspace_id uuid,
    p_status text,
    p_user_id uuid,
    INOUT o_result jsonb DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_is_main boolean;
    v_project_id uuid;
BEGIN
    SELECT is_main, project_id INTO v_is_main, v_project_id
      FROM tbl_knowledge_workspaces WHERE workspace_id = p_workspace_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Workspace not found';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM tbl_workspace_statuses
         WHERE project_id = v_project_id AND status_code = p_status AND is_active
    ) THEN
        RAISE EXCEPTION 'Invalid or inactive workspace status: %', p_status;
    END IF;

    -- Never leave the project without a valid Main entry point. The rule is
    -- read from the status definition, so new Main-eligible statuses work.
    IF v_is_main AND NOT EXISTS (
        SELECT 1 FROM tbl_workspace_statuses
         WHERE project_id = v_project_id AND status_code = p_status AND allows_main
    ) THEN
        RAISE EXCEPTION 'The Main workspace needs a status that allows Main. Set another workspace as Main first.';
    END IF;

    UPDATE tbl_knowledge_workspaces
       SET workspace_status = p_status, updated_at = NOW()
     WHERE workspace_id = p_workspace_id;

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('WORKSPACE_STATUS', 'Workspace ' || p_workspace_id || ' -> ' || p_status, p_user_id);

    o_result := jsonb_build_object('success', true, 'workspaceStatus', p_status);
END;
$$;

-- Transactional Main switch. Flags only: article workflow/publication status is
-- never touched, so changing Main can never publish a draft.
CREATE OR REPLACE PROCEDURE sp_set_main_workspace(
    p_workspace_id uuid,
    p_user_id uuid,
    INOUT o_result jsonb DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_project_id uuid;
    v_status text;
BEGIN
    SELECT project_id, workspace_status INTO v_project_id, v_status
      FROM tbl_knowledge_workspaces WHERE workspace_id = p_workspace_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Workspace not found';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM tbl_workspace_statuses
         WHERE project_id = v_project_id AND status_code = v_status AND allows_main AND is_active
    ) THEN
        RAISE EXCEPTION 'Only a workspace whose status allows Main can be Main (current status: %)', v_status;
    END IF;

    -- Two-step within one transaction: the partial unique index forbids two
    -- Main rows at any instant, so clear first.
    UPDATE tbl_knowledge_workspaces
       SET is_main = false, updated_at = NOW()
     WHERE project_id = v_project_id AND is_main = true AND workspace_id <> p_workspace_id;

    UPDATE tbl_knowledge_workspaces
       SET is_main = true, updated_at = NOW()
     WHERE workspace_id = p_workspace_id;

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('SET_MAIN_WORKSPACE', 'Main workspace -> ' || p_workspace_id || ' in project ' || v_project_id, p_user_id);

    o_result := jsonb_build_object('success', true, 'projectId', v_project_id, 'workspaceId', p_workspace_id);
END;
$$;

CREATE OR REPLACE PROCEDURE sp_reorder_workspaces(
    p_project_id uuid,
    p_workspace_ids jsonb,
    p_user_id uuid,
    INOUT o_result jsonb DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_id uuid;
    v_index integer := 0;
BEGIN
    IF p_workspace_ids IS NULL OR jsonb_typeof(p_workspace_ids) <> 'array' THEN
        RAISE EXCEPTION 'workspaceIds must be a JSON array';
    END IF;

    FOR v_id IN SELECT (value #>> '{}')::uuid FROM jsonb_array_elements(p_workspace_ids)
    LOOP
        IF NOT EXISTS (
            SELECT 1 FROM tbl_knowledge_workspaces
             WHERE workspace_id = v_id AND project_id = p_project_id
        ) THEN
            RAISE EXCEPTION 'Workspace % does not belong to project %', v_id, p_project_id;
        END IF;
        UPDATE tbl_knowledge_workspaces
           SET display_order = v_index, updated_at = NOW()
         WHERE workspace_id = v_id;
        v_index := v_index + 1;
    END LOOP;

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('REORDER_WORKSPACES', 'Reordered ' || v_index || ' workspace(s) in project ' || p_project_id, p_user_id);

    o_result := jsonb_build_object('success', true, 'count', v_index);
END;
$$;

CREATE OR REPLACE PROCEDURE sp_delete_workspace(
    p_workspace_id uuid,
    p_user_id uuid,
    INOUT o_result jsonb DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_project_id uuid;
    v_is_main boolean;
    v_categories integer;
    v_articles integer;
    v_remaining integer;
BEGIN
    SELECT project_id, is_main INTO v_project_id, v_is_main
      FROM tbl_knowledge_workspaces WHERE workspace_id = p_workspace_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Workspace not found';
    END IF;

    IF v_is_main THEN
        RAISE EXCEPTION 'The Main workspace cannot be deleted. Set another workspace as Main first.';
    END IF;

    SELECT COUNT(*)::int INTO v_categories FROM tbl_knowledge_categories WHERE workspace_id = p_workspace_id;
    SELECT COUNT(*)::int INTO v_articles FROM tbl_articles_details WHERE workspace_id = p_workspace_id;
    IF v_categories > 0 OR v_articles > 0 THEN
        RAISE EXCEPTION 'Workspace is not empty (% categories, % articles). Move or delete its content first.', v_categories, v_articles;
    END IF;

    SELECT COUNT(*)::int INTO v_remaining
      FROM tbl_knowledge_workspaces WHERE project_id = v_project_id AND workspace_id <> p_workspace_id;
    IF v_remaining = 0 THEN
        RAISE EXCEPTION 'A project must keep at least one workspace';
    END IF;

    DELETE FROM tbl_knowledge_workspaces WHERE workspace_id = p_workspace_id;

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('DELETE_WORKSPACE', 'Deleted workspace ' || p_workspace_id || ' from project ' || v_project_id, p_user_id);

    o_result := jsonb_build_object('success', true);
END;
$$;

-- -----------------------------------------------------------------------------
-- Languages
-- -----------------------------------------------------------------------------
CREATE OR REPLACE PROCEDURE sp_list_project_languages(
    p_project_id uuid,
    INOUT o_result jsonb DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
BEGIN
    SELECT COALESCE(jsonb_agg(t ORDER BY t."orderIndex", t."languageCode"), '[]'::jsonb) INTO o_result
    FROM (
        SELECT l.language_code AS "languageCode",
               l.language_name AS "languageName",
               l.is_default AS "isDefault",
               l.is_rtl AS "isRtl",
               l.status,
               l.order_index AS "orderIndex",
               (SELECT COUNT(*)::int FROM tbl_knowledge_categories c
                  JOIN tbl_knowledge_workspaces w ON w.workspace_id = c.workspace_id
                 WHERE w.project_id = l.project_id AND c.language_code = l.language_code) AS "categoryCount",
               (SELECT COUNT(*)::int FROM tbl_articles_details a
                  JOIN tbl_knowledge_workspaces w ON w.workspace_id = a.workspace_id
                 WHERE w.project_id = l.project_id AND a.language_code = l.language_code) AS "articleCount"
          FROM tbl_knowledge_languages l
         WHERE l.project_id = p_project_id
    ) t;
END;
$$;

CREATE OR REPLACE PROCEDURE sp_create_project_language(
    p_project_id uuid,
    p_language_code text,
    p_language_name text,
    p_is_rtl boolean,
    p_user_id uuid,
    INOUT o_result jsonb DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_code text := lower(trim(p_language_code));
    v_order integer;
BEGIN
    IF v_code IS NULL OR v_code = '' THEN
        RAISE EXCEPTION 'Language code is required';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM tbl_documentation_projects WHERE project_id = p_project_id) THEN
        RAISE EXCEPTION 'Project not found';
    END IF;
    IF EXISTS (
        SELECT 1 FROM tbl_knowledge_languages
         WHERE project_id = p_project_id AND language_code = v_code
    ) THEN
        RAISE EXCEPTION 'Language % already exists in this project', v_code;
    END IF;

    SELECT COALESCE(MAX(order_index) + 1, 0) INTO v_order
      FROM tbl_knowledge_languages WHERE project_id = p_project_id;

    -- Adding a language creates no content: translations start empty and are
    -- reported as missing until an article/category is created for them.
    INSERT INTO tbl_knowledge_languages (
        project_id, language_code, language_name, is_default, is_rtl, status, order_index
    ) VALUES (
        p_project_id, v_code, COALESCE(NULLIF(trim(p_language_name), ''), upper(v_code)),
        false, COALESCE(p_is_rtl, false), 'active', v_order
    );

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('CREATE_LANGUAGE', 'Added language ' || v_code || ' to project ' || p_project_id, p_user_id);

    o_result := jsonb_build_object(
        'languageCode', v_code,
        'languageName', COALESCE(NULLIF(trim(p_language_name), ''), upper(v_code)),
        'isDefault', false,
        'isRtl', COALESCE(p_is_rtl, false),
        'status', 'active',
        'orderIndex', v_order
    );
END;
$$;

CREATE OR REPLACE PROCEDURE sp_update_project_language(
    p_project_id uuid,
    p_language_code text,
    p_language_name text,
    p_status text,
    p_is_rtl boolean,
    p_order_index integer,
    INOUT o_result jsonb DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM tbl_knowledge_languages
         WHERE project_id = p_project_id AND language_code = p_language_code
    ) THEN
        RAISE EXCEPTION 'Language not found in this project';
    END IF;
    IF p_status IS NOT NULL AND p_status NOT IN ('active', 'inactive') THEN
        RAISE EXCEPTION 'Invalid language status: %', p_status;
    END IF;

    UPDATE tbl_knowledge_languages
       SET language_name = COALESCE(NULLIF(trim(p_language_name), ''), language_name),
           status = COALESCE(p_status, status),
           is_rtl = COALESCE(p_is_rtl, is_rtl),
           order_index = COALESCE(p_order_index, order_index)
     WHERE project_id = p_project_id AND language_code = p_language_code;

    o_result := jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE PROCEDURE sp_set_default_project_language(
    p_project_id uuid,
    p_language_code text,
    p_user_id uuid,
    INOUT o_result jsonb DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM tbl_knowledge_languages
         WHERE project_id = p_project_id AND language_code = p_language_code AND status = 'active'
    ) THEN
        RAISE EXCEPTION 'Language % is not an active language of this project', p_language_code;
    END IF;

    UPDATE tbl_knowledge_languages
       SET is_default = false
     WHERE project_id = p_project_id AND is_default = true;

    UPDATE tbl_knowledge_languages
       SET is_default = true
     WHERE project_id = p_project_id AND language_code = p_language_code;

    UPDATE tbl_documentation_projects
       SET default_language_code = p_language_code, updated_at = NOW()
     WHERE project_id = p_project_id;

    UPDATE tbl_knowledge_workspaces
       SET default_language_code = p_language_code, updated_at = NOW()
     WHERE project_id = p_project_id;

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('SET_DEFAULT_LANGUAGE', 'Project ' || p_project_id || ' default language -> ' || p_language_code, p_user_id);

    o_result := jsonb_build_object('success', true, 'defaultLanguageCode', p_language_code);
END;
$$;

-- -----------------------------------------------------------------------------
-- Workspace cloning
--
-- Documented rules:
--   copied : categories, articles, the draft version + the published version of
--            each article, hierarchy, sibling order, language, visibility flags.
--   reset  : article workflow/publication status (always draft / unpublished),
--            published_by/date, scheduled_at, lock state, translation groups
--            (a clone is independent content, not a translation), engagement,
--            feedback, audit history, relations.
--   rewritten: internal links to cloned articles are repointed to the new ids.
--   never  : the source workspace is only read.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE PROCEDURE sp_clone_workspace(
    p_source_workspace_id uuid,
    p_target_project_id uuid,
    p_target_workspace_name text,
    p_target_status text,
    p_clone_mode text,
    p_selected_categories jsonb,
    p_user_id uuid,
    p_idempotency_key text,
    INOUT o_result jsonb DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_source_project uuid;
    v_language text;
    v_product uuid;
    v_slug text;
    v_status text;
    v_new_workspace uuid;
    v_order integer;
    v_categories integer := 0;
    v_articles integer := 0;
    v_versions integer := 0;
    v_existing uuid;
    v_cat record;
    v_art record;
    v_new_cat uuid;
    v_new_art uuid;
    v_new_version uuid;
    v_content text;
    v_mode text := COALESCE(NULLIF(trim(p_clone_mode), ''), 'full');
BEGIN
    -- Session-scoped source→target id maps. Recreated per call (the tables are
    -- dropped at commit); TRUNCATE makes a second call in one transaction safe.
    CREATE TEMP TABLE IF NOT EXISTS ccat (
        src uuid PRIMARY KEY, tgt uuid NOT NULL
    ) ON COMMIT DROP;
    CREATE TEMP TABLE IF NOT EXISTS cart (
        src uuid PRIMARY KEY, tgt uuid NOT NULL
    ) ON COMMIT DROP;
    TRUNCATE ccat;
    TRUNCATE cart;

    IF p_target_workspace_name IS NULL OR trim(p_target_workspace_name) = '' THEN
        RAISE EXCEPTION 'Target workspace name is required';
    END IF;
    IF v_mode NOT IN ('full', 'selection') THEN
        RAISE EXCEPTION 'cloneMode must be full or selection';
    END IF;
    -- A status must belong to the target project; no built-in default code.
    v_status := COALESCE(NULLIF(trim(p_target_status), ''),
        (SELECT status_code FROM tbl_workspace_statuses
          WHERE project_id = p_target_project_id AND is_active
          ORDER BY order_index, status_code LIMIT 1));
    IF v_status IS NULL OR NOT EXISTS (
        SELECT 1 FROM tbl_workspace_statuses
         WHERE project_id = p_target_project_id AND status_code = v_status AND is_active
    ) THEN
        RAISE EXCEPTION 'Invalid or inactive workspace status: %', COALESCE(v_status, '(none)');
    END IF;

    -- Idempotency: a retried submission returns the workspace it already made.
    IF p_idempotency_key IS NOT NULL THEN
        SELECT target_workspace_id INTO v_existing
          FROM tbl_workspace_clone_history
         WHERE idempotency_key = p_idempotency_key;
        IF FOUND THEN
            o_result := jsonb_build_object('workspaceId', v_existing, 'replayed', true);
            RETURN;
        END IF;
    END IF;

    SELECT project_id, default_language_code INTO v_source_project, v_language
      FROM tbl_knowledge_workspaces WHERE workspace_id = p_source_workspace_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Source workspace not found';
    END IF;

    SELECT product_id, default_language_code INTO v_product, v_language
      FROM tbl_documentation_projects WHERE project_id = p_target_project_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Target project not found';
    END IF;
    IF v_product IS NULL THEN
        RAISE EXCEPTION 'Target project has no product binding';
    END IF;

    -- A clone is a new workspace, so it counts against the same four-workspace cap.
    PERFORM pg_advisory_xact_lock(hashtextextended(p_target_project_id::text, 0));
    IF (SELECT COUNT(*) FROM tbl_knowledge_workspaces WHERE project_id = p_target_project_id) >= 4 THEN
        RAISE EXCEPTION 'This project already has 4 workspaces (the maximum). Delete an unused workspace before cloning another.';
    END IF;

    -- The clone keeps the source content language, so that language must exist
    -- in the target project (added on demand, never as the default).
    SELECT default_language_code INTO v_language
      FROM tbl_knowledge_workspaces WHERE workspace_id = p_source_workspace_id;
    INSERT INTO tbl_knowledge_languages (project_id, language_code, language_name, is_default, order_index)
    SELECT p_target_project_id, v_language, upper(v_language), false,
           COALESCE((SELECT MAX(order_index) + 1 FROM tbl_knowledge_languages WHERE project_id = p_target_project_id), 0)
     WHERE NOT EXISTS (
         SELECT 1 FROM tbl_knowledge_languages
          WHERE project_id = p_target_project_id AND language_code = v_language
     );

    v_slug := fn_generate_slug(p_target_workspace_name);
    IF v_slug IS NULL OR v_slug = '' THEN
        v_slug := 'clone-' || left(gen_random_uuid()::text, 8);
    END IF;
    IF EXISTS (
        SELECT 1 FROM tbl_knowledge_workspaces
         WHERE project_id = p_target_project_id AND workspace_slug = v_slug
    ) THEN
        v_slug := v_slug || '-' || left(replace(gen_random_uuid()::text, '-', ''), 6);
    END IF;

    SELECT COALESCE(MAX(display_order) + 1, 0) INTO v_order
      FROM tbl_knowledge_workspaces WHERE project_id = p_target_project_id;

    INSERT INTO tbl_knowledge_workspaces (
        product_id, project_id, workspace_name, workspace_slug, description,
        workspace_status, is_main, display_order, default_language_code, created_by
    ) VALUES (
        v_product, p_target_project_id, trim(p_target_workspace_name), v_slug,
        'Cloned from workspace ' || p_source_workspace_id,
        v_status, false, v_order, v_language, p_user_id
    ) RETURNING workspace_id INTO v_new_workspace;

    PERFORM fn_seed_demo_article_statuses(v_new_workspace);

    -- ---- categories -----------------------------------------------------
    -- Insert parents before children: order by recursive depth.
    FOR v_cat IN
        WITH RECURSIVE tree AS (
            SELECT c.category_id, c.parent_id, 1 AS depth
              FROM tbl_knowledge_categories c
             WHERE c.workspace_id = p_source_workspace_id
               AND c.parent_id IS NULL
            UNION ALL
            SELECT c.category_id, c.parent_id, t.depth + 1
              FROM tbl_knowledge_categories c
              JOIN tree t ON c.parent_id = t.category_id
             WHERE c.workspace_id = p_source_workspace_id
        ), selected AS (
            SELECT c.*
              FROM tbl_knowledge_categories c
             WHERE c.workspace_id = p_source_workspace_id
               AND (
                   v_mode = 'full'
                   OR c.category_id IN (
                       SELECT (value #>> '{}')::uuid FROM jsonb_array_elements(COALESCE(p_selected_categories, '[]'::jsonb))
                   )
                   -- descendants of a selected category are included
                   OR c.parent_id IN (
                       WITH RECURSIVE sub AS (
                           SELECT (value #>> '{}')::uuid AS category_id
                             FROM jsonb_array_elements(COALESCE(p_selected_categories, '[]'::jsonb))
                           UNION
                           SELECT ch.category_id
                             FROM tbl_knowledge_categories ch
                             JOIN sub ON ch.parent_id = sub.category_id
                       ) SELECT category_id FROM sub
                   )
               )
        )
        SELECT s.*, COALESCE(t.depth, 999) AS depth
          FROM selected s
          LEFT JOIN tree t ON t.category_id = s.category_id
         ORDER BY COALESCE(t.depth, 999), s.order_index, s.category_name
    LOOP
        INSERT INTO tbl_knowledge_categories (
            product_id, workspace_id, category_name, parent_id, category_type,
            status, version, is_locked, is_hidden, order_index, slug, created_by,
            language_code, translation_group_id
        ) VALUES (
            v_product, v_new_workspace, v_cat.category_name,
            NULL, -- parent remapped below
            v_cat.category_type, 'draft', 1, false, v_cat.is_hidden,
            v_cat.order_index, v_cat.slug, p_user_id,
            v_cat.language_code, gen_random_uuid()
        ) RETURNING category_id INTO v_new_cat;

        INSERT INTO ccat(src, tgt) VALUES (v_cat.category_id, v_new_cat);

        v_categories := v_categories + 1;
    END LOOP;

    -- Remap parents from the source→target map (a selected child whose parent
    -- was not selected becomes a root in the clone).
    UPDATE tbl_knowledge_categories c
       SET parent_id = pm.tgt
      FROM ccat m
      JOIN tbl_knowledge_categories src ON src.category_id = m.src
      JOIN ccat pm ON pm.src = src.parent_id
     WHERE c.category_id = m.tgt;

    UPDATE tbl_knowledge_categories c
       SET parent_id = NULL
      FROM ccat m
      JOIN tbl_knowledge_categories src ON src.category_id = m.src
      LEFT JOIN ccat pm ON pm.src = src.parent_id
     WHERE c.category_id = m.tgt
       AND pm.tgt IS NULL;

    -- ---- articles -------------------------------------------------------
    FOR v_art IN
        WITH RECURSIVE arts AS (
            SELECT a.*
              FROM tbl_articles_details a
             WHERE a.workspace_id = p_source_workspace_id
               AND (a.category_id IN (SELECT src FROM ccat)
                    -- root-level articles are part of the workspace too
                    OR (a.category_id IS NULL AND v_mode = 'full'))
               AND a.parent_article_id IS NULL
            UNION ALL
            SELECT a.*
              FROM tbl_articles_details a
              JOIN arts p ON a.parent_article_id = p.article_id
             WHERE a.workspace_id = p_source_workspace_id
        )
        SELECT * FROM arts ORDER BY category_id, order_index, articles_name
    LOOP
        INSERT INTO tbl_articles_details (
            user_id, product_id, workspace_id, category_id, parent_article_id,
            articles_name, slug, article_status, article_hide_show, is_active,
            is_locked, locked_by, locked_at, order_index, created_by,
            source_pdf_url, source_pdf_name, page_count, pdf_headings,
            metadata, summary, word_count, content_blocks, import_report,
            language_code, translation_group_id
        ) VALUES (
            p_user_id, v_product, v_new_workspace,
            (SELECT tgt FROM ccat WHERE src = v_art.category_id),
            NULL, -- parent remapped after insert
            v_art.articles_name, v_art.slug, fn_workspace_working_status(v_new_workspace), v_art.article_hide_show, true,
            false, NULL, NULL, v_art.order_index, p_user_id,
            v_art.source_pdf_url, v_art.source_pdf_name, v_art.page_count, v_art.pdf_headings,
            v_art.metadata, v_art.summary, v_art.word_count, v_art.content_blocks, v_art.import_report,
            v_art.language_code, gen_random_uuid()
        ) RETURNING article_id INTO v_new_art;

        INSERT INTO cart(src, tgt) VALUES (v_art.article_id, v_new_art);

        v_articles := v_articles + 1;
    END LOOP;

    -- Remap article parents (sub-articles) inside the clone.
    UPDATE tbl_articles_details a
       SET parent_article_id = pm.tgt
      FROM cart cm
      JOIN tbl_articles_details src ON src.article_id = cm.src
      JOIN cart pm ON pm.src = src.parent_article_id
     WHERE a.article_id = cm.tgt;

    -- ---- versions (draft + published snapshot) --------------------------
    FOR v_art IN
        SELECT cm.tgt AS new_id, s.draft_version_id, s.published_version_id
          FROM cart cm
          JOIN tbl_articles_details s ON s.article_id = cm.src
    LOOP
        -- draft version
        IF v_art.draft_version_id IS NOT NULL THEN
            SELECT article_content INTO v_content
              FROM tbl_article_versions WHERE version_id = v_art.draft_version_id;
            INSERT INTO tbl_article_versions (
                article_id, articles_name, article_content, article_content_type,
                version_number, version_status, created_by
            )
            SELECT v_art.new_id, articles_name, article_content, article_content_type,
                   1, 'draft', p_user_id
              FROM tbl_article_versions WHERE version_id = v_art.draft_version_id
            RETURNING version_id INTO v_new_version;

            UPDATE tbl_articles_details SET draft_version_id = v_new_version WHERE article_id = v_art.new_id;
            v_versions := v_versions + 1;
        END IF;

        -- published version kept as history, never as the clone's live status
        IF v_art.published_version_id IS NOT NULL
           AND v_art.published_version_id IS DISTINCT FROM v_art.draft_version_id THEN
            INSERT INTO tbl_article_versions (
                article_id, articles_name, article_content, article_content_type,
                version_number, version_status, created_by
            )
            SELECT v_art.new_id, articles_name, article_content, article_content_type,
                   2, 'archived', p_user_id
              FROM tbl_article_versions WHERE version_id = v_art.published_version_id
            RETURNING version_id INTO v_new_version;
            v_versions := v_versions + 1;
        END IF;
    END LOOP;

    -- ---- internal link rewrite -----------------------------------------
    -- Any reference to a cloned article's old id now points at its clone.
    FOR v_art IN SELECT src, tgt FROM cart
    LOOP
        UPDATE tbl_article_versions v
           SET article_content = replace(v.article_content, v_art.src::text, v_art.tgt::text)
         WHERE v.article_id IN (SELECT tgt FROM cart)
           AND v.article_content LIKE '%' || v_art.src::text || '%';
    END LOOP;

    INSERT INTO tbl_workspace_clone_history (
        source_workspace_id, target_workspace_id, project_id, clone_mode,
        selected_categories, result, status, idempotency_key, cloned_by
    ) VALUES (
        p_source_workspace_id, v_new_workspace, p_target_project_id, v_mode,
        COALESCE(p_selected_categories, '[]'::jsonb),
        jsonb_build_object('categories', v_categories, 'articles', v_articles, 'versions', v_versions),
        'completed', p_idempotency_key, p_user_id
    );

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('CLONE_WORKSPACE',
            'Cloned workspace ' || p_source_workspace_id || ' -> ' || v_new_workspace ||
            ' (' || v_categories || ' categories, ' || v_articles || ' articles)', p_user_id);

    o_result := jsonb_build_object(
        'workspaceId', v_new_workspace,
        'workspaceName', trim(p_target_workspace_name),
        'workspaceSlug', v_slug,
        'workspaceStatus', v_status,
        'categories', v_categories,
        'articles', v_articles,
        'versions', v_versions,
        'replayed', false
    );
END;
$$;

-- -----------------------------------------------------------------------------
-- Workspace statuses (project-owned, fully user-managed)
--
-- The status list is data, not code: the Reader Site serves a workspace when its
-- status has is_reader_visible, and a workspace can be Main when its status has
-- allows_main. Every status belongs to exactly one project, so each project has
-- its own vocabulary. Nothing is built in; any status no workspace uses can be
-- renamed or deleted.
-- -----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS sp_list_workspace_statuses(boolean, jsonb);
DROP PROCEDURE IF EXISTS sp_create_workspace_status(text, text, text, text, boolean, boolean, integer, uuid, jsonb);
DROP PROCEDURE IF EXISTS sp_update_workspace_status_definition(text, text, text, text, boolean, boolean, boolean, integer, uuid, jsonb);
DROP PROCEDURE IF EXISTS sp_delete_workspace_status_definition(text, uuid, jsonb);

CREATE OR REPLACE PROCEDURE sp_list_workspace_statuses(
    p_project_id uuid,
    p_include_inactive boolean DEFAULT false,
    INOUT o_result jsonb DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
BEGIN
    SELECT COALESCE(jsonb_agg(t ORDER BY t."orderIndex", t."displayName"), '[]'::jsonb)
      INTO o_result
    FROM (
        SELECT s.status_code AS "statusCode",
               s.display_name AS "displayName",
               s.description,
               s.badge_color AS "badgeColor",
               s.is_reader_visible AS "isReaderVisible",
               s.allows_main AS "allowsMain",
               s.is_active AS "isActive",
               s.order_index AS "orderIndex",
               (SELECT COUNT(*)::int FROM tbl_knowledge_workspaces w
                 WHERE w.project_id = s.project_id
                   AND w.workspace_status = s.status_code) AS "workspaceCount"
          FROM tbl_workspace_statuses s
         WHERE s.project_id = p_project_id
           AND (COALESCE(p_include_inactive, false) OR s.is_active)
    ) t;
END;
$$;

CREATE OR REPLACE PROCEDURE sp_create_workspace_status(
    p_project_id uuid,
    p_status_code text,
    p_display_name text,
    p_description text,
    p_badge_color text,
    p_is_reader_visible boolean,
    p_allows_main boolean,
    p_order_index integer,
    p_user_id uuid,
    INOUT o_result jsonb DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_code text := lower(trim(COALESCE(p_status_code, '')));
    v_name text := NULLIF(trim(COALESCE(p_display_name, '')), '');
    v_reader boolean := COALESCE(p_is_reader_visible, false);
    v_main boolean := COALESCE(p_allows_main, false);
    v_order integer;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM tbl_documentation_projects WHERE project_id = p_project_id) THEN
        RAISE EXCEPTION 'Project not found';
    END IF;
    IF v_code = '' OR v_code !~ '^[a-z][a-z0-9_-]{1,31}$' THEN
        RAISE EXCEPTION 'Status code must start with a letter and use lower-case letters, numbers, _ or -';
    END IF;
    IF v_name IS NULL THEN
        RAISE EXCEPTION 'Status display name is required';
    END IF;
    IF EXISTS (SELECT 1 FROM tbl_workspace_statuses WHERE project_id = p_project_id AND status_code = v_code) THEN
        RAISE EXCEPTION 'This project already has a workspace status %', v_code;
    END IF;

    -- Main is the project's public entry point, so Main always implies readable.
    IF v_main THEN
        v_reader := true;
    END IF;

    SELECT COALESCE(MAX(order_index) + 1, 0) INTO v_order
      FROM tbl_workspace_statuses WHERE project_id = p_project_id;

    INSERT INTO tbl_workspace_statuses (
        project_id, status_code, display_name, description, badge_color,
        is_reader_visible, allows_main, is_active, order_index
    ) VALUES (
        p_project_id, v_code, v_name, NULLIF(trim(COALESCE(p_description, '')), ''),
        COALESCE(NULLIF(trim(COALESCE(p_badge_color, '')), ''), 'zinc'),
        v_reader, v_main, true,
        COALESCE(p_order_index, v_order)
    );

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('CREATE_WORKSPACE_STATUS', 'Created workspace status ' || v_code || ' in project ' || p_project_id, p_user_id);

    o_result := jsonb_build_object(
        'projectId', p_project_id,
        'statusCode', v_code,
        'displayName', v_name,
        'isReaderVisible', v_reader,
        'allowsMain', v_main,
        'isActive', true
    );
END;
$$;

CREATE OR REPLACE PROCEDURE sp_update_workspace_status_definition(
    p_project_id uuid,
    p_status_code text,
    p_display_name text,
    p_description text,
    p_badge_color text,
    p_is_reader_visible boolean,
    p_allows_main boolean,
    p_is_active boolean,
    p_order_index integer,
    p_user_id uuid,
    INOUT o_result jsonb DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_row tbl_workspace_statuses%ROWTYPE;
    v_reader boolean;
    v_main boolean;
BEGIN
    SELECT * INTO v_row FROM tbl_workspace_statuses
     WHERE project_id = p_project_id AND status_code = p_status_code;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Workspace status not found in this project';
    END IF;

    v_reader := COALESCE(p_is_reader_visible, v_row.is_reader_visible);
    v_main := COALESCE(p_allows_main, v_row.allows_main);
    IF v_main THEN
        v_reader := true;
    END IF;

    UPDATE tbl_workspace_statuses
       SET display_name = COALESCE(NULLIF(trim(COALESCE(p_display_name, '')), ''), display_name),
           description = COALESCE(p_description, description),
           badge_color = COALESCE(NULLIF(trim(COALESCE(p_badge_color, '')), ''), badge_color),
           is_reader_visible = v_reader,
           allows_main = v_main,
           is_active = COALESCE(p_is_active, is_active),
           order_index = COALESCE(p_order_index, order_index),
           updated_at = NOW()
     WHERE project_id = p_project_id AND status_code = p_status_code;

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('UPDATE_WORKSPACE_STATUS', 'Updated workspace status ' || p_status_code || ' in project ' || p_project_id, p_user_id);

    o_result := jsonb_build_object('success', true, 'projectId', p_project_id, 'statusCode', p_status_code);
END;
$$;

CREATE OR REPLACE PROCEDURE sp_delete_workspace_status_definition(
    p_project_id uuid,
    p_status_code text,
    p_user_id uuid,
    INOUT o_result jsonb DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_used integer;
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM tbl_workspace_statuses
         WHERE project_id = p_project_id AND status_code = p_status_code
    ) THEN
        RAISE EXCEPTION 'Workspace status not found in this project';
    END IF;
    SELECT COUNT(*)::int INTO v_used
      FROM tbl_knowledge_workspaces
     WHERE project_id = p_project_id AND workspace_status = p_status_code;
    IF v_used > 0 THEN
        RAISE EXCEPTION 'Workspace status % is used by % workspace(s); move them first', p_status_code, v_used;
    END IF;

    DELETE FROM tbl_workspace_statuses
     WHERE project_id = p_project_id AND status_code = p_status_code;

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('DELETE_WORKSPACE_STATUS', 'Deleted workspace status ' || p_status_code || ' from project ' || p_project_id, p_user_id);

    o_result := jsonb_build_object('success', true, 'projectId', p_project_id, 'statusCode', p_status_code);
END;
$$;

-- -----------------------------------------------------------------------------
-- Project deletion
--
-- A project is only removed when all of its workspaces are empty: content is
-- never deleted implicitly. Main/empty checks for individual workspaces stay in
-- sp_delete_workspace. Clone history, languages, members and product bindings
-- are project-owned metadata and go with the project.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE PROCEDURE sp_delete_project(
    p_project_id uuid,
    p_user_id uuid,
    INOUT o_result jsonb DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_name text;
    v_workspaces integer;
    v_categories integer;
    v_articles integer;
BEGIN
    SELECT project_name INTO v_name
      FROM tbl_documentation_projects WHERE project_id = p_project_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Project not found';
    END IF;

    SELECT COUNT(*)::int INTO v_workspaces
      FROM tbl_knowledge_workspaces WHERE project_id = p_project_id;
    SELECT COUNT(*)::int INTO v_categories
      FROM tbl_knowledge_categories c
      JOIN tbl_knowledge_workspaces w ON w.workspace_id = c.workspace_id
     WHERE w.project_id = p_project_id;
    SELECT COUNT(*)::int INTO v_articles
      FROM tbl_articles_details a
      JOIN tbl_knowledge_workspaces w ON w.workspace_id = a.workspace_id
     WHERE w.project_id = p_project_id;

    IF v_categories > 0 OR v_articles > 0 THEN
        RAISE EXCEPTION 'Project "%" is not empty (% categories, % articles in % workspace(s)). Delete its content before deleting the project.',
            v_name, v_categories, v_articles, v_workspaces;
    END IF;

    DELETE FROM tbl_workspace_clone_history WHERE project_id = p_project_id;
    DELETE FROM tbl_knowledge_languages WHERE project_id = p_project_id;
    DELETE FROM tbl_project_members WHERE project_id = p_project_id;
    DELETE FROM tbl_documentation_project_products WHERE project_id = p_project_id;
    DELETE FROM tbl_knowledge_workspaces WHERE project_id = p_project_id;
    DELETE FROM tbl_documentation_projects WHERE project_id = p_project_id;

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('DELETE_PROJECT', 'Deleted project ' || v_name || ' (' || p_project_id || ')', p_user_id);

    o_result := jsonb_build_object('success', true, 'projectId', p_project_id, 'projectName', v_name);
END;
$$;

-- -----------------------------------------------------------------------------
-- Article statuses (per workspace, fully user-managed: add, edit, delete)
-- -----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS sp_list_article_statuses(boolean, jsonb);
DROP PROCEDURE IF EXISTS sp_create_article_status(text, text, text, text, boolean, boolean, boolean, integer, uuid, jsonb);
DROP PROCEDURE IF EXISTS sp_update_article_status_definition(text, text, text, text, boolean, boolean, boolean, boolean, integer, uuid, jsonb);
DROP PROCEDURE IF EXISTS sp_delete_article_status_definition(text, uuid, jsonb);

CREATE OR REPLACE PROCEDURE sp_list_article_statuses(
    p_workspace_id uuid,
    p_include_inactive boolean DEFAULT false,
    INOUT o_result jsonb DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
BEGIN
    SELECT COALESCE(jsonb_agg(t ORDER BY t."orderIndex", t."displayName"), '[]'::jsonb)
      INTO o_result
    FROM (
        SELECT s.status_code AS "statusCode",
               s.display_name AS "displayName",
               s.description,
               s.badge_color AS "badgeColor",
               s.is_reader_visible AS "isReaderVisible",
               s.is_archived AS "isArchived",
               s.is_active AS "isActive",
               s.order_index AS "orderIndex",
               (SELECT COUNT(*)::int FROM tbl_articles_details a
                 WHERE a.workspace_id = s.workspace_id
                   AND a.article_status = s.status_code) AS "articleCount"
          FROM tbl_article_statuses s
         WHERE s.workspace_id = p_workspace_id
           AND (COALESCE(p_include_inactive, false) OR s.is_active)
    ) t;
END;
$$;

CREATE OR REPLACE PROCEDURE sp_create_article_status(
    p_workspace_id uuid,
    p_status_code text,
    p_display_name text,
    p_description text,
    p_badge_color text,
    p_is_reader_visible boolean,
    p_is_archived boolean,
    p_order_index integer,
    p_user_id uuid,
    INOUT o_result jsonb DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_code text := lower(trim(COALESCE(p_status_code, '')));
    v_name text := NULLIF(trim(COALESCE(p_display_name, '')), '');
    v_reader boolean := COALESCE(p_is_reader_visible, false);
    v_archived boolean := COALESCE(p_is_archived, false);
    v_order integer;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM tbl_knowledge_workspaces WHERE workspace_id = p_workspace_id) THEN
        RAISE EXCEPTION 'Workspace not found';
    END IF;
    IF v_code = '' OR v_code !~ '^[a-z][a-z0-9_-]{1,31}$' THEN
        RAISE EXCEPTION 'Status code must start with a letter and use lower-case letters, numbers, _ or -';
    END IF;
    IF v_name IS NULL THEN
        RAISE EXCEPTION 'Status display name is required';
    END IF;
    IF EXISTS (SELECT 1 FROM tbl_article_statuses WHERE workspace_id = p_workspace_id AND status_code = v_code) THEN
        RAISE EXCEPTION 'This workspace already has a status %', v_code;
    END IF;
    IF v_archived THEN
        v_reader := false;
    END IF;

    SELECT COALESCE(MAX(order_index) + 1, 0) INTO v_order
      FROM tbl_article_statuses WHERE workspace_id = p_workspace_id;

    INSERT INTO tbl_article_statuses (
        workspace_id, status_code, display_name, description, badge_color,
        is_reader_visible, is_archived, is_active, order_index
    ) VALUES (
        p_workspace_id, v_code, v_name, NULLIF(trim(COALESCE(p_description, '')), ''),
        COALESCE(NULLIF(trim(COALESCE(p_badge_color, '')), ''), 'zinc'),
        v_reader, v_archived, true,
        COALESCE(p_order_index, v_order)
    );

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('CREATE_ARTICLE_STATUS', 'Created article status ' || v_code || ' in workspace ' || p_workspace_id, p_user_id);

    o_result := jsonb_build_object(
        'workspaceId', p_workspace_id,
        'statusCode', v_code,
        'displayName', v_name,
        'isReaderVisible', v_reader,
        'isArchived', v_archived,
        'isActive', true
    );
END;
$$;

CREATE OR REPLACE PROCEDURE sp_update_article_status_definition(
    p_workspace_id uuid,
    p_status_code text,
    p_display_name text,
    p_description text,
    p_badge_color text,
    p_is_reader_visible boolean,
    p_is_archived boolean,
    p_is_active boolean,
    p_order_index integer,
    p_user_id uuid,
    INOUT o_result jsonb DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_row tbl_article_statuses%ROWTYPE;
    v_reader boolean;
    v_archived boolean;
BEGIN
    SELECT * INTO v_row FROM tbl_article_statuses
     WHERE workspace_id = p_workspace_id AND status_code = p_status_code;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Article status not found in this workspace';
    END IF;

    v_archived := COALESCE(p_is_archived, v_row.is_archived);
    v_reader := COALESCE(p_is_reader_visible, v_row.is_reader_visible);
    IF v_archived THEN
        v_reader := false;
    END IF;

    UPDATE tbl_article_statuses
       SET display_name = COALESCE(NULLIF(trim(COALESCE(p_display_name, '')), ''), display_name),
           description = COALESCE(p_description, description),
           badge_color = COALESCE(NULLIF(trim(COALESCE(p_badge_color, '')), ''), badge_color),
           is_reader_visible = v_reader,
           is_archived = v_archived,
           is_active = COALESCE(p_is_active, is_active),
           order_index = COALESCE(p_order_index, order_index),
           updated_at = NOW()
     WHERE workspace_id = p_workspace_id AND status_code = p_status_code;

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('UPDATE_ARTICLE_STATUS', 'Updated article status ' || p_status_code || ' in workspace ' || p_workspace_id, p_user_id);

    o_result := jsonb_build_object('success', true, 'workspaceId', p_workspace_id, 'statusCode', p_status_code);
END;
$$;

CREATE OR REPLACE PROCEDURE sp_delete_article_status_definition(
    p_workspace_id uuid,
    p_status_code text,
    p_user_id uuid,
    INOUT o_result jsonb DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_used integer;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM tbl_article_statuses WHERE workspace_id = p_workspace_id AND status_code = p_status_code) THEN
        RAISE EXCEPTION 'Article status not found in this workspace';
    END IF;
    SELECT COUNT(*)::int INTO v_used
      FROM tbl_articles_details
     WHERE workspace_id = p_workspace_id AND article_status = p_status_code;
    IF v_used > 0 THEN
        RAISE EXCEPTION 'Article status % is used by % article(s); move them first', p_status_code, v_used;
    END IF;

    DELETE FROM tbl_article_statuses
     WHERE workspace_id = p_workspace_id AND status_code = p_status_code;

    INSERT INTO tbl_audit_logs (action, details, user_id)
    VALUES ('DELETE_ARTICLE_STATUS', 'Deleted article status ' || p_status_code || ' from workspace ' || p_workspace_id, p_user_id);

    o_result := jsonb_build_object('success', true, 'workspaceId', p_workspace_id, 'statusCode', p_status_code);
END;
$$;

-- Backfill the canonical workspace lifecycle vocabulary for projects created
-- before Phase 2. Existing custom statuses and workspace IDs are preserved.
DO $$
DECLARE
    v_project record;
BEGIN
    FOR v_project IN SELECT project_id FROM tbl_documentation_projects LOOP
        INSERT INTO tbl_workspace_statuses (
            project_id, status_code, display_name, description, badge_color,
            is_reader_visible, allows_main, is_active, order_index
        ) VALUES
            (v_project.project_id, 'public', 'Public', 'Published documentation served by the Reader Site.', 'green', true, true, true, 0),
            (v_project.project_id, 'draft', 'Draft', 'Work in progress, hidden from the Reader Site.', 'zinc', false, false, true, 1),
            (v_project.project_id, 'beta', 'Beta', 'Preview workspace for controlled validation.', 'amber', false, false, true, 2),
            (v_project.project_id, 'deprecated', 'Deprecated', 'Retired workspace kept for reference.', 'red', false, false, true, 3)
        ON CONFLICT (project_id, status_code) DO NOTHING;
    END LOOP;
END;
$$;
