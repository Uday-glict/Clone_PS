import { Request, Response, NextFunction } from "express";
import { createProductService, getProductByIdService, listProductsService, updateProductService, deleteProductService } from "../services";

export async function createProductController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const product = await createProductService(req.body);

    return res.status(201).json({
      status: true,
      message: "Product created successfully",
      data: product,
    });
  } catch (error: any) {
    return res.status(500).json({
      status: false,
      message: error.message || "Something went wrong",
      data: null,
    });
  }
}

export async function listProductsController(req: Request, res: Response) {
  try {
    const products = await listProductsService(req.params.user_id);

    return res.status(200).json({
      status: true,
      message: "Products fetched successfully",
      data: products,
    });
  } catch (err: any) {
    return res.status(500).json({
      status: false,
      message: err.message,
      data: null,
    });
  }
}


export async function getProductByIdController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const product = await getProductByIdService(req.params.id);

    if (!product) {
      return res.status(404).json({
        status: false,
        message: "Product not found",
        data: null,
      });
    }

    return res.status(200).json({
      status: true,
      message: "Product fetched successfully",
      data: product,
    });
  } catch (error: any) {
    return res.status(500).json({
      status: false,
      message: error.message || "Failed to fetch product",
      data: null,
    });
  }
}

export async function updateProductController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const updatedProduct = await updateProductService(req.params.id, req.body);

    if (!updatedProduct) {
      return res.status(404).json({
        status: false,
        message: "Product not found",
        data: null,
      });
    }

    return res.status(200).json({
      status: true,
      message: "Product updated successfully",
      data: updatedProduct,
    });

  } catch (error: any) {
    return res.status(500).json({
      status: false,
      message: error.message || "Failed to update product",
      data: null,
    });
  }
}

export async function deleteProductController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const deletedProduct = await deleteProductService(req.params.id, req.body);

    if (!deletedProduct) {
      return res.status(404).json({
        status: false,
        message: "Product not found",
        data: null,
      });
    }

    return res.status(200).json({
      status: true,
      message: "Product deleted successfully",
      data: deletedProduct,
    });

  } catch (error: any) {
    return res.status(500).json({
      status: false,
      message: error.message || "Failed to delete product",
      data: null,
    });
  }
}
