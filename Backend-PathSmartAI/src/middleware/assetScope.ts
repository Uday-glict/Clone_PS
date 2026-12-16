import { RequestHandler, Request } from "express";
import { pool } from "../db";

const sources = {
  drive: "tbl_asset_drives",
  folder: "tbl_asset_folders",
  asset: "tbl_asset_details",
} as const;
type Kind = keyof typeof sources;

// Runs after validation, including multipart parsing. Only the token identifies the actor.
export const assetScope: RequestHandler = async (req, res, next) => {
  try {
    const user = req.user!.user_id;
    const body = req.body ?? {};
    if (req.method === "POST") body.createdBy = user;
    if (["PUT", "DELETE"].includes(req.method)) body.modifiedBy = user;
    const refs: [Kind, string | undefined][] = [
      ["drive", req.params.driveId], ["folder", req.params.folderId],
      ["asset", req.params.assetId], ["drive", body.driveId],
      ["folder", body.folderId], ["folder", body.parentFolderId],
    ];
    for (const [kind, id] of refs) {
      if (!id) continue;
      const found = await pool.query(
        `SELECT 1 FROM ${sources[kind]} WHERE ${kind}_id=$1 AND created_by=$2 AND is_active`, [id, user]);
      if (!found.rowCount) { res.status(404).json({success:false, message:"Item not found"}); return; }
    }
    if (body.productId) {
      const product = await pool.query("SELECT 1 FROM tbl_products WHERE id=$1 AND user_id=$2 AND is_active", [body.productId,user]);
      if (!product.rowCount) { res.status(404).json({success:false, message:"Product not found"}); return; }
    }
    next();
  } catch (error) { next(error); }
};

const sortColumns = new Map(Object.entries({
  driveName:"drive_name", folderName:"folder_name", assetName:"asset_name",
  createdDate:"created_date", modifiedDate:"modified_date", orderNo:"order_no",
  folderLevel:"folder_level", fileSize:"file_size", assetType:"asset_type",
}));

export async function listOwned(req: Request, kind: Kind, root = false) {
  const q = req.query;
  const page = Number(q.page), limit = Number(q.limit);
  const values: unknown[] = [req.user!.user_id];
  const where = ["t.is_active", "t.created_by=$1"];
  function filter(column: string, value: unknown, op = "=") {
    if (value) where.push(`t.${column} ${op} $${values.push(value)}`);
  }
  filter("workspace_id", q.workspaceId);
  filter("product_id", q.productId);
  filter(kind + "_name", q.search && "%" + q.search + "%", "ILIKE");
  if (kind === "folder") {
    if (root) where.push("t.drive_id IS NULL");
    else filter("drive_id", req.params.driveId);
    if (q.parentFolderId) filter("parent_folder_id", q.parentFolderId);
    else where.push("t.parent_folder_id IS NULL");
  }
  if (kind === "asset") {
    filter("asset_type", q.assetType);
    filter("mime_type", q.mimeType);
    if (root || q.rootOnly === "true") where.push("t.drive_id IS NULL AND t.folder_id IS NULL");
    else {
      filter("drive_id", q.driveId);
      filter("folder_id", q.folderId);
    }
  }
  const counts = kind === "asset" ? "" : `,
    (SELECT count(*) FROM tbl_asset_details a WHERE a.${kind}_id=t.${kind}_id AND a.created_by=$1 AND a.is_active) AS asset_count,
    (SELECT count(*) FROM tbl_asset_folders f WHERE f.${kind === "drive" ? "drive_id" : "parent_folder_id"}=t.${kind}_id
      AND f.created_by=$1 AND f.is_active) AS ${kind === "drive" ? "folder_count" : "child_folder_count"}`;
  const sort = sortColumns.get(String(q.sortBy)) ?? "created_date";
  const order = String(q.sortOrder).toUpperCase() === "ASC" ? "ASC" : "DESC";
  const result = await pool.query(`
    WITH owned AS (SELECT t.* FROM ${sources[kind]} t WHERE ${where.join(" AND ")})
    SELECT (SELECT count(*)::int FROM owned) AS total,
      COALESCE((SELECT json_agg(row_data) FROM (
        SELECT t.* ${counts} FROM owned t ORDER BY t.${sort} ${order}, t.${kind}_id
        LIMIT $${values.push(limit)} OFFSET $${values.push((page-1)*limit)}
      ) row_data), '[]') AS items`, values);
  const {total, items} = result.rows[0];
  const totalPages = Math.ceil(total / limit);
  return {items, pagination: {page, limit, totalRecords: total, totalPages,
    hasNextPage: page < totalPages, hasPreviousPage: page > 1}};
}

/** Workspace totals and recent events come from the same owner-scoped snapshot. */
export const assetOverview: RequestHandler = async (req,res,next) => {
  try {
    const { rows } = await pool.query(`
      WITH library AS (
        SELECT drive_id id, 'create_drive' kind, drive_name name, 0::bigint bytes,
               created_date, modified_date, is_active
        FROM tbl_asset_drives WHERE created_by=$1 AND workspace_id=$2
        UNION ALL
        SELECT folder_id, 'create_folder', folder_name, 0, created_date, modified_date, is_active
        FROM tbl_asset_folders WHERE created_by=$1 AND workspace_id=$2
        UNION ALL
        SELECT asset_id, 'upload', asset_name, file_size, created_date, modified_date, is_active
        FROM tbl_asset_details WHERE created_by=$1 AND workspace_id=$2
      ), events AS (
        SELECT id::text || '-new' id, kind type, name AS "assetName", created_date AS timestamp, 'You' AS "user"
        FROM library WHERE created_date IS NOT NULL
        UNION ALL
        SELECT id::text || '-change', CASE WHEN is_active THEN 'update' ELSE 'delete' END,
               name, modified_date, 'You'
        FROM library WHERE modified_date > created_date
      )
      SELECT count(*) FILTER (WHERE kind='create_drive')::int drives,
             count(*) FILTER (WHERE kind='create_folder')::int folders,
             count(*) FILTER (WHERE kind='upload')::int assets,
             count(*) FILTER (WHERE kind='upload' AND created_date >= now()-interval '7 days')::int recent,
             coalesce(sum(bytes),0)::float8 bytes,
             coalesce((SELECT json_agg(e) FROM (SELECT * FROM events ORDER BY timestamp DESC,id LIMIT 30) e),'[]') activity
      FROM library WHERE is_active`, [req.user!.user_id, req.query.workspaceId]);
    res.set("Cache-Control","private, no-store").json({success:true,data:rows[0]});
  } catch (error) { next(error); }
};
