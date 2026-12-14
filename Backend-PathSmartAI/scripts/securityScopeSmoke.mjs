import "dotenv/config";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import pg from "pg";

const BASE = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const fixture = await pool.query(`
  SELECT u.user_id,
         COALESCE((SELECT a.article_id FROM tbl_articles_details a WHERE a.draft_version_id IS NOT NULL AND a.published_version_id IS NULL LIMIT 1), NULL) AS draft_article_id
    FROM tbl_organization_members u
   LIMIT 1
`);
const userId = fixture.rows[0]?.user_id;
if (!userId) throw new Error("No authenticated security fixture user is available");
const token = jwt.sign({ user_id: userId, email: "security-smoke@pathsmart.local" }, process.env.JWT_SECRET || "MY_SECRET_KEY", { expiresIn: "10m" });

const request = async (path, authenticated = true) => {
  const response = await fetch(`${BASE}${path}`, authenticated ? { headers: { Authorization: `Bearer ${token}` } } : undefined);
  let body = null;
  try { body = await response.json(); } catch {}
  return { status: response.status, body };
};

const expected = await pool.query(`
  SELECT DISTINCT p.project_id
    FROM tbl_documentation_projects p
    JOIN tbl_organization_members m ON m.organization_id = p.organization_id
   WHERE m.user_id = $1::uuid
`, [userId]);
const expectedIds = new Set(expected.rows.map((row) => String(row.project_id)));
const projectList = await request("/knowledge/projects");
const returnedIds = new Set((projectList.body?.data || []).map((row) => String(row.id)));
const noLeak = projectList.status === 200 && [...returnedIds].every((id) => expectedIds.has(id));
console.log(`${noLeak ? "PASS" : "FAIL"}  project list is scoped to authenticated organization memberships`);

const unauthenticated = await request("/knowledge/projects", false);
console.log(`${unauthenticated.status === 401 ? "PASS" : "FAIL"}  project list rejects unauthenticated access  — ${unauthenticated.status}`);

const bodyOverride = await request(`/knowledge/projects?userId=${crypto.randomUUID()}`);
const overrideIds = new Set((bodyOverride.body?.data || []).map((row) => String(row.id)));
const overrideSafe = bodyOverride.status === 200 && overrideIds.size === returnedIds.size && [...overrideIds].every((id) => returnedIds.has(id));
console.log(`${overrideSafe ? "PASS" : "FAIL"}  query userId cannot override token identity`);

if (fixture.rows[0]?.draft_article_id) {
  const draftDirect = await request(`/knowledge/articles/${fixture.rows[0].draft_article_id}`, false);
  console.log(`${draftDirect.status !== 200 ? "PASS" : "FAIL"}  public direct article URL does not expose an unpublished draft  — ${draftDirect.status}`);
} else {
  console.log("BLOCKED  no unpublished article fixture exists for direct-URL probe");
}

await pool.end();
