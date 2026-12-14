import { Request, Response, NextFunction } from "express";
import { AppError, ValidationError, DatabaseError, NotFoundError } from "../errors";
import { ZodError } from "zod";

export function errorHandler(err: any, req: Request, res: Response, next: NextFunction) {
  if (res.headersSent) return next();

  let status = 500;
  let message = "An unknown error occurred";
  let errorDetail = err.message || "No detailed error provided";

  // Handle Zod Validation Errors
  if (err instanceof ZodError) {
    status = 400;
    message = "Validation failed";
    errorDetail = err.errors.map(e => `${e.path.join('.')}: ${e.message}`).join(', ');
  } 
  // Handle Custom Errors
  else if (err instanceof ValidationError) {
    status = 400;
    message = "Validation failed";
    errorDetail = err.message;
  } 
  else if (err instanceof NotFoundError) {
    status = 404;
    message = "Resource not found";
    errorDetail = err.message;
  } 
  else if (err instanceof DatabaseError) {
    status = 500;
    message = "Database operation failed";
    errorDetail = err.message;
  } 
  else if (err instanceof AppError) {
    status = err.status || 500;
    message = "Application error";
    errorDetail = err.message;
  }

  // Log the error for internal tracking
  console.error(`[Error] ${status} - ${message}:`, err);

  return res.status(status).json({
    success: false,
    message: message,
    error: errorDetail
  });
}
