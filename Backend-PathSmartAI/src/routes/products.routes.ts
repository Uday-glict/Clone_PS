import { Router } from "express";
import { createProductController, listProductsController, getProductByIdController, updateProductController, deleteProductController } from "../controllers";
import { validateBody } from "../middleware/validator";
import { createProductSchema, updateProductSchema, softDeleteProductSchema } from "../validators";
import { requireAuth } from "../middleware/authHandler";

const router = Router();
router.use(requireAuth);
router.post("/products/create", validateBody(createProductSchema), createProductController);
router.get("/products/lists/:user_id", listProductsController);
router.get("/products/:id", getProductByIdController);
router.put("/products/update/:id", validateBody(updateProductSchema), updateProductController);
router.delete("/products/delete/:id", validateBody(softDeleteProductSchema), deleteProductController);
export default router;
