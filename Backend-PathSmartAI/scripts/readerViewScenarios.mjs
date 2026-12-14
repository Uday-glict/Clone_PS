/**
 * Reader View acceptance suite — the 17 mandatory scenarios.
 *
 *   node scripts/readerViewScenarios.mjs [baseUrl]
 *
 * Requires the backend to be running and the database reachable. It resolves
 * real ids from Postgres (no hardcoded product/workspace/user), builds a
 * temporary hierarchy, exercises the real publish/reorder/reader APIs, and
 * hard-deletes everything it created (versions, media and rows included).
 *
 * Exit code is non-zero if any check fails.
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

const BASE = (process.argv[2] || `http://localhost:${process.env.PORT || 3000}`).replace(/\/$/, "");
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
}
function section(title) {
  console.log(`\n--- ${title} ---`);
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function api(pathname, init) {
  const response = await fetch(`${BASE}${pathname}`, init);
  const contentType = response.headers.get("content-type") || "";
  const body = contentType.includes("application/json")
    ? await response.json().catch(() => null)
    : await response.text().catch(() => "");
  return { status: response.status, body };
}

async function q(sql, params = []) {
  return (await pool.query(sql, params)).rows;
}

const createdArticleIds = [];
const createdCategoryIds = [];

async function createCategory(name, parentId = null) {
  const res = await api("/knowledge/categories", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      userId: ACTOR,
      productId: P,
      workspaceId: W,
      categoryName: name,
      parentId,
      categoryType: "folder",
      createdBy: ACTOR,
    }),
  });
  const id = res.body?.data?.categoryId ?? res.body?.data?.id ?? null;
  if (res.status !== 200 && res.status !== 201) {
    throw new Error(`create category ${name}: ${res.status} ${JSON.stringify(res.body)}`);
  }
  if (!id) throw new Error(`create category ${name}: no id in ${JSON.stringify(res.body)}`);
  createdCategoryIds.push(id);
  return id;
}

async function createArticle(name, categoryId = null, parentId = null) {
  const res = await api("/knowledge/articles", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      userId: ACTOR,
      productId: P,
      workspaceId: W,
      categoryId,
      parentId,
      articleName: name,
      createdBy: ACTOR,
    }),
  });
  const id = res.body?.data?.articleId ?? res.body?.data?.article_id ?? null;
  if (res.status !== 200 && res.status !== 201) {
    throw new Error(`create article ${name}: ${res.status} ${JSON.stringify(res.body)}`);
  }
  if (!id) throw new Error(`create article ${name}: no id in ${JSON.stringify(res.body)}`);
  createdArticleIds.push(id);
  return id;
}

async function saveArticle(id, name, content, summary) {
  const form = new FormData();
  form.set("articleId", id);
  form.set("userId", ACTOR);
  form.set("productId", P);
  form.set("articleName", name);
  form.set("contentType", "html");
  form.set("content", content);
  if (summary !== undefined) form.set("summary", summary);
  const res = await api("/knowledge/articles/content", { method: "PUT", body: form });
  if (res.status !== 200) {
    throw new Error(`save ${name}: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return res.body?.data;
}

async function publishArticle(id) {
  return api(`/knowledge/articles/${id}/publish`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ userId: ACTOR }),
  });
}

async function publishCategory(id) {
  return api(`/knowledge/categories/${id}/publish`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ userId: ACTOR }),
  });
}

async function setCategoryStatus(id, status) {
  return api(`/knowledge/categories/${id}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ status, userId: ACTOR }),
  });
}

async function reorder(parentId, nodes) {
  return api("/knowledge/reorder", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      productId: P,
      workspaceId: W,
      parentId,
      nodes,
      userId: ACTOR,
    }),
  });
}

async function hierarchy(status = "published") {
  const res = await api(`/knowledge/hierarchy/${P}/${W}?status=${status}`);
  if (res.status !== 200) throw new Error(`hierarchy: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body?.data || [];
}

async function articleDetail(id, status = "published") {
  return api(`/knowledge/articles/${id}?status=${status}`);
}

const ids = (nodes) => nodes.map((node) => String(node.id));
const childIds = (nodes, parentId) =>
  ids(nodes.filter((node) => (node.parentId ? String(node.parentId) : null) === parentId));

function pathTo(nodes, id) {
  const byId = new Map(nodes.map((node) => [String(node.id), node]));
  const result = [];
  let current = byId.get(String(id));
  while (current) {
    const parentId = current.parentId ? String(current.parentId) : null;
    if (!parentId) break;
    const parent = byId.get(parentId);
    if (!parent) break;
    result.unshift(parent.name);
    current = parent;
  }
  return result;
}

function headingsOf(html) {
  const out = [];
  const re = /<h([2-4])\b[^>]*>([\s\S]*?)<\/h\1>/gi;
  let match;
  while ((match = re.exec(html || ""))) {
    const text = match[2]
      .replace(/<[^>]+>/g, " ")
      .replace(/&[a-z]+;/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (text) out.push({ level: Number(match[1]), text });
  }
  return out;
}

async function articleStates(articleIds) {
  const rows = await q(
    `SELECT article_id, article_status, draft_version_id, published_version_id, published_date, summary
       FROM tbl_articles_details
      WHERE article_id = ANY($1::uuid[])`,
    [articleIds]
  );
  return new Map(rows.map((row) => [String(row.article_id), row]));
}

async function categoryStates(categoryIds) {
  const rows = await q(
    `SELECT category_id, status, version, is_hidden
       FROM tbl_knowledge_categories
      WHERE category_id = ANY($1::uuid[])`,
    [categoryIds]
  );
  return new Map(rows.map((row) => [String(row.category_id), row]));
}

let P;
let W;
let ACTOR;
const suffix = `__rv__ ${new Date().toISOString()}`;

/** The workspace may already hold unrelated published content; scope order
 *  assertions to the nodes this suite created. */
const onlyOurs = (list) => {
  const ours = new Set([...createdArticleIds, ...createdCategoryIds].map(String));
  return list.filter((id) => ours.has(String(id)));
};

async function cleanup() {
  try {
    if (createdArticleIds.length > 0) {
      const articleParams = [createdArticleIds];
      await q("DELETE FROM tbl_article_engagement WHERE article_id = ANY($1::uuid[])", articleParams).catch(() => null);
      await q("DELETE FROM tbl_article_feedback WHERE article_id = ANY($1::uuid[])", articleParams).catch(() => null);
      await q("DELETE FROM tbl_article_versions WHERE article_id = ANY($1::uuid[])", articleParams).catch(() => null);
      await q("DELETE FROM tbl_media_details WHERE article_id = ANY($1::uuid[])", articleParams).catch(() => null);
      await q("UPDATE tbl_articles_details SET parent_article_id = NULL WHERE article_id = ANY($1::uuid[])", articleParams).catch(() => null);
      await q("DELETE FROM tbl_articles_details WHERE article_id = ANY($1::uuid[])", articleParams).catch(() => null);
    }
    if (createdCategoryIds.length > 0) {
      const categoryParams = [createdCategoryIds];
      await q("DELETE FROM tbl_category_versions WHERE category_id = ANY($1::uuid[])", categoryParams).catch(() => null);
      await q("UPDATE tbl_knowledge_categories SET parent_id = NULL WHERE category_id = ANY($1::uuid[])", categoryParams).catch(() => null);
      await q("DELETE FROM tbl_knowledge_categories WHERE category_id = ANY($1::uuid[])", categoryParams).catch(() => null);
    }
  } catch (error) {
    console.error("Cleanup failed:", error.message);
  }
}

async function main() {
  console.log(`Reader View scenarios against ${BASE}\n`);

  const scope = (
    await q(
      `SELECT w.product_id, w.workspace_id,
              COALESCE(w.created_by, c.created_by, a.created_by, a.user_id) AS actor
         FROM tbl_knowledge_workspaces w
         LEFT JOIN LATERAL (
           SELECT created_by FROM tbl_knowledge_categories
            WHERE product_id = w.product_id AND workspace_id = w.workspace_id
            LIMIT 1
         ) c ON true
         LEFT JOIN LATERAL (
           SELECT created_by, user_id FROM tbl_articles_details
            WHERE product_id = w.product_id AND workspace_id = w.workspace_id
            LIMIT 1
         ) a ON true
        WHERE w.workspace_status = 'active'
        ORDER BY w.created_at
        LIMIT 1`
    )
  )[0];

  if (!scope?.product_id || !scope?.workspace_id || !scope?.actor) {
    check("resolve product/workspace/actor", false, JSON.stringify(scope ?? null));
    process.exitCode = 1;
    return;
  }
  P = scope.product_id;
  W = scope.workspace_id;
  ACTOR = scope.actor;

  // -------------------------------------------------------------------------
  section("Setup — temporary hierarchy");
  // -------------------------------------------------------------------------
  const R1 = await createArticle(`${suffix} R1 root article`);
  const R2 = await createArticle(`${suffix} R2 root article`);
  const C1 = await createCategory(`${suffix} C1 category`);
  const A1 = await createArticle(`${suffix} A1 direct article`, C1);
  const A1child = await createArticle(`${suffix} A1 child article`, C1, A1);
  const C1a = await createCategory(`${suffix} C1a subcategory`, C1);
  const A1a = await createArticle(`${suffix} A1a nested article`, C1a);
  const A1a2 = await createArticle(`${suffix} A1a2 second nested article`, C1a);
  const C1a1 = await createCategory(`${suffix} C1a1 deep subcategory`, C1a);
  const A1a1 = await createArticle(`${suffix} A1a1 deep article`, C1a1);
  const A2 = await createArticle(`${suffix} A2 mixed sibling article`, C1);
  const A1nodraft = await createArticle(`${suffix} A1nodraft ineligible article`, C1);
  const C2 = await createCategory(`${suffix} C2 category`);
  const C2a = await createCategory(`${suffix} C2a subcategory`, C2);
  const A2a = await createArticle(`${suffix} A2a article`, C2a);
  const C2b = await createCategory(`${suffix} C2b subcategory`, C2);
  const A2b1 = await createArticle(`${suffix} A2b1 article`, C2b);
  const A2b2 = await createArticle(`${suffix} A2b2 article`, C2b);
  const C3 = await createCategory(`${suffix} C3 mixed-status category`);
  const A3a = await createArticle(`${suffix} A3a published article`, C3);
  const A3b = await createArticle(`${suffix} A3b draft article`, C3);
  const C3a = await createCategory(`${suffix} C3a draft subcategory`, C3);
  const A3c = await createArticle(`${suffix} A3c nested draft article`, C3a);
  const C4 = await createCategory(`${suffix} C4 unpublish category`);
  const C4a = await createCategory(`${suffix} C4a child category`, C4);
  const A4a = await createArticle(`${suffix} A4a child article`, C4a);

  const saved = [
    [R1, "R1", `<h2>R1 overview</h2><p>Root article body.</p>`],
    [R2, "R2", `<h2>R2 overview</h2><p>Second root article body.</p>`],
    [A1, "A1", `<h2>Overview</h2><p>Direct article.</p><h3>Details</h3><p>More.</p>`],
    [A1child, "A1child", `<h2>Child overview</h2><p>Nested under an article.</p>`],
    [A1a, "A1a", `<h2>A1a overview</h2><p>Nested article.</p>`],
    [A1a2, "A1a2", `<h2>A1a2 overview</h2><p>Second nested article.</p>`],
    [A1a1, "A1a1", `<h2>Deep overview</h2><p>Deep article body.</p><h3>Details</h3><p>Deep details.</p><h4>Notes</h4><p>Deep notes.</p>`],
    [A2, "A2", `<h2>A2 overview</h2><p>Mixed sibling.</p>`],
    [A2a, "A2a", `<h2>A2a overview</h2><p>Article.</p>`],
    [A2b1, "A2b1", `<h2>A2b1 overview</h2><p>Article.</p>`],
    [A2b2, "A2b2", `<h2>A2b2 overview</h2><p>Article.</p>`],
    [A3a, "A3a", `<h2>A3a overview</h2><p>Published before the category.</p>`],
    [A3b, "A3b", `<h2>A3b overview</h2><p>Draft before the category.</p>`],
    [A3c, "A3c", `<h2>A3c overview</h2><p>Nested draft article.</p>`],
    [A4a, "A4a", `<h2>A4a overview</h2><p>Unpublish scenario body.</p>`],
  ];
  for (const [id, name, content] of saved) {
    await saveArticle(id, name, content, name === "A1a1" ? "Real saved summary for A1a1" : undefined);
  }

  // Configure sibling order. Articles and categories share one sequence per
  // parent; this is exactly what drag-and-drop writes.
  const order = async (parentId, list) => {
    const res = await reorder(
      parentId,
      list.map(([id, type], index) => ({ id, type, orderIndex: index }))
    );
    if (res.status !== 200) throw new Error(`reorder ${parentId}: ${res.status}`);
  };
  await order(null, [
    [R1, "article"], [C1, "category"], [R2, "article"],
    [C2, "category"], [C3, "category"], [C4, "category"],
  ]);
  await order(C1, [[C1a, "category"], [A1, "article"], [A2, "article"]]);
  await order(A1, [[A1child, "article"]]);
  await order(C1a, [[A1a, "article"], [A1a2, "article"], [C1a1, "category"]]);
  await order(C1a1, [[A1a1, "article"]]);
  await order(C2, [[C2a, "category"], [C2b, "category"]]);
  await order(C2a, [[A2a, "article"]]);
  await order(C2b, [[A2b2, "article"], [A2b1, "article"]]);
  await order(C3, [[C3a, "category"], [A3b, "article"], [A3a, "article"]]);
  await order(C3a, [[A3c, "article"]]);
  await order(C4, [[C4a, "category"]]);
  await order(C4a, [[A4a, "article"]]);

  const articleIds = createdArticleIds.slice();
  const categoryIds = createdCategoryIds.slice();

  // Baseline: none of the freshly created nodes is published yet. The tree may
  // legitimately contain unrelated published content from other products, so
  // the assertion is scoped to the ids this suite created.
  const baseline = await hierarchy("published");
  const baselineIds = new Set(ids(baseline));
  const leakedDrafts = [...articleIds, ...categoryIds].filter((id) => baselineIds.has(id));
  check(
    "baseline reader tree hides every draft node",
    leakedDrafts.length === 0,
    `${leakedDrafts.length} leaked of ${articleIds.length + categoryIds.length} created`
  );
  check(
    "draft article is not readable through a published direct link",
    (await articleDetail(A1a1)).status === 404
  );

  // -------------------------------------------------------------------------
  section("Scenario 1 — publish a root article");
  // -------------------------------------------------------------------------
  check("publish root article responds 200", (await publishArticle(R1)).status === 200);
  let states = await articleStates([R1, R2, A1]);
  const r1PublishedVersion = states.get(R1)?.published_version_id ?? null;
  check("root article is published", states.get(R1)?.article_status === "published");
  check(
    "root article published_version_id points at its draft",
    states.get(R1)?.published_version_id === states.get(R1)?.draft_version_id
  );
  check("publishing a root article does not publish its root sibling", states.get(R2)?.article_status === "draft");
  check("publishing a root article does not publish a category child", states.get(A1)?.article_status === "draft");
  check(
    "root article published timestamp is set",
    !!states.get(R1)?.published_date
  );
  const rootTree = await hierarchy("published");
  check("published tree contains the root article", ids(rootTree).includes(R1));

  // -------------------------------------------------------------------------
  section("Scenario 9 — publish an individual article without its siblings");
  // -------------------------------------------------------------------------
  check("publish second root article responds 200", (await publishArticle(R2)).status === 200);
  states = await articleStates([R1, R2, A1]);
  check("second root article is published", states.get(R2)?.article_status === "published");
  check(
    "first root article's published version is untouched",
    !!r1PublishedVersion && states.get(R1)?.published_version_id === r1PublishedVersion
  );
  check("sibling category child stays draft", states.get(A1)?.article_status === "draft");
  const c1Before = await categoryStates([C1]);
  check("parent category stays draft", c1Before.get(C1)?.status === "draft");

  // -------------------------------------------------------------------------
  section("Scenario 2/4/5 — publish a root category with direct articles, nested subcategories and mixed siblings");
  // -------------------------------------------------------------------------
  const versionsBefore = await categoryStates([C1, C1a, C1a1]);
  const pubC1 = await publishCategory(C1);
  check("publish category responds 200", pubC1.status === 200, JSON.stringify(pubC1.body?.message ?? ""));
  states = await articleStates([A1, A1child, A2, A1a, A1a2, A1a1]);
  for (const [label, id] of [
    ["direct article", A1],
    ["article-to-article child", A1child],
    ["second direct article", A2],
    ["nested article", A1a],
    ["second nested article", A1a2],
    ["deep nested article", A1a1],
  ]) {
    check(`category publish publishes ${label}`, states.get(id)?.article_status === "published");
    check(
      `${label} gets a published version reference`,
      !!states.get(id)?.published_version_id && states.get(id)?.published_version_id === states.get(id)?.draft_version_id
    );
  }
  const catsAfter = await categoryStates([C1, C1a, C1a1]);
  for (const [label, id] of [["root category", C1], ["subcategory", C1a], ["deep subcategory", C1a1]]) {
    check(`category publish publishes ${label}`, catsAfter.get(id)?.status === "published");
    check(
      `${label} version increments`,
      Number(catsAfter.get(id)?.version) === Number(versionsBefore.get(id)?.version ?? 0) + 1
    );
  }
  states = await articleStates([A1nodraft]);
  check(
    "article without a saved draft is skipped, not published",
    states.get(A1nodraft)?.article_status === "draft" && !states.get(A1nodraft)?.published_version_id
  );
  states = await articleStates([A3a, A3b, A4a]);
  check("unrelated categories are untouched", states.get(A3a)?.article_status === "draft" && states.get(A4a)?.article_status === "draft");
  const c1Tree = await hierarchy("published");
  check("published tree contains the whole C1 subtree", ids(c1Tree).includes(A1a1));
  check("direct link to the deep nested article now works", (await articleDetail(A1a1)).status === 200);

  // -------------------------------------------------------------------------
  section("Scenario 3 — publish a category containing multiple subcategories");
  // -------------------------------------------------------------------------
  check("publish C2 responds 200", (await publishCategory(C2)).status === 200);
  states = await articleStates([A2a, A2b1, A2b2]);
  check(
    "every article under both subcategories is published",
    [A2a, A2b1, A2b2].every((id) => states.get(id)?.article_status === "published")
  );
  const c2Cats = await categoryStates([C2, C2a, C2b]);
  check(
    "both subcategories are published",
    [C2, C2a, C2b].every((id) => c2Cats.get(id)?.status === "published")
  );

  // -------------------------------------------------------------------------
  section("Scenario 6 — publish a category with draft and published descendants");
  // -------------------------------------------------------------------------
  check("publish one C3 article individually", (await publishArticle(A3a)).status === 200);
  states = await articleStates([A3a, A3b, A3c]);
  check("one descendant is already published", states.get(A3a)?.article_status === "published");
  check("the other descendants are still draft", states.get(A3b)?.article_status === "draft" && states.get(A3c)?.article_status === "draft");
  check("publish C3 responds 200", (await publishCategory(C3)).status === 200);
  states = await articleStates([A3a, A3b, A3c]);
  check(
    "category publish promotes every remaining eligible descendant",
    [A3a, A3b, A3c].every((id) => states.get(id)?.article_status === "published")
  );
  const c3Cats = await categoryStates([C3, C3a]);
  check("C3 and its draft subcategory are published", c3Cats.get(C3)?.status === "published" && c3Cats.get(C3a)?.status === "published");

  // -------------------------------------------------------------------------
  section("Scenario 7 — deeply nested hierarchy");
  // -------------------------------------------------------------------------
  const deepTree = await hierarchy("published");
  const deepPath = pathTo(deepTree, A1a1);
  check(
    "deep article keeps its full category ancestry",
    same(deepPath, [`${suffix} C1 category`, `${suffix} C1a subcategory`, `${suffix} C1a1 deep subcategory`]),
    deepPath.join(" > ")
  );
  check("deep article is published and reachable", ids(deepTree).includes(A1a1));

  // -------------------------------------------------------------------------
  section("Scenario 10 — reorder root articles and categories");
  // -------------------------------------------------------------------------
  const rootOrder = [
    [R2, "article"], [C1, "category"], [R1, "article"],
    [C3, "category"], [C2, "category"], [C4, "category"],
  ];
  check("reorder roots responds 200", (await reorder(
    null,
    rootOrder.map(([id, type], index) => ({ id, type, orderIndex: index }))
  )).status === 200);
  const rootRows = await q(
    `SELECT category_id AS id, order_index FROM tbl_knowledge_categories WHERE category_id = ANY($1::uuid[])
     UNION ALL
     SELECT article_id AS id, order_index FROM tbl_articles_details WHERE article_id = ANY($2::uuid[])`,
    [categoryIds, articleIds]
  );
  const rootIndex = new Map(rootRows.map((row) => [String(row.id), Number(row.order_index)]));
  check(
    "database stores the configured root sequence",
    same(rootOrder.map(([id]) => rootIndex.get(id)), rootOrder.map((_, index) => index)),
    rootOrder.map(([id]) => rootIndex.get(id)).join(",")
  );
  let tree = await hierarchy("published");
  check(
    "published roots follow the configured sequence",
    same(onlyOurs(childIds(tree, null)), [R2, C1, R1, C3, C2]),
    onlyOurs(childIds(tree, null)).join(",")
  );

  // -------------------------------------------------------------------------
  section("Scenario 11 — reorder nested articles and subcategories");
  // -------------------------------------------------------------------------
  check("reorder C1 children responds 200", (await reorder(C1, [
    { id: A2, type: "article", orderIndex: 0 },
    { id: C1a, type: "category", orderIndex: 1 },
    { id: A1, type: "article", orderIndex: 2 },
  ])).status === 200);
  check("reorder C2b children responds 200", (await reorder(C2b, [
    { id: A2b1, type: "article", orderIndex: 0 },
    { id: A2b2, type: "article", orderIndex: 1 },
  ])).status === 200);
  tree = await hierarchy("published");
  check(
    "mixed article/category siblings keep the configured order",
    same(childIds(tree, C1), [A2, C1a, A1]),
    childIds(tree, C1).join(",")
  );
  check(
    "nested article siblings keep the configured order",
    same(childIds(tree, C2b), [A2b1, A2b2]),
    childIds(tree, C2b).join(",")
  );

  // -------------------------------------------------------------------------
  section("Scenario 12 — refresh and verify the saved sequence");
  // -------------------------------------------------------------------------
  const firstFetch = await hierarchy("published");
  const secondFetch = await hierarchy("published");
  check(
    "two consecutive reader fetches return the same sequence",
    same(ids(firstFetch), ids(secondFetch))
  );
  check(
    "reader tree has no duplicate nodes",
    new Set(ids(secondFetch)).size === ids(secondFetch).length
  );
  check(
    "deep sibling order survives the refresh",
    same(childIds(secondFetch, C1a), [A1a, A1a2, C1a1]),
    childIds(secondFetch, C1a).join(",")
  );

  // -------------------------------------------------------------------------
  section("Scenario 8 — unpublish a category and verify descendant visibility");
  // -------------------------------------------------------------------------
  check("publish C4 responds 200", (await publishCategory(C4)).status === 200);
  const a4Published = await articleDetail(A4a);
  check("C4 descendant is readable before unpublishing", a4Published.status === 200);
  const a4Version = (await articleStates([A4a])).get(A4a)?.published_version_id;
  const versionCountBefore = Number((await q(
    "SELECT COUNT(*)::int AS count FROM tbl_article_versions WHERE article_id = $1",
    [A4a]
  ))[0].count);

  check("unpublish C4 responds 200", (await setCategoryStatus(C4, "draft")).status === 200);
  const afterUnpublish = await hierarchy("published");
  check(
    "unpublished category and its descendants leave the reader tree",
    [C4, C4a, A4a].every((id) => !ids(afterUnpublish).includes(id))
  );
  check(
    "descendant direct link is refused while the category is unpublished",
    (await articleDetail(A4a)).status === 404
  );
  const a4State = (await articleStates([A4a])).get(A4a);
  const versionCountAfter = Number((await q(
    "SELECT COUNT(*)::int AS count FROM tbl_article_versions WHERE article_id = $1",
    [A4a]
  ))[0].count);
  check(
    "unpublishing preserves the article's published version",
    a4State?.published_version_id === a4Version && a4State?.article_status === "published"
  );
  check("unpublishing preserves version history", versionCountAfter === versionCountBefore);
  check(
    "child category status is not destructively rewritten",
    (await categoryStates([C4a])).get(C4a)?.status === "published"
  );

  check("restore C4 to published responds 200", (await setCategoryStatus(C4, "published")).status === 200);
  const restored = await hierarchy("published");
  check(
    "restoring the category makes the descendants visible again",
    [C4, C4a, A4a].every((id) => ids(restored).includes(id))
  );
  check("restored descendant direct link works", (await articleDetail(A4a)).status === 200);
  check(
    "root order includes the restored category in its configured slot",
    same(onlyOurs(childIds(restored, null)), [R2, C1, R1, C3, C2, C4]),
    onlyOurs(childIds(restored, null)).join(",")
  );

  // -------------------------------------------------------------------------
  section("Scenario 13 — open a nested article through its direct URL");
  // -------------------------------------------------------------------------
  const directDeep = await articleDetail(A1a1);
  check("nested direct link responds 200", directDeep.status === 200);
  check(
    "nested direct link returns the stored article body",
    typeof directDeep.body?.data?.content === "string" &&
      directDeep.body.data.content.includes("Deep overview")
  );
  check(
    "nested direct link returns the saved summary",
    directDeep.body?.data?.summary === "Real saved summary for A1a1",
    JSON.stringify(directDeep.body?.data?.summary)
  );
  const directNested = await articleDetail(A3c);
  check("second nested direct link responds 200", directNested.status === 200);

  // -------------------------------------------------------------------------
  section("Scenario 14 — breadcrumbs and table of contents");
  // -------------------------------------------------------------------------
  const breadcrumbPath = pathTo(restored, A1a1);
  check(
    "breadcrumb ancestry is complete, ordered and duplicate-free",
    same(breadcrumbPath, [`${suffix} C1 category`, `${suffix} C1a subcategory`, `${suffix} C1a1 deep subcategory`]) &&
      new Set(breadcrumbPath).size === breadcrumbPath.length
  );
  const toc = headingsOf(directDeep.body?.data?.content || "");
  check(
    "TOC detects the stored h2/h3/h4 headings in document order",
    same(toc.map((entry) => entry.text), ["Deep overview", "Details", "Notes"]),
    toc.map((entry) => `${entry.level}:${entry.text}`).join(" | ")
  );
  check(
    "TOC levels reflect the real heading hierarchy",
    same(toc.map((entry) => entry.level), [2, 3, 4])
  );

  // -------------------------------------------------------------------------
  section("Scenario 15 — no draft or unpublished content is exposed");
  // -------------------------------------------------------------------------
  const A1draft = await createArticle(`${suffix} A1draft later draft`, C1);
  await saveArticle(A1draft, "A1draft later draft", `<h2>Draft only heading</h2><p>Draft only body.</p>`);
  const draftTree = await hierarchy("published");
  check("a draft article created after publishing is not in the reader tree", !ids(draftTree).includes(A1draft));
  check("a draft article direct link is refused", (await articleDetail(A1draft)).status === 404);

  const beforeEdit = await articleDetail(A1);
  await saveArticle(A1, "A1", `<h2>Draft only heading</h2><p>Draft only body.</p>`);
  const afterEdit = await articleDetail(A1);
  check(
    "reader keeps serving the published body after a newer draft save",
    afterEdit.body?.data?.content === beforeEdit.body?.data?.content &&
      !afterEdit.body?.data?.content?.includes("Draft only heading")
  );
  check(
    "draft version anchor differs from the published anchor",
    afterEdit.body?.data?.draftVersionId !== afterEdit.body?.data?.publishedVersionId
  );
  // `content_blocks` is article-row data, not versioned. The published endpoint
  // must withhold it as soon as the draft anchor moves past the published one,
  // otherwise an unpublished edit would leak through the block renderer.
  await saveArticle(A2, "A2", `<h2>Block heading</h2><p>Block body text.</p>`);
  check("re-publish A2 to align the draft anchor", (await publishArticle(A2)).status === 200);
  const blocksInSync = await articleDetail(A2);
  check(
    "published blocks are returned while draft and published anchors match",
    Array.isArray(blocksInSync.body?.data?.contentBlocks) &&
      blocksInSync.body.data.contentBlocks.length >= 2,
    `${blocksInSync.body?.data?.contentBlocks?.length ?? "null"} blocks`
  );
  await saveArticle(A2, "A2", `<h2>Revised draft heading</h2><p>Unpublished edit.</p>`);
  const blocksAfterDraft = await articleDetail(A2);
  check(
    "published endpoint does not return draft content blocks",
    blocksAfterDraft.body?.data?.contentBlocks == null &&
      blocksAfterDraft.body?.data?.wordCount == null
  );
  // A draft *subcategory* inside a published category must hide its own
  // subtree without disturbing its published sibling.
  check("unpublish subcategory C1a responds 200", (await setCategoryStatus(C1a, "draft")).status === 200);
  const subDraftTree = await hierarchy("published");
  check(
    "descendants of a draft subcategory leave the reader tree",
    !ids(subDraftTree).includes(A1a) && !ids(subDraftTree).includes(C1a1)
  );
  check(
    "a draft subcategory descendant direct link is refused",
    (await articleDetail(A1a)).status === 404
  );
  check(
    "a published sibling outside the draft subcategory stays readable",
    ids(subDraftTree).includes(A1) && (await articleDetail(A1)).status === 200
  );
  check("restore subcategory C1a responds 200", (await setCategoryStatus(C1a, "published")).status === 200);
  const subRestored = await hierarchy("published");
  check(
    "restoring the subcategory restores its descendants",
    [A1a, A1a2, C1a1].every((id) => ids(subRestored).includes(id))
  );

  // -------------------------------------------------------------------------
  section("Scenario 16 — original PDF viewer is absent from Reader View");
  // -------------------------------------------------------------------------
  const readerDir = path.join(process.cwd(), "..", "Frontend-PathSmartAI", "src", "modules", "knowledge-hub", "components", "DocBase");
  const readerSources = [
    path.join(readerDir, "ViewerMode.tsx"),
    path.join(readerDir, "reader", "ReaderHeader.tsx"),
    path.join(readerDir, "reader", "ReaderToc.tsx"),
    path.join(readerDir, "reader", "readerTypes.ts"),
  ].filter((file) => fs.existsSync(file));
  const readerSource = readerSources.map((file) => fs.readFileSync(file, "utf8")).join("\n");
  check("reader components were found for the static check", readerSources.length === 4, `${readerSources.length}/4`);
  check("no Original PDF control remains", !/Original PDF/i.test(readerSource));
  check("no PdfViewer import remains in Reader View", !/PdfViewer/.test(readerSource));
  check("no PDF mode toggle test ids remain", !/reader-mode-pdf|reader-open-pdf/.test(readerSource));
  check("Reader View does not branch on sourcePdfUrl", !/sourcePdfUrl/.test(readerSource));

  // -------------------------------------------------------------------------
  section("Scenario 17 — all stored article content renders");
  // -------------------------------------------------------------------------
  const richHtml = [
    `<h2>Getting started</h2>`,
    `<p>Intro with <strong>bold</strong>, <em>italic</em> and <a href="https://example.com">a link</a>.</p>`,
    `<ul><li>One</li><li>Two<ul><li>Nested</li></ul></li></ul>`,
    `<h3>Configuration</h3>`,
    `<table><thead><tr><th>Key</th><th>Value</th></tr></thead><tbody><tr><td>alpha</td><td>1</td></tr></tbody></table>`,
    `<h4>Notes</h4>`,
    `<blockquote><p>Quoted text.</p></blockquote>`,
    `<pre><code>const x = 1;</code></pre>`,
    `<figure><img src="/pathsmart-admin/test-image.png" alt="Diagram" /><figcaption>Diagram</figcaption></figure>`,
  ].join("");
  const Arich = await createArticle(`${suffix} Arich rich content`, C1);
  await saveArticle(Arich, "Arich rich content", richHtml);
  check("publish rich-content article responds 200", (await publishArticle(Arich)).status === 200);
  const rich = (await articleDetail(Arich)).body?.data?.content || "";
  for (const [label, marker] of [
    ["heading h2", "<h2"],
    ["heading h3", "<h3"],
    ["heading h4", "<h4"],
    ["table", "<table"],
    ["unordered list", "<ul"],
    ["nested list", "<li"],
    ["link", "<a "],
    ["bold", "<strong"],
    ["italic", "<em"],
    ["blockquote", "<blockquote"],
    ["code block", "<pre"],
    ["image", "<img"],
    ["figure caption", "<figcaption"],
  ]) {
    check(`rich article keeps ${label}`, rich.includes(marker));
  }
  check(
    "rich article TOC follows the stored heading order",
    same(headingsOf(rich).map((entry) => entry.text), ["Getting started", "Configuration", "Notes"])
  );

  const fixture = path.join(
    process.cwd(),
    "uploads",
    "410cfcee-ef10-48a6-8dc0-12aaf23c96ca",
    "05cc43d8-6201-4a78-8468-c52a2ed37624.pdf"
  );
  if (fs.existsSync(fixture)) {
    const importForm = new FormData();
    importForm.set("userId", ACTOR);
    importForm.set("productId", P);
    importForm.set("file", new Blob([fs.readFileSync(fixture)], { type: "application/pdf" }), "fixture.pdf");
    const imported = await api("/knowledge/articles/import-preview", { method: "POST", body: importForm });
    const importedHtml = imported.body?.data?.content || "";
    check("PDF fixture import returns extracted content", imported.status === 200 && importedHtml.length > 1000, `${importedHtml.length} chars`);

    const Apdf = await createArticle(`${suffix} Apdf imported content`, C1);
    await saveArticle(Apdf, "Apdf imported content", importedHtml);
    check("publish imported-content article responds 200", (await publishArticle(Apdf)).status === 200);
    const pdfContent = (await articleDetail(Apdf)).body?.data?.content || "";
    check("imported article keeps its tables", /<table[\s>]/.test(pdfContent), `${(pdfContent.match(/<table[\s>]/g) || []).length} tables`);
    check("imported article keeps emphasis", /<strong>/.test(pdfContent), `${(pdfContent.match(/<strong>/g) || []).length} bold runs`);
    check("imported article keeps alignment", /text-align:/.test(pdfContent), `${(pdfContent.match(/text-align:/g) || []).length} aligned`);
    check("imported article has substantial body text", pdfContent.length > 1000, `${pdfContent.length} chars`);
  } else {
    check("PDF fixture available", false, fixture);
  }

  // -------------------------------------------------------------------------
  const failed = results.filter((entry) => !entry.ok);
  console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
  if (failed.length > 0) {
    console.log("\nFailures:");
    for (const entry of failed) console.log(`  - ${entry.name}`);
    process.exitCode = 1;
  }
}

main()
  .catch((error) => {
    console.error("Scenario suite crashed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await cleanup();
    await pool.end().catch(() => null);
  });
