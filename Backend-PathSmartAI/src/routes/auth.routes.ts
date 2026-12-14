import { Router } from "express";
import { signupController, loginController, loginHistoryController } from "../controllers";
import { validateBody } from "../middleware/validator";
import { signupSchema, loginSchema } from "../validators";
import { requireAuth } from "../middleware/authHandler";

const router = Router();
router.post("/auth/signup", validateBody(signupSchema), signupController);
router.post("/auth/login", validateBody(loginSchema), loginController);
router.get("/auth/login-history/:email", requireAuth, loginHistoryController);
export default router;
