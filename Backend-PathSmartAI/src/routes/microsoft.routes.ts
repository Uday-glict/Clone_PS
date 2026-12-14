import express from "express";
import * as controller from "../controllers/microsoft.controller";

const router = express.Router();

// Microsoft OAuth Routes
router.post("/login", controller.login);
router.get("/api/microsoft/callback", controller.callback);
router.get("/refresh_token/:userId/:email", controller.status);
router.get("/status/:userId", controller.disconnect);

// Microsoft Docs365 API Routes
router.get("/guides/:guideId/:userId/status", controller.getGuideStatus);
router.get("/guides/:guideId/:userId/sync", controller.syncGuideController);

export default router;
