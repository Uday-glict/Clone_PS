import { Request, Response, NextFunction } from "express";
import { createTourStepService, createTourStepsBulkService,updateTourStepsBulkService, listStepsByTourService, listStepsByTourAndUserService, getTourStepByIdService, updateTourStepService, deleteTourStepService } from "../services";

export async function createTourStepController(req: Request, res: Response, next: NextFunction) {
  try {
    const step = await createTourStepService(req.params.tourId, req.body);
    res.status(201).json(step);
  } catch (e) {
    next(e);
  }
}

export async function createTourStepsBulkController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const { product_id, steps } = req.body;
    const { tourId } = req.params;
    console.log(tourId, product_id, steps,"bulk test");
    const userId = req.params.userId;
     
    console.log(userId,"userId");
    const result = await createTourStepsBulkService(
      tourId,
      product_id,
      userId,
      steps
    );

    return res.status(201).json({
      status: true,
      message: "Tour steps created successfully",
      data: result
    });

  } catch (e) {
    next(e);
  }
}


export async function updateTourStepsBulkController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const { product_id, steps } = req.body;
    const { tourId } = req.params;
    //console.log(tourId, product_id, steps,"bulk test");
    const userId = req.params.userId;
     
    console.log(userId,"userId");
    const result = await updateTourStepsBulkService(
      tourId,
      product_id,
      userId,
      steps
    );

    return res.status(201).json({
      status: true,
      message: "Tour steps updated successfully",
      data: result
    });

  } catch (e) {
    next(e);
  }
}

export async function listStepsByTourController(req: Request, res: Response, next: NextFunction) {
  try {
    const rows = await listStepsByTourService(req.params.tourId);
    res.json(rows);
  } catch (e) {
    next(e);
  }
}

export async function listStepsByTourAndUserController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const { tourId, userId } = req.params;

    const steps = await listStepsByTourAndUserService(tourId, userId);

    return res.status(200).json({
      status: true,
      message: "Tour steps fetched successfully",
      data: steps
    });
  } catch (e) {
    next(e);
  }
}


export async function getTourStepByIdController(req: Request, res: Response, next: NextFunction) {
  try {
    console.log(req.params.id,"id");
    const step = await getTourStepByIdService(req.params.id,req.params.type);
    if (!step) return res.status(404).json({ error: "Not Found" });
    return res.status(200).json({
      status: true,
      message: "Tour steps fetched successfully",
      data: step
    });
    
  } catch (e: any) {
    console.log(e.message,"error");
    next(e);
  }
}

export async function updateTourStepController(req: Request, res: Response, next: NextFunction) {
  try {
    const step = await updateTourStepService(req.params.id, req.body);
    if (!step) return res.status(404).json({ error: "Not Found" });
    res.json(step);
  } catch (e) {
    next(e);
  }
}

export async function deleteTourStepController(req: Request, res: Response, next: NextFunction) {
  try {
    const deleted = await deleteTourStepService(req.params.id);
    if (!deleted) return res.status(404).json({ error: "Not Found" });
    res.json(deleted);
  } catch (e) {
    next(e);
  }
}


