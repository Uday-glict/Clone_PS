import { Request, Response, NextFunction } from "express";
import { createTourService, getTourByIdService,getTourByProductIdService, listToursService, updateTourService, deleteTourService } from "../services";

export async function createTourController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const tour = await createTourService(req.body);

    return res.status(201).json({
      status: true,
      message: "Tour created successfully",
      data: tour
    });
  } catch (error: any) {
    return res.status(500).json({
      status: false,
      message: error.message || "Failed to create tour",
      data: null
    });
  }
}

export async function listToursController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const { id } = req.params;
    console.log(id,"controller");
    const tours = await listToursService(id);

    return res.status(200).json({
      status: true,
      message: "Tours fetched successfully",
      data: tours || []
    });
  } catch (error: any) {
    return res.status(500).json({
      status: false,
      message: error.message || "Failed to fetch tours",
      data: null
    });
  }
}

export async function getTourByIdController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const tour = await getTourByIdService(req.params.id);

    if (!tour) {
      return res.status(404).json({
        status: false,
        message: "Tour not found",
        data: null
      });
    }

    return res.status(200).json({
      status: true,
      message: "Tour fetched successfully",
      data: tour
    });

  } catch (error: any) {
    return res.status(500).json({
      status: false,
      message: error.message || "Failed to fetch tour",
      data: null
    });
  }
}
export async function getTourByProductIdController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const tour = await getTourByProductIdService(req.params.product_id);

    if (!tour) {
      return res.status(404).json({
        status: false,
        message: "Tour not found",
        data: null
      });
    }

    return res.status(200).json({
      status: true,
      message: "Tour fetched successfully",
      data: tour
    });

  } catch (error: any) {
    return res.status(500).json({
      status: false,
      message: error.message || "Failed to fetch tour",
      data: null
    });
  }
}

export async function updateTourController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const updatedTour = await updateTourService(req.params.id, req.body);

    if (!updatedTour) {
      return res.status(404).json({
        status: false,
        message: "Tour not found",
        data: null
      });
    }

    return res.status(200).json({
      status: true,
      message: "Tour updated successfully",
      data: updatedTour
    });

  } catch (error: any) {
    return res.status(500).json({
      status: false,
      message: error.message || "Failed to update tour",
      data: null
    });
  }
}

export async function deleteTourController(req: Request, res: Response, next: NextFunction) {
  try {
    const deleted = await deleteTourService(req.params.id,req.body.user_id);
    if (!deleted) return res.status(404).json({ error: "Not Found" });
    res.json(deleted);
  } catch (e) {
    next(e);
  }
}
