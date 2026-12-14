/**
 * TEMPORARY UI fixture for the Reader category landing page check.
 *
 *   node scripts/uiCategoryFixture.mjs create <outFile>
 *   node scripts/uiCategoryFixture.mjs cleanup <inFile>
 *
 * The running dev backend is bound to pathsmart_ai_migrate, whose
 * tbl_knowledge_categories gained NOT NULL language_code / translation_group_id
 * columns that sp_create_category_in_workspace does not populate (23502). This
 * temp script therefore seeds the isolated E2E workspace directly so the UI can
 * be verified without changing any procedure or production record.
 *
 * Everything it creates is prefixed `__ui__`, uses fixed ids, and lives in the
 * isolated E2E product/workspace. Cleanup only touches the ids in the fixture
 * file. Delete this file after the audit.
 */
import fs from "node:fs";
import { Pool } from "pg";

const DB = process.env.DATABASE_URL;
if (!DB) throw new Error("Set DATABASE_URL for the fixture database");
const pool = new Pool({ connectionString: DB });

const P = "7022bb86-73f9-467d-9f46-b85c46f4ed7e";
const W = "3744700b-51cf-4206-8f4b-a5485b9c0a49";
const ACTOR = "dadc675d-c6ec-4ae6-bff6-7c505c128bcf";

const ids = {
  root: "11111111-aaaa-4aaa-8aaa-000000000001",
  gettingStarted: "11111111-aaaa-4aaa-8aaa-000000000002",
  advanced: "11111111-aaaa-4aaa-8aaa-000000000003",
  installation: "11111111-aaaa-4aaa-8aaa-000000000004",
  overview: "22222222-aaaa-4aaa-8aaa-000000000001",
  install: "22222222-aaaa-4aaa-8aaa-000000000002",
  deep: "22222222-aaaa-4aaa-8aaa-000000000003",
  installAgent: "22222222-aaaa-4aaa-8aaa-000000000004",
};

const versions = {
  overview: "33333333-aaaa-4aaa-8aaa-000000000001",
  install: "33333333-aaaa-4aaa-8aaa-000000000002",
  deep: "33333333-aaaa-4aaa-8aaa-000000000003",
  installAgent: "33333333-aaaa-4aaa-8aaa-000000000004",
};

function slug(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

async function q(sql, params = []) {
  return (await pool.query(sql, params)).rows;
}

async function insertCategory(id, name, parentId, orderIndex) {
  await q(
    `INSERT INTO tbl_knowledge_categories
       (category_id, product_id, workspace_id, category_name, parent_id, category_type,
        status, version, is_locked, is_hidden, order_index, slug, created_by,
        language_code, translation_group_id)
     VALUES ($1::uuid,$2::uuid,$3::uuid,$4,$5::uuid,'folder',
        'published',1,false,false,$6,$7,$8::uuid,'en',$1::uuid)
     ON CONFLICT (category_id) DO NOTHING`,
    [id, P, W, name, parentId, orderIndex, slug(name), ACTOR]
  );
}

async function insertArticle({ id, versionId, name, categoryId, orderIndex, summary, content }) {
  await q(
    `INSERT INTO tbl_article_versions
       (version_id, article_id, articles_name, article_content, article_content_type,
        version_number, version_status, created_by, published_by, published_date)
     VALUES ($1::uuid,$2::uuid,$3,'<h2>${name}</h2>${content}','html',1,'published',$4::uuid,$4::uuid,now())
     ON CONFLICT (version_id) DO NOTHING`,
    [versionId, id, name, ACTOR]
  );
  await q(
    `INSERT INTO tbl_articles_details
       (article_id, user_id, product_id, category_id, articles_name, slug, article_content_type,
        draft_version_id, published_version_id, article_status, article_hide_show,
        created_by, created_date, modified_date, published_by, published_date,
        order_index, workspace_id, language_code, translation_group_id, summary,
        is_active, metadata)
     VALUES ($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5,$6,'html',
        $7::uuid,$7::uuid,'published',true,
        $2::uuid,now(),now(),$2::uuid,now(),
        $8,$9::uuid,'en',$1::uuid,$10,
        true,'{}'::jsonb)
     ON CONFLICT (article_id) DO NOTHING`,
    [id, ACTOR, P, categoryId, name, slug(name), versionId, orderIndex, W, summary]
  );
}

const mode = process.argv[2];
const file = process.argv[3];

if (mode === "create") {
  try {
    await insertCategory(ids.root, "__ui__ Product Guides", null, 0);
    await insertCategory(ids.gettingStarted, "__ui__ Getting Started", ids.root, 0);
    await insertCategory(ids.advanced, "__ui__ Advanced", ids.root, 1);
    await insertCategory(ids.installation, "__ui__ Installation", ids.gettingStarted, 0);

    await insertArticle({
      id: ids.overview,
      versionId: versions.overview,
      name: "__ui__ Overview",
      categoryId: ids.root,
      orderIndex: 2,
      summary: "A short overview of the product guides.",
      content: "<p>This is the overview article for the UI category landing page check.</p>",
    });
    await insertArticle({
      id: ids.install,
      versionId: versions.install,
      name: "__ui__ Install",
      categoryId: ids.gettingStarted,
      orderIndex: 1,
      summary: "How to install the product.",
      content: "<p>Step-by-step installation instructions.</p>",
    });
    await insertArticle({
      id: ids.deep,
      versionId: versions.deep,
      name: "__ui__ Deep Dive",
      categoryId: ids.advanced,
      orderIndex: 0,
      summary: "Advanced configuration details.",
      content: "<p>Advanced configuration details.</p>",
    });
    await insertArticle({
      id: ids.installAgent,
      versionId: versions.installAgent,
      name: "__ui__ Install the Agent",
      categoryId: ids.installation,
      orderIndex: 0,
      summary: "Agent installation for managed endpoints.",
      content: "<p>Install the agent on a managed endpoint.</p>",
    });

    const out = { productId: P, workspaceId: W, ...ids, versions };
    fs.writeFileSync(file, JSON.stringify(out, null, 2));
    console.log(JSON.stringify(out, null, 2));
  } catch (error) {
    console.error("Fixture failed:", error.message);
    process.exitCode = 1;
  } finally {
    await pool.end().catch(() => null);
  }
} else if (mode === "cleanup") {
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  const articleIds = [data.overview, data.install, data.deep, data.installAgent].filter(Boolean);
  const categoryIds = [data.installation, data.advanced, data.gettingStarted, data.root].filter(Boolean);
  try {
    if (articleIds.length > 0) {
      for (const table of [
        "tbl_article_engagement",
        "tbl_article_feedback",
        "tbl_article_versions",
        "tbl_media_details",
      ]) {
        await q(`DELETE FROM ${table} WHERE article_id = ANY($1::uuid[])`, [articleIds]).catch(() => null);
      }
      await q("UPDATE tbl_articles_details SET parent_article_id = NULL WHERE article_id = ANY($1::uuid[])", [articleIds]).catch(() => null);
      await q("DELETE FROM tbl_articles_details WHERE article_id = ANY($1::uuid[])", [articleIds]).catch(() => null);
    }
    if (categoryIds.length > 0) {
      await q("DELETE FROM tbl_category_versions WHERE category_id = ANY($1::uuid[])", [categoryIds]).catch(() => null);
      await q("UPDATE tbl_knowledge_categories SET parent_id = NULL WHERE category_id = ANY($1::uuid[])", [categoryIds]).catch(() => null);
      await q("DELETE FROM tbl_knowledge_categories WHERE category_id = ANY($1::uuid[])", [categoryIds]).catch(() => null);
    }
    console.log("Cleanup complete:", JSON.stringify({ articleIds, categoryIds }));
  } catch (error) {
    console.error("Cleanup failed:", error.message);
    process.exitCode = 1;
  } finally {
    await pool.end().catch(() => null);
  }
} else {
  console.error("Usage: node scripts/uiCategoryFixture.mjs create|cleanup <file>");
  process.exitCode = 1;
  await pool.end().catch(() => null);
}
