import { Router } from "express";
import {createSession,createSessionStep,completeSession,getSessionForReview,updateSessionStepsBySessionId,getOnScreenSessionsByUserId} from "../controllers/onscreenguide.controller";
import {createSessionSchema,createStepSchema,completeSessionSchema,getSessionSchema} from "../validators/onscreenguide.validator";
const router = Router();
import { validateBody } from "../middleware/validator";


router.post("/on-screen/session",validateBody(createSessionSchema), createSession);
router.post("/on-screen/session/step", createSessionStep);
router.post("/on-screen/session/complete",validateBody(completeSessionSchema), completeSession);
router.get("/on-screen/session/:sessionId/review",getSessionForReview);
router.put("/on-screen/update/session_by_id", updateSessionStepsBySessionId);
router.get("/on-screen/by-user/:userId",getOnScreenSessionsByUserId);



export default router;
