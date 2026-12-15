import { Router } from "express";
import healthRoutes from "./health.routes";
import itemRoutes from "./items.routes";
import authRoutes from "./auth.routes";
import productRoutes from "./products.routes";
import tourRoutes from "./tours.routes";
import tourStepsRoutes from "./tourSteps.routes";
import guideRoutes from "./guide.routes";
import microsoftRoutes from "./microsoft.routes";
import onscreensRoutes from "./onscreenguide.routes";
import sessionRoutes from "./sessionReplay.routes";
import knowledgeRoutes from "./knowledge.routes";
import projectRoutes from "./projects.routes";
import assetRoutes from "./assets.routes";
import sharedComponentRoutes from "./shared-components.routes";

import { requireAuth } from "../middleware/authHandler";
import { getDashboard } from "../controllers/dashboard.controller";

const router = Router();
router.get("/knowledge/dashboard", requireAuth, getDashboard);
router.use(healthRoutes);
router.use(microsoftRoutes);
router.use(itemRoutes);
router.use(authRoutes);
router.use(productRoutes);
router.use(tourRoutes);
router.use(tourStepsRoutes);
router.use(guideRoutes);
router.use(onscreensRoutes);
router.use(sessionRoutes);
// The Knowledge Hub router must receive public published-reader requests
// before the project router's authentication middleware. Project/workspace/
// language routes still remain protected by projectRoutes, while unmatched
// reader paths continue to the canonical guarded handlers.
router.use("/knowledge", knowledgeRoutes);
router.use("/knowledge", projectRoutes);
router.use("/assets", assetRoutes);
router.use("/shared-components", sharedComponentRoutes);

export default router;
