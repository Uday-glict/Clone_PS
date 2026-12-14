import { Request, Response, NextFunction } from "express";
import {
  getSessionReplayMetaService,
  getSessionReplayDetailsService,
  ingestSessionReplayService,
  listSessionReplaysByUserProductService,
  readReplayFileService,
} from "../services/sessionReplay.service";

function getProjectId(req: Request) {
  const header = req.header("x-project-id");
  const q = req.query.projectId;
  const body = (req.body as any)?.projectId;
  return (header || (typeof q === "string" ? q : undefined) || body || "") as string;
}

export async function ingestSessionReplayController(req: Request, res: Response, next: NextFunction) {
  try {
    const body = (req.body || {}) as any;
    const result = await ingestSessionReplayService({
      projectId: getProjectId(req),
      tenantId: body.tenantId ?? body.tenant_id ?? null,
      sessionId: body.sessionId ?? body.session_id,
      visitorId: body.visitorId ?? body.visitor_id ?? null,
      userId: body.userId ?? body.user_id ?? null,
      startedAt: body.startedAt ?? body.started_at,
      lastEventAt: body.lastEventAt ?? body.last_event_at,
      metadata: body.metadata ?? null,
      events: body.events,
      consoleLogs: body.consoleLogs ?? body.console_logs,
      networkCalls: body.networkCalls ?? body.network_calls,
      jsErrors: body.jsErrors ?? body.js_errors,
    });
    res.status(202).json(result);
  } catch (e) {
    next(e);
  }
}

export async function getSessionReplayMetaController(req: Request, res: Response, next: NextFunction) {
  try {
    const sessionId = req.params.sessionId;
    const details = await getSessionReplayDetailsService(sessionId);
    if (!details) return res.status(404).json({ error: "session not found" });
    res.json(details);
  } catch (e) {
    next(e);
  }
}

export async function getSessionReplayFileController(req: Request, res: Response, next: NextFunction) {
  try {
    const projectId = getProjectId(req);
    const sessionId = req.params.sessionId;
    if (!projectId) return res.status(400).json({ error: "projectId is required" });

    const replay = await readReplayFileService(projectId, sessionId);
    if (!replay) return res.status(404).json({ error: "replay not ready" });

    res.setHeader("Content-Type", "application/json");
    res.send(replay.content);
  } catch (e) {
    next(e);
  }
}

export async function listSessionReplayByUserProductController(req: Request, res: Response, next: NextFunction) {
  try {
    const productId = String(req.query.product_id ?? "");
    const userId = String(req.query.user_id ?? "");
    const page = req.query.page ? Number(req.query.page) : 1;
    const limit = req.query.limit ? Number(req.query.limit) : 10;

    if (!productId) return res.status(400).json({ error: "product_id is required" });
    if (!userId) return res.status(400).json({ error: "user_id is required" });

    const result = await listSessionReplaysByUserProductService({ productId, userId, page, limit });
    res.json(result);
  } catch (e) {
    next(e);
  }
}

export async function getSessionErrorsController(req: Request, res: Response, next: NextFunction) {
  try {
    const sessionId = req.params.sessionId;
    const result = await getSessionReplayDetailsService(sessionId);
    if (!result) return res.status(404).json({ error: "session not found" });
    res.json({ session_id: result.session_id, has_error: result.has_error, errors: result.errors });
  } catch (e) {
    next(e);
  }
}
