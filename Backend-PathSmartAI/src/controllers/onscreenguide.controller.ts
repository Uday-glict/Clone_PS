import { Request, Response, NextFunction } from "express";
import * as service from "../services/onscreenguide.service";

/**
 * Create session
 */
export async function createSession(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const value = req.body;
    console.log("Controller - Create Session:", value);
    await service.createSessionService(value);
    res.status(201).json({ success: true });

  } catch (err) {
    next(err);
  }
}


export async function createSessionStep(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const value = req.body;
    console.log("Controller - Create Session Step:", value);
    await service.createSessionStepService(value);
    res.status(201).json({ success: true });

  } catch (err) {
    next(err);
  }
}


export async function completeSession(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const value = req.body;
    await service.completeSessionService(value.sessionId);
    res.json({ success: true });

  } catch (err) {
    next(err);
  }
}

export async function getSessionForReview(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const value = req.params;
    const data = await service.getSessionForReviewService(
      value.sessionId
    );

    res.json({ success: true, data });

  } catch (err) {
    next(err);
  }
}

export async function updateSessionStepsBySessionId(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const value = req.body;

    console.log("Controller - Bulk Update Session Steps:", value);

    await service.updateSessionStepsBySessionIdService(value);

    res.status(200).json({
      success: true,
      message: "Session steps updated successfully"
    });
  } catch (err) {
    next(err);
  }
}

export async function getOnScreenSessionsByUserId(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const { userId } = req.params;

    console.log("Controller - Get Sessions By User:", userId);

    const result = await service.getOnScreenSessionsByUserIdService(userId);

    res.status(200).json({
      success: true,
      data: result
    });
  } catch (err) {
    next(err);
  }
}
