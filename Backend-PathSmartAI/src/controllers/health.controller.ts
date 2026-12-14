import { Request, Response } from "express";
import { getHealthStatus } from "../services";

export function getHealth(req: Request, res: Response) {
  const data = getHealthStatus();
  res.json(data);
}