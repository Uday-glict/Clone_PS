import { Pool } from "pg";
import { env } from "../config/env";
import fs from "fs";
import path from "path";

export const pool = new Pool(
  env.DATABASE_URL
    ? {
        connectionString: env.DATABASE_URL,
      }
    : {}
);

// export async function initAuthSchema() {
//   await pool.query("CREATE EXTENSION IF NOT EXISTS pgcrypto");
//   await pool.query(
//     "CREATE TABLE IF NOT EXISTS users (\n      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),\n      name TEXT NOT NULL,\n      email TEXT UNIQUE NOT NULL,\n      password_hash TEXT NOT NULL,\n      secret_key TEXT NOT NULL,\n      created_at TIMESTAMPTZ NOT NULL DEFAULT now()\n    )"
//   );
//   await pool.query(
//     "CREATE TABLE IF NOT EXISTS login_history (\n      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),\n      user_id UUID REFERENCES users(id) ON DELETE CASCADE,\n      email TEXT NOT NULL,\n      success BOOLEAN NOT NULL,\n      ip TEXT,\n      logged_at TIMESTAMPTZ NOT NULL DEFAULT now()\n    )"
//   );
//   const dirs = [
//     path.resolve(__dirname, "procedures"),
//     path.resolve(process.cwd(), "src", "db", "procedures")
//   ];
//   for (const dir of dirs) {
//     if (!fs.existsSync(dir)) continue;
//     const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql"));
//     for (const f of files) {
//       const full = path.join(dir, f);
//       const sql = fs.readFileSync(full, "utf-8");
//       if (sql.trim()) await pool.query(sql);
//     }
//   }
// }
