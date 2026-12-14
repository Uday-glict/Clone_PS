#!/usr/bin/env node
/**
 * Read-only smoke test for the demo editorial workflow.
 * Verifies dynamic Draft/Review/Published vocabulary and version invariants.
 */
import "dotenv/config";
import jwt from "jsonwebtoken";
import pg from "pg";

const base = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const results = [];
const check = (name, ok, detail = "") => {
  results.push(ok);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
};

const fixture = await pool.query(`
  SELECT m.user_id, w.workspace_id
    FROM tbl_organization_members m
    JOIN tbl_project_members pm ON pm.user_id = m.user_id
    JOIN tbl_knowledge_workspaces w ON w.project_id = pm.project_id
   ORDER BY w.created_at
   LIMIT 1
`);
if (!fixture.rows[0]) throw new Error("No authorized workspace fixture available");

const { user_id: userId, workspace_id: workspaceId } = fixture.rows[0];
const token = jwt.sign({ user_id: userId }, process.env.JWT_SECRET || "MY_SECRET_KEY", { expiresIn: "10m" });
const response = await fetch(`${base}/knowledge/workspaces/${workspaceId}/article-statuses`, {
  headers: { Authorization: `Bearer ${token}` },
});
const body = await response.json();
const statuses = Array.isArray(body?.data) ? body.data : Array.isArray(body) ? body : [];
const codes = new Set(statuses.map((status) => status.statusCode));
check("article status endpoint is authorized", response.status === 200, `status ${response.status}`);
check("dynamic Draft status exists", codes.has("draft"));
check("dynamic Review status exists", codes.has("review"));
check("dynamic Published status exists", codes.has("published"));
check(
  "Published is the Reader-visible workflow status",
  statuses.find((status) => status.statusCode === "published")?.isReaderVisible === true
);

const missingVocabulary = await pool.query(`
  SELECT COUNT(*)::int AS count
    FROM tbl_articles_details a
   WHERE NOT EXISTS (
     SELECT 1 FROM tbl_article_statuses s
      WHERE s.workspace_id = a.workspace_id
        AND s.status_code = a.article_status
   )
`);
check("all article statuses have a workspace vocabulary row", missingVocabulary.rows[0].count === 0, `${missingVocabulary.rows[0].count} missing`);

const invalidPublished = await pool.query(`
  SELECT COUNT(*)::int AS count
    FROM tbl_articles_details
   WHERE article_status = 'published' AND published_version_id IS NULL
`);
check("Published articles always have a published version", invalidPublished.rows[0].count === 0, `${invalidPublished.rows[0].count} invalid`);

await pool.end();
const passed = results.filter(Boolean).length;
console.log(`\\n${passed}/${results.length} workflow checks passed`);
if (passed !== results.length) process.exitCode = 1;
