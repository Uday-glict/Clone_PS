/**
 * End-to-end smoke test for the running backend.
 *
 *   node scripts/smokeTest.mjs [baseUrl]
 *
 * Defaults to http://localhost:$PORT from .env. Requires the backend to be
 * running and the database reachable: it resolves real ids from Postgres so
 * nothing is hardcoded, and it cleans up the one temporary article it creates.
 *
 * Exit code is non-zero if any check fails, so it can be used as a gate.
 */
import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";

const envPath = path.join(process.cwd(), ".env");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (match && process.env[match[1]] === undefined) {
      process.env[match[1]] = match[2];
    }
  }
}

const BASE = (process.argv[2] || `http://localhost:${process.env.PORT || 3000}`).replace(/\/$/, "");
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok });
  const mark = ok ? "PASS" : "FAIL";
  console.log(`${mark}  ${name}${detail ? `  (${detail})` : ""}`);
}
function skip(name, why) {
  results.push({ name, ok: true, skipped: true });
  console.log(`SKIP  ${name}  (${why})`);
}

async function api(pathname, init) {
  const response = await fetch(`${BASE}${pathname}`, init);
  const contentType = response.headers.get("content-type") || "";
  const body = contentType.includes("application/json")
    ? await response.json().catch(() => null)
    : await response.arrayBuffer();
  return { status: response.status, headers: response.headers, body, contentType };
}

async function main() {
  console.log(`Smoke test against ${BASE}\n`);

  // ---- 1. Liveness -------------------------------------------------------
  try {
    const health = await api("/health");
    check("health endpoint", health.status === 200 && health.body?.status === "ok", `status ${health.status}`);
  } catch (error) {
    check("health endpoint", false, error.message);
    console.log("\nBackend is not reachable; stopping.");
    process.exitCode = 1;
    return;
  }

  // ---- Resolve real ids --------------------------------------------------
  const readArticle = (
    await pool.query(
      `SELECT article_id, product_id, articles_name
         FROM tbl_articles_details
        WHERE is_active = true AND draft_version_id IS NOT NULL
        ORDER BY modified_date DESC NULLS LAST
        LIMIT 1`
    )
  ).rows[0];
  const nullDraft = (
    await pool.query(
      `SELECT article_id FROM tbl_articles_details
        WHERE is_active = true AND draft_version_id IS NULL LIMIT 1`
    )
  ).rows[0];
  const scope = (
    await pool.query(
      `SELECT c.category_id, c.product_id, c.workspace_id,
              COALESCE(c.created_by, a.created_by, a.user_id) AS actor
         FROM tbl_knowledge_categories c
         LEFT JOIN tbl_articles_details a ON a.product_id = c.product_id
        WHERE c.workspace_id IS NOT NULL AND c.product_id IS NOT NULL
        LIMIT 1`
    )
  ).rows[0];

  if (!readArticle) {
    check("resolve a readable article", false, "no article with a draft version");
    process.exitCode = 1;
    return;
  }

  // ---- 2. Read path ------------------------------------------------------
  const detail = await api(`/knowledge/articles/${readArticle.article_id}?status=draft`);
  check(
    "GET article detail",
    detail.status === 200 && typeof detail.body?.data?.content === "string" && detail.body.data.content.length > 0,
    `${detail.body?.data?.content?.length ?? 0} chars`
  );
  check(
    "article detail includes summary field",
    detail.status === 200 && Object.prototype.hasOwnProperty.call(detail.body?.data ?? {}, "summary")
  );

  const media = await api(`/knowledge/articles/${readArticle.article_id}/media`);
  check("GET article media", media.status === 200 && Array.isArray(media.body?.data), `${media.body?.data?.length ?? "?"} items`);

  // ---- 3. Optimistic concurrency ----------------------------------------
  const form = new FormData();
  form.set("articleId", readArticle.article_id);
  form.set("userId", scope?.actor ?? readArticle.product_id);
  form.set("productId", readArticle.product_id);
  form.set("articleName", readArticle.articles_name || "smoke");
  form.set("contentType", "html");
  form.set("content", "<p>stale write probe</p>");
  form.set("baseVersionId", "11111111-1111-4111-8111-111111111111");
  const stale = await api("/knowledge/articles/content", { method: "PUT", body: form });
  check(
    "stale save is rejected (409)",
    stale.status === 409 && /another session/i.test(stale.body?.message || ""),
    `status ${stale.status}`
  );

  // ---- 4. Publish guard --------------------------------------------------
  if (nullDraft) {
    const publish = await api(`/knowledge/articles/${nullDraft.article_id}/publish`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ userId: scope?.actor }),
    });
    check(
      "publish without a draft is refused (409)",
      publish.status === 409,
      `status ${publish.status}`
    );
  } else {
    skip("publish without a draft is refused", "every active article has a draft");
  }

  // ---- 5. Export ---------------------------------------------------------
  const pdf = await api(`/knowledge/articles/${readArticle.article_id}/export/pdf`);
  const pdfMagic = pdf.body instanceof ArrayBuffer ? Buffer.from(pdf.body.slice(0, 4)).toString("latin1") : "";
  check("export PDF", pdf.status === 200 && pdfMagic === "%PDF", `${pdf.body?.byteLength ?? 0} bytes`);

  const docx = await api(`/knowledge/articles/${readArticle.article_id}/export/docx`);
  const docxMagic = docx.body instanceof ArrayBuffer ? Buffer.from(docx.body.slice(0, 2)).toString("latin1") : "";
  check("export DOCX", docx.status === 200 && docxMagic === "PK", `${docx.body?.byteLength ?? 0} bytes`);

  // ---- 6. PDF import -----------------------------------------------------
  const fixture = path.join(
    process.cwd(),
    "uploads",
    "410cfcee-ef10-48a6-8dc0-12aaf23c96ca",
    "05cc43d8-6201-4a78-8468-c52a2ed37624.pdf"
  );
  if (fs.existsSync(fixture)) {
    const importForm = new FormData();
    importForm.set("userId", scope?.actor ?? readArticle.product_id);
    if (scope?.product_id) importForm.set("productId", scope.product_id);
    importForm.set("file", new Blob([fs.readFileSync(fixture)], { type: "application/pdf" }), "fixture.pdf");
    const imported = await api("/knowledge/articles/import-preview", { method: "POST", body: importForm });
    const html = imported.body?.data?.content || "";
    check("PDF import returns html", imported.status === 200 && html.length > 1000, `${html.length} chars`);
    check("PDF import detects tables", /<table[\s>]/.test(html), `${(html.match(/<table[\s>]/g) || []).length} tables`);
    check("PDF import preserves emphasis", /<strong>/.test(html), `${(html.match(/<strong>/g) || []).length} bold runs`);
    check("PDF import preserves alignment", /text-align:/.test(html), `${(html.match(/text-align:/g) || []).length} aligned`);
    const widths = [...html.matchAll(/\bwidth="([^"%]+)%"/g)].map((match) => Number(match[1]));
    check(
      "PDF import widths are valid percentages",
      widths.length === 0 || widths.every((width) => Number.isFinite(width) && width > 0 && width <= 100),
      widths.length ? `${widths.length} proportional widths` : "no proportional widths"
    );
  } else {
    skip("PDF import", "fixture PDF not present");
  }

  // ---- 7. Save path: sanitizer + summary, on a temporary article ---------
  if (scope?.category_id && scope?.workspace_id && scope?.actor) {
    let tempId = null;
    try {
      const created = await api("/knowledge/articles", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          userId: scope.actor,
          productId: scope.product_id,
          workspaceId: scope.workspace_id,
          categoryId: scope.category_id,
          articleName: `__smoke__ ${new Date().toISOString()}`,
          createdBy: scope.actor,
        }),
      });
      tempId = created.body?.data?.articleId ?? created.body?.data?.article_id ?? null;
      check("create temporary article", (created.status === 200 || created.status === 201) && !!tempId, `status ${created.status}`);

      if (tempId) {
        const saveForm = new FormData();
        saveForm.set("articleId", tempId);
        saveForm.set("userId", scope.actor);
        saveForm.set("productId", scope.product_id);
        saveForm.set("articleName", "__smoke__ sanitizer");
        saveForm.set("contentType", "html");
        saveForm.set(
          "content",
          '<h2 style="text-align:center">Smoke</h2><p>keep <strong>this</strong></p><script>alert(1)</script><img src="x" onerror="alert(2)" />'
        );
        saveForm.set("summary", "Smoke summary persisted");
        const saved = await api("/knowledge/articles/content", { method: "PUT", body: saveForm });
        check("save article with unsafe html", saved.status === 200, `status ${saved.status}`);
        check(
          "sanitizer reports warnings",
          Array.isArray(saved.body?.data?.warnings) && saved.body.data.warnings.length > 0
        );
        check("save returns new draft version id", !!saved.body?.data?.draftVersionId);

        const reread = await api(`/knowledge/articles/${tempId}?status=draft`);
        const stored = reread.body?.data?.content || "";
        check("script is stripped from storage", !/<script/i.test(stored));
        check("onerror is stripped from storage", !/onerror/i.test(stored));
        check("safe markup survives", /<strong>this<\/strong>/.test(stored) && /text-align:center/.test(stored));
        check("summary is persisted", reread.body?.data?.summary === "Smoke summary persisted", JSON.stringify(reread.body?.data?.summary));
      }
    } finally {
      if (tempId) {
        await api(`/knowledge/articles/${tempId}`, {
          method: "DELETE",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ userId: scope.actor }),
        }).catch(() => null);
        for (const sql of [
          "DELETE FROM tbl_article_versions WHERE article_id = $1",
          "DELETE FROM tbl_media_details WHERE article_id = $1",
          "DELETE FROM tbl_articles_details WHERE article_id = $1",
        ]) {
          await pool.query(sql, [tempId]).catch(() => null);
        }
        const leftover = await pool.query("SELECT 1 FROM tbl_articles_details WHERE article_id = $1", [tempId]);
        check("temporary article cleaned up", leftover.rowCount === 0);
      }
    }
  } else {
    skip("save path (sanitizer + summary)", "no category/workspace/actor available");
  }

  // ---- Summary -----------------------------------------------------------
  const failed = results.filter((entry) => !entry.ok);
  const skipped = results.filter((entry) => entry.skipped);
  console.log(
    `\n${results.length - failed.length - skipped.length} passed, ${failed.length} failed, ${skipped.length} skipped`
  );
  if (failed.length > 0) {
    process.exitCode = 1;
  }
}

main()
  .catch((error) => {
    console.error("Smoke test crashed:", error);
    process.exitCode = 1;
  })
  .finally(() => pool.end().catch(() => null));
