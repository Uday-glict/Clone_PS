-- =============================================================================
-- Reset documentation projects, workspaces and their content
--
-- DESTRUCTIVE. Removes every documentation project, workspace, category,
-- article and version on the target database so the empty state can be tested.
-- Users, products, organizations, assets and audit history are kept.
--
-- Refuses to run against the production database name.
--
--   psql -U postgres -d pathsmart_ai_migrate -v ON_ERROR_STOP=1 \
--        -f scripts/resetProjectsWorkspaces.sql
--
-- Take a backup first:
--   pg_dump -U postgres --no-owner --no-privileges pathsmart_ai_migrate \
--     -f backups/pathsmart_ai_migrate-before-reset.sql
-- =============================================================================
\set ON_ERROR_STOP 1
\pset pager off

BEGIN;

DO $$
BEGIN
    IF current_database() = 'pathsmart_ai' THEN
        RAISE EXCEPTION 'Refusing to reset the production database %. Run this on a clone (pathsmart_ai_migrate).', current_database();
    END IF;
END $$;

\echo 'Before:'
SELECT
    (SELECT count(*) FROM tbl_documentation_projects) AS projects,
    (SELECT count(*) FROM tbl_knowledge_workspaces)  AS workspaces,
    (SELECT count(*) FROM tbl_knowledge_categories)  AS categories,
    (SELECT count(*) FROM tbl_articles_details)      AS articles;

-- CASCADE clears tables that reference the truncated rows (versions, feedback,
-- relations, clone history). Everything here is documentation content.
TRUNCATE TABLE
    tbl_article_versions,
    tbl_articles_details,
    tbl_knowledge_categories,
    tbl_workspace_clone_history,
    tbl_knowledge_workspaces,
    tbl_documentation_project_products,
    tbl_project_members,
    tbl_knowledge_languages,
    tbl_documentation_projects
RESTART IDENTITY CASCADE;

\echo 'After:'
SELECT
    (SELECT count(*) FROM tbl_documentation_projects) AS projects,
    (SELECT count(*) FROM tbl_knowledge_workspaces)  AS workspaces,
    (SELECT count(*) FROM tbl_knowledge_categories)  AS categories,
    (SELECT count(*) FROM tbl_articles_details)      AS articles;

COMMIT;

\echo 'Documentation projects/workspaces/content reset. Products, users and assets were not touched.'
