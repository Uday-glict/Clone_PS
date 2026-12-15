import { ProjectRepository } from "../repositories/project.repository";
import { AppError, DatabaseError } from "../errors";

type DbError = { code?: string; message?: string };

/**
 * Project / workspace / language orchestration.
 *
 * All invariants are enforced by the sp_* procedures; the service adds input
 * validation that needs a query (existence, scope) and translates database
 * failures into HTTP-shaped AppErrors.
 */
export class ProjectService {
  private static async requireProjectRole(userId: string, projectId: string, allowed: string[]) {
    const role = await ProjectRepository.getProjectRole(userId, projectId);
    if (!role) throw new AppError("You do not have access to this project", 403, "PROJECT_FORBIDDEN");
    if (!allowed.includes(role)) throw new AppError("Insufficient project permission", 403, "PROJECT_ROLE_FORBIDDEN");
  }

  private static rethrow(error: unknown): never {
    if (error instanceof AppError) throw error;
    const dbError = error as DbError;
    const message = dbError?.message || "Project operation failed";
    // RAISE EXCEPTION inside a procedure arrives as P0001. Those messages are
    // written for humans (they carry the business rule), so surface them as 400
    // rather than a generic 500.
    if (dbError?.code === "P0001" || message.includes("must") || message.includes("cannot") || message.includes("Invalid") || message.includes("not found") || message.includes("already exists") || message.includes("does not belong") || message.includes("required")) {
      throw new AppError(message, 400);
    }
    throw new DatabaseError(message);
  }

  static async listOrganizations(userId: string) {
    if (!userId) throw new AppError("userId is required", 400);
    const organizations = await ProjectRepository.listOrganizationsForUser(userId);
    return organizations.length ? organizations : [await ProjectRepository.ensureOrganizationForUser(userId)];
  }

  private static async checkName(userId: string, name: string, productIds: string[], projectId?: string) {
    const conflict = await ProjectRepository.nameConflict(userId, name, productIds, projectId);
    if (conflict.product) throw new AppError("Choose a project name different from the product name", 400);
    if (conflict.project) throw new AppError("You already have a project with this name", 409);
  }

  static async listProjects(organizationId: string | null, userId: string) {
    if (organizationId && !(await ProjectRepository.isOrganizationMember(userId, organizationId))) {
      throw new AppError("You do not have access to this organization", 403, "ORGANIZATION_FORBIDDEN");
    }
    if (organizationId) return await ProjectRepository.listProjects(organizationId);

    // A missing organization filter means "all organizations I belong to",
    // never "all organizations in the database".
    const organizations = await ProjectRepository.listOrganizationsForUser(userId);
    const projectLists = await Promise.all(
      organizations.map((organization) => ProjectRepository.listProjects(organization.id))
    );
    return projectLists.flat();
  }

  static async getProject(projectId: string, userId: string) {
    await this.requireProjectRole(userId, projectId, ["owner", "admin", "editor", "reviewer", "viewer"]);
    const project = await ProjectRepository.getProject(projectId);
    if (!project) throw new AppError("Project not found", 404);
    const [workspaces, languages] = await Promise.all([
      ProjectRepository.listWorkspaces(projectId),
      ProjectRepository.listLanguages(projectId),
    ]);
    return { ...project, workspaces, languages };
  }

  static async createProject(data: {
    organizationId: string;
    projectName: string;
    projectSlug?: string | null;
    description?: string | null;
    productIds: string[];
    defaultLanguageCode: string;
    defaultLanguageName?: string;
    branding?: Record<string, unknown>;
    readerSettings?: Record<string, unknown>;
    userId: string;
  }) {
    try {
      if (!(await ProjectRepository.isOrganizationMember(data.userId, data.organizationId))) {
        throw new AppError("You do not have access to this organization", 403, "ORGANIZATION_FORBIDDEN");
      }
      await this.checkName(data.userId, data.projectName, data.productIds);
      return await ProjectRepository.createProject({
        organizationId: data.organizationId,
        projectName: data.projectName,
        projectSlug: data.projectSlug || data.projectName,
        description: data.description ?? null,
        productIds: data.productIds,
        defaultLanguageCode: data.defaultLanguageCode,
        defaultLanguageName: data.defaultLanguageName || data.defaultLanguageCode,
        branding: data.branding,
        readerSettings: data.readerSettings,
        userId: data.userId,
      });
    } catch (error) {
      this.rethrow(error);
    }
  }

  static async updateProject(projectId: string, data: Record<string, unknown> & { userId: string }) {
    try {
      await this.requireProjectRole(data.userId, projectId, ["owner", "admin"]);
      const existing = await ProjectRepository.getProject(projectId);
      if (!existing) throw new AppError("Project not found", 404);
      if (typeof data.projectName === "string" && data.projectName !== existing.projectName) {
        await this.checkName(data.userId, data.projectName,
          [existing.productId, ...(existing.products ?? []).map((p: { id: string }) => p.id)].filter(Boolean), projectId);
      }
      return await ProjectRepository.updateProject(projectId, {
        projectName: (data.projectName as string) ?? null,
        description: (data.description as string) ?? null,
        defaultLanguageCode: (data.defaultLanguageCode as string) ?? null,
        branding: (data.branding as Record<string, unknown>) ?? null,
        readerSettings: (data.readerSettings as Record<string, unknown>) ?? null,
        userId: data.userId,
      });
    } catch (error) {
      this.rethrow(error);
    }
  }

  static async setProjectStatus(projectId: string, status: string, userId: string) {
    try {
      await this.requireProjectRole(userId, projectId, ["owner", "admin"]);
      return await ProjectRepository.setProjectStatus(projectId, status, userId);
    } catch (error) {
      this.rethrow(error);
    }
  }

  static async deleteProject(projectId: string, userId: string) {
    try {
      await this.requireProjectRole(userId, projectId, ["owner", "admin"]);
      const existing = await ProjectRepository.getProject(projectId);
      if (!existing) throw new AppError("Project not found", 404);
      return await ProjectRepository.deleteProject(projectId, userId);
    } catch (error) {
      this.rethrow(error);
    }
  }

  // --- workspaces ---------------------------------------------------------

  static async listWorkspaces(projectId: string, userId: string) {
    await this.requireProjectRole(userId, projectId, ["owner", "admin", "editor", "reviewer", "viewer"]);
    return await ProjectRepository.listWorkspaces(projectId);
  }

  /**
   * One entry point for both creation options:
   *   mode "scratch"   -> empty workspace
   *   mode "clone"     -> copies the selected source content (see the procedure)
   */
  static async createWorkspace(
    projectId: string,
    data: {
      mode: "scratch" | "clone";
      workspaceName: string;
      workspaceSlug?: string | null;
      description?: string | null;
      status?: string;
      defaultLanguageCode?: string | null;
      sourceWorkspaceId?: string | null;
      cloneMode?: "full" | "selection";
      selectedCategoryIds?: string[];
      idempotencyKey?: string | null;
      userId: string;
    }
  ) {
    try {
      await this.requireProjectRole(data.userId, projectId, ["owner", "admin", "editor"]);
      // Backend guard mirroring the procedure's hard cap, so callers get a
      // clear 400 before any data is written.
      const existing = await ProjectRepository.listWorkspaces(projectId);
      if (existing.length >= 4) {
        throw new AppError(
          "This project already has 4 workspaces (the maximum). Delete an unused workspace before creating another.",
          400
        );
      }

      if (data.mode === "clone") {
        if (!data.sourceWorkspaceId) {
          throw new AppError("sourceWorkspaceId is required to clone a workspace", 400);
        }
        const source = await ProjectRepository.getWorkspaceContext(data.sourceWorkspaceId);
        if (!source) throw new AppError("Source workspace not found", 404);

        return await ProjectRepository.cloneWorkspace({
          sourceWorkspaceId: data.sourceWorkspaceId,
          targetProjectId: projectId,
          workspaceName: data.workspaceName,
          status: data.status || "beta",
          cloneMode: data.cloneMode === "selection" ? "selection" : "full",
          selectedCategoryIds:
            data.cloneMode === "selection" ? data.selectedCategoryIds ?? [] : [],
          userId: data.userId,
          idempotencyKey: data.idempotencyKey ?? null,
        });
      }

      return await ProjectRepository.createWorkspace(projectId, {
        workspaceName: data.workspaceName,
        workspaceSlug: data.workspaceSlug ?? null,
        description: data.description ?? null,
      status: data.status ?? "public",
        defaultLanguageCode: data.defaultLanguageCode ?? null,
        userId: data.userId,
      });
    } catch (error) {
      this.rethrow(error);
    }
  }

  static async updateWorkspace(
    workspaceId: string,
    data: { workspaceName?: string; description?: string; status?: string; userId: string }
  ) {
    try {
      const context = await ProjectRepository.getWorkspaceContext(workspaceId);
      if (!context) throw new AppError("Workspace not found", 404);
      await this.requireProjectRole(data.userId, context.projectId, ["owner", "admin", "editor"]);
      return await ProjectRepository.updateWorkspace(workspaceId, data);
    } catch (error) {
      this.rethrow(error);
    }
  }

  static async setWorkspaceStatus(workspaceId: string, status: string, userId: string) {
    try {
      const context = await ProjectRepository.getWorkspaceContext(workspaceId);
      if (!context) throw new AppError("Workspace not found", 404);
      await this.requireProjectRole(userId, context.projectId, ["owner", "admin", "editor"]);
      return await ProjectRepository.setWorkspaceStatus(workspaceId, status, userId);
    } catch (error) {
      this.rethrow(error);
    }
  }

  static async setMainWorkspace(workspaceId: string, userId: string) {
    try {
      const context = await ProjectRepository.getWorkspaceContext(workspaceId);
      if (!context) throw new AppError("Workspace not found", 404);
      await this.requireProjectRole(userId, context.projectId, ["owner", "admin"]);
      return await ProjectRepository.setMainWorkspace(workspaceId, userId);
    } catch (error) {
      this.rethrow(error);
    }
  }

  static async reorderWorkspaces(projectId: string, workspaceIds: string[], userId: string) {
    try {
      await this.requireProjectRole(userId, projectId, ["owner", "admin"]);
      return await ProjectRepository.reorderWorkspaces(projectId, workspaceIds, userId);
    } catch (error) {
      this.rethrow(error);
    }
  }

  static async deleteWorkspace(workspaceId: string, userId: string) {
    try {
      const context = await ProjectRepository.getWorkspaceContext(workspaceId);
      if (!context) throw new AppError("Workspace not found", 404);
      await this.requireProjectRole(userId, context.projectId, ["owner", "admin"]);
      return await ProjectRepository.deleteWorkspace(workspaceId, userId);
    } catch (error) {
      this.rethrow(error);
    }
  }

  static async getCloneHistory(projectId: string, userId: string) {
    await this.requireProjectRole(userId, projectId, ["owner", "admin", "editor", "reviewer", "viewer"]);
    return await ProjectRepository.cloneHistory(projectId);
  }

  // --- languages ----------------------------------------------------------

  static async listLanguages(projectId: string, userId: string) {
    await this.requireProjectRole(userId, projectId, ["owner", "admin", "editor", "reviewer", "viewer"]);
    return await ProjectRepository.listLanguages(projectId);
  }

  static async createLanguage(
    projectId: string,
    data: { languageCode: string; languageName: string; isRtl?: boolean; userId: string }
  ) {
    try {
      await this.requireProjectRole(data.userId, projectId, ["owner", "admin", "editor"]);
      return await ProjectRepository.createLanguage(projectId, data);
    } catch (error) {
      this.rethrow(error);
    }
  }

  static async updateLanguage(
    projectId: string,
    languageCode: string,
    data: { languageName?: string; status?: string; isRtl?: boolean; orderIndex?: number; userId: string }
  ) {
    try {
      await this.requireProjectRole(data.userId, projectId, ["owner", "admin", "editor"]);
      return await ProjectRepository.updateLanguage(projectId, languageCode, data);
    } catch (error) {
      this.rethrow(error);
    }
  }

  static async setDefaultLanguage(projectId: string, languageCode: string, userId: string) {
    try {
      await this.requireProjectRole(userId, projectId, ["owner", "admin", "editor"]);
      return await ProjectRepository.setDefaultLanguage(projectId, languageCode, userId);
    } catch (error) {
      this.rethrow(error);
    }
  }

  // --- workspace statuses (project-owned vocabulary) -----------------------

  static async listWorkspaceStatuses(projectId: string, includeInactive = false, userId: string) {
    await this.requireProjectRole(userId, projectId, ["owner", "admin", "editor", "reviewer", "viewer"]);
    return await ProjectRepository.listWorkspaceStatuses(projectId, includeInactive);
  }

  static async createWorkspaceStatus(projectId: string, data: {
    statusCode: string;
    displayName: string;
    description?: string | null;
    badgeColor?: string | null;
    isReaderVisible?: boolean;
    allowsMain?: boolean;
    orderIndex?: number | null;
    userId: string;
  }) {
    try {
      await this.requireProjectRole(data.userId, projectId, ["owner", "admin"]);
      return await ProjectRepository.createWorkspaceStatus(projectId, data);
    } catch (error) {
      this.rethrow(error);
    }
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
    try {
      await this.requireProjectRole(data.userId, projectId, ["owner", "admin"]);
      return await ProjectRepository.updateWorkspaceStatusDefinition(projectId, statusCode, data);
    } catch (error) {
      this.rethrow(error);
    }
  }

  static async deleteWorkspaceStatusDefinition(
    projectId: string,
    statusCode: string,
    userId: string
  ) {
    try {
      await this.requireProjectRole(userId, projectId, ["owner", "admin"]);
      return await ProjectRepository.deleteWorkspaceStatusDefinition(projectId, statusCode, userId);
    } catch (error) {
      this.rethrow(error);
    }
  }

  // --- Reader Site scope --------------------------------------------------

  /**
   * Public reader scope for a workspace: readable when its project is active and
   * the workspace's status is flagged Reader-visible in the status vocabulary.
   * Beta, Deprecated and any custom non-visible status never serve content.
   */
  static async getReaderScope(workspaceId: string) {
    const context = await ProjectRepository.getWorkspaceContext(workspaceId);
    if (!context) throw new AppError("Workspace not found", 404);
    if (context.projectStatus === "archived") {
      throw new AppError("This documentation project is archived", 404);
    }
    if (context.statusIsReaderVisible !== true) {
      throw new AppError(
        `This workspace is ${context.statusDisplayName || context.workspaceStatus} and is not published to the Reader Site`,
        403
      );
    }
    return context;
  }
}
