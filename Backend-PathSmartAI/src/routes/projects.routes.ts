import { Router } from "express";
import { ProjectController } from "../controllers/project.controller";
import { validateBody, validateParams, validateQuery } from "../middleware/validator";
import {
  projectIdParamSchema,
  workspaceIdOnlyParamSchema,
  projectLanguageParamSchema,
  listProjectsQuerySchema,
  createProjectSchema,
  updateProjectSchema,
  projectStatusSchema,
  createWorkspaceSchemaV2,
  updateWorkspaceSchemaV2,
  workspaceStatusSchema,
  workspaceMainSchema,
  reorderWorkspacesSchema,
  createLanguageSchema,
  updateLanguageSchema,
  defaultLanguageSchema,
  workspaceStatusDefinitionSchema,
  updateWorkspaceStatusDefinitionSchema,
  workspaceStatusParamSchema,
  projectWorkspaceStatusParamsSchema,
  projectDeleteSchema,
} from "../validators/project.validation";
import { deleteWorkspaceSchema } from "../validators/knowledge.validation";
import { requireAuth } from "../middleware/authHandler";

const router = Router();
router.use(requireAuth);

/**
 * Mounted at /knowledge before the existing knowledge routes, so the guarded
 * workspace routes here take precedence over their legacy counterparts.
 * All existing paths and payloads keep working.
 */

// Organization scope (a user's personal organization is created on demand).
router.get("/organizations", ProjectController.listOrganizations);

// Projects
router.get("/projects", validateQuery(listProjectsQuerySchema), ProjectController.listProjects);
router.post("/projects", validateBody(createProjectSchema), ProjectController.createProject);
router.get("/projects/:projectId", validateParams(projectIdParamSchema), ProjectController.getProject);
router.put(
  "/projects/:projectId",
  validateParams(projectIdParamSchema),
  validateBody(updateProjectSchema),
  ProjectController.updateProject
);
router.delete(
  "/projects/:projectId",
  validateParams(projectIdParamSchema),
  validateBody(projectDeleteSchema),
  ProjectController.deleteProject
);
router.put(
  "/projects/:projectId/status",
  validateParams(projectIdParamSchema),
  validateBody(projectStatusSchema),
  ProjectController.setProjectStatus
);

// Workspace status vocabulary — owned by one project (drives badges, pickers
// and Reader Site visibility).
router.get(
  "/projects/:projectId/workspace-statuses",
  validateParams(projectIdParamSchema),
  ProjectController.listWorkspaceStatuses
);
router.post(
  "/projects/:projectId/workspace-statuses",
  validateParams(projectIdParamSchema),
  validateBody(workspaceStatusDefinitionSchema),
  ProjectController.createWorkspaceStatus
);
router.put(
  "/projects/:projectId/workspace-statuses/:statusCode",
  validateParams(projectWorkspaceStatusParamsSchema),
  validateBody(updateWorkspaceStatusDefinitionSchema),
  ProjectController.updateWorkspaceStatusDefinition
);
router.delete(
  "/projects/:projectId/workspace-statuses/:statusCode",
  validateParams(projectWorkspaceStatusParamsSchema),
  validateBody(workspaceMainSchema),
  ProjectController.deleteWorkspaceStatusDefinition
);

// Workspaces of a project
router.get(
  "/projects/:projectId/workspaces",
  validateParams(projectIdParamSchema),
  ProjectController.listWorkspaces
);
router.post(
  "/projects/:projectId/workspaces",
  validateParams(projectIdParamSchema),
  validateBody(createWorkspaceSchemaV2),
  ProjectController.createWorkspace
);
router.put(
  "/projects/:projectId/workspaces/reorder",
  validateParams(projectIdParamSchema),
  validateBody(reorderWorkspacesSchema),
  ProjectController.reorderWorkspaces
);
router.get(
  "/projects/:projectId/clone-history",
  validateParams(projectIdParamSchema),
  ProjectController.cloneHistory
);

// Single workspace operations (guarded by the stored procedures)
router.put(
  "/workspaces/:workspaceId/status",
  validateParams(workspaceIdOnlyParamSchema),
  validateBody(workspaceStatusSchema),
  ProjectController.setWorkspaceStatus
);
router.put(
  "/workspaces/:workspaceId/main",
  validateParams(workspaceIdOnlyParamSchema),
  validateBody(workspaceMainSchema),
  ProjectController.setMainWorkspace
);
router.get(
  "/workspaces/:workspaceId/reader-scope",
  validateParams(workspaceIdOnlyParamSchema),
  ProjectController.getReaderScope
);
router.put(
  "/workspaces/:workspaceId",
  validateParams(workspaceIdOnlyParamSchema),
  validateBody(updateWorkspaceSchemaV2),
  ProjectController.updateWorkspace
);
// Replaces the legacy handler: the procedure additionally refuses to delete a
// Main workspace or the last workspace of a project.
router.delete(
  "/workspaces/:workspaceId",
  validateParams(workspaceIdOnlyParamSchema),
  validateBody(deleteWorkspaceSchema),
  ProjectController.deleteWorkspace
);

// Languages
router.get(
  "/projects/:projectId/languages",
  validateParams(projectIdParamSchema),
  ProjectController.listLanguages
);
router.post(
  "/projects/:projectId/languages",
  validateParams(projectIdParamSchema),
  validateBody(createLanguageSchema),
  ProjectController.createLanguage
);
router.put(
  "/projects/:projectId/languages/:languageCode",
  validateParams(projectLanguageParamSchema),
  validateBody(updateLanguageSchema),
  ProjectController.updateLanguage
);
router.put(
  "/projects/:projectId/languages/:languageCode/default",
  validateParams(projectLanguageParamSchema),
  validateBody(defaultLanguageSchema),
  ProjectController.setDefaultLanguage
);

export default router;
