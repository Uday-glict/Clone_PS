import { StorageService } from "./services/storage.service";
import { env } from "./config/env";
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
// Preserve the existing opaque file links. Never store an expiring signed URL in article HTML.
app.use("/uploads", async (req, res, next) => {
  const key = req.path.slice(1);
  if (env.STORAGE_PROVIDER !== "supabase" || !["GET", "HEAD"].includes(req.method) || !StorageService.isArticlePath(key)) return next();
  try {
    const url = await StorageService.getSignedUrl("knowledge/" + key);
    res.set("Cache-Control", "private, no-store").redirect(302, url);
  } catch {
    res.status(502).json({message:"Unable to retrieve article media"});
  }
});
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
