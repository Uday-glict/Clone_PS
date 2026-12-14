import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { AppError } from "../errors";
import { ProjectRepository } from "../repositories/project.repository";
import { env } from "../config/env";

export type AuthenticatedUser = { user_id: string; email?: string; full_name?: string };

declare global {
  namespace Express { interface Request { user?: AuthenticatedUser } }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const header = req.header("authorization");
    const token = header?.startsWith("Bearer ") ? header.slice(7).trim() : "";
    if (!token) throw new AppError("Authentication required", 401, "AUTH_REQUIRED");
    if (!env.JWT_SECRET) throw new AppError("Authentication is not configured", 500, "AUTH_CONFIG_ERROR");
    const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] }) as jwt.JwtPayload;
    const userId = String(payload.user_id || payload.userId || payload.sub || "");
    if (!userId) throw new AppError("Authenticated user is missing", 401, "AUTH_INVALID");
    req.user = { user_id: userId, email: typeof payload.email === "string" ? payload.email : undefined, full_name: typeof payload.full_name === "string" ? payload.full_name : undefined };
    if (req.body && typeof req.body === "object") req.body.userId = userId;
    next();
  } catch (error) {
    if (error instanceof AppError) return next(error);
    return next(new AppError("Invalid or expired authentication token", 401, "AUTH_INVALID"));
  }
}

/**
 * Resolve the target Knowledge Hub scope after authentication. This covers
 * workspace IDs in params/body/query and category/article IDs that must be
 * resolved back to their owning workspace. Public Reader routes intentionally
 * bypass this middleware and are guarded by published visibility instead.
 */
export async function requireKnowledgeScope(req: Request, _res: Response, next: NextFunction) {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const query = req.query || {};
    const workspaceIds = new Set<string>();
    const directWorkspaceId = String(req.params.workspaceId || body.workspaceId || query.workspaceId || "");
    if (directWorkspaceId) workspaceIds.add(directWorkspaceId);

    const nodeCandidates: Array<["category" | "article", string]> = [];
    if (req.params.categoryId) nodeCandidates.push(["category", String(req.params.categoryId)]);
    if (req.params.articleId) nodeCandidates.push(["article", String(req.params.articleId)]);
    if (req.params.type && req.params.id && (req.params.type === "category" || req.params.type === "article")) {
      nodeCandidates.push([req.params.type, String(req.params.id)]);
    }

    for (const [nodeType, nodeId] of nodeCandidates) {
      const node = await ProjectRepository.getNodeProjectId(nodeType, nodeId);
      if (!node) throw new AppError(`${nodeType} not found`, 404);
      workspaceIds.add(String(node.workspaceId));
    }

    for (const workspaceId of workspaceIds) {
      const access = await ProjectRepository.getWorkspaceRole(String(req.user!.user_id), workspaceId);
      if (!access) throw new AppError("You do not have access to this Knowledge Hub scope", 403, "KNOWLEDGE_SCOPE_FORBIDDEN");
    }
    next();
  } catch (error) {
    next(error);
  }
}
