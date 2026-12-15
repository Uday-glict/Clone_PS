import { RequestHandler } from "express";
import { pool } from "../db";

export async function dashboardFor(userId: string) {
  const result = await pool.query(`
    WITH products AS (
      SELECT id, product_name AS name FROM tbl_products WHERE user_id=$1 AND is_active
    ), articles AS (
      SELECT a.article_id AS id, a.articles_name AS title, a.article_status AS status,
        a.product_id, p.name AS product, a.workspace_id AS workspace, w.project_id AS project,
        a.language_code AS lang, a.is_pinned AS pinned,
        greatest(a.last_saved_at,a.modified_date,a.created_date) AS updated,
        (a.published_version_id IS NOT NULL OR lower(a.article_status::text)='published') AS published
      FROM tbl_articles_details a JOIN products p ON p.id=a.product_id
      LEFT JOIN tbl_knowledge_workspaces w ON w.workspace_id=a.workspace_id AND w.product_id=p.id
      WHERE a.is_active AND a.user_id=$1
    ), summary AS (
      SELECT p.id,p.name,count(a.id)::int AS articles,
        count(a.id) FILTER (WHERE a.published)::int AS published
      FROM products p LEFT JOIN articles a ON p.id=a.product_id GROUP BY p.id,p.name
    )
    SELECT COALESCE((SELECT json_agg(s ORDER BY articles DESC,name,id) FROM summary s),'[]') AS products,
      (SELECT count(*)::int FROM tbl_asset_details WHERE created_by=$1 AND is_active) AS assets,
      COALESCE((SELECT json_agg(r) FROM (SELECT * FROM articles ORDER BY updated DESC NULLS LAST,id LIMIT 8) r),'[]') AS recent,
      COALESCE((SELECT json_agg(r) FROM (SELECT * FROM articles WHERE pinned ORDER BY updated DESC NULLS LAST,id) r),'[]') AS pins,
      COALESCE((SELECT json_agg(c) FROM (
        SELECT k.category_id AS id,k.category_name AS title,k.workspace_id AS workspace,
          w.project_id AS project,k.language_code AS lang,p.name AS product
        FROM tbl_knowledge_categories k JOIN products p ON p.id=k.product_id
        JOIN tbl_knowledge_workspaces w ON w.workspace_id=k.workspace_id AND w.product_id=p.id
        WHERE k.created_by=$1 AND k.is_pinned ORDER BY k.category_name
      ) c),'[]') AS categories
  `, [userId]);
  return result.rows[0];
}

export const getDashboard: RequestHandler = async (req,res,next) => {
  try {
    res.set("Cache-Control","private, no-store");
    res.json({success:true,data:await dashboardFor(req.user!.user_id)});
  } catch (error) { next(error); }
};
