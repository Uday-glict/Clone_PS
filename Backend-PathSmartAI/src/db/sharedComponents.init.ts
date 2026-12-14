import { createHash } from "crypto";
import fs from "fs";
import path from "path";

type RunQuery = (text: string, values?: unknown[]) => Promise<unknown>;

let initialized = false;
let initPromise: Promise<void> | null = null;

const EXPECTED_TABLES = [
  "tbl_shared_components",
  "tbl_shared_component_versions",
  "tbl_shared_component_usage",
] as const;

const EXPECTED_KEY_COLUMNS = [
  "component_id",
  "product_id",
  "type",
  "slug",
  "status",
  "version",
] as const;

const EXPECTED_PROCEDURES = [
  "sp_create_shared_component",
  "sp_update_shared_component",
  "sp_publish_shared_component",
  "sp_unpublish_shared_component",
  "sp_archive_shared_component",
  "sp_get_shared_components",
  "sp_get_shared_component",
  "sp_get_shared_component_by_slug",
  "sp_get_shared_component_versions",
  "sp_restore_shared_component",
  "sp_record_shared_usage",
  "sp_get_shared_usage",
  "sp_delete_shared_component",
] as const;

const SCHEMA_FILE_KEY = "shared_components.sql";

const HASH_TABLE_DDL = `CREATE TABLE IF NOT EXISTS tbl_schema_file_hashes(file_name TEXT PRIMARY KEY, hash TEXT NOT NULL, applied_at TIMESTAMPTZ DEFAULT NOW())`;

function rowCount(result: unknown): number | null {
  const rows = (result as { rows?: Array<{ cnt?: unknown }> } | null)?.rows;
  const cnt = rows?.[0]?.cnt;
  return typeof cnt === "number" ? cnt : null;
}

async function isSchemaDeployed(runQuery: RunQuery): Promise<boolean> {
  try {
    const tables = await runQuery(
      `SELECT COUNT(*)::int AS cnt FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('tbl_shared_components','tbl_shared_component_versions','tbl_shared_component_usage')`,
    );
    if (rowCount(tables) !== EXPECTED_TABLES.length) return false;

    // A foreign/partial schema may reuse the table names: verify key columns too.
    const columns = await runQuery(
      `SELECT COUNT(*)::int AS cnt FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'tbl_shared_components' AND column_name IN ('component_id','product_id','type','slug','status','version')`,
    );
    if (rowCount(columns) !== EXPECTED_KEY_COLUMNS.length) return false;

    // Verify procedures exist; the SQL file is CREATE OR REPLACE / IF NOT EXISTS
    // based, so re-applying when anything is missing is safe.
    const procs = await runQuery(
      `SELECT COUNT(DISTINCT p.proname)::int AS cnt FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname IN ('sp_create_shared_component','sp_update_shared_component','sp_publish_shared_component','sp_unpublish_shared_component','sp_archive_shared_component','sp_get_shared_components','sp_get_shared_component','sp_get_shared_component_by_slug','sp_get_shared_component_versions','sp_restore_shared_component','sp_record_shared_usage','sp_get_shared_usage','sp_delete_shared_component')`,
    );
    if (rowCount(procs) !== EXPECTED_PROCEDURES.length) return false;

    return true;
  } catch {
    return false;
  }
}

function sha256Hex(data: Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

async function getStoredHash(runQuery: RunQuery): Promise<string | null> {
  try {
    const result = await runQuery(
      `SELECT hash FROM tbl_schema_file_hashes WHERE file_name = '${SCHEMA_FILE_KEY}'`,
    );
    const rows = (result as { rows?: Array<{ hash?: unknown }> } | null)?.rows;
    const hash = rows?.[0]?.hash;
    return typeof hash === "string" ? hash : null;
  } catch {
    return null;
  }
}

function findSqlFile(): string {
  const candidates = [
    path.join(__dirname, "procedures", "shared_components.sql"),
    path.join(__dirname, "..", "db", "procedures", "shared_components.sql"),
    path.join(process.cwd(), "src", "db", "procedures", "shared_components.sql"),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return "";
}

export async function initSharedComponentsSchema(runQuery: RunQuery): Promise<void> {
  if (initialized) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const filePath = findSqlFile();
    if (!filePath) {
      console.warn("[sharedComponentsSchema] shared_components.sql not found — skipping schema init");
      return;
    }

    const fileBytes = fs.readFileSync(filePath);
    if (!fileBytes.toString("utf-8").trim()) {
      console.warn("[sharedComponentsSchema] shared_components.sql is empty — skipping");
      return;
    }
    const fileHash = sha256Hex(fileBytes);
    const sql = fileBytes.toString("utf-8");

    // Meta table for file hashes lives in the guard itself so fresh DBs
    // converge on first boot.
    try {
      await runQuery(HASH_TABLE_DDL);
    } catch {
      // Meta table unavailable — fall back to the legacy presence-only guard.
      if (await isSchemaDeployed(runQuery)) {
        initialized = true;
        return;
      }
      await runQuery(sql);
      initialized = true;
      return;
    }

    // Presence checks are a pre-check only: a fully-deployed schema with a
    // stale or missing hash must still re-apply (signature-only changes never
    // alter table/proc counts). The file hash is the authority.
    const deployed = await isSchemaDeployed(runQuery);
    const storedHash = await getStoredHash(runQuery);
    if (deployed && storedHash === fileHash) {
      console.log(
        `[sharedComponentsSchema] schema up to date (hash ${fileHash.slice(0, 12)}) — skipping re-apply`,
      );
      initialized = true;
      return;
    }

    await runQuery(sql);
    await runQuery(
      `INSERT INTO tbl_schema_file_hashes(file_name, hash) VALUES ('${SCHEMA_FILE_KEY}', $1) ON CONFLICT (file_name) DO UPDATE SET hash = EXCLUDED.hash, applied_at = NOW()`,
      [fileHash],
    );
    console.log(
      `[sharedComponentsSchema] applied shared_components.sql (hash ${fileHash.slice(0, 12)})`,
    );
    initialized = true;
  })();

  return initPromise;
}
