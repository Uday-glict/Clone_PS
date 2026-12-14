import { Router } from "express";
import { createItemController, getItemByIdController } from "../controllers";
import { validateBody } from "../middleware/validator";
import { createItemSchema } from "../validators";

const router = Router();
router.post("/items", validateBody(createItemSchema), createItemController);
router.get("/items/:id", getItemByIdController);
export default router;