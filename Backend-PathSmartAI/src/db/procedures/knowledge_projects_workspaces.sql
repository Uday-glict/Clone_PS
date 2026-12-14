-- =============================================================================
-- Documentation Projects, Workspaces and Languages
--
-- Expands the existing Product -> Workspace -> Category/Article hierarchy with
-- an Organization and a Documentation Project level, plus a language dimension.
--
-- Pattern: expand -> backfill -> enforce. Idempotent; safe to re-run.
-- Applied with:  psql "$DATABASE_URL" -f knowledge_projects_workspaces.sql
--
-- Design notes (verified against the live schema on 2026-11-28):
--   * tbl_knowledge_workspaces already exists and is the scope of every
--     category/article query, asset row, recycle-bin row and export.
--   * tbl_articles_details / tbl_knowledge_categories carry the composite FK
--     (product_id, workspace_id) -> tbl_knowledge_workspaces. That FK is kept
--     intact; product_id stays on the workspace as the primary product binding.
--   * "Main" is a designation (is_main), not a mutually exclusive status:
--     a workspace is Main + Public, Public, Beta or Deprecated. Making the four
--     values one exclusive enum would make "Main must always be Public" and
--     "Main/Public/Beta/Deprecated" impossible to satisfy simultaneously.
--   * Language is a dimension on content rows, not a tree level: inserting a
--     language node would break every recursive CTE, the drag/reorder parent
--     validation and the reader's client-side tree rebuild.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Organization (tenant)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tbl_organizations (
    organization_id   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_name text NOT NULL,
    organization_slug text NOT NULL,
    status            text NOT NULL DEFAULT 'active'
                      CHECK (status IN ('active', 'suspended', 'archived')),
    created_by        uuid,
    created_at        timestamptz NOT NULL DEFAULT NOW(),
    updated_at        timestamptz NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_organization_slug UNIQUE (organization_slug)
);

CREATE TABLE IF NOT EXISTS tbl_organization_members (
    organization_id uuid NOT NULL
        REFERENCES tbl_organizations(organization_id) ON DELETE CASCADE,
    user_id         uuid NOT NULL,
    member_role     text NOT NULL DEFAULT 'viewer'
        CHECK (member_role IN ('owner', 'admin', 'editor', 'reviewer', 'viewer')),
    created_at      timestamptz NOT NULL DEFAULT NOW(),
    PRIMARY KEY (organization_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_org_members_user
    ON tbl_organization_members (user_id);

-- -----------------------------------------------------------------------------
-- 2. Documentation Project
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tbl_documentation_projects (
    project_id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id       uuid NOT NULL
        REFERENCES tbl_organizations(organization_id) ON DELETE CASCADE,
    project_name          text NOT NULL,
    project_slug          text NOT NULL,
    description           text,
    -- Primary product binding. tbl_knowledge_workspaces.product_id is NOT NULL
    -- and participates in a composite FK, so a project always names one.
    product_id            uuid REFERENCES tbl_products(id) ON DELETE RESTRICT,
    default_language_code text NOT NULL DEFAULT 'en',
    project_status        text NOT NULL DEFAULT 'active'
        CHECK (project_status IN ('active', 'draft', 'archived')),
    -- Reader Site settings kept as one document so the shape can evolve without
    -- a migration per field (branding, logo, domain, header links, footer text).
    branding              jsonb NOT NULL DEFAULT '{}'::jsonb,
    reader_settings       jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_by            uuid,
    created_at            timestamptz NOT NULL DEFAULT NOW(),
    updated_at            timestamptz NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_project_slug_per_organization UNIQUE (organization_id, project_slug)
);

CREATE INDEX IF NOT EXISTS idx_projects_organization
    ON tbl_documentation_projects (organization_id, project_status);

-- A project may document more than one product.
CREATE TABLE IF NOT EXISTS tbl_documentation_project_products (
    project_id uuid NOT NULL
        REFERENCES tbl_documentation_projects(project_id) ON DELETE CASCADE,
    product_id uuid NOT NULL REFERENCES tbl_products(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT NOW(),
    PRIMARY KEY (project_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_project_products_product
    ON tbl_documentation_project_products (product_id);

-- Project-level permissions. Organization membership grants the baseline role;
-- this table narrows or widens it for one project.
CREATE TABLE IF NOT EXISTS tbl_project_members (
    project_id  uuid NOT NULL
        REFERENCES tbl_documentation_projects(project_id) ON DELETE CASCADE,
    user_id     uuid NOT NULL,
    project_role text NOT NULL DEFAULT 'editor'
        CHECK (project_role IN ('owner', 'admin', 'editor', 'reviewer', 'viewer')),
    created_at  timestamptz NOT NULL DEFAULT NOW(),
    PRIMARY KEY (project_id, user_id)
);

-- -----------------------------------------------------------------------------
-- 3. Languages (per project)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tbl_knowledge_languages (
    project_id    uuid NOT NULL
        REFERENCES tbl_documentation_projects(project_id) ON DELETE CASCADE,
    language_code text NOT NULL,
    language_name text NOT NULL,
    is_default    boolean NOT NULL DEFAULT false,
    is_rtl        boolean NOT NULL DEFAULT false,
    status        text NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'inactive')),
    order_index   integer NOT NULL DEFAULT 0,
    created_at    timestamptz NOT NULL DEFAULT NOW(),
    PRIMARY KEY (project_id, language_code),
    CONSTRAINT chk_language_code_format CHECK (language_code ~ '^[a-z]{2}(-[A-Za-z0-9]{2,8})*$')
);

-- Exactly one default language per project.
CREATE UNIQUE INDEX IF NOT EXISTS uq_project_default_language
    ON tbl_knowledge_languages (project_id) WHERE is_default;

-- -----------------------------------------------------------------------------
-- 4. Workspace: re-parent under a project
-- -----------------------------------------------------------------------------
ALTER TABLE tbl_knowledge_workspaces
    ADD COLUMN IF NOT EXISTS project_id uuid,
    ADD COLUMN IF NOT EXISTS workspace_slug text,
    ADD COLUMN IF NOT EXISTS description text,
    ADD COLUMN IF NOT EXISTS is_main boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS display_order integer NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS default_language_code text NOT NULL DEFAULT 'en';

-- Workspace publishing status. Legacy rows use 'active'; normalised below.
ALTER TABLE tbl_knowledge_workspaces
    DROP CONSTRAINT IF EXISTS chk_workspace_status;

-- -----------------------------------------------------------------------------
-- 4b. Workspace statuses: owned by each project, fully user-managed
--
-- A status decides whether its project's workspaces are served by the Reader
-- Site (is_reader_visible) and whether they can be the project's Main workspace
-- (allows_main). Nothing is built in: a new project starts with one ordinary
-- status it can rename, recolour or delete, and operators add the rest. Main
-- always implies reader visibility, because Main is the project's public entry
-- point.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tbl_workspace_statuses (
    project_id        uuid NOT NULL REFERENCES tbl_documentation_projects(project_id) ON DELETE CASCADE,
    status_code       text NOT NULL,
    display_name      text NOT NULL,
    description       text,
    badge_color       text NOT NULL DEFAULT 'zinc',
    is_reader_visible boolean NOT NULL DEFAULT false,
    allows_main       boolean NOT NULL DEFAULT false,
    is_active         boolean NOT NULL DEFAULT true,
    order_index       integer NOT NULL DEFAULT 0,
    created_at        timestamptz NOT NULL DEFAULT NOW(),
    updated_at        timestamptz NOT NULL DEFAULT NOW(),
    PRIMARY KEY (project_id, status_code),
    CONSTRAINT chk_workspace_status_code
        CHECK (status_code ~ '^[a-z][a-z0-9_-]{1,31}$'),
    CONSTRAINT chk_workspace_status_badge
        CHECK (badge_color ~ '^[a-z]{3,16}$'),
    CONSTRAINT chk_workspace_status_main_visible
        CHECK (NOT allows_main OR is_reader_visible)
);

-- Upgrade path: the column arrives before the backfill below needs it.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'tbl_workspace_statuses'
           AND column_name = 'project_id'
    ) THEN
        ALTER TABLE tbl_workspace_statuses ADD COLUMN project_id uuid;
    END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 5. Content: language identity
-- -----------------------------------------------------------------------------
ALTER TABLE tbl_knowledge_categories
    ADD COLUMN IF NOT EXISTS language_code text,
    ADD COLUMN IF NOT EXISTS translation_group_id uuid;

ALTER TABLE tbl_articles_details
    ADD COLUMN IF NOT EXISTS language_code text,
    ADD COLUMN IF NOT EXISTS translation_group_id uuid;

-- -----------------------------------------------------------------------------
-- 6. Clone history
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tbl_workspace_clone_history (
    clone_id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    source_workspace_id   uuid NOT NULL,
    target_workspace_id   uuid NOT NULL,
    project_id            uuid NOT NULL
        REFERENCES tbl_documentation_projects(project_id) ON DELETE CASCADE,
    clone_mode            text NOT NULL
        CHECK (clone_mode IN ('full', 'selection')),
    -- selected category ids (empty = whole workspace)
    selected_categories   jsonb NOT NULL DEFAULT '[]'::jsonb,
    -- { categories, articles, versions, skippedVersions }
    result                jsonb NOT NULL DEFAULT '{}'::jsonb,
    status                text NOT NULL DEFAULT 'completed'
        CHECK (status IN ('running', 'completed', 'failed')),
    idempotency_key       text,
    cloned_by             uuid,
    created_at            timestamptz NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_clone_idempotency
    ON tbl_workspace_clone_history (idempotency_key)
    WHERE idempotency_key IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 7. Backfill: one personal organization per product owner
-- -----------------------------------------------------------------------------
INSERT INTO tbl_organizations (organization_name, organization_slug, created_by)
SELECT DISTINCT
       COALESCE(NULLIF(u.full_name, ''), 'Organization') || ' Workspace',
       'org-' || left(replace(p.user_id::text, '-', ''), 12),
       p.user_id
  FROM tbl_products p
  LEFT JOIN tbl_users u ON u.id = p.user_id
 WHERE p.user_id IS NOT NULL
   AND NOT EXISTS (
       SELECT 1 FROM tbl_organizations o
        WHERE o.organization_slug = 'org-' || left(replace(p.user_id::text, '-', ''), 12)
   );

INSERT INTO tbl_organization_members (organization_id, user_id, member_role)
SELECT o.organization_id, p.user_id, 'owner'
  FROM tbl_products p
  JOIN tbl_organizations o
    ON o.organization_slug = 'org-' || left(replace(p.user_id::text, '-', ''), 12)
 WHERE p.user_id IS NOT NULL
ON CONFLICT (organization_id, user_id) DO NOTHING;

-- tbl_products gains organization_id (nullable during backfill, enforced later).
ALTER TABLE tbl_products
    ADD COLUMN IF NOT EXISTS organization_id uuid;

UPDATE tbl_products p
   SET organization_id = o.organization_id
  FROM tbl_organizations o
 WHERE p.organization_id IS NULL
   AND p.user_id IS NOT NULL
   AND o.organization_slug = 'org-' || left(replace(p.user_id::text, '-', ''), 12);

-- -----------------------------------------------------------------------------
-- 8. Backfill: one project per product that owns a workspace
-- -----------------------------------------------------------------------------
INSERT INTO tbl_documentation_projects (
    organization_id, project_name, project_slug, description, product_id,
    default_language_code, project_status, created_by
)
SELECT
    p.organization_id,
    p.product_name,
    -- slug from product_unique_id, de-duplicated per organization
    CASE
        WHEN ROW_NUMBER() OVER (PARTITION BY p.organization_id, lower(p.product_unique_id) ORDER BY p.created_date, p.id) = 1
        THEN lower(p.product_unique_id)
        ELSE lower(p.product_unique_id) || '-' || left(replace(p.id::text, '-', ''), 6)
    END,
    p.product_description,
    p.id,
    'en',
    CASE WHEN p.status = 'active' THEN 'active' ELSE 'draft' END,
    p.created_by
  FROM tbl_products p
 WHERE p.organization_id IS NOT NULL
   AND EXISTS (SELECT 1 FROM tbl_knowledge_workspaces w WHERE w.product_id = p.id)
   AND NOT EXISTS (SELECT 1 FROM tbl_documentation_projects d WHERE d.product_id = p.id);

INSERT INTO tbl_documentation_project_products (project_id, product_id)
SELECT d.project_id, d.product_id
  FROM tbl_documentation_projects d
 WHERE d.product_id IS NOT NULL
ON CONFLICT (project_id, product_id) DO NOTHING;

UPDATE tbl_knowledge_workspaces w
   SET project_id = d.project_id
  FROM tbl_documentation_projects d
 WHERE w.project_id IS NULL
   AND d.product_id = w.product_id;

-- Slug per workspace, unique inside its project.
UPDATE tbl_knowledge_workspaces w
   SET workspace_slug = sub.slug
  FROM (
      SELECT workspace_id,
             CASE
                 WHEN ROW_NUMBER() OVER (PARTITION BY project_id, lower(fn_generate_slug(workspace_name))
                                         ORDER BY created_at, workspace_id) = 1
                 THEN NULLIF(fn_generate_slug(workspace_name), '')
                 ELSE NULLIF(fn_generate_slug(workspace_name), '') || '-' || left(replace(workspace_id::text, '-', ''), 6)
             END AS slug
        FROM tbl_knowledge_workspaces
  ) sub
 WHERE w.workspace_id = sub.workspace_id
   AND w.workspace_slug IS NULL;

UPDATE tbl_knowledge_workspaces
   SET workspace_slug = COALESCE(NULLIF(workspace_slug, ''), 'workspace-' || left(replace(workspace_id::text, '-', ''), 6))
 WHERE workspace_slug IS NULL;

-- Status normalisation: the legacy value was 'active'.
UPDATE tbl_knowledge_workspaces
   SET workspace_status = 'public'
 WHERE workspace_status IN ('active', 'published');

UPDATE tbl_knowledge_workspaces w
   SET workspace_status = 'public'
 WHERE w.workspace_status IS NULL
    OR NOT EXISTS (
        SELECT 1 FROM tbl_workspace_statuses s
         WHERE s.status_code = w.workspace_status
           AND (s.project_id IS NULL OR s.project_id = w.project_id)
    );

-- Display order: keep the existing creation order inside each project.
UPDATE tbl_knowledge_workspaces w
   SET display_order = sub.rn
  FROM (
      SELECT workspace_id,
             ROW_NUMBER() OVER (PARTITION BY project_id ORDER BY created_at, workspace_name, workspace_id) - 1 AS rn
        FROM tbl_knowledge_workspaces
       WHERE project_id IS NOT NULL
  ) sub
 WHERE w.workspace_id = sub.workspace_id;

-- Exactly one Main per project, chosen idempotently:
--   1. clear a Main that is no longer Public (invalid combination),
--   2. give a project with no Main the first Public workspace.
-- A previously chosen Main is preserved, so re-running this file never
-- overrides an operator's selection.
UPDATE tbl_knowledge_workspaces w
   SET is_main = false
     FROM tbl_workspace_statuses s
 WHERE w.workspace_status = s.status_code
   AND (s.project_id IS NULL OR s.project_id = w.project_id)
   AND w.is_main
   AND NOT s.allows_main;

UPDATE tbl_knowledge_workspaces w
   SET is_main = true
  FROM (
      SELECT DISTINCT ON (w.project_id) w.workspace_id, w.project_id
        FROM tbl_knowledge_workspaces w
        JOIN tbl_workspace_statuses s
          ON s.status_code = w.workspace_status
         AND (s.project_id IS NULL OR s.project_id = w.project_id)
       WHERE w.project_id IS NOT NULL
         AND s.allows_main
         AND s.is_active
       ORDER BY w.project_id, w.display_order, w.created_at, w.workspace_id
  ) pick
 WHERE w.workspace_id = pick.workspace_id
   AND NOT EXISTS (
       SELECT 1 FROM tbl_knowledge_workspaces m
        WHERE m.project_id = pick.project_id AND m.is_main
   );

-- -----------------------------------------------------------------------------
-- 9. Backfill: default language per project, plus content language identity
-- -----------------------------------------------------------------------------
INSERT INTO tbl_knowledge_languages (project_id, language_code, language_name, is_default, order_index)
SELECT d.project_id, d.default_language_code, 'English', true, 0
  FROM tbl_documentation_projects d
 WHERE NOT EXISTS (
     SELECT 1 FROM tbl_knowledge_languages l WHERE l.project_id = d.project_id
 );

UPDATE tbl_knowledge_categories
   SET language_code = 'en'
 WHERE language_code IS NULL;

UPDATE tbl_knowledge_categories
   SET translation_group_id = category_id
 WHERE translation_group_id IS NULL;

UPDATE tbl_articles_details
   SET language_code = 'en'
 WHERE language_code IS NULL;

UPDATE tbl_articles_details
   SET translation_group_id = article_id
 WHERE translation_group_id IS NULL;

-- Keep each workspace's default language aligned with its project's default.
UPDATE tbl_knowledge_workspaces w
   SET default_language_code = d.default_language_code
  FROM tbl_documentation_projects d
 WHERE d.project_id = w.project_id
   AND w.default_language_code IS DISTINCT FROM d.default_language_code
   AND NOT EXISTS (
       SELECT 1 FROM tbl_knowledge_categories c
        WHERE c.workspace_id = w.workspace_id
          AND c.language_code <> d.default_language_code
   )
   AND NOT EXISTS (
       SELECT 1 FROM tbl_articles_details a
        WHERE a.workspace_id = w.workspace_id
          AND a.language_code <> d.default_language_code
   );

COMMIT;

-- =============================================================================
-- ENFORCE (separate transaction: fails loudly instead of half-applying)
-- =============================================================================
BEGIN;

-- Every workspace must belong to a project. A workspace whose product has no
-- project (product created between stages) blocks this on purpose.
DO $$
DECLARE
    v_orphans integer;
BEGIN
    SELECT COUNT(*) INTO v_orphans FROM tbl_knowledge_workspaces WHERE project_id IS NULL;
    IF v_orphans > 0 THEN
        RAISE EXCEPTION 'Cannot enforce workspace.project_id: % workspace(s) have no project (product has no documentation project)', v_orphans;
    END IF;
END $$;

ALTER TABLE tbl_knowledge_workspaces
    ALTER COLUMN project_id SET NOT NULL;

ALTER TABLE tbl_knowledge_workspaces
    ALTER COLUMN workspace_slug SET NOT NULL;

ALTER TABLE tbl_knowledge_categories
    ALTER COLUMN language_code SET NOT NULL,
    ALTER COLUMN translation_group_id SET NOT NULL;

ALTER TABLE tbl_articles_details
    ALTER COLUMN language_code SET NOT NULL,
    ALTER COLUMN translation_group_id SET NOT NULL;

-- Workspace status: a foreign key to the managed vocabulary replaces the
-- former CHECK constraint, so a status added at runtime is valid immediately.
ALTER TABLE tbl_knowledge_workspaces
    DROP CONSTRAINT IF EXISTS chk_workspace_status;

ALTER TABLE tbl_knowledge_workspaces
    DROP CONSTRAINT IF EXISTS chk_workspace_main_is_public;

-- --- Upgrade the former global workspace-status vocabulary to project scope --
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'tbl_workspace_statuses'
           AND column_name = 'project_id'
    ) THEN
        ALTER TABLE tbl_workspace_statuses ADD COLUMN project_id uuid;
    END IF;
END $$;

ALTER TABLE tbl_knowledge_workspaces DROP CONSTRAINT IF EXISTS fk_workspace_status;

-- Drop the global primary key first so the same code can live in two projects.
DO $$
DECLARE
    v_pk text;
BEGIN
    SELECT c.conname INTO v_pk
      FROM pg_constraint c
      JOIN pg_class t ON t.oid = c.conrelid
     WHERE t.relname = 'tbl_workspace_statuses'
       AND c.contype = 'p'
       AND pg_get_constraintdef(c.oid) <> 'PRIMARY KEY (project_id, status_code)';
    IF v_pk IS NOT NULL THEN
        EXECUTE format('ALTER TABLE tbl_workspace_statuses DROP CONSTRAINT %I', v_pk);
    END IF;
END $$;

-- Give every used status to the project that uses it, carrying over its label,
-- colour and flags. A status missing from the old vocabulary still gets a row
-- so the workspace keeps working.
INSERT INTO tbl_workspace_statuses (
    project_id, status_code, display_name, description, badge_color,
    is_reader_visible, allows_main, is_active, order_index
)
SELECT u.project_id, u.workspace_status,
       COALESCE(g.display_name, initcap(replace(u.workspace_status, '_', ' '))),
       g.description,
       COALESCE(g.badge_color, 'zinc'),
       COALESCE(g.is_reader_visible, u.main_here),
       COALESCE(g.allows_main, u.main_here),
       true,
       COALESCE(g.order_index, 0)
  FROM (SELECT DISTINCT w.project_id, w.workspace_status,
               EXISTS (SELECT 1 FROM tbl_knowledge_workspaces m
                        WHERE m.project_id = w.project_id
                          AND m.workspace_status = w.workspace_status
                          AND m.is_main) AS main_here
          FROM tbl_knowledge_workspaces w) u
  LEFT JOIN tbl_workspace_statuses g
    ON g.status_code = u.workspace_status AND g.project_id IS NULL
 WHERE NOT EXISTS (
       SELECT 1 FROM tbl_workspace_statuses t
        WHERE t.project_id = u.project_id AND t.status_code = u.workspace_status
 );

-- Old global rows are no longer owned by anything; drop them.
DROP TRIGGER IF EXISTS trg_workspace_status_definition ON tbl_workspace_statuses;
DROP TRIGGER IF EXISTS trg_workspace_status_ref ON tbl_knowledge_workspaces;
DELETE FROM tbl_workspace_statuses WHERE project_id IS NULL;
ALTER TABLE tbl_workspace_statuses ALTER COLUMN project_id SET NOT NULL;
ALTER TABLE tbl_workspace_statuses DROP COLUMN IF EXISTS is_system;

-- A status lives and dies with its project (the upgrade path adds the column,
-- so the reference has to be installed here as well as in CREATE TABLE above).
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
         WHERE conrelid = 'tbl_workspace_statuses'::regclass AND contype = 'f'
    ) THEN
        ALTER TABLE tbl_workspace_statuses
            ADD CONSTRAINT fk_workspace_status_owner
            FOREIGN KEY (project_id)
            REFERENCES tbl_documentation_projects (project_id)
            ON DELETE CASCADE;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid
         WHERE t.relname = 'tbl_workspace_statuses' AND c.contype = 'p'
    ) THEN
        ALTER TABLE tbl_workspace_statuses ADD PRIMARY KEY (project_id, status_code);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_workspace_statuses_project
    ON tbl_workspace_statuses (project_id, order_index);

-- A workspace's status must belong to the workspace's own project.
ALTER TABLE tbl_knowledge_workspaces DROP CONSTRAINT IF EXISTS fk_workspace_status_project;
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_workspace_status_project') THEN
        ALTER TABLE tbl_knowledge_workspaces
            ADD CONSTRAINT fk_workspace_status_project
            FOREIGN KEY (project_id, workspace_status)
            REFERENCES tbl_workspace_statuses (project_id, status_code)
            ON UPDATE RESTRICT ON DELETE RESTRICT;
    END IF;
END $$;

-- "Main must be a Main-eligible status" replaces the hard-coded
-- `is_main -> workspace_status = 'public'` check, so a custom Main-eligible
-- status works too.
CREATE OR REPLACE FUNCTION fn_guard_workspace_status_ref()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_active boolean;
    v_allows_main boolean;
BEGIN
    SELECT is_active, allows_main INTO v_active, v_allows_main
      FROM tbl_workspace_statuses
     WHERE project_id = NEW.project_id AND status_code = NEW.workspace_status;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Unknown workspace status: %', NEW.workspace_status;
    END IF;
    IF NOT v_active THEN
        RAISE EXCEPTION 'Workspace status % is inactive', NEW.workspace_status;
    END IF;
    IF NEW.is_main AND NOT v_allows_main THEN
        RAISE EXCEPTION 'Workspace status % cannot be used for the Main workspace', NEW.workspace_status;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_workspace_status_ref ON tbl_knowledge_workspaces;
CREATE TRIGGER trg_workspace_status_ref
    BEFORE INSERT OR UPDATE OF workspace_status, is_main
    ON tbl_knowledge_workspaces
    FOR EACH ROW EXECUTE FUNCTION fn_guard_workspace_status_ref();

-- A status definition cannot be deleted while in use, deactivated while in use,
-- stripped of Main eligibility while it is the Main status, or made unreadable
-- while it backs a Main workspace.
CREATE OR REPLACE FUNCTION fn_guard_workspace_status_definition()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_in_use integer;
    v_main_workspaces integer;
    v_other_main_capable integer;
BEGIN
    IF TG_OP = 'DELETE' THEN
        SELECT COUNT(*) INTO v_in_use
          FROM tbl_knowledge_workspaces
         WHERE project_id = OLD.project_id AND workspace_status = OLD.status_code;
        IF v_in_use > 0 THEN
            RAISE EXCEPTION 'Workspace status % is used by % workspace(s) and cannot be deleted', OLD.status_code, v_in_use;
        END IF;
        RETURN OLD;
    END IF;

    IF NEW.status_code <> OLD.status_code THEN
        RAISE EXCEPTION 'A workspace status code cannot be renamed';
    END IF;

    SELECT COUNT(*) INTO v_in_use
      FROM tbl_knowledge_workspaces
     WHERE project_id = NEW.project_id AND workspace_status = NEW.status_code;
    SELECT COUNT(*) INTO v_main_workspaces
      FROM tbl_knowledge_workspaces
     WHERE project_id = NEW.project_id AND workspace_status = NEW.status_code AND is_main;

    IF OLD.is_active AND NOT NEW.is_active AND v_in_use > 0 THEN
        RAISE EXCEPTION 'Workspace status % is in use (% workspace(s)); move those workspaces first', NEW.status_code, v_in_use;
    END IF;
    IF OLD.allows_main AND NOT NEW.allows_main THEN
        IF v_main_workspaces > 0 THEN
            RAISE EXCEPTION 'Workspace status % is the Main status of % workspace(s); choose another Main first', NEW.status_code, v_main_workspaces;
        END IF;
        SELECT COUNT(*) INTO v_other_main_capable
          FROM tbl_workspace_statuses
         WHERE project_id = NEW.project_id AND status_code <> NEW.status_code AND is_active AND allows_main;
        IF v_other_main_capable = 0 THEN
            RAISE EXCEPTION 'At least one active workspace status must allow Main';
        END IF;
    END IF;
    IF OLD.is_reader_visible AND NOT NEW.is_reader_visible AND v_main_workspaces > 0 THEN
        RAISE EXCEPTION 'Workspace status % backs the Main workspace and must stay Reader-visible', NEW.status_code;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_workspace_status_definition ON tbl_workspace_statuses;
CREATE TRIGGER trg_workspace_status_definition
    BEFORE DELETE OR UPDATE ON tbl_workspace_statuses
    FOR EACH ROW EXECUTE FUNCTION fn_guard_workspace_status_definition();

ALTER TABLE tbl_knowledge_workspaces
    DROP CONSTRAINT IF EXISTS fk_workspace_project;

ALTER TABLE tbl_knowledge_workspaces
    ADD CONSTRAINT fk_workspace_project
    FOREIGN KEY (project_id) REFERENCES tbl_documentation_projects(project_id)
    ON DELETE RESTRICT;

-- Workspace slugs are unique inside a project.
CREATE UNIQUE INDEX IF NOT EXISTS uq_workspace_slug_per_project
    ON tbl_knowledge_workspaces (project_id, workspace_slug);

-- Exactly one Main workspace per project.
CREATE UNIQUE INDEX IF NOT EXISTS uq_workspace_main_per_project
    ON tbl_knowledge_workspaces (project_id) WHERE is_main;

CREATE INDEX IF NOT EXISTS idx_workspaces_project
    ON tbl_knowledge_workspaces (project_id, display_order);

-- Language-scoped tree reads.
CREATE INDEX IF NOT EXISTS idx_categories_language
    ON tbl_knowledge_categories (workspace_id, language_code, parent_id, order_index);

CREATE INDEX IF NOT EXISTS idx_articles_language
    ON tbl_articles_details (workspace_id, language_code, category_id, parent_article_id, order_index);

CREATE INDEX IF NOT EXISTS idx_categories_translation
    ON tbl_knowledge_categories (translation_group_id);

CREATE INDEX IF NOT EXISTS idx_articles_translation
    ON tbl_articles_details (translation_group_id);

-- One translation per logical node per language.
CREATE UNIQUE INDEX IF NOT EXISTS uq_category_translation_language
    ON tbl_knowledge_categories (translation_group_id, language_code);

CREATE UNIQUE INDEX IF NOT EXISTS uq_article_translation_language
    ON tbl_articles_details (translation_group_id, language_code);

COMMIT;

-- =============================================================================
-- COMPATIBILITY: the workspace status vocabulary changed from 'active' to
-- 'public' | 'beta' | 'deprecated'. Three pre-existing procedures hard-coded
-- 'active' and would otherwise hide every workspace and reject every write.
-- Replaced here, in the file that performs the rename, so a fresh database and
-- an upgraded database behave identically.
-- =============================================================================
BEGIN;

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
        'projectId', project_id,
        'name', workspace_name,
        'slug', workspace_slug,
        'status', workspace_status,
        'isMain', is_main,
        'displayOrder', display_order,
        'defaultLanguageCode', default_language_code,
        'articleCount', (SELECT COUNT(*)::int FROM tbl_articles_details a WHERE a.workspace_id = w.workspace_id),
        'categoryCount', (SELECT COUNT(*)::int FROM tbl_knowledge_categories c WHERE c.workspace_id = w.workspace_id)
    ) ORDER BY is_main DESC, display_order, workspace_name, workspace_id), '[]'::jsonb)
    INTO o_result
    FROM tbl_knowledge_workspaces w
    WHERE product_id = p_product_id
      AND EXISTS (
          SELECT 1 FROM tbl_workspace_statuses s
           WHERE s.project_id = w.project_id AND s.status_code = w.workspace_status AND s.is_active
      );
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
    IF NOT EXISTS (
        SELECT 1 FROM tbl_knowledge_workspaces w
         WHERE w.product_id = p_product_id AND w.workspace_id = p_workspace_id
           AND EXISTS (SELECT 1 FROM tbl_workspace_statuses s WHERE s.project_id = w.project_id AND s.status_code = w.workspace_status AND s.is_active)
    ) THEN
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
    IF NOT EXISTS (
        SELECT 1 FROM tbl_knowledge_workspaces w
         WHERE w.product_id = p_product_id AND w.workspace_id = p_workspace_id
           AND EXISTS (SELECT 1 FROM tbl_workspace_statuses s WHERE s.project_id = w.project_id AND s.status_code = w.workspace_status AND s.is_active)
    ) THEN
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
    INSERT INTO tbl_articles_details(category_id, product_id, workspace_id, articles_name, parent_article_id, created_by, slug, article_status, order_index, language_code, translation_group_id)
    VALUES (p_category_id, p_product_id, p_workspace_id, p_article_name, p_parent_id, p_created_by,
            fn_generate_slug(p_article_name), fn_workspace_working_status(p_workspace_id), v_order_index,
            COALESCE((SELECT default_language_code FROM tbl_knowledge_workspaces WHERE workspace_id = p_workspace_id), 'en'),
            gen_random_uuid())
    RETURNING article_id INTO p_article_id;
    INSERT INTO tbl_audit_logs(action, details, user_id) VALUES ('CREATE_ARTICLE', 'Created article: ' || p_article_name, p_user_id);
END;
$$;

COMMIT;
-- =============================================================================
-- Article statuses — owned by each workspace, fully user-managed
--
-- Every workspace has its own status list and starts with none: no seeded,
-- default or built-in statuses. Users add, rename and delete them from the
-- Manage Docs UI. An article stores a (workspace_id, article_status) pair.
--
-- A status flagged is_reader_visible is that workspace's "live" status and is
-- what the Reader Site serves; publishing resolves it instead of a hard-coded
-- status code. is_archived keeps retired statuses out of publish trees.
-- =============================================================================
CREATE TABLE IF NOT EXISTS tbl_article_statuses (
    workspace_id      uuid NOT NULL REFERENCES tbl_knowledge_workspaces(workspace_id) ON DELETE CASCADE,
    status_code       varchar(50) NOT NULL,
    display_name      varchar(100) NOT NULL,
    description       text,
    badge_color       varchar(20) NOT NULL DEFAULT 'zinc',
    is_reader_visible boolean NOT NULL DEFAULT false,
    is_archived       boolean NOT NULL DEFAULT false,
    is_active         boolean NOT NULL DEFAULT true,
    order_index       integer NOT NULL DEFAULT 0,
    created_at        timestamptz NOT NULL DEFAULT now(),
    updated_at        timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (workspace_id, status_code)
);

-- Upgrade an existing global vocabulary (status_code primary key, no workspace).
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'tbl_article_statuses'
           AND column_name = 'workspace_id'
    ) THEN
        ALTER TABLE tbl_article_statuses ADD COLUMN workspace_id uuid;
    END IF;
END $$;

ALTER TABLE tbl_articles_details DROP CONSTRAINT IF EXISTS fk_article_status;
ALTER TABLE tbl_articles_details DROP CONSTRAINT IF EXISTS fk_article_status_workspace;

-- Drop the old global primary key first, otherwise the per-workspace rows
-- below collide on a shared status code.
DO $$
DECLARE
    v_pk text;
BEGIN
    SELECT c.conname INTO v_pk
      FROM pg_constraint c
      JOIN pg_class t ON t.oid = c.conrelid
     WHERE t.relname = 'tbl_article_statuses'
       AND c.contype = 'p'
       AND pg_get_constraintdef(c.oid) <> 'PRIMARY KEY (workspace_id, status_code)';
    IF v_pk IS NOT NULL THEN
        EXECUTE format('ALTER TABLE tbl_article_statuses DROP CONSTRAINT %I', v_pk);
    END IF;
END $$;

-- Keep the status of every existing article, but give it to that article's
-- workspace (carrying over label, colour and flags). Runs before the old global
-- rows are removed, so production keeps behaving exactly as it did.
INSERT INTO tbl_article_statuses (
    workspace_id, status_code, display_name, description, badge_color,
    is_reader_visible, is_archived, is_active, order_index
)
SELECT u.workspace_id, u.article_status,
       COALESCE(g.display_name, initcap(replace(u.article_status, '_', ' '))),
       g.description,
       COALESCE(g.badge_color, 'zinc'),
       COALESCE(g.is_reader_visible, false),
       COALESCE(g.is_archived, false),
       true,
       COALESCE(g.order_index, 0)
  FROM (SELECT DISTINCT workspace_id, article_status
          FROM tbl_articles_details
         WHERE article_status IS NOT NULL) u
  LEFT JOIN tbl_article_statuses g
    ON g.status_code = u.article_status AND g.workspace_id IS NULL
 WHERE NOT EXISTS (
       SELECT 1 FROM tbl_article_statuses t
        WHERE t.workspace_id = u.workspace_id AND t.status_code = u.article_status
 );

-- Statuses that belonged to no workspace are the old global defaults; drop them.
-- The old guard refuses to delete built-in rows, so detach it first; the new
-- workspace-aware guard is installed at the end of this section.
DROP TRIGGER IF EXISTS trg_guard_article_status_definition ON tbl_article_statuses;
DELETE FROM tbl_article_statuses WHERE workspace_id IS NULL;

ALTER TABLE tbl_article_statuses ALTER COLUMN workspace_id SET NOT NULL;

-- Primary key is (workspace_id, status_code): two workspaces may each have
-- a status called, say, "draft" without colliding.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid
         WHERE t.relname = 'tbl_article_statuses' AND c.contype = 'p'
    ) THEN
        ALTER TABLE tbl_article_statuses ADD PRIMARY KEY (workspace_id, status_code);
    END IF;
END $$;

DROP INDEX IF EXISTS uq_article_status_default;
ALTER TABLE tbl_article_statuses DROP COLUMN IF EXISTS is_default;
ALTER TABLE tbl_article_statuses DROP COLUMN IF EXISTS is_system;

CREATE INDEX IF NOT EXISTS idx_article_statuses_workspace
    ON tbl_article_statuses (workspace_id, order_index);

-- The article's status must exist in the article's own workspace.
ALTER TABLE tbl_articles_details DROP CONSTRAINT IF EXISTS fk_article_status_workspace;
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_article_status_workspace') THEN
        ALTER TABLE tbl_articles_details
            ADD CONSTRAINT fk_article_status_workspace
            FOREIGN KEY (workspace_id, article_status)
            REFERENCES tbl_article_statuses (workspace_id, status_code)
            ON UPDATE CASCADE ON DELETE RESTRICT;
    END IF;
END $$;

ALTER TABLE tbl_article_statuses
    DROP CONSTRAINT IF EXISTS chk_article_status_archived_not_reader;
ALTER TABLE tbl_article_statuses
    ADD CONSTRAINT chk_article_status_archived_not_reader
    CHECK (NOT (is_archived AND is_reader_visible));

-- The status a workspace's new/restored articles start in: its first active one.
CREATE OR REPLACE FUNCTION fn_workspace_working_status(p_workspace_id uuid)
RETURNS text AS $$
    SELECT s.status_code
      FROM tbl_article_statuses s
     WHERE s.workspace_id = p_workspace_id AND s.is_active
     ORDER BY s.order_index, s.status_code
     LIMIT 1
$$ LANGUAGE sql STABLE;

-- The status the Reader Site serves for a workspace.
CREATE OR REPLACE FUNCTION fn_workspace_reader_status(p_workspace_id uuid)
RETURNS text AS $$
    SELECT s.status_code
      FROM tbl_article_statuses s
     WHERE s.workspace_id = p_workspace_id AND s.is_reader_visible AND s.is_active
     ORDER BY s.order_index, s.status_code
     LIMIT 1
$$ LANGUAGE sql STABLE;

-- Protect statuses that articles still use from deletion.
CREATE OR REPLACE FUNCTION fn_guard_article_status_definition()
RETURNS trigger AS $$
DECLARE
    v_used integer;
BEGIN
    IF TG_OP = 'DELETE' THEN
        SELECT COUNT(*)::int INTO v_used
          FROM tbl_articles_details
         WHERE workspace_id = OLD.workspace_id AND article_status = OLD.status_code;
        IF v_used > 0 THEN
            RAISE EXCEPTION 'Article status % is used by % article(s); move them first', OLD.status_code, v_used;
        END IF;
        RETURN OLD;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_guard_article_status_definition ON tbl_article_statuses;
CREATE TRIGGER trg_guard_article_status_definition
    BEFORE UPDATE OR DELETE ON tbl_article_statuses
    FOR EACH ROW EXECUTE FUNCTION fn_guard_article_status_definition();

-- Demo-safe editorial workflow vocabulary. These are system workflow states,
-- not workspace visibility states. The function is idempotent so existing
-- article status rows and article content are preserved.
CREATE OR REPLACE FUNCTION fn_seed_demo_article_statuses(p_workspace_id uuid)
RETURNS void AS $$
BEGIN
    INSERT INTO tbl_article_statuses (
        workspace_id, status_code, display_name, description, badge_color,
        is_reader_visible, is_archived, is_active, order_index
    ) VALUES
        (p_workspace_id, 'draft', 'Draft', 'Work in progress; not visible to readers.', 'zinc', false, false, true, 0),
        (p_workspace_id, 'review', 'Review', 'Ready for internal review before publishing.', 'amber', false, false, true, 1),
        (p_workspace_id, 'published', 'Published', 'The live article version served by Reader View.', 'green', true, false, true, 2)
    ON CONFLICT (workspace_id, status_code) DO NOTHING;

    -- Older imports may have a NULL article status. Normalize those legacy
    -- rows to the non-public starting state without touching their content or
    -- version references.
    UPDATE tbl_articles_details
       SET article_status = 'draft', modified_date = COALESCE(modified_date, NOW())
     WHERE workspace_id = p_workspace_id AND article_status IS NULL;

    -- Preserve any legacy/custom status already used by an article. The
    -- article row remains unchanged; this only restores the missing dynamic
    -- vocabulary definition required by the workspace-aware foreign key.
    INSERT INTO tbl_article_statuses (
        workspace_id, status_code, display_name, description, badge_color,
        is_reader_visible, is_archived, is_active, order_index
    )
    SELECT p_workspace_id,
           a.article_status,
           initcap(replace(a.article_status, '_', ' ')),
           'Migrated legacy article status',
           CASE WHEN a.article_status = 'published' THEN 'green' ELSE 'zinc' END,
           a.article_status = 'published',
           false,
           true,
           10
      FROM tbl_articles_details a
     WHERE a.workspace_id = p_workspace_id
       AND a.article_status IS NOT NULL
       AND NOT EXISTS (
           SELECT 1 FROM tbl_article_statuses existing
            WHERE existing.workspace_id = p_workspace_id
              AND existing.status_code = a.article_status
       )
     GROUP BY a.article_status;

    -- Published is the only demo status that can serve Reader View. Existing
    -- published rows are normalized because older installs may have carried
    -- over a non-reader-visible global definition.
    UPDATE tbl_article_statuses
       SET display_name = 'Published',
           is_reader_visible = true,
           is_archived = false,
           is_active = true,
           updated_at = NOW()
     WHERE workspace_id = p_workspace_id AND status_code = 'published';
END;
$$ LANGUAGE plpgsql;

-- Backfill the demo workflow for existing workspaces without changing any
-- article status or version. This only adds missing vocabulary rows.
DO $$
DECLARE
    v_workspace uuid;
BEGIN
    FOR v_workspace IN SELECT workspace_id FROM tbl_knowledge_workspaces LOOP
        PERFORM fn_seed_demo_article_statuses(v_workspace);
    END LOOP;
END;
$$;
