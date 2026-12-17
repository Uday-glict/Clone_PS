// Run from the backend containing uploads: node -r ts-node/register/transpile-only scripts/migrateArticleMedia.ts WORKSPACE_UUID [--copy]
import fs from "fs";
import path from "path";
import { pool } from "../src/db";
import { env } from "../src/config/env";
import { StorageService } from "../src/services/storage.service";

async function migrate() {
  const workspace = process.argv[2];
  const copy = process.argv[3] === "--copy";
  if (!/^[a-f0-9-]{36}$/i.test(workspace)) throw Error("Provide workspace UUID");
  if (copy && (env.STORAGE_PROVIDER !== "supabase" || !env.SUPABASE_SERVICE_ROLE_KEY || !env.SUPABASE_URL))
    throw Error("Configure Supabase Storage before copying");
  const { rows } = await pool.query(
    "SELECT DISTINCT m.media_url FROM tbl_media_details m JOIN tbl_articles_details a ON m.article_id=a.article_id WHERE a.workspace_id=$1 AND m.is_active=true AND m.media_url ~ '^https?://(localhost|127[.]0[.]0[.]1):3000/uploads/'", [workspace]);
  const files = rows.map(({media_url}) => {
    const key = new URL(media_url).pathname.slice("/uploads/".length);
    if (!StorageService.isArticlePath(key)) throw Error("Unexpected media path");
    const file = path.resolve("uploads", key);
    if (!fs.statSync(file).isFile()) throw Error("Missing file");
    return {key,file};
  });
  console.log("Local files checked:", files.length);
  if (!copy) return;
  for (const {key,file} of files) {
    const bytes = await fs.promises.readFile(file);
    // Never overwrite a previous run. Verify existing objects on conflict.
    try { await StorageService.saveArticle(key, bytes); }
    catch (error) {
      const existing = await StorageService.getBuffer("knowledge/" + key);
      if (!existing?.equals(bytes)) throw error;
      continue;
    }
    const stored = await StorageService.getBuffer("knowledge/" + key);
    if (!stored?.equals(bytes)) throw Error("Copy verification failed");
  }
  console.log("Verified remote copies:", files.length);
}
migrate().catch(error => {console.error(error.message); process.exitCode=1;}).finally(()=>pool.end());
