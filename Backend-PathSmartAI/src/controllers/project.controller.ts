import { Request, Response, NextFunction } from "express";
import { ProjectService } from "../services/project.service";

/**
 * HTTP surface for documentation projects, workspaces and languages.
 * Response envelope matches the rest of the API: { success, message, data }.
 */
export class ProjectController {
  static async listOrganizations(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = String(req.user!.user_id);
      const data = await ProjectService.listOrganizations(userId);
      res.status(200).json({ success: true, message: "Organization resolved", data });
    } catch (error) {
      next(error);
    }
  }

  static async listProjects(req: Request, res: Response, next: NextFunction) {
    try {
      const organizationId = (req.query.organizationId as string) || null;
      const data = await ProjectService.listProjects(organizationId, String(req.user!.user_id));
      res.status(200).json({ success: true, message: "Projects retrieved", data });
    } catch (error) {
      next(error);
    }
  }

  static async getProject(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await ProjectService.getProject(req.params.projectId, String(req.user!.user_id));
      res.status(200).json({ success: true, message: "Project retrieved", data });
    } catch (error) {
      next(error);
    }
  }

  static async createProject(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await ProjectService.createProject(req.body as any);
      res.status(201).json({ success: true, message: "Project created", data });
    } catch (error) {
      next(error);
    }
  }

  static async updateProject(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await ProjectService.updateProject(req.params.projectId, req.body as any);
      res.status(200).json({ success: true, message: "Project updated", data });
    } catch (error) {
      next(error);
    }
  }

  static async setProjectStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const { status, userId } = req.body as { status: string; userId: string };
      const data = await ProjectService.setProjectStatus(req.params.projectId, status, userId);
      res.status(200).json({ success: true, message: `Project ${status}`, data });
    } catch (error) {
      next(error);
    }
  }

  static async deleteProject(req: Request, res: Response, next: NextFunction) {
    try {
      const { userId } = req.body as { userId: string };
      const data = await ProjectService.deleteProject(req.params.projectId, userId);
      res.status(200).json({ success: true, message: "Project deleted", data });
    } catch (error) {
      next(error);
    }
  }

  static async listWorkspaces(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await ProjectService.listWorkspaces(req.params.projectId, String(req.user!.user_id));
      res.status(200).json({ success: true, message: "Workspaces retrieved", data });
    } catch (error) {
      next(error);
    }
  }

  static async createWorkspace(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await ProjectService.createWorkspace(req.params.projectId, req.body as any);
      const cloned = (req.body as any)?.mode === "clone";
      res.status(201).json({
        success: true,
        message: cloned ? "Workspace cloned" : "Workspace created",
        data,
      });
    } catch (error) {
      next(error);
    }
  }

  static async updateWorkspace(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await ProjectService.updateWorkspace(req.params.workspaceId, { ...(req.body as any), userId: String(req.user!.user_id) });
      res.status(200).json({ success: true, message: "Workspace updated", data });
    } catch (error) {
      next(error);
    }
  }

  static async setWorkspaceStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const { status, userId } = req.body as { status: string; userId: string };
      const data = await ProjectService.setWorkspaceStatus(req.params.workspaceId, status, userId);
      res.status(200).json({ success: true, message: `Workspace marked ${status}`, data });
    } catch (error) {
      next(error);
    }
  }

  static async setMainWorkspace(req: Request, res: Response, next: NextFunction) {
    try {
      const { userId } = req.body as { userId: string };
      const data = await ProjectService.setMainWorkspace(req.params.workspaceId, userId);
      res.status(200).json({ success: true, message: "Main workspace updated", data });
    } catch (error) {
      next(error);
    }
  }

  static async reorderWorkspaces(req: Request, res: Response, next: NextFunction) {
    try {
      const { workspaceIds, userId } = req.body as { workspaceIds: string[]; userId: string };
      const data = await ProjectService.reorderWorkspaces(req.params.projectId, workspaceIds, userId);
      res.status(200).json({ success: true, message: "Workspaces reordered", data });
    } catch (error) {
      next(error);
    }
  }

  static async deleteWorkspace(req: Request, res: Response, next: NextFunction) {
    try {
      const { userId } = req.body as { userId: string };
      const data = await ProjectService.deleteWorkspace(req.params.workspaceId, userId);
      res.status(200).json({ success: true, message: "Workspace deleted", data });
    } catch (error) {
      next(error);
    }
  }

  static async cloneHistory(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await ProjectService.getCloneHistory(req.params.projectId, String(req.user!.user_id));
      res.status(200).json({ success: true, message: "Clone history retrieved", data });
    } catch (error) {
      next(error);
    }
  }

  // --- workspace statuses (project-owned vocabulary) -----------------------

  static async listWorkspaceStatuses(req: Request, res: Response, next: NextFunction) {
    try {
      const includeInactive =
        String(req.query.includeInactive || "").toLowerCase() === "true";
      const data = await ProjectService.listWorkspaceStatuses(
        req.params.projectId,
        includeInactive,
        String(req.user!.user_id)
      );
      res.status(200).json({ success: true, message: "Workspace statuses retrieved", data });
    } catch (error) {
      next(error);
    }
  }

  static async createWorkspaceStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await ProjectService.createWorkspaceStatus(
        req.params.projectId,
        req.body as any
      );
      res.status(201).json({ success: true, message: "Workspace status created", data });
    } catch (error) {
      next(error);
    }
  }

  static async updateWorkspaceStatusDefinition(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await ProjectService.updateWorkspaceStatusDefinition(
        req.params.projectId,
        req.params.statusCode,
        req.body as any
      );
      res.status(200).json({ success: true, message: "Workspace status updated", data });
    } catch (error) {
      next(error);
    }
  }

  static async deleteWorkspaceStatusDefinition(req: Request, res: Response, next: NextFunction) {
    try {
      const { userId } = req.body as { userId: string };
      const data = await ProjectService.deleteWorkspaceStatusDefinition(
        req.params.projectId,
        req.params.statusCode,
        userId
      );
      res.status(200).json({ success: true, message: "Workspace status deleted", data });
    } catch (error) {
      next(error);
    }
  }

  // --- languages ----------------------------------------------------------

  static async listLanguages(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await ProjectService.listLanguages(req.params.projectId, String(req.user!.user_id));
      res.status(200).json({ success: true, message: "Languages retrieved", data });
    } catch (error) {
      next(error);
    }
  }

  static async createLanguage(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await ProjectService.createLanguage(req.params.projectId, req.body as any);
      res.status(201).json({ success: true, message: "Language added", data });
    } catch (error) {
      next(error);
    }
  }

  static async updateLanguage(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await ProjectService.updateLanguage(
        req.params.projectId,
        req.params.languageCode,
        { ...(req.body as any), userId: String(req.user!.user_id) }
      );
      res.status(200).json({ success: true, message: "Language updated", data });
    } catch (error) {
      next(error);
    }
  }

  static async setDefaultLanguage(req: Request, res: Response, next: NextFunction) {
    try {
      const { userId } = req.body as { userId: string };
      const data = await ProjectService.setDefaultLanguage(
        req.params.projectId,
        req.params.languageCode,
        userId
      );
      res.status(200).json({ success: true, message: "Default language updated", data });
    } catch (error) {
      next(error);
    }
  }

  /** Reader Site scope guard: only a Reader-visible workspace status is served. */
  static async getReaderScope(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await ProjectService.getReaderScope(req.params.workspaceId);
      res.status(200).json({ success: true, message: "Reader scope resolved", data });
    } catch (error) {
      next(error);
    }
  }
}
