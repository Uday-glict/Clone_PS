import { Request, Response, NextFunction } from "express";
import * as service from "../services/microsoft.service";

export const login = (req: Request, res: Response) => {
  console.log("Login endpoint hit");
  const url = service.getAuthUrl(req);
  console.log("Redirecting to Microsoft OAuth URL:", url);
  res.redirect(url);
};

export const callback = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    await service.handleCallback(req);
    res.redirect("http://localhost:8080/pathsmart-admin/settings");
  } catch (error) {
    next(error);
  }
};

export const status = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const status = await service.getStatus(req);
    res.status(200).json(status);
  } catch (error) {
    next(error);
  }
};

export const disconnect = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
   const status_check = await service.disconnect(req);
    res.json(status_check);
  } catch (error) {
    next(error);
  }
};


export const getGuideStatus = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {

    const result = await service.getGuideStatus(req);

    res.status(200).json(result);

  } catch (error) {
    next(error);
  }
};

export const syncGuideController = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {

    const result = await service.syncGuide(req);

    res.status(200).json(result);

  } catch (error) {
    next(error);
  }
};

