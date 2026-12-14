import { Router } from "express";
import { getGuideDocsController } from "../controllers/guide.controller";
import { validateBody } from "../middleware/validator";
import { guideAnalyzeSchema } from "../validators";
import { resolveElementLocator } from "../middleware/elementLocator";
import { requireAuth } from "../middleware/authHandler";

const router = Router();
router.use(requireAuth);
router.post("/api/admin/guide/analyze", validateBody(guideAnalyzeSchema), resolveElementLocator(), (req, res) => {
  return res.json({ success: true, element_locator: (req.body as any).element_locator });
});
router.get("/api/tours/:tourId/:userId/:type/:format/docs",getGuideDocsController);
export default router;
