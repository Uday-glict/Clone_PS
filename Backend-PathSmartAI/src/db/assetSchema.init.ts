import fs from "fs";
import path from "path";

type RunQuery = (text: string, values?: unknown[]) => Promise<unknown>;

let initialized = false;
let initPromise: Promise<void> | null = null;

async function isSchemaDeployed(runQuery: RunQuery): Promise<boolean> {
  try {
    const result = await runQuery(
      `SELECT COUNT(*)::int AS cnt FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('tbl_asset_drives','tbl_asset_folders','tbl_asset_details')`,
    );
    const rows = (result as any)?.rows;
    return rows?.[0]?.cnt === 3;
  } catch {
    return false;
  }
}

function findSqlFile(): string {
  const candidates = [
    path.join(__dirname, "procedures", "assets.sql"),
    path.join(__dirname, "..", "db", "procedures", "assets.sql"),
    path.join(process.cwd(), "src", "db", "procedures", "assets.sql"),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return "";
}

export async function initAssetSchema(runQuery: RunQuery): Promise<void> {
  if (initialized) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    if (await isSchemaDeployed(runQuery)) {
      initialized = true;
      return;
    }

    const filePath = findSqlFile();
    if (!filePath) {
      console.warn("[assetSchema] assets.sql not found — skipping schema init");
      return;
    }

    const sql = fs.readFileSync(filePath, "utf-8");
    if (!sql.trim()) {
      console.warn("[assetSchema] assets.sql is empty — skipping");
      return;
    }

    await runQuery(sql);
    initialized = true;
  })();

  return initPromise;
}
