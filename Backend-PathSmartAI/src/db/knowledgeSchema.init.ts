import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

type Query = (text: string, values?: unknown[]) => Promise<unknown>;

// The order is deliberate: base content tables first, then workspace/project
// dimensions, then procedures that reference those tables.
const KNOWLEDGE_MIGRATIONS = [
  "knowledge.sql",
  "knowledge_workspace.sql",
  "knowledge_content.sql",
  "knowledge_projects_workspaces.sql",
  "knowledge_project_management.sql",
  "knowledge_publish_recursive.sql",
  "knowledge_visibility_lock_pin.sql",
  "knowledge_metadata.sql",
  "knowledge_views.sql",
  "knowledge_reader_view.sql",
  "knowledge_recycle.sql",
  "knowledge_phase2c.sql",
  "knowledge_pdf_source.sql",
] as const;

/**
 * Apply the idempotent Knowledge Hub schema/procedure set once per content
 * hash. This removes the old manual-psql dependency from local and deployed
 * startup while keeping reboots cheap and repeatable.
 */
export async function initKnowledgeSchema(query: Query): Promise<void> {
  const directory = path.resolve(process.cwd(), "src", "db", "procedures");
  await query(`
    CREATE TABLE IF NOT EXISTS tbl_schema_migrations (
      migration_key TEXT PRIMARY KEY,
      content_hash TEXT NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  for (const fileName of KNOWLEDGE_MIGRATIONS) {
    const filePath = path.join(directory, fileName);
    const sql = await fs.readFile(filePath, "utf8");
    const hash = crypto.createHash("sha256").update(sql).digest("hex");
    const existing = await query(
      `SELECT content_hash FROM tbl_schema_migrations WHERE migration_key = $1`,
      [`knowledge/${fileName}`],
    ) as { rows?: Array<{ content_hash: string }> };
    if (existing.rows?.[0]?.content_hash === hash) continue;

    try {
      await query(sql);
    } catch (error: any) {
      throw new Error(`Knowledge migration ${fileName} failed: ${error?.message || error}`);
    }
    await query(
      `INSERT INTO tbl_schema_migrations (migration_key, content_hash)
       VALUES ($1, $2)
       ON CONFLICT (migration_key) DO UPDATE
       SET content_hash = EXCLUDED.content_hash, applied_at = NOW()`,
      [`knowledge/${fileName}`, hash],
    );
  }
}
