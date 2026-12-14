import { AppError } from "./AppError";

export class DatabaseError extends AppError {
  constructor(error: string | { message?: string; code?: string }, code?: string) {
    const message = typeof error === "string" ? error : error.message || "Database operation failed";
    super(message, 500, code ?? (typeof error === "string" ? "DATABASE_ERROR" : error.code ?? "DATABASE_ERROR"));
  }
}
