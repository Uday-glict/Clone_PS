import pino from "pino";
import { Request, Response, NextFunction } from "express";
import { pool } from "../db";
import { v4 as uuidv4 } from "uuid";
const logger = pino();

export function requestLogger(req: Request, res: Response, next: NextFunction) {
  logger.info({ method: req.method, url: req.url });
  next();
}
export const requestResponseLog =(req: Request, res: Response, next: NextFunction)=>{
      const startTime = Date.now();
  const requestId = uuidv4();
  (req as any).requestId = requestId;

  const requestPayload = req.body ?? null;

  let responseBody: any = null;

  const originalSend = res.send.bind(res);
  res.send = (body: any): Response => {
    responseBody = body;
    return originalSend(body);
  };

  const originalJson = res.json.bind(res);
  res.json = (body: any): Response => {
    responseBody = body;
    return originalJson(body);
  };

  res.on("finish", async () => {
    const executionTime = Date.now() - startTime;
    console.log(responseBody,"responseBody in logger");
    const commonParams = [
      requestId,
      (req as any).user?.id ?? null,
      req.originalUrl,
      req.method,
      requestPayload,
      responseBody,
      res.statusCode,
      req.ip ||null,
      req.headers["user-agent"],
      executionTime
    ];

    try {
      console.log(commonParams,"commonParams");
      console.log(res.statusCode,"res.statusCode");
      if (res.statusCode < 400) {
        const result=await pool.query(
          `CALL usp_insert_success_log(
            $1,$2,$3,$4,$5,$6,$7,$8,$9,$10
          );`,
          commonParams
        );
        console.log(result,"result");
      } else {
       
        const result=await pool.query(
          `CALL usp_insert_error_log(
            $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11
          );`,
          [
            ...commonParams.slice(0, 7),
            "HTTP Error Response",
            null,
            commonParams[7],
            commonParams[8],
            commonParams[9]
          ]
        );
        console.log(result,"error result");
      }
    } catch (err: any) {
      console.error("Request/Response log failed:", err.message);
    }
  });

  next();
}

export { logger };