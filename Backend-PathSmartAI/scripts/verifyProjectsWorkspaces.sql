-- =============================================================================
-- Regression verification: projects, workspaces, main selection, languages,
-- cloning, isolation. Runs against a migrated database (use a clone, never
-- production) and fails loudly on the first broken invariant.
--
--   psql -v ON_ERROR_STOP=1 -d pathsmart_ai_migrate -f scripts/verifyProjectsWorkspaces.sql
--
-- Writes nothing outside its transaction: everything is rolled back at the end.
-- =============================================================================
\set ON_ERROR_STOP 1
\pset pager off

BEGIN;

CREATE TEMP TABLE qa_results (
    step     text,
    expected text,
    actual   text,
    ok       boolean
) ON COMMIT DROP;

DO $qa$
DECLARE
    v_org        uuid;
    v_prod       uuid;
    v_user       uuid;
    v_project    uuid;
    v_v1         uuid;
    v_next       uuid;
    v_src        uuid;
    v_src_proj   uuid;
    v_clone      jsonb;
    v_msg        text;
    v_cats_before int;
    v_arts_before int;
    v_count      integer;
    v_val        text;
    v_pick       uuid;
    v_pub_before integer;
    v_status_proj uuid;
    v_status_ws   uuid;
BEGIN
    -- Baseline captured before any procedure runs, so the "Main switch does not
    -- publish" assertion is relative to this database rather than a constant.
    SELECT count(*) INTO v_pub_before FROM tbl_articles_details WHERE article_status = 'published';

    SELECT organization_id INTO v_org FROM tbl_organizations ORDER BY created_at LIMIT 1;
    SELECT id INTO v_prod FROM tbl_products ORDER BY created_date LIMIT 1;
    SELECT user_id INTO v_user FROM tbl_organization_members LIMIT 1;

    -- ---------------------------------------------------------------- 1. create
    CALL sp_create_project(
        v_org, 'QA Project', 'qa-project', 'verification project',
        ARRAY[v_prod]::uuid[], 'en', 'English', '{}'::jsonb, '{}'::jsonb, v_user,
        v_clone
    );
    v_project := (v_clone->>'id')::uuid;

    INSERT INTO qa_results
    SELECT '1. project created', 'project row', v_project::text, v_project IS NOT NULL;

    SELECT workspace_id INTO v_v1 FROM tbl_knowledge_workspaces
     WHERE project_id = v_project AND is_main;
    INSERT INTO qa_results
    SELECT '2. default V1 workspace is Main/Public',
           'V1/public/main',
           COALESCE((SELECT workspace_name || '/' || workspace_status || '/' || is_main::text
                       FROM tbl_knowledge_workspaces WHERE workspace_id = v_v1), 'missing'),
           EXISTS (SELECT 1 FROM tbl_knowledge_workspaces
                    WHERE workspace_id = v_v1 AND workspace_name = 'V1'
                      AND workspace_status = 'public' AND is_main);

    INSERT INTO qa_results
    SELECT '3. default language registered', 'en/default',
           (SELECT language_code || '/' || is_default::text FROM tbl_knowledge_languages
             WHERE project_id = v_project AND is_default),
           EXISTS (SELECT 1 FROM tbl_knowledge_languages
                    WHERE project_id = v_project AND language_code = 'en' AND is_default);

    -- ------------------------------------------------------ 4. duplicate slug
    BEGIN
        CALL sp_create_project(v_org, 'Dup', 'qa-project', NULL, ARRAY[v_prod]::uuid[],
                               'en', 'English', NULL, NULL, v_user, v_clone);
        v_msg := 'no error';
    EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM;
    END;
    INSERT INTO qa_results
    SELECT '4. duplicate project slug rejected', 'error', v_msg, v_msg LIKE '%slug%';

    -- ------------------------------------------------------- 5. second workspace
    CALL sp_create_workspace(v_project, 'Next', 'next', 'beta workspace', 'beta', 'en', v_user, v_clone);
    v_next := (v_clone->>'id')::uuid;
    INSERT INTO qa_results
    SELECT '5. beta workspace created', 'beta/false',
           (SELECT workspace_status || '/' || is_main::text FROM tbl_knowledge_workspaces WHERE workspace_id = v_next),
           EXISTS (SELECT 1 FROM tbl_knowledge_workspaces
                    WHERE workspace_id = v_next AND workspace_status = 'beta' AND NOT is_main);

    -- ------------------------------------------------ 6. beta cannot be Main
    BEGIN
        CALL sp_set_main_workspace(v_next, v_user, v_clone);
        v_msg := 'no error';
    EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM;
    END;
    INSERT INTO qa_results
    SELECT '6. Beta cannot become Main', 'error', v_msg, v_msg <> 'no error';

    -- --------------------------------------------- 7. Main cannot be deprecated
    BEGIN
        CALL sp_set_workspace_status(v_v1, 'deprecated', v_user, v_clone);
        v_msg := 'no error';
    EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM;
    END;
    INSERT INTO qa_results
    SELECT '7. Main cannot be Deprecated', 'error', v_msg, v_msg <> 'no error';

    -- -------------------------------------- 8. promotion + Main switch (allowed)
    CALL sp_set_workspace_status(v_next, 'public', v_user, v_clone);
    CALL sp_set_main_workspace(v_next, v_user, v_clone);
    SELECT count(*) INTO v_count FROM tbl_knowledge_workspaces
     WHERE project_id = v_project AND is_main;
    INSERT INTO qa_results
    SELECT '8. exactly one Main after switch', '1', v_count::text, v_count = 1;
    INSERT INTO qa_results
    SELECT '9. Main is the promoted workspace', v_next::text,
           (SELECT workspace_id::text FROM tbl_knowledge_workspaces
             WHERE project_id = v_project AND is_main),
           EXISTS (SELECT 1 FROM tbl_knowledge_workspaces
                    WHERE project_id = v_project AND is_main AND workspace_id = v_next);

    -- --------------------------- 10. Main switch never changes article status
    SELECT count(*) INTO v_count FROM tbl_articles_details WHERE article_status = 'published';
    INSERT INTO qa_results
    SELECT '10. published article count unchanged by Main switch',
           v_pub_before::text, v_count::text, v_count = v_pub_before;

    -- ------------------------------------------------------ 11. languages
    CALL sp_create_project_language(v_project, 'ar', 'Arabic', true, v_user, v_clone);
    CALL sp_set_default_project_language(v_project, 'ar', v_user, v_clone);
    INSERT INTO qa_results
    SELECT '11. second language added, RTL preserved', 'ar/true',
           (SELECT language_code || '/' || is_rtl::text FROM tbl_knowledge_languages
             WHERE project_id = v_project AND language_code = 'ar'),
           EXISTS (SELECT 1 FROM tbl_knowledge_languages
                    WHERE project_id = v_project AND language_code = 'ar' AND is_rtl);
    INSERT INTO qa_results
    SELECT '12. default language switched', 'ar',
           (SELECT language_code FROM tbl_knowledge_languages
             WHERE project_id = v_project AND is_default),
           EXISTS (SELECT 1 FROM tbl_knowledge_languages
                    WHERE project_id = v_project AND language_code = 'ar' AND is_default);
    INSERT INTO qa_results
    SELECT '13. adding a language creates no content', '0',
           (SELECT count(*)::text FROM tbl_articles_details WHERE language_code = 'ar'),
           NOT EXISTS (SELECT 1 FROM tbl_articles_details WHERE language_code = 'ar');

    -- -------------------------------------------- 14. cannot delete Main
    BEGIN
        CALL sp_delete_workspace(v_next, v_user, v_clone);
        v_msg := 'no error';
    EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM;
    END;
    INSERT INTO qa_results
    SELECT '14. Main workspace cannot be deleted', 'error', v_msg, v_msg <> 'no error';

    -- ----------------------------------- 15. clone a populated workspace
    SELECT w.workspace_id INTO v_src
      FROM tbl_knowledge_workspaces w
     WHERE EXISTS (SELECT 1 FROM tbl_knowledge_categories c WHERE c.workspace_id = w.workspace_id)
     ORDER BY w.created_at LIMIT 1;
    SELECT project_id INTO v_src_proj FROM tbl_knowledge_workspaces WHERE workspace_id = v_src;
    SELECT count(*) INTO v_cats_before FROM tbl_knowledge_categories WHERE workspace_id = v_src;
    SELECT count(*) INTO v_arts_before FROM tbl_articles_details WHERE workspace_id = v_src;

    CALL sp_clone_workspace(v_src, v_src_proj, 'Clone QA', 'beta', 'full', '[]'::jsonb,
                            v_user, 'qa-clone-key-1', v_clone);

    INSERT INTO qa_results
    SELECT '15. full clone copied every category', v_cats_before::text,
           (v_clone->>'categories'),
           (v_clone->>'categories')::int = v_cats_before;
    INSERT INTO qa_results
    SELECT '16. full clone copied every article (incl. root-level)', v_arts_before::text,
           (v_clone->>'articles'),
           (v_clone->>'articles')::int = v_arts_before;

    INSERT INTO qa_results
    SELECT '17. cloned articles never arrive published', '0',
           (SELECT count(*)::text FROM tbl_articles_details
             WHERE workspace_id = (v_clone->>'workspaceId')::uuid AND article_status <> 'draft'),
           NOT EXISTS (SELECT 1 FROM tbl_articles_details
                        WHERE workspace_id = (v_clone->>'workspaceId')::uuid
                          AND article_status <> 'draft');

    INSERT INTO qa_results
    SELECT '18. clone is not Main and is Beta', 'beta/false',
           (SELECT workspace_status || '/' || is_main::text FROM tbl_knowledge_workspaces
             WHERE workspace_id = (v_clone->>'workspaceId')::uuid),
           EXISTS (SELECT 1 FROM tbl_knowledge_workspaces
                    WHERE workspace_id = (v_clone->>'workspaceId')::uuid
                      AND workspace_status = 'beta' AND NOT is_main);

    -- -------------------------------------------- 19. source is untouched
    INSERT INTO qa_results
    SELECT '19. source workspace unchanged (categories)', v_cats_before::text,
           (SELECT count(*)::text FROM tbl_knowledge_categories WHERE workspace_id = v_src),
           (SELECT count(*) FROM tbl_knowledge_categories WHERE workspace_id = v_src) = v_cats_before;
    INSERT INTO qa_results
    SELECT '20. source workspace unchanged (articles)', v_arts_before::text,
           (SELECT count(*)::text FROM tbl_articles_details WHERE workspace_id = v_src),
           (SELECT count(*) FROM tbl_articles_details WHERE workspace_id = v_src) = v_arts_before;

    -- --------------------------------------- 21. idempotent clone replay
    CALL sp_clone_workspace(v_src, v_src_proj, 'Clone QA again', 'beta', 'full', '[]'::jsonb,
                            v_user, 'qa-clone-key-1', v_clone);
    INSERT INTO qa_results
    SELECT '21. replayed clone returns the same workspace', 'true',
           COALESCE(v_clone->>'replayed', 'false'),
           (v_clone->>'replayed') = 'true';

    -- -------------------------------- 22. no cross-workspace hierarchy leak
    SELECT count(*) INTO v_count
      FROM tbl_knowledge_categories c
      JOIN tbl_knowledge_categories p ON p.category_id = c.parent_id
     WHERE c.workspace_id <> p.workspace_id;
    INSERT INTO qa_results
    SELECT '22. no cross-workspace category parents', '0', v_count::text, v_count = 0;

    SELECT count(*) INTO v_count
      FROM tbl_articles_details a
      JOIN tbl_articles_details p ON p.article_id = a.parent_article_id
     WHERE a.workspace_id <> p.workspace_id;
    INSERT INTO qa_results
    SELECT '23. no cross-workspace article parents', '0', v_count::text, v_count = 0;

    -- ---------------------------------------------- 24. selective clone
    SELECT category_id INTO v_pick FROM tbl_knowledge_categories
     WHERE workspace_id = v_src AND parent_id IS NULL ORDER BY order_index LIMIT 1;
    CALL sp_clone_workspace(v_src, v_src_proj, 'Clone Selected', 'beta', 'selection',
                            jsonb_build_array(v_pick::text), v_user, 'qa-clone-key-2', v_clone);
    INSERT INTO qa_results
    SELECT '24. selective clone copies only the chosen subtree', 'true',
           (v_clone->>'categories') || ' categories',
           (v_clone->>'categories')::int >= 1
           AND (v_clone->>'categories')::int < v_cats_before;

    -- ------------------------------- 25. translation groups unique per language
    SELECT count(*) INTO v_count FROM (
        SELECT translation_group_id, language_code
          FROM tbl_articles_details GROUP BY 1,2 HAVING count(*) > 1
    ) d;
    INSERT INTO qa_results
    SELECT '25. translation groups unique per language', '0', v_count::text, v_count = 0;

    -- -------------------------------------- 26. one Main per project (global)
    SELECT count(*) INTO v_count FROM (
        SELECT project_id FROM tbl_knowledge_workspaces
         WHERE is_main GROUP BY project_id HAVING count(*) > 1
    ) m;
    INSERT INTO qa_results
    SELECT '26. no project has two Main workspaces', '0', v_count::text, v_count = 0;

    -- --------------------------- 27. every project still has a Main workspace
    SELECT count(*) INTO v_count FROM tbl_documentation_projects p
     WHERE NOT EXISTS (SELECT 1 FROM tbl_knowledge_workspaces w
                        WHERE w.project_id = p.project_id AND w.is_main);
    INSERT INTO qa_results
    SELECT '27. every project has a Main workspace', '0', v_count::text, v_count = 0;

    -- ------------------------------------ 28. four-workspace cap (creation)
    -- The QA project already has V1 + Next. Fill it to four, then reject a fifth.
    CALL sp_create_workspace(v_project, 'Third', 'third', NULL, 'beta', 'en', v_user, v_clone);
    CALL sp_create_workspace(v_project, 'Fourth', 'fourth', NULL, 'beta', 'en', v_user, v_clone);
    BEGIN
        CALL sp_create_workspace(v_project, 'Fifth', 'fifth', NULL, 'beta', 'en', v_user, v_clone);
        v_msg := 'no error';
    EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM;
    END;
    SELECT count(*) INTO v_count FROM tbl_knowledge_workspaces WHERE project_id = v_project;
    INSERT INTO qa_results
    SELECT '28. fifth workspace rejected at the cap', '4/error',
           v_count::text || '/' || CASE WHEN v_msg = 'no error' THEN 'allowed' ELSE 'error' END,
           v_count = 4 AND v_msg <> 'no error';

    -- --------------------------------------- 29. four-workspace cap (clone)
    BEGIN
        CALL sp_clone_workspace(v_src, v_project, 'Fifth Clone', 'beta', 'full',
                                '[]'::jsonb, v_user, 'qa-clone-key-3', v_clone);
        v_msg := 'no error';
    EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM;
    END;
    INSERT INTO qa_results
    SELECT '29. clone rejected at the cap', 'error', v_msg, v_msg <> 'no error';

    -- ---------------------------------- 30. dynamic status vocabulary seeded
    SELECT count(*) INTO v_count FROM tbl_workspace_statuses WHERE is_system;
    INSERT INTO qa_results
    SELECT '30. built-in status vocabulary seeded', '3', v_count::text, v_count >= 3;

    -- ------------------------ 31. a custom status is usable immediately
    CALL sp_create_workspace_status('staging', 'Staging', 'QA staging status', 'blue', true, false, NULL, v_user, v_clone);
    CALL sp_create_project(v_org, 'Status Project', 'status-project', NULL, ARRAY[v_prod]::uuid[],
                           'en', 'English', '{}'::jsonb, '{}'::jsonb, v_user, v_clone);
    v_status_proj := (v_clone->>'id')::uuid;
    CALL sp_create_workspace(v_status_proj, 'Staging WS', 'staging-ws', NULL, 'staging', 'en', v_user, v_clone);
    v_status_ws := (v_clone->>'id')::uuid;
    INSERT INTO qa_results
    SELECT '31. custom status stored and Reader-visible', 'staging/true',
           COALESCE((SELECT w.workspace_status || '/' || s.is_reader_visible::text
                       FROM tbl_knowledge_workspaces w
                       JOIN tbl_workspace_statuses s ON s.status_code = w.workspace_status
                      WHERE w.workspace_id = v_status_ws), 'missing'),
           EXISTS (SELECT 1 FROM tbl_knowledge_workspaces w
                     JOIN tbl_workspace_statuses s ON s.status_code = w.workspace_status
                    WHERE w.workspace_id = v_status_ws
                      AND w.workspace_status = 'staging' AND s.is_reader_visible);

    -- ----------------------- 32. non-Main-eligible status cannot become Main
    BEGIN
        CALL sp_set_main_workspace(v_status_ws, v_user, v_clone);
        v_msg := 'no error';
    EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM;
    END;
    INSERT INTO qa_results
    SELECT '32. custom non-Main status rejected as Main', 'error', v_msg, v_msg <> 'no error';

    -- ------------------ 33. the Main workspace keeps a Main-eligible status
    SELECT workspace_id INTO v_pick FROM tbl_knowledge_workspaces
     WHERE project_id = v_status_proj AND is_main;
    BEGIN
        CALL sp_set_workspace_status(v_pick, 'staging', v_user, v_clone);
        v_msg := 'no error';
    EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM;
    END;
    INSERT INTO qa_results
    SELECT '33. Main keeps a Main-eligible status', 'error', v_msg, v_msg <> 'no error';

    -- ------------------------- 34. an in-use status cannot be deactivated
    BEGIN
        CALL sp_update_workspace_status_definition('staging', NULL, NULL, NULL, NULL, NULL, false, NULL, v_user, v_clone);
        v_msg := 'no error';
    EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM;
    END;
    INSERT INTO qa_results
    SELECT '34. in-use status cannot be deactivated', 'error', v_msg, v_msg <> 'no error';

    -- --------------------------- 35. a built-in status cannot be deleted
    BEGIN
        CALL sp_delete_workspace_status_definition('public', v_user, v_clone);
        v_msg := 'no error';
    EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM;
    END;
    INSERT INTO qa_results
    SELECT '35. built-in status cannot be deleted', 'error', v_msg, v_msg <> 'no error';

    -- ----------------------------- 36. unknown status rejected on create
    BEGIN
        CALL sp_create_workspace(v_status_proj, 'Bogus', 'bogus', NULL, 'does-not-exist', 'en', v_user, v_clone);
        v_msg := 'no error';
    EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM;
    END;
    INSERT INTO qa_results
    SELECT '36. unknown status rejected on create', 'error', v_msg, v_msg <> 'no error';
END;
$qa$;

\echo ''
\echo '================ PROJECT / WORKSPACE QA ================'
SELECT step, expected, actual, CASE WHEN ok THEN 'PASS' ELSE 'FAIL' END AS result
  FROM qa_results ORDER BY step;

DO $gate$
DECLARE
    v_failures text;
BEGIN
    SELECT string_agg(step || ' (expected ' || expected || ', got ' || actual || ')', '; ')
      INTO v_failures
      FROM qa_results WHERE NOT ok;
    IF v_failures IS NOT NULL THEN
        RAISE EXCEPTION 'QA FAILED: %', v_failures;
    END IF;
END;
$gate$;

\echo 'ALL PROJECT/WORKSPACE CHECKS PASSED'
ROLLBACK;
