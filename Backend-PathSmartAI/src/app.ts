import express, { Application } from "express";
import routes from "./routes";
import { requestLogger,requestResponseLog } from "./middleware/logger";
import { centralErrorHandler } from "./common/errorHandler";
import { corsMiddleware } from "./middleware/cors";
import path from "path";
import { helmetSecurity,limiter } from "./middleware/security";
const app: Application = express();

// Security headers must wrap every response, including the API routes.
app.use(helmetSecurity);
// Rate limiting applies to state-changing requests. Limiting reads as well
// throttles the editor's own polling and autosave behind the same budget.
app.use((req, res, next) => {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
    next();
    return;
  }
  limiter(req, res, next);
});

app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "20mb" }));
app.use(corsMiddleware());
// app.use(requestResponseLog);
app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));
app.use("/uploads/temp", express.static(path.join(process.cwd(), "uploads", "temp")));
app.use("/uploads/media/images", express.static(path.join(process.cwd(), "uploads", "media", "images")));

app.use(routes);
app.use(centralErrorHandler);

// JSON 404 for unmatched routes (Express default returns HTML)
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
    data: null,
  });
});

export default app; // ✅ MUST be default export for Vercel
