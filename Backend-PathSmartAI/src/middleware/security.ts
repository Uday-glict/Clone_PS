import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { isIP } from "node:net";
import helmet from "helmet";
import { Request } from "express";


export const limiter = rateLimit({
  // Only trust Vercel's client address on Vercel. Keep Express defaults elsewhere.
  ...(process.env.VERCEL === "1" && {
    keyGenerator: (req: Request) => {
      const client = req.get("x-vercel-forwarded-for")?.trim();
      const address = client && isIP(client) ? client : req.socket.remoteAddress;
      return address ? ipKeyGenerator(address) : "unknown";
    },
  }),
  windowMs: 15 * 60 * 1000, 
  max: (req: Request) => {
    if ((req as any).user?.id) {
      return 300; 
    }
    return 100; 
  },

  // Regression/acceptance suites drive far more requests than a human session
  // (a single reader scenario builds and publishes a whole hierarchy). Opt-in
  // only — production never sets this, so the default limits stay in force.
  skip: () => process.env.RATE_LIMIT_DISABLED === "1",

  standardHeaders: true,   
  legacyHeaders: false, 

  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      message: "Too many requests. Please try again later."
    });
  }
});


export const helmetSecurity = helmet({

  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'"],
      fontSrc: ["'self'", "https:"],
    }
  },
  frameguard: { action: "deny" },
  hidePoweredBy: true,
  noSniff: true,
  hsts: process.env.NODE_ENV === "production"
    ? {
        maxAge: 31536000,
        includeSubDomains: true,
        preload: true
      }
    : false,

  // Disable COEP unless required
  crossOriginEmbedderPolicy: false,

  // The admin app (Vite, :8080) and this API (:3000) are different origins in
  // development and can be separate hosts in production. Imported PDF images
  // are served from /uploads and embedded cross-origin, so no-cors reads of
  // those assets must not be rejected by CORP.
  crossOriginResourcePolicy: { policy: "cross-origin" }
});
