/**
 * Read-only production smoke test for published Knowledge Hub hierarchy.
 *
 * Validates the real database relationships against the live root/children API:
 * published visibility, recursive coverage, sibling ordering, and cycle safety.
 * No content or hierarchy rows are created or modified.
 */
import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";

const envPath = path.join(process.cwd(), ".env");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2];
  }
}

const baseUrl = (process.argv[2] || `http://localhost:${process.env.PORT || 3000}`).replace(/\/$/, "");
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const results = [];

function check(name, ok, detail = "") {
  results.push(ok);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` (${detail})` : ""}`);
}

async function api(url) {
  const response = await fetch(`${baseUrl}${url}`);
  const body = await response.json().catch(() => ({}));
  return { response, body };
}

function assertAcyclic(nodes) {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  for (const node of nodes) {
    const seen = new Set([node.id]);
    let parentId = node.parentId;
    while (parentId) {
      if (seen.has(parentId)) return false;
      seen.add(parentId);
      parentId = byId.get(parentId)?.parentId ?? null;
    }
  }
  return true;
}

async function main() {
  const scope = (
    await pool.query(
      `SELECT product_id, workspace_id
         FROM tbl_knowledge_categories
        WHERE product_id IS NOT NULL AND workspace_id IS NOT NULL
        UNION
       SELECT product_id, workspace_id
         FROM tbl_articles_details
        WHERE product_id IS NOT NULL AND workspace_id IS NOT NULL
        LIMIT 1`
    )
  ).rows[0];

  if (!scope) throw new Error("No product/workspace with hierarchy data was found");

  const dbNodes = (
    await pool.query(
      `SELECT c.category_id AS id, 'category' AS type, c.category_name AS name,
              c.parent_id AS parent_id, c.order_index, c.status,
              c.is_hidden AS is_hidden
         FROM tbl_knowledge_categories c
        WHERE c.product_id = $1 AND c.workspace_id = $2
        UNION ALL
       SELECT a.article_id AS id, 'article' AS type, a.articles_name AS name,
              COALESCE(a.parent_article_id, a.category_id) AS parent_id,
              a.order_index, a.article_status AS status,
              NOT a.article_hide_show AS is_hidden
         FROM tbl_articles_details a
        WHERE a.product_id = $1 AND a.workspace_id = $2`,
      [scope.product_id, scope.workspace_id]
    )
  ).rows.map((node) => ({
    ...node,
    id: String(node.id),
    parentId: node.parent_id ? String(node.parent_id) : null,
    orderIndex: Number(node.order_index ?? 0),
    status: String(node.status || "").toLowerCase(),
    isHidden: Boolean(node.is_hidden),
  }));

  check("database hierarchy is acyclic", assertAcyclic(dbNodes));

  const byParent = new Map();
  for (const node of dbNodes) {
    const siblings = byParent.get(node.parentId) || [];
    siblings.push(node);
    byParent.set(node.parentId, siblings);
  }
  // A published node is public only when every ancestor is also published and
  // visible. This mirrors the Reader API's root-to-child traversal.
  const expected = new Map();
  const collectExpected = (parentId) => {
    for (const node of byParent.get(parentId) || []) {
      if (node.status !== "published" || node.isHidden) continue;
      expected.set(node.id, node);
      collectExpected(node.id);
    }
  };
  collectExpected(null);
  const root = await api(
    `/knowledge/categories/root/${scope.product_id}/${scope.workspace_id}?status=published`
  );
  check("published root endpoint responds", root.response.status === 200, `status ${root.response.status}`);

  const apiNodes = new Map();
  const visited = new Set();
  const walk = async (nodes) => {
    const siblingOrders = nodes.map((node) => Number(node.orderIndex ?? node.order_index ?? 0));
    check(
      "sibling order is monotonic",
      siblingOrders.every((value, index) => index === 0 || value >= siblingOrders[index - 1]),
      siblingOrders.join(",")
    );
    for (const node of nodes) {
      const id = String(node.id);
      if (visited.has(id)) {
        check("published API has no duplicate nodes", false, id);
        continue;
      }
      visited.add(id);
      apiNodes.set(id, node);
      const status = String(node.status || "").toLowerCase();
      check("Reader API exposes only published visible nodes", status === "published" && !node.is_hidden && !node.isHidden, id);
      const children = await api(
        `/knowledge/nodes/${id}?productId=${scope.product_id}&workspaceId=${scope.workspace_id}&status=published`
      );
      if (children.response.status !== 200) {
        check("published child endpoint responds", false, `${id}: ${children.response.status}`);
        continue;
      }
      await walk(Array.isArray(children.body?.data) ? children.body.data : []);
    }
  };

  await walk(Array.isArray(root.body?.data) ? root.body.data : []);
  check("published API returns all visible database nodes", apiNodes.size === expected.size, `${apiNodes.size}/${expected.size}`);
  for (const id of expected.keys()) check("published node is reachable in Reader tree", apiNodes.has(id), id);

  const failed = results.filter((ok) => !ok).length;
  console.log(`\n${results.length - failed} passed, ${failed} failed`);
  if (failed) process.exitCode = 1;
}

main().catch((error) => {
  console.error("Hierarchy smoke test crashed:", error);
  process.exitCode = 1;
}).finally(() => pool.end().catch(() => null));
