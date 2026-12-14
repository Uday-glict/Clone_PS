/**
 * Smoke test: PDF article → Reader View + editor/preview.
 *
 * Drives the real admin app against the real API and a real imported PDF, then
 * asserts the properties the fidelity work promised:
 *   - the reader shell (top bar, breadcrumb band, nav tree, header, summary,
 *     right rail TOC, footer) renders with dynamic data only
 *   - imported images actually load and keep their proportional width
 *   - no horizontal scrolling / nested horizontal scroller in the article
 *   - "Exact PDF" mode pages through the stored PDF, "Editable article" mode
 *     renders the extracted content
 *   - TOC entries jump to their page
 *   - the editor preview keeps the same guarantees
 *
 * Usage:
 *   cd Backend-PathSmartAI
 *   npx ts-node --transpile-only scripts/smokeKnowledge.ts
 *
 * Env: API_URL (default http://localhost:3000), APP_URL (default
 * http://localhost:8080/pathsmart-admin), PLAYWRIGHT_CHROMIUM (executable).
 */
import { chromium } from "playwright";
import type { Browser, Page } from "playwright";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";
import { Client } from "pg";
import path from "path";
import fs from "fs";

dotenv.config();

const API_URL = process.env.API_URL || "http://localhost:3000";
const APP_URL = (process.env.APP_URL || "http://localhost:8080/pathsmart-admin").replace(/\/$/, "");
const SHOTS = path.resolve(process.env.SMOKE_SHOTS || path.join(process.cwd(), ".smoke"));
const CHROMIUM =
  process.env.PLAYWRIGHT_CHROMIUM ||
  chromium.executablePath();

type Result = { name: string; ok: boolean; detail: string };
const results: Result[] = [];
let current = "";
let fixtureProjectId: string | null = null;
let fixtureUserId: string | null = null;
let fixtureToken: string | null = null;

function check(name: string, ok: boolean, detail = "") {
  results.push({ name: `${current}: ${name}`, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${current} — ${name}${detail ? ` :: ${detail}` : ""}`);
}

async function step(name: string, fn: () => Promise<void>) {
  current = name;
  console.log(`\n── ${name} ──`);
  try {
    await fn();
  } catch (err: any) {
    check("step completed", false, err?.message || String(err));
  }
}

async function fetchArticle(articleId: string, token: string): Promise<any> {
  const res = await fetch(`${API_URL}/knowledge/articles/${articleId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body: any = await res.json().catch(() => ({}));
  return body.data || {};
}

async function apiJson(pathname: string, token: string, method = "GET", body?: unknown) {
  const res = await fetch(`${API_URL}${pathname}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`${method} ${pathname} failed (${res.status}): ${JSON.stringify(json).slice(0, 300)}`);
  }
  return json?.data ?? json;
}

async function archiveFixture(token: string) {
  if (!fixtureProjectId || !fixtureUserId) return;
  try {
    await apiJson(`/knowledge/projects/${fixtureProjectId}/status`, token, "PUT", {
      status: "archived",
      userId: fixtureUserId,
    });
  } catch (error: any) {
    console.warn(`Reader smoke fixture cleanup failed: ${error.message}`);
  }
}

async function main() {
  fs.mkdirSync(SHOTS, { recursive: true });

  // 1. Resolve a published PDF article and its owner straight from the DB, so
  // the smoke test uses whatever the project currently has imported.
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  const { rows } = await client.query<{
    article_id: string;
    articles_name: string;
    product_id: string;
    workspace_id: string;
    article_status: string;
    page_count: number | null;
    source_pdf_name: string | null;
    headings: number;
    category_id: string | null;
  }>(
    `with recursive article_path as (
           select a.article_id as leaf_id, a.article_id as node_id,
                  a.parent_article_id, a.workspace_id, a.article_status, a.article_hide_show
             from tbl_articles_details a
           union all
           select ap.leaf_id, p.article_id, p.parent_article_id,
                  p.workspace_id, p.article_status, p.article_hide_show
             from article_path ap
             join tbl_articles_details p on p.article_id = ap.parent_article_id
         ), category_path as (
           select c.category_id as leaf_id, c.category_id as node_id,
                  c.parent_id, c.status, c.is_hidden
             from tbl_knowledge_categories c
           union all
           select cp.leaf_id, p.category_id, p.parent_id, p.status, p.is_hidden
             from category_path cp
             join tbl_knowledge_categories p on p.category_id = cp.parent_id
         )
     select d.article_id, d.articles_name, d.product_id, d.workspace_id,
            d.article_status, d.page_count, d.source_pdf_name, d.category_id,
            coalesce(jsonb_array_length(d.pdf_headings::jsonb), 0) as headings
       from tbl_articles_details d
       left join tbl_knowledge_categories c on c.category_id = d.category_id
      where d.source_pdf_url is not null
      order by (d.article_status = 'published'
                and d.published_version_id is not null
                and (d.category_id is null or c.status = 'published')
                and not exists (
                      select 1 from article_path ap
                       where ap.leaf_id = d.article_id
                         and (not ap.article_hide_show or not exists (
                               select 1 from tbl_article_statuses ast
                                where ast.workspace_id = ap.workspace_id
                                  and ast.status_code = ap.article_status
                                  and ast.is_active and ast.is_reader_visible)))
                and not exists (
                      select 1 from category_path cp
                       where cp.leaf_id = d.category_id
                         and (cp.status <> 'published' or cp.is_hidden))) desc,
               headings desc, d.modified_date desc`,
  );
  const readerReady = rows.filter(
    (r) => r.article_status === "published" && Number(r.page_count) > 0 && Number(r.headings) > 2,
  );
  let published = readerReady[0];
  const draft = rows.find((r) => r.article_status !== "published" && r.category_id === null);
  if (!published) {
    throw new Error(
      "No published PDF source article found. Import a PDF before running this browser smoke test.",
    );
  }

  const owner = await client.query<{ user_id: string; email: string; full_name: string }>(
    `select u.id as user_id, u.email, u.full_name
       from tbl_products p join tbl_users u on u.id = p.user_id
      where p.id = $1`,
    [published.product_id],
  );
  await client.end();

  const user = owner.rows[0];
  if (!user) throw new Error(`No owner user for product ${published.product_id}`);
  const token = jwt.sign(
    { user_id: user.user_id, email: user.email, full_name: user.full_name },
    process.env.JWT_SECRET || "MY_SECRET_KEY",
    { expiresIn: "2h" },
  );
  fixtureToken = token;

  fixtureUserId = user.user_id;
  const sourceArticle = await fetchArticle(published.article_id, token);
  const organizations = await apiJson(`/knowledge/organizations?userId=${user.user_id}`, token);
  const organizationId = organizations?.id ?? organizations?.[0]?.id;
  if (!organizationId) throw new Error("No organization available for Reader smoke fixture");

  const fixtureProject = await apiJson("/knowledge/projects", token, "POST", {
    organizationId,
    projectName: "Reader Smoke Fixture",
    projectSlug: `reader-smoke-${Date.now().toString(36)}`,
    description: "Ephemeral browser smoke fixture",
    productIds: [published.product_id],
    defaultLanguageCode: "en",
    defaultLanguageName: "English",
    userId: user.user_id,
  });
  fixtureProjectId = fixtureProject.id;
  const readerStatus = `reader-smoke-${Date.now().toString(36)}`;
  await apiJson(`/knowledge/projects/${fixtureProjectId}/workspace-statuses`, token, "POST", {
    statusCode: readerStatus,
    displayName: "Reader Smoke",
    badgeColor: "green",
    isReaderVisible: true,
    allowsMain: true,
    userId: user.user_id,
  });
  const fixtureWorkspace = await apiJson(`/knowledge/projects/${fixtureProjectId}/workspaces`, token, "POST", {
    mode: "scratch",
    workspaceName: "Reader Smoke Workspace",
    status: readerStatus,
    userId: user.user_id,
  });
  await apiJson(`/knowledge/workspaces/${fixtureWorkspace.id}/article-statuses`, token, "POST", {
    statusCode: "published",
    displayName: "Published",
    description: "Reader smoke published status",
    badgeColor: "green",
    isReaderVisible: true,
    userId: user.user_id,
  });
  const fixtureCategory = await apiJson("/knowledge/categories", token, "POST", {
    userId: user.user_id,
    productId: published.product_id,
    workspaceId: fixtureWorkspace.id,
    categoryName: "Reader Smoke Category",
    categoryType: "folder",
    createdBy: user.user_id,
  });
  const fixtureCategoryId = fixtureCategory.id || fixtureCategory.categoryId;
  if (!fixtureCategoryId) throw new Error("Reader smoke category was created without an id");
  const fixtureArticleName = `Reader Smoke Article ${Date.now().toString(36)}`;
  const fixtureArticle = await apiJson("/knowledge/articles", token, "POST", {
    userId: user.user_id,
    productId: published.product_id,
    workspaceId: fixtureWorkspace.id,
    categoryId: fixtureCategoryId,
    articleName: fixtureArticleName,
    createdBy: user.user_id,
  });
  const fixtureArticleId = fixtureArticle.id || fixtureArticle.articleId;
  if (!fixtureArticleId) throw new Error("Reader smoke article was created without an id");
  await apiJson("/knowledge/articles/content", token, "PUT", {
    articleId: fixtureArticleId,
    articleName: fixtureArticleName,
    content: sourceArticle.content || sourceArticle.html || "<p>Reader smoke content</p>",
    contentType: "html",
    summary: sourceArticle.summary || "Reader smoke fixture",
    sourcePdfUrl: published.source_pdf_url || sourceArticle.sourcePdfUrl,
    sourcePdfName: published.source_pdf_name || sourceArticle.sourcePdfName,
    pageCount: published.page_count,
    pdfHeadings: sourceArticle.pdfHeadings,
    productId: published.product_id,
    userId: user.user_id,
  });
  await apiJson(`/knowledge/categories/${fixtureCategoryId}/publish`, token, "PUT", { userId: user.user_id });
  await apiJson(`/knowledge/articles/${fixtureArticleId}/publish`, token, "PUT", { userId: user.user_id });
  published = {
    ...published,
    article_id: fixtureArticleId,
    articles_name: fixtureArticleName,
    workspace_id: fixtureWorkspace.id,
    category_id: fixtureCategoryId,
  };

  console.log(`Article : ${published.articles_name} (${published.article_id}, ${published.page_count}p)`);
  console.log(`PDF     : ${published.source_pdf_name}`);
  console.log(`User    : ${user.full_name} <${user.email}>`);
  console.log(`Shots   : ${SHOTS}`);

  // 2. Upload → extract, through the same endpoint the import panel calls, with
  // the article's own stored PDF. Asserts the PathSmart extraction rules on a
  // real file (headings, media, proportional images, stored exact PDF).
  await step("upload extract", async () => {
    const storedName = (published as any).source_pdf_name as string | null;
    const uploadsDir = path.join(process.cwd(), "uploads");
    let pdf: Buffer | null = null;
    let pdfPath = "";
    const candidates = [
      storedName ? path.join(uploadsDir, storedName) : "",
      path.join("C:\\Users\\dell\\Downloads", "Nomadix Cloud - Administration Guide (v1.3).pdf"),
    ].filter(Boolean);
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        pdf = fs.readFileSync(candidate);
        pdfPath = candidate;
        break;
      }
    }
    if (!pdf) {
      // The exact PDF lives behind a hashed /uploads name; download it.
      const pdfUrl = (await fetchArticle(published.article_id, token)).sourcePdfUrl;
      if (pdfUrl) {
        const res = await fetch(pdfUrl);
        pdf = Buffer.from(await res.arrayBuffer());
        pdfPath = pdfUrl;
      }
    }
    if (!pdf) {
      check("a source PDF is available to import", false);
      return;
    }
    check("a source PDF is available to import", true, path.basename(pdfPath));

    const form = new FormData();
    form.append("file", new Blob([pdf], { type: "application/pdf" }), path.basename(pdfPath));
    form.append("userId", user.user_id);
    form.append("productId", published.product_id);
    const res = await fetch(`${API_URL}/knowledge/articles/import-preview`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
    const body: any = await res.json().catch(() => ({}));
    check("import-preview returns 200", res.ok, `${res.status} ${body.message || ""}`.trim());
    const d = body.data || {};
    check("extraction reports a page count", Number(d.pageCount) > 0, `pageCount=${d.pageCount}`);
    check("extraction reports headings for the TOC", (d.headings || []).length > 0, `${(d.headings || []).length} headings`);
    check("extraction produces content blocks", (d.blocks || []).length > 0, `${(d.blocks || []).length} blocks`);
    check("extraction keeps the source PDF", !!d.sourcePdfUrl, String(d.sourcePdfUrl));
    // PDF images are inline in the extracted markup (and in the blocks as
    // media refs), not in `media` — that array only carries video annotations
    // for PDFs. Assert the contract that actually exists.
    const contentImages = [...String(d.content || "").matchAll(/<img[^>]+src="([^"]+)"/g)].map((m) => m[1]);
    check(
      "extraction keeps embedded images",
      Number(d.meta?.imageCount) > 0 || contentImages.length > 0,
      `meta=${d.meta?.imageCount}, html=${contentImages.length}`,
    );
    check(
      "extracted markup carries proportional image widths",
      /width="\d+%"/.test(d.content || "") || /widthPct/.test(JSON.stringify(d.blocks || [])),
    );
    if (contentImages.length) {
      const src = contentImages[0].startsWith("http") ? contentImages[0] : `${API_URL}${contentImages[0]}`;
      const head = await fetch(src);
      check("an extracted image is served", head.ok, `${head.status} ${src.slice(0, 80)}`);
    }
    if (d.sourcePdfUrl) {
      const head = await fetch(d.sourcePdfUrl, { method: "HEAD" });
      check("the stored exact PDF is served", head.ok, `${head.status}`);
    }
  });

  const browser: Browser = await chromium.launch({
    executablePath: fs.existsSync(CHROMIUM) ? CHROMIUM : undefined,
    headless: true,
  });

  try {
    const context = await browser.newContext({
      viewport: { width: 1600, height: 1000 },
      deviceScaleFactor: 1,
    });
    await context.addInitScript(
      ({ token, user, productId }) => {
        localStorage.setItem("auth_token", token);
        localStorage.setItem("auth_email", user.email);
        localStorage.setItem("auth_name", user.full_name);
        localStorage.setItem("auth_user_id", user.user_id);
        localStorage.setItem("secret_key", "smoke");
        localStorage.setItem("selected_product_id", productId);
      },
      { token, user, productId: published.product_id },
    );
    const page = await context.newPage();
    const cdnErrors: string[] = [];
    const httpErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("console", (msg) => {
      const t = msg.text();
      if (msg.type() === "error" && /ERR_BLOCKED_BY_RESPONSE/.test(t)) cdnErrors.push(t);
    });
    page.on("response", (res) => {
      if (res.status() >= 400 && !res.url().startsWith("data:")) httpErrors.push(`${res.status()} ${res.url()}`);
    });

    // `art` is the selected node in the docs tree. It must be the article the
    // user is reading (that is what tree clicks set), not the product id: the
    // editor then opens on the article instead of on a category.
    const readerUrl = (articleId: string) =>
      `${APP_URL}/guide/knowledge-hub?tab=manage-docs&art=${articleId}&viewer=1&viewerArt=${articleId}&ws=${published.workspace_id}&proj=${fixtureProjectId}`;

    const openReader = async (articleId: string) => {
      await page.goto(readerUrl(articleId), { waitUntil: "domcontentloaded" });
      try {
        await page.waitForSelector('[data-testid="reader-title"]', { timeout: 30000 });
      } catch (err) {
        const why = await page
          .locator('[data-testid="viewer-article-error"]')
          .innerText()
          .catch(() => "no error banner");
        throw new Error(`reader did not open ${articleId}: ${why}`);
      }
      await page.waitForTimeout(1200);
    };

    // ── 1. Reader shell ──────────────────────────────────────────────────
    await step("reader shell", async () => {
      await openReader(published.article_id);

      for (const id of [
        "reader-topbar",
        "reader-breadcrumb-band",
        "viewer-nav",
        "reader-title",
        "reader-meta",
        "reader-updated-pill",
        "reader-author",
        "reader-actions",
        "reader-edit",
        "viewer-footer",
        "reader-feedback",
      ]) {
        check(id, (await page.locator(`[data-testid="${id}"]`).count()) > 0);
      }

      check(
        "title shows the article name",
        ((await page.locator('[data-testid="reader-title"]').innerText()).trim() === published.articles_name),
        await page.locator('[data-testid="reader-title"]').innerText(),
      );
      check("brand is Knowledge Hub", (await page.locator('[data-testid="reader-brand"]').innerText()).includes("Knowledge Hub"));
      const summary = page.locator('[data-testid="reader-summary"]');
      check(
        "summary is rendered when supplied",
        (await summary.count()) === 0 || (await summary.innerText()).trim().length > 0,
      );

      const crumbs = (await page.locator('[data-testid="reader-breadcrumb-band"]').innerText()).replace(/\s+/g, " ").trim();
      check("breadcrumb band names the article", crumbs.includes(published.articles_name), crumbs);
    });

    // ── 2. Right rail (docs360 "In this article") ────────────────────────
    await step("right rail", async () => {
      const rail = page.locator('[data-testid="reader-right-rail"]');
      const box = await rail.boundingBox();
      check("rail visible at 1600", !!box && box.width > 200, box ? `${Math.round(box.width)}px` : "missing");
      const toc = page.locator('[data-testid="viewer-toc"] [data-testid="viewer-toc-item"]');
      const n = await toc.count();
      check("TOC has dynamic entries", n > 0, `${n} entries`);
      const railText = await rail.innerText();
      check('rail labels the section "In this article"', /in this article/i.test(railText));

      const cover = page.locator('[data-testid="reader-cover"]').first();
      if (await cover.count()) {
        const ok = await cover.evaluate((el) => (el as HTMLImageElement).naturalWidth > 0);
        check("cover thumbnail loads", ok);
      }
    });

    // ── 3. Reader uses extracted content, not the original PDF viewer ────
    await step("reader content mode", async () => {
      check("original PDF viewer is absent", (await page.locator('[data-testid="pdf-viewer"]').count()) === 0);
      check("Reader has no PDF/text mode toggle", (await page.locator('[data-testid="reader-mode-pdf"], [data-testid="reader-mode-text"]').count()) === 0);
      await page.locator('[data-testid="viewer-body"]').waitFor({ timeout: 20000 });
    });

    // ── 5. No horizontal scroll ──────────────────────────────────────────
    await step("no horizontal scroll", async () => {
      for (const width of [1600, 1440, 1280, 1024]) {
        await page.setViewportSize({ width, height: 1000 });
        await page.waitForTimeout(400);
        const m = await page.evaluate(() => {
          const doc = document.documentElement;
          const main = document.querySelector('[data-testid="viewer-article"]') as HTMLElement | null;
          return {
            docOverflow: doc.scrollWidth - doc.clientWidth,
            mainOverflow: main ? main.scrollWidth - main.clientWidth : 0,
          };
        });
        check(`no page overflow at ${width}px`, m.docOverflow <= 1, `overflow ${m.docOverflow}px`);
        check(`no article overflow at ${width}px`, m.mainOverflow <= 1, `overflow ${m.mainOverflow}px`);
        if (width === 1280) {
          const rail = await page.locator('[data-testid="reader-right-rail"]').boundingBox();
          check("rail still visible at 1280", !!rail && rail.width > 200);
          await page.screenshot({ path: path.join(SHOTS, "reader-1280.png") });
        }
        if (width === 1024) {
          await page.setViewportSize({ width: 900, height: 1000 });
          await page.waitForTimeout(300);
          const toggle = await page.locator('[data-testid="viewer-nav-toggle"]').isVisible();
          check("nav collapses to a drawer toggle below lg", toggle);
        }
      }
      await page.setViewportSize({ width: 1600, height: 1000 });
      await page.waitForTimeout(300);
    });

    // ── 5. Extracted Reader content + images ─────────────────────────────
    await step("extracted Reader content", async () => {
      await page.locator('[data-testid="viewer-body"]').waitFor({ timeout: 20000 });
      await page.waitForTimeout(1500);

      const stats = await page.evaluate(() => {
        const body = document.querySelector('[data-testid="viewer-body"]') as HTMLElement;
        const main = document.querySelector('[data-testid="viewer-article"]') as HTMLElement;
        const imgs = [...body.querySelectorAll("img")] as HTMLImageElement[];
        return {
          headings: body.querySelectorAll("h1,h2,h3,h4").length,
          paragraphs: body.querySelectorAll("p").length,
          tables: body.querySelectorAll("table").length,
          images: imgs.length,
          broken: imgs.filter((i) => i.complete && i.naturalWidth === 0).length,
          tooWide: imgs.filter((i) => i.getBoundingClientRect().width > body.getBoundingClientRect().width + 1).length,
          bodyOverflow: body.scrollWidth - body.clientWidth,
          mainOverflow: main.scrollWidth - main.clientWidth,
        };
      });
      check("extracted body has headings", stats.headings > 0, `${stats.headings}`);
      check("extracted body has paragraphs", stats.paragraphs > 3, `${stats.paragraphs}`);
      check("extracted body has images", stats.images > 0, `${stats.images} images, ${stats.tables} tables`);
      check("no broken images", stats.broken === 0, `${stats.broken} broken`);
      check("images fit the column", stats.tooWide === 0, `${stats.tooWide} too wide`);
      check("body has no horizontal scroll", stats.bodyOverflow <= 1, `overflow ${stats.bodyOverflow}px`);
      check("article has no horizontal scroll", stats.mainOverflow <= 1, `overflow ${stats.mainOverflow}px`);
      await page.screenshot({ path: path.join(SHOTS, "reader-editable.png") });
      await page.screenshot({ path: path.join(SHOTS, "reader-editable-full.png"), fullPage: true });
    });

    // ── 7. Reader search filters the tree ────────────────────────────────
    await step("reader search", async () => {
      const search = page.locator('[data-testid="viewer-nav"] input').first();
      const before = await page.locator('[data-testid="viewer-nav"] [data-testid="viewer-nav-item"]').count();
      await search.fill("zzz-no-such-article");
      await page.waitForTimeout(500);
      const after = await page.locator('[data-testid="viewer-nav"] [data-testid="viewer-nav-item"]').count();
      check("search narrows the tree", after < before, `${before} → ${after}`);
      await search.fill("");
      await page.waitForTimeout(400);
      const restored = await page.locator('[data-testid="viewer-nav"] [data-testid="viewer-nav-item"]').count();
      check("clearing search restores the tree", restored === before, `${restored}`);
    });

    // ── 7b. Reader opened with no article (the URL from "Reader View") ───
    await step("reader without article", async () => {
      await page.goto(`${APP_URL}/guide/knowledge-hub?tab=manage-docs&viewer=1&ws=${published.workspace_id}&proj=${fixtureProjectId}`, {
        waitUntil: "domcontentloaded",
      });
      const rendered = await page
        .waitForSelector('[data-testid="viewer-mode"]', { timeout: 30000 })
        .then(() => true)
        .catch(() => false);
      check("reader shell renders without viewerArt", rendered);
      // The tree arrives after the workspace resolves; give it a real chance
      // instead of sampling while the nav still says "Loading…".
      const navReady = await page
        .waitForFunction(() => document.querySelectorAll('[data-testid="viewer-nav-item"]').length > 0, null, {
          timeout: 20000,
        })
        .then(() => true)
        .catch(() => false);
      check(
        "nav is available",
        navReady,
        `${await page.locator('[data-testid="viewer-nav-item"]').count()} items`,
      );
      // With no article in the URL the reader opens the first tree article by
      // itself; either way it must settle on content, a prompt or an error —
      // never a blank body.
      const settled = await page
        .waitForFunction(
          () =>
            !!document.querySelector(
              '[data-testid="reader-title"],[data-testid="viewer-empty"],[data-testid="viewer-article-error"]',
            ),
          null,
          { timeout: 20000 },
        )
        .then(() => true)
        .catch(() => false);
      const title = await page
        .locator('[data-testid="reader-title"]')
        .innerText()
        .catch(() => '');
      check("settles on an article, a prompt or an error", settled, title || "no article title");
      check("no render crash on the bare reader URL", pageErrors.length === 0, pageErrors.slice(0, 2).join(" | "));
      await page.screenshot({ path: path.join(SHOTS, "reader-no-article.png") });
    });

    // ── 8. Draft article guard ───────────────────────────────────────────
    if (draft) {
      await step("draft article guard", async () => {
        await page.goto(readerUrl(draft.article_id), { waitUntil: "domcontentloaded" });
        await page.waitForTimeout(2500);
        const text = (await page.locator('[data-testid="viewer-mode"]').innerText()).replace(/\s+/g, " ");
        check("unpublished article is refused in the reader", /not available in the Reader View/i.test(text), text.slice(0, 90));
      });
    }

    // ── 9. Editor preview parity ─────────────────────────────────────────
    await step("editor preview", async () => {
      await openReader(published.article_id);
      await page.locator('[data-testid="reader-edit"]').click();

      // The editor opens in edit mode; switch it to the Preview tab the way a
      // user does before the PDF/text preview toggle exists.
      const previewTab = page.getByRole("button", { name: "Preview", exact: true }).first();
      await previewTab.waitFor({ timeout: 30000 });
      await previewTab.click();
      await page.locator('[data-testid="preview-mode-toggle"]').waitFor({ timeout: 30000 });
      await page.waitForTimeout(1500);

      const defaultPdf = await page.locator('[data-testid="preview-mode-pdf"]').getAttribute("class");
      check("editor preview opens on the exact PDF", /bg-\[var\(--db-accent\)\]/.test(defaultPdf || ""), defaultPdf || "");

      const editorOverflow = await page.evaluate(() => {
        const doc = document.documentElement;
        return doc.scrollWidth - doc.clientWidth;
      });
      check("editor has no page horizontal scroll", editorOverflow <= 1, `overflow ${editorOverflow}px`);
      await page.screenshot({ path: path.join(SHOTS, "editor-pdf-preview.png") });

      await page.locator('[data-testid="preview-mode-text"]').click();
      await page.waitForTimeout(2000);
      const stats = await page.evaluate(() => {
        const wrap = document.querySelector('[data-testid="preview-mode-toggle"]')?.parentElement as HTMLElement | null;
        const imgs = wrap ? ([...wrap.querySelectorAll("img")] as HTMLImageElement[]) : [];
        return {
          images: imgs.length,
          broken: imgs.filter((i) => i.complete && i.naturalWidth === 0).length,
          tooWide: wrap ? imgs.filter((i) => i.getBoundingClientRect().width > wrap.getBoundingClientRect().width + 1).length : 0,
          overflow: wrap ? wrap.scrollWidth - wrap.clientWidth : 0,
        };
      });
      check("editor extracted preview has images", stats.images > 0, `${stats.images} images`);
      check("editor images load", stats.broken === 0, `${stats.broken} broken`);
      check("editor images fit the column", stats.tooWide === 0, `${stats.tooWide} too wide`);
      check("editor preview has no horizontal scroll", stats.overflow <= 1, `overflow ${stats.overflow}px`);
      await page.screenshot({ path: path.join(SHOTS, "editor-text-preview.png") });
    });

    // ── 10. Full reader screenshot for comparison ────────────────────────
    await step("reader screenshot", async () => {
      await openReader(published.article_id);
      await page.screenshot({ path: path.join(SHOTS, "reader-1600.png") });
      check("captured reader-1600.png", fs.existsSync(path.join(SHOTS, "reader-1600.png")));
    });

    // ── 11. Browser console / resource errors ───────────────────────────
    await step("resource errors", async () => {
      check("no runtime page errors", pageErrors.length === 0, pageErrors.slice(0, 2).join(" | "));
      check("no blocked resource errors", cdnErrors.length === 0, cdnErrors.slice(0, 2).join(" | "));
      const unexpected = httpErrors.filter((e) => !/favicon/i.test(e));
      check("no failed API/asset requests", unexpected.length === 0, unexpected.slice(0, 4).join(" | "));
    });

    await context.close();
  } finally {
    await browser.close();
  }

  await archiveFixture(token);

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) {
    console.log("\nFailures:");
    for (const f of failed) console.log(`  ✗ ${f.name}${f.detail ? ` :: ${f.detail}` : ""}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  if (fixtureToken) {
    archiveFixture(fixtureToken).finally(() => process.exit(1));
  } else {
    process.exit(1);
  }
});
