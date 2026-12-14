import { Router } from "express";
import { createTourStepController, createTourStepsBulkController, listStepsByTourController, listStepsByTourAndUserController, getTourStepByIdController, updateTourStepController, deleteTourStepController,updateTourStepsBulkController } from "../controllers";
import { validateBody } from "../middleware/validator";
import { createTourStepSchema, createTourStepsBulkSchema, updateTourStepSchema } from "../validators";

const router = Router();

// Nested under tour for listing and creation
router.post("/tours/:tourId/steps", validateBody(createTourStepSchema), createTourStepController);
router.post("/tours/:tourId/:userId/steps/bulk", createTourStepsBulkController);
router.put("/update_tours/:tourId/:userId/steps/bulkUpdate", updateTourStepsBulkController);
router.get("/tours/:tourId/steps", listStepsByTourController);
router.get("/api/admin/tours/:tourId/steps/user/:userId", listStepsByTourAndUserController);

// Single step operations
router.get("/tour-steps/:id/:type", getTourStepByIdController);
router.put("/tour-steps/:id", validateBody(updateTourStepSchema), updateTourStepController);
router.delete("/tour-steps/:id", deleteTourStepController);

export default router;
