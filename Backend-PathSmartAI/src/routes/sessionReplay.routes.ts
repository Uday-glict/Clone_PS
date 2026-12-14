import { Router } from "express";
import {
  getSessionReplayFileController,
  getSessionReplayMetaController,
  getSessionErrorsController,
  ingestSessionReplayController,
  listSessionReplayByUserProductController,
} from "../controllers/sessionReplay.controller";

const router = Router();

router.post("/session-replay/ingest", ingestSessionReplayController);
router.get("/session-replay/sessions", listSessionReplayByUserProductController);
router.get("/session-replay/sessions/:sessionId", getSessionReplayMetaController);
router.get("/session-replay/sessions/:sessionId/errors", getSessionErrorsController);
router.get("/session-replay/sessions/:sessionId/replay", getSessionReplayFileController);

export default router;
