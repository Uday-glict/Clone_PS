import { Request, Response, NextFunction } from "express";
import { createItemService, getItemByIdService } from "../services";

export async function createItemController(req: Request, res: Response, next: NextFunction) {
  try {
    const item = await createItemService(req.body);
    res.status(201).json(item);
  } catch (e) {
    next(e);
  }
}

export async function getItemByIdController(req: Request, res: Response, next: NextFunction) {
  try {
    const item = await getItemByIdService(req.params.id);
    if (!item) return res.status(404).json({ error: "Not Found" });
    res.json(item);
  } catch (e) {
    next(e);
  }
}