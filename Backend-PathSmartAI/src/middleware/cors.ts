import { Request, Response, NextFunction } from "express";
import { env } from "../config/env";

type Options = {
  origins?: string[];
  methods?: string[];
  allowedHeaders?: string[];
  credentials?: boolean;
};

function parseOrigins(): string[] {
  const raw = env.CORS_ORIGINS ?? "";
  const fromEnv = raw
    .split(",")
    .map((s) => s.trim())
    .filter((s) => !!s);
  const defaults = [
    "http://localhost:5173",
    "http://localhost:5174",
    "http://localhost:3000",
    "http://192.168.1.100:3000",
    "http://localhost:8080",
    "http://localhost:8081",
    "http://localhost:8082",
    "http://localhost:8083",
    "http://122.169.107.32:4501",
    "http://localhost:5173/pathsmart-guide"
  ];
  const set = new Set<string>([...defaults, ...fromEnv]);
  return Array.from(set);
}

export function corsMiddleware(opts: Options = {}) {
  const origins = opts.origins ?? parseOrigins();
  const methods = opts.methods ?? ["GET", "POST", "PUT", "DELETE", "OPTIONS"];
  const allowedHeaders = opts.allowedHeaders ?? ["Content-Type", "Authorization"];
  const credentials = opts.credentials ?? true;

  return (req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin ?? "";
    if (origin && origins.includes(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
    }
    res.setHeader("Access-Control-Allow-Methods", methods.join(", "));
    res.setHeader("Access-Control-Allow-Headers", allowedHeaders.join(", "));
    if (credentials) res.setHeader("Access-Control-Allow-Credentials", "true");

    if (req.method === "OPTIONS") {
      return res.status(204).end();
    }
    next();
  };
}
