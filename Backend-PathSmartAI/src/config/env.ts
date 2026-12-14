import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const schema = z.object({
  NODE_ENV: z.string().optional(),
  PORT: z.string().default("3000").transform((v) => parseInt(v, 10)),
  JWT_SECRET: z.string().optional(),
  DATABASE_URL: z.string().optional().default(""),
  EVENT_BROKER: z.enum(["kafka", "rabbitmq", "none"]).default("none"),
  KAFKA_BROKER_URL: z.string().optional(),
  RABBITMQ_URL: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
  CORS_ORIGINS: z.string().optional(),
  MAIN_URL: z.string().default("http://localhost:3000"),
  BACKEND_URL: z.string().default("http://localhost:3000"),
  STORAGE_PROVIDER: z.enum(["local", "supabase"]).default("local"),
  SUPABASE_URL: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  SUPABASE_STORAGE_BUCKET: z.string().default("pathsmart-files"),
  STORAGE_SIGNED_URL_TTL_SECONDS: z.string().default("900").transform((v) => parseInt(v, 10)),
});

export const env = schema.parse(process.env);

// Production must not start on local defaults. A missing DATABASE_URL or
// JWT_SECRET would otherwise serve traffic with insecure fallbacks.
if (env.NODE_ENV === "production") {
  const required = ["DATABASE_URL", "JWT_SECRET", "BACKEND_URL", "CORS_ORIGINS"];
  const missing = required.filter((key) => !process.env[key]?.trim());
  if (missing.length > 0) {
    throw new Error(
      `Missing required production environment variables: ${missing.join(", ")}`,
    );
  }
  if (env.STORAGE_PROVIDER === "supabase") {
    const storageMissing = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"].filter(
      (key) => !process.env[key]?.trim(),
    );
    if (storageMissing.length > 0) {
      throw new Error(`Missing required Supabase storage variables: ${storageMissing.join(", ")}`);
    }
  }
}
