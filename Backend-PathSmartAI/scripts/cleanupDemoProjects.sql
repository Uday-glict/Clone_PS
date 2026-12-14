-- =============================================================================
-- Demo-project cleanup (audit first, archive on explicit instruction)
--
-- Default run is READ ONLY: it lists documentation projects with their
-- workspaces and article/category counts so demo/seeded records can be told
-- apart from real customer data. Nothing is changed.
--
--     psql -U postgres -d <db> -f scripts/cleanupDemoProjects.sql
--
-- To archive the demo projects that belong to a specific owner account:
--
--     psql -U postgres -d <db> -v apply=1 -v demo_owner='demo21@gmail.com' \
--          -f scripts/cleanupDemoProjects.sql
--
-- Archiving sets tbl_documentation_projects.project_status = 'archived' and
-- leaves every category, article, version, media row and user untouched. An
-- archived project is refused by the Reader Site scope endpoint (404) and is
-- skipped by the public reader, while its content stays recoverable:
--
--     UPDATE tbl_documentation_projects SET project_status = 'active'
--      WHERE project_slug IN (...);
--
-- HARD DELETE is deliberately not part of this script. If a reviewed demo
-- project must be removed physically, take a backup first and delete in this
-- order, inside one transaction:
--     tbl_project_members, tbl_workspace_clone_history,
--     tbl_documentation_project_products, tbl_knowledge_languages,
--     (its workspaces, after their categories/articles/versions),
--     tbl_documentation_projects.
-- Merge that into a reviewed migration; do not run it against production
-- without explicit approval and a verified backup.
-- =============================================================================
\set ON_ERROR_STOP 1
\pset pager off

\if :{?apply}
\else
  \set apply 0
\endif

\echo '--- Documentation projects (all) -------------------------------------'
SELECT p.project_slug,
       p.project_name,
       p.project_status,
       p.created_at::date AS created,
       u.email AS created_by,
       (SELECT count(*) FROM tbl_knowledge_workspaces w WHERE w.project_id = p.project_id) AS workspaces,
       (SELECT count(*) FROM tbl_knowledge_categories c
          JOIN tbl_knowledge_workspaces w ON w.workspace_id = c.workspace_id
         WHERE w.project_id = p.project_id) AS categories,
       (SELECT count(*) FROM tbl_articles_details a
          JOIN tbl_knowledge_workspaces w ON w.workspace_id = a.workspace_id
         WHERE w.project_id = p.project_id) AS articles
  FROM tbl_documentation_projects p
  LEFT JOIN tbl_users u ON u.id = p.created_by
 ORDER BY p.created_at;

\echo ''
\echo '--- Probable demo/seeded projects ------------------------------------'
SELECT p.project_slug,
       p.project_name,
       p.project_status,
       (SELECT count(*) FROM tbl_articles_details a
          JOIN tbl_knowledge_workspaces w ON w.workspace_id = a.workspace_id
         WHERE w.project_id = p.project_id) AS articles,
       CASE
         WHEN p.project_slug ~ '^(qa-|smoke-|demo-)' THEN 'slug pattern'
         WHEN p.project_name ILIKE 'QA %' OR p.project_name ILIKE 'Smoke Project%' THEN 'name pattern'
         ELSE 'review manually'
       END AS reason
  FROM tbl_documentation_projects p
 ORDER BY reason, p.project_slug;

\if :apply
\if :{?demo_owner}
\echo ''
\echo '--- Archiving projects owned by' :demo_owner '----------------------'
BEGIN;

WITH target AS (
  SELECT p.project_id, p.project_slug
    FROM tbl_documentation_projects p
    JOIN tbl_users u ON u.id = p.created_by
   WHERE u.email = :'demo_owner'
     AND p.project_slug ~ '^(qa-|smoke-|demo-)'
)
UPDATE tbl_documentation_projects p
   SET project_status = 'archived', updated_at = NOW()
  FROM target t
 WHERE p.project_id = t.project_id
   AND p.project_status <> 'archived';

INSERT INTO tbl_audit_logs (action, details, user_id)
SELECT 'ARCHIVE_DEMO_PROJECTS',
       'Archived demo projects for ' || :'demo_owner',
       (SELECT id FROM tbl_users WHERE email = :'demo_owner' LIMIT 1);

COMMIT;
\echo 'Archived matching demo projects. Content and users were not deleted.'
\else
\echo 'apply=1 requires demo_owner=<email>; nothing was changed.'
\endif
\else
\echo ''
\echo 'Audit only. Re-run with -v apply=1 -v demo_owner=<email> to archive demo projects.'
\endif
