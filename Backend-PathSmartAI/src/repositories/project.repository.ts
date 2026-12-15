import { pool } from "../db";
import { DatabaseError } from "../errors";

/**
 * Documentation projects, workspaces and languages.
 *
 * Business rules live in the sp_* procedures (see
 * db/procedures/knowledge_project_management.sql); this repository only binds
 * parameters and shapes results. Every call uses explicit casts because pg
 * cannot infer uuid[] / jsonb for an untyped parameter.
 */
export class ProjectRepository {
  static async nameConflict(userId: string, name: string, productIds: string[], projectId?: string) {
    const result = await pool.query(
      `SELECT EXISTS (SELECT 1 FROM tbl_products
                       WHERE id = ANY($3::uuid[]) AND user_id = $1::uuid
                         AND lower(regexp_replace(trim(product_name), '[[:space:]]+', ' ', 'g')) = lower($2)) AS product,
              EXISTS (SELECT 1 FROM tbl_documentation_projects
                       WHERE created_by = $1::uuid AND project_id IS DISTINCT FROM $4::uuid
                         AND lower(regexp_replace(trim(project_name), '[[:space:]]+', ' ', 'g')) = lower($2)) AS project`,
      [userId, name.trim().replace(/\s+/g, " "), productIds, projectId ?? null]
    );
    return result.rows[0];
  }

  static async getWorkspaceRole(userId: string, workspaceId: string) {
    const result = await pool.query(
      `SELECT p.project_id AS "projectId", COALESCE(pm.project_role, om.member_role) AS role
         FROM tbl_knowledge_workspaces w
         JOIN tbl_documentation_projects p ON p.project_id = w.project_id
         JOIN tbl_organization_members om
           ON om.organization_id = p.organization_id AND om.user_id = $1::uuid
         LEFT JOIN tbl_project_members pm
           ON pm.project_id = p.project_id AND pm.user_id = $1::uuid
        WHERE w.workspace_id = $2::uuid
          AND (pm.user_id IS NOT NULL OR om.member_role IN ('owner', 'admin'))
        LIMIT 1`,
      [userId, workspaceId]
    );
    return result.rows[0] ?? null;
  }

  static async getNodeProjectId(nodeType: "category" | "article", nodeId: string) {
    const table = nodeType === "category" ? "tbl_knowledge_categories" : "tbl_articles_details";
    const idColumn = nodeType === "category" ? "category_id" : "article_id";
    const result = await pool.query(
      `SELECT w.project_id AS "projectId", w.workspace_id AS "workspaceId"
         FROM ${table} n
         JOIN tbl_knowledge_workspaces w ON w.workspace_id = n.workspace_id
        WHERE n.${idColumn} = $1::uuid
        LIMIT 1`,
      [nodeId]
    );
    return result.rows[0] ?? null;
  }

  static async getProjectRoleForWorkspace(userId: string, workspaceId: string) {
    return this.getWorkspaceRole(userId, workspaceId);
  }

  static async getProjectRole(userId: string, projectId: string) {
    const result = await pool.query(
      `SELECT COALESCE(pm.project_role, om.member_role) AS role
         FROM tbl_documentation_projects p
         JOIN tbl_organization_members om ON om.organization_id = p.organization_id AND om.user_id = $1::uuid
         LEFT JOIN tbl_project_members pm ON pm.project_id = p.project_id AND pm.user_id = $1::uuid
        WHERE p.project_id = $2::uuid
          AND (pm.user_id IS NOT NULL OR om.member_role IN ('owner', 'admin'))
        LIMIT 1`, [userId, projectId]
    );
    return result.rows[0]?.role ?? null;
  }

  static async isOrganizationMember(userId: string, organizationId: string) {
    const result = await pool.query(
      `SELECT 1 FROM tbl_organization_members WHERE user_id = $1::uuid AND organization_id = $2::uuid LIMIT 1`,
      [userId, organizationId]
    );
    return (result.rowCount ?? 0) > 0;
  }

  // --- organizations -------------------------------------------------------

  static async listOrganizationsForUser(userId: string) {
    const result = await pool.query(
      `SELECT o.organization_id AS "id",
              o.organization_name AS "name",
              o.organization_slug AS "slug",
              o.status,
              m.member_role AS "role"
         FROM tbl_organization_members m
         JOIN tbl_organizations o ON o.organization_id = m.organization_id
        WHERE m.user_id = $1::uuid
        ORDER BY o.organization_name`,
      [userId]
    );
    return result.rows;
  }

  /** Personal organization of a user, created on demand for legacy accounts. */
  static async ensureOrganizationForUser(userId: string) {
    const existing = await this.listOrganizationsForUser(userId);
    if (existing.length > 0) return existing[0];

    const slug = `org-${userId.replace(/-/g, "").slice(0, 12)}`;
    const created = await pool.query(
      `INSERT INTO tbl_organizations (organization_name, organization_slug, created_by)
       VALUES ($1, $2, $3::uuid)
       ON CONFLICT (organization_slug) DO NOTHING
       RETURNING organization_id`,
      [`Personal ${userId.slice(0, 8)}`, slug, userId]
    );

    let organizationId = created.rows[0]?.organization_id as string | undefined;
    if (!organizationId) {
      const fallback = await pool.query(
        `SELECT organization_id FROM tbl_organizations WHERE organization_slug = $1 AND created_by = $2::uuid`,
        [slug, userId]
      );
      organizationId = fallback.rows[0]?.organization_id;
    }
    if (!organizationId) throw new DatabaseError("Could not resolve an organization");

    await pool.query(
      `INSERT INTO tbl_organization_members (organization_id, user_id, member_role)
       VALUES ($1::uuid, $2::uuid, 'owner')
       ON CONFLICT (organization_id, user_id) DO NOTHING`,
      [organizationId, userId]
    );

    return {
      id: organizationId,
      name: `Personal ${userId.slice(0, 8)}`,
      slug,
      status: "active",
      role: "owner",
    };
  }

  // --- projects -----------------------------------------------------------

  static async listProjects(organizationId: string | null) {
    const result = await pool.query(
      `CALL sp_list_projects($1::uuid)`,
      [organizationId]
    );
    return result.rows[0]?.o_result ?? [];
  }

  static async getProject(projectId: string) {
    const result = await pool.query(`CALL sp_get_project($1::uuid)`, [projectId]);
    return result.rows[0]?.o_result ?? null;
  }

  static async createProject(data: {
    organizationId: string;
    projectName: string;
    projectSlug: string;
    description: string | null;
    productIds: string[];
    defaultLanguageCode: string;
    defaultLanguageName: string;
    branding?: Record<string, unknown>;
    readerSettings?: Record<string, unknown>;
    userId: string;
  }) {
    const result = await pool.query(
      `CALL sp_create_project(
          $1::uuid, $2::text, $3::text, $4::text, $5::uuid[],
          $6::text, $7::text, $8::jsonb, $9::jsonb, $10::uuid
       )`,
      [
        data.organizationId,
        data.projectName,
        data.projectSlug,
        data.description,
        data.productIds,
        data.defaultLanguageCode,
        data.defaultLanguageName,
        JSON.stringify(data.branding ?? {}),
        JSON.stringify(data.readerSettings ?? {}),
        data.userId,
      ]
    );
    return result.rows[0]?.o_result ?? null;
  }

  static async updateProject(
    projectId: string,
    data: {
      projectName?: string | null;
      description?: string | null;
      defaultLanguageCode?: string | null;
      branding?: Record<string, unknown> | null;
      readerSettings?: Record<string, unknown> | null;
      userId: string;
    }
  ) {
    const result = await pool.query(
      `CALL sp_update_project(
          $1::uuid, $2::text, $3::text, $4::text, $5::jsonb, $6::jsonb, $7::uuid
       )`,
      [
        projectId,
        data.projectName ?? null,
        data.description ?? null,
        data.defaultLanguageCode ?? null,
        data.branding === undefined || data.branding === null ? null : JSON.stringify(data.branding),
        data.readerSettings === undefined || data.readerSettings === null ? null : JSON.stringify(data.readerSettings),
        data.userId,
      ]
    );
    return result.rows[0]?.o_result ?? null;
  }

  static async setProjectStatus(projectId: string, status: string, userId: string) {
    const result = await pool.query(
      `CALL sp_set_project_status($1::uuid, $2::text, $3::uuid)`,
      [projectId, status, userId]
    );
    return result.rows[0]?.o_result ?? null;
  }

  /** Deletes an empty project and its project-owned metadata. */
  static async deleteProject(projectId: string, userId: string) {
    const result = await pool.query(`CALL sp_delete_project($1::uuid, $2::uuid)`, [
      projectId,
      userId,
    ]);
    return result.rows[0]?.o_result ?? null;
  }

  // --- workspaces ---------------------------------------------------------

  static async listWorkspaces(projectId: string) {
    const result = await pool.query(
      `CALL sp_list_project_workspaces($1::uuid)`,
      [projectId]
    );
    return result.rows[0]?.o_result ?? [];
  }

  static async createWorkspace(
    projectId: string,
    data: {
      workspaceName: string;
      workspaceSlug?: string | null;
      description?: string | null;
      status?: string | null;
      defaultLanguageCode?: string | null;
      userId: string;
    }
  ) {
    const result = await pool.query(
      `CALL sp_create_workspace(
          $1::uuid, $2::text, $3::text, $4::text, $5::text, $6::text, $7::uuid
       )`,
      [
        projectId,
        data.workspaceName,
        data.workspaceSlug ?? null,
        data.description ?? null,
        data.status ?? "public",
        data.defaultLanguageCode ?? null,
        data.userId,
      ]
    );
    return result.rows[0]?.o_result ?? null;
  }

  static async updateWorkspace(
    workspaceId: string,
    data: {
      workspaceName?: string | null;
      description?: string | null;
      status?: string | null;
    }
  ) {
    const result = await pool.query(
      `CALL sp_update_workspace($1::uuid, $2::text, $3::text, $4::text)`,
      [workspaceId, data.workspaceName ?? null, data.description ?? null, data.status ?? null]
    );
    return result.rows[0]?.o_result ?? null;
  }

  static async setWorkspaceStatus(workspaceId: string, status: string, userId: string) {
    const result = await pool.query(
      `CALL sp_set_workspace_status($1::uuid, $2::text, $3::uuid)`,
      [workspaceId, status, userId]
    );
    return result.rows[0]?.o_result ?? null;
  }

  static async setMainWorkspace(workspaceId: string, userId: string) {
    const result = await pool.query(
      `CALL sp_set_main_workspace($1::uuid, $2::uuid)`,
      [workspaceId, userId]
    );
    return result.rows[0]?.o_result ?? null;
  }

  static async reorderWorkspaces(projectId: string, workspaceIds: string[], userId: string) {
    const result = await pool.query(
      `CALL sp_reorder_workspaces($1::uuid, $2::jsonb, $3::uuid)`,
      [projectId, JSON.stringify(workspaceIds), userId]
    );
    return result.rows[0]?.o_result ?? null;
  }

  static async deleteWorkspace(workspaceId: string, userId: string) {
    const result = await pool.query(
      `CALL sp_delete_workspace($1::uuid, $2::uuid)`,
      [workspaceId, userId]
    );
    return result.rows[0]?.o_result ?? null;
  }

  static async cloneWorkspace(data: {
    sourceWorkspaceId: string;
    targetProjectId: string;
    workspaceName: string;
    status: string;
    cloneMode: "full" | "selection";
    selectedCategoryIds: string[];
    userId: string;
    idempotencyKey: string | null;
  }) {
    const result = await pool.query(
      `CALL sp_clone_workspace(
          $1::uuid, $2::uuid, $3::text, $4::text, $5::text, $6::jsonb, $7::uuid, $8::text
       )`,
      [
        data.sourceWorkspaceId,
        data.targetProjectId,
        data.workspaceName,
        data.status,
        data.cloneMode,
        JSON.stringify(data.selectedCategoryIds ?? []),
        data.userId,
        data.idempotencyKey,
      ]
    );
    return result.rows[0]?.o_result ?? null;
  }

  static async cloneHistory(projectId: string, limit = 20) {
    const result = await pool.query(
      `SELECT clone_id AS "cloneId", source_workspace_id AS "sourceWorkspaceId",
              target_workspace_id AS "targetWorkspaceId", clone_mode AS "cloneMode",
              selected_categories AS "selectedCategories", result, status,
              cloned_by AS "clonedBy", created_at AS "createdAt"
         FROM tbl_workspace_clone_history
        WHERE project_id = $1::uuid
        ORDER BY created_at DESC
        LIMIT $2`,
      [projectId, limit]
    );
    return result.rows;
  }

  // --- languages ----------------------------------------------------------

  static async listLanguages(projectId: string) {
    const result = await pool.query(
      `CALL sp_list_project_languages($1::uuid)`,
      [projectId]
    );
    return result.rows[0]?.o_result ?? [];
  }

  static async createLanguage(
    projectId: string,
    data: { languageCode: string; languageName: string; isRtl?: boolean; userId: string }
  ) {
    const result = await pool.query(
      `CALL sp_create_project_language($1::uuid, $2::text, $3::text, $4::boolean, $5::uuid)`,
      [projectId, data.languageCode, data.languageName, data.isRtl ?? false, data.userId]
    );
    return result.rows[0]?.o_result ?? null;
  }

  static async updateLanguage(
    projectId: string,
    languageCode: string,
    data: {
      languageName?: string | null;
      status?: string | null;
      isRtl?: boolean | null;
      orderIndex?: number | null;
    }
  ) {
    const result = await pool.query(
      `CALL sp_update_project_language(
          $1::uuid, $2::text, $3::text, $4::text, $5::boolean, $6::integer
       )`,
      [
        projectId,
        languageCode,
        data.languageName ?? null,
        data.status ?? null,
        data.isRtl ?? null,
        data.orderIndex ?? null,
      ]
    );
    return result.rows[0]?.o_result ?? null;
  }

  static async setDefaultLanguage(projectId: string, languageCode: string, userId: string) {
    const result = await pool.query(
      `CALL sp_set_default_project_language($1::uuid, $2::text, $3::uuid)`,
      [projectId, languageCode, userId]
    );
    return result.rows[0]?.o_result ?? null;
  }

  // --- workspace statuses (dynamic vocabulary) -----------------------------

  static async listWorkspaceStatuses(projectId: string, includeInactive = false) {
    const result = await pool.query(
      `CALL sp_list_workspace_statuses($1::uuid, $2::boolean)`,
      [projectId, includeInactive]
    );
    return result.rows[0]?.o_result ?? [];
  }

  static async createWorkspaceStatus(
    projectId: string,
    data: {
      statusCode: string;
      displayName: string;
      description?: string | null;
      badgeColor?: string | null;
      isReaderVisible?: boolean;
      allowsMain?: boolean;
      orderIndex?: number | null;
      userId: string;
    }
  ) {
    const result = await pool.query(
      `CALL sp_create_workspace_status(
          $1::uuid, $2::text, $3::text, $4::text, $5::text, $6::boolean, $7::boolean, $8::integer, $9::uuid
       )`,
      [
        projectId,
        data.statusCode,
        data.displayName,
        data.description ?? null,
        data.badgeColor ?? null,
        data.isReaderVisible ?? false,
        data.allowsMain ?? false,
        data.orderIndex ?? null,
        data.userId,
      ]
    );
    return result.rows[0]?.o_result ?? null;
  }

  static async updateWorkspaceStatusDefinition(
    projectId: string,
    statusCode: string,
    data: {
      displayName?: string | null;
      description?: string | null;
      badgeColor?: string | null;
      isReaderVisible?: boolean | null;
      allowsMain?: boolean | null;
      isActive?: boolean | null;
      orderIndex?: number | null;
      userId: string;
    }
  ) {
    const result = await pool.query(
      `CALL sp_update_workspace_status_definition(
          $1::uuid, $2::text, $3::text, $4::text, $5::text, $6::boolean, $7::boolean, $8::boolean, $9::integer, $10::uuid
       )`,
      [
        projectId,
        statusCode,
        data.displayName ?? null,
        data.description ?? null,
        data.badgeColor ?? null,
        data.isReaderVisible ?? null,
        data.allowsMain ?? null,
        data.isActive ?? null,
        data.orderIndex ?? null,
        data.userId,
      ]
    );
    return result.rows[0]?.o_result ?? null;
  }

  static async deleteWorkspaceStatusDefinition(
    projectId: string,
    statusCode: string,
    userId: string
  ) {
    const result = await pool.query(
      `CALL sp_delete_workspace_status_definition($1::uuid, $2::text, $3::uuid)`,
      [projectId, statusCode, userId]
    );
    return result.rows[0]?.o_result ?? null;
  }

  // --- article statuses (per workspace, fully user-managed) ---------------

  static async listArticleStatuses(workspaceId: string, includeInactive = false) {
    const result = await pool.query(`CALL sp_list_article_statuses($1::uuid, $2::boolean)`, [
      workspaceId,
      includeInactive,
    ]);
    return result.rows[0]?.o_result ?? [];
  }

  static async createArticleStatus(
    workspaceId: string,
    data: {
      statusCode: string;
      displayName: string;
      description?: string | null;
      badgeColor?: string | null;
      isReaderVisible?: boolean;
      isArchived?: boolean;
      orderIndex?: number | null;
      userId: string;
    }
  ) {
    const result = await pool.query(
      `CALL sp_create_article_status(
          $1::uuid, $2::text, $3::text, $4::text, $5::text, $6::boolean, $7::boolean, $8::integer, $9::uuid
       )`,
      [
        workspaceId,
        data.statusCode,
        data.displayName,
        data.description ?? null,
        data.badgeColor ?? null,
        data.isReaderVisible ?? false,
        data.isArchived ?? false,
        data.orderIndex ?? null,
        data.userId,
      ]
    );
    return result.rows[0]?.o_result ?? null;
  }

  static async updateArticleStatusDefinition(
    workspaceId: string,
    statusCode: string,
    data: {
      displayName?: string | null;
      description?: string | null;
      badgeColor?: string | null;
      isReaderVisible?: boolean | null;
      isArchived?: boolean | null;
      isActive?: boolean | null;
      orderIndex?: number | null;
      userId: string;
    }
  ) {
    const result = await pool.query(
      `CALL sp_update_article_status_definition(
          $1::uuid, $2::text, $3::text, $4::text, $5::text, $6::boolean, $7::boolean, $8::boolean, $9::integer, $10::uuid
       )`,
      [
        workspaceId,
        statusCode,
        data.displayName ?? null,
        data.description ?? null,
        data.badgeColor ?? null,
        data.isReaderVisible ?? null,
        data.isArchived ?? null,
        data.isActive ?? null,
        data.orderIndex ?? null,
        data.userId,
      ]
    );
    return result.rows[0]?.o_result ?? null;
  }

  static async deleteArticleStatusDefinition(
    workspaceId: string,
    statusCode: string,
    userId: string
  ) {
    const result = await pool.query(
      `CALL sp_delete_article_status_definition($1::uuid, $2::text, $3::uuid)`,
      [workspaceId, statusCode, userId]
    );
    return result.rows[0]?.o_result ?? null;
  }

  // --- workspace resolution for content reads -----------------------------

  /**
   * Project + language context of a workspace. Content endpoints use this to
   * derive scope instead of trusting a caller-supplied project or language.
   */
  static async getWorkspaceContext(workspaceId: string) {
    const result = await pool.query(
      `SELECT w.workspace_id AS "workspaceId",
              w.project_id AS "projectId",
              w.product_id AS "productId",
              w.workspace_name AS "workspaceName",
              w.workspace_slug AS "workspaceSlug",
              w.workspace_status AS "workspaceStatus",
              st.display_name AS "statusDisplayName",
              st.badge_color AS "statusBadgeColor",
              st.is_reader_visible AS "statusIsReaderVisible",
              st.allows_main AS "statusAllowsMain",
              st.is_active AS "statusIsActive",
              w.is_main AS "isMain",
              w.default_language_code AS "defaultLanguageCode",
              d.organization_id AS "organizationId",
              d.project_status AS "projectStatus"
         FROM tbl_knowledge_workspaces w
         JOIN tbl_documentation_projects d ON d.project_id = w.project_id
         LEFT JOIN tbl_workspace_statuses st
                ON st.status_code = w.workspace_status AND st.project_id = w.project_id
        WHERE w.workspace_id = $1::uuid`,
      [workspaceId]
    );
    return result.rows[0] ?? null;
  }

  /** Projects that expose a public Reader Site surface. */
  static async getPublicProject(projectId: string) {
    const result = await pool.query(
      `SELECT d.project_id AS "projectId", d.project_name AS "projectName",
              d.project_slug AS "projectSlug", d.organization_id AS "organizationId",
              d.default_language_code AS "defaultLanguageCode",
              d.project_status AS "projectStatus", d.branding, d.reader_settings AS "readerSettings"
         FROM tbl_documentation_projects d
        WHERE d.project_id = $1::uuid`,
      [projectId]
    );
    return result.rows[0] ?? null;
  }
}
