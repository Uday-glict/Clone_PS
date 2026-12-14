import { Router } from "express";
import { createTourController, listToursController, getTourByIdController,getTourByProductIdController, updateTourController, deleteTourController } from "../controllers";
import { validateBody } from "../middleware/validator";
import { createTourSchema, updateTourSchema } from "../validators";

const router = Router();
router.post("/tours/create", validateBody(createTourSchema), createTourController);
router.get("/tours/user_id/:id", listToursController);
router.get("/tours/:id", getTourByIdController);
router.get("/tours/product_id/:product_id", getTourByProductIdController);
router.put("/tours/update/:id", validateBody(updateTourSchema), updateTourController);
router.delete("/tours/delete/:id", deleteTourController);
export default router;
