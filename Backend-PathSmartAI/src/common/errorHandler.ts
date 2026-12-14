import { Request, Response, NextFunction } from "express";
import { RESPONSE_MESSAGES } from "./responseMessages";

export class AppError extends Error {
  public statusCode: number;
  public isOperational: boolean;

  constructor(messageKey: keyof typeof RESPONSE_MESSAGES.ERROR | string, statusCode = 500) {
    const message = RESPONSE_MESSAGES.ERROR[messageKey as keyof typeof RESPONSE_MESSAGES.ERROR] || messageKey;
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;

    Error.captureStackTrace(this, this.constructor);
  }
}

// Raw PostgreSQL messages (codes lost when repositories wrap errors) → friendly responses
const PG_MESSAGE_MAPPINGS: [RegExp, { status: number; msg: string }][] = [
  [/violates foreign key constraint/i, { status: 400, msg: "Referenced record does not exist. Refresh and try again." }],
  [/duplicate key value/i, { status: 409, msg: "A record with this value already exists." }],
  [/invalid input syntax for type uuid/i, { status: 400, msg: "Invalid identifier format." }],
  [/violates check constraint|violates not-null constraint|null value in column/i, { status: 400, msg: "Value does not meet database constraints." }],
  [/value too long for type/i, { status: 400, msg: "Value is too long." }],
  [/column .* does not exist|relation .* does not exist|syntax error at or near/i, { status: 500, msg: RESPONSE_MESSAGES.ERROR.DB_ERROR }],
];

export const centralErrorHandler = (
  err: any,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  console.error("Error Details:", err);

  // Two AppError flavours exist in this codebase: `errors/AppError` exposes
  // `status`, `common/errorHandler` uses `statusCode`. Honour both, otherwise
  // a deliberate 404/400 is reported as a 500.
  let statusCode = err.status || err.statusCode || 500;
  let message = err.message || RESPONSE_MESSAGES.ERROR.DB_ERROR;

  // Handle Zod validation errors with field-level detail
  if (err.name === "ZodError" || err instanceof Error && err.constructor.name === "ZodError") {
    statusCode = 400;
    const issues = err.issues || err.errors;
    if (Array.isArray(issues) && issues.length > 0) {
      message = issues
        .map((i: any) => `${i.path?.join(".") || "body"}: ${i.message}`)
        .join(", ");
    } else {
      message = RESPONSE_MESSAGES.ERROR.INVALID_INPUT;
    }
  } else if (err.code && typeof err.code === "string" && /^[0-9A-Z]{5}$/.test(err.code)) {
    if (err.code === "P0001") {
      // RAISE EXCEPTION from stored procedures — message is authored by us, pass through
      statusCode = 400;
      message = err.message;
    } else {
      // PostgreSQL error codes → friendly messages
      const pgFriendly: Record<string, { status: number; msg: string }> = {
        "23503": { status: 400, msg: "Referenced record does not exist. Refresh and try again." },
        "23505": { status: 409, msg: "A record with this value already exists." },
        "23514": { status: 400, msg: "Value does not meet database constraints." },
        "23502": { status: 400, msg: "A required field is missing." },
        "22P02": { status: 400, msg: "Invalid identifier format." },
        "42703": { status: 500, msg: "Database schema mismatch. Contact support." },
        "42P01": { status: 500, msg: "Database table missing. Contact support." },
        "53300": { status: 503, msg: "Database connection limit reached. Try again later." },
        "28P01": { status: 503, msg: "Database authentication failed. Check PostgreSQL credentials." },
      };
      const mapped = pgFriendly[err.code];
      if (mapped) {
        statusCode = mapped.status;
        message = mapped.msg;
      } else {
        message = RESPONSE_MESSAGES.ERROR.DB_ERROR;
      }
    }
  } else if (err.name === "QueryFailedError" && typeof err.message === "string") {
    // Never leak raw SQL/PG driver messages to clients
    statusCode = 500;
    message = RESPONSE_MESSAGES.ERROR.DB_ERROR;
  } else if (typeof err.message === "string" && PG_MESSAGE_MAPPINGS.some(([re]) => re.test(err.message))) {
    // PostgreSQL driver messages wrapped by repositories (original code lost) — map by pattern
    const mapped = PG_MESSAGE_MAPPINGS.find(([re]) => re.test(err.message))!;
    statusCode = mapped[1].status;
    message = mapped[1].msg;
  }

  res.status(statusCode).json({
    success: false,
    message,
    data: null,
  });
};
