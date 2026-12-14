import { Request, Response, NextFunction } from "express";
import { signup, login, getLoginHistory } from "../services";

export async function signupController(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await signup({
      name: req.body.name,
      email: req.body.email,
      password: req.body.password
    });

    return res.status(result.statusCode).json(result);

  } catch (e) {
    return next(e);
  }
}


export async function loginController(req: Request, res: Response, next: NextFunction) {
  try {
    const deviceInfo = req.headers["user-agent"] as string | undefined;
    const result = await login({
      email: req.body.email,
      password: req.body.password,
      ip: req.ip,
      deviceInfo
    });

    return res.status(result.statusCode).json(result);
  } catch (e) {
    next(e);
  }
}


export async function loginHistoryController(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user?.email || req.user.email.toLowerCase() !== req.params.email.toLowerCase()) {
      return res.status(403).json({ success: false, message: "You may only access your own login history", data: null });
    }
    const rows = await getLoginHistory(req.params.email);
    res.json(rows);
  } catch (e) {
    next(e);
  }
}
