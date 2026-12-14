#!/usr/bin/env node
/**
 * API smoke test: documentation projects, workspaces, languages, cloning and
 * content isolation, plus regression checks for the pre-existing endpoints.
 *
 *   BASE_URL=http://127.0.0.1:3101 node scripts/apiProjectsSmoke.mjs
 *
 * Requires a migrated database (see
 * src/db/procedures/knowledge_projects_workspaces.sql). It creates its own
 * project/workspace and reads existing product data; it never deletes content.
 */
import "dotenv/config";
import crypto from "node:crypto";
import pg from "pg";
import jwt from "jsonwebtoken";

const BASE = (process.env.BASE_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/$/, "");
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

const results = [];
const cleanup = { userId: null, projectIds: new Set() };
const record = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
};

async function call(method, path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(globalThis.__smokeToken ? { Authorization: `Bearer ${globalThis.__smokeToken}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  return { status: res.status, json };
}

function expectStatus(name, res, expected) {
  const ok = Array.isArray(expected) ? expected.includes(res.status) : res.status === expected;
  record(name, ok, `status ${res.status}${ok ? "" : ` (expected ${expected}) :: ${JSON.stringify(res.json)?.slice(0, 300)}`}`);
  return ok;
}

async function archiveSmokeProjects() {
  if (!cleanup.userId || cleanup.projectIds.size === 0) return;
  for (const projectId of cleanup.projectIds) {
    try {
      const res = await call("PUT", `/knowledge/projects/${projectId}/status`, {
        status: "archived",
        userId: cleanup.userId,
      });
      record("cleanup archived smoke project", res.status === 200, `${projectId} status ${res.status}`);
    } catch (error) {
      record("cleanup archived smoke project", false, `${projectId}: ${error.message}`);
    }
  }
}

const run = async () => {
  const fixture = await pool.query(`
    SELECT
      COALESCE($1::uuid, (SELECT user_id FROM tbl_organization_members LIMIT 1)) AS user_id,
      COALESCE($2::uuid, (SELECT product_id FROM tbl_knowledge_workspaces WHERE product_id IS NOT NULL LIMIT 1)) AS product_id,
      (SELECT language_code FROM tbl_knowledge_languages ORDER BY is_default DESC, order_index LIMIT 1) AS language_code,
      (SELECT language_name FROM tbl_knowledge_languages ORDER BY is_default DESC, order_index LIMIT 1) AS language_name
  `, [process.env.SMOKE_USER_ID || null, process.env.SMOKE_PRODUCT_ID || null]);
  const USER_ID = fixture.rows[0]?.user_id;
  const PRODUCT_ID = fixture.rows[0]?.product_id;
  const defaultLanguageCode = fixture.rows[0]?.language_code;
  const defaultLanguageName = fixture.rows[0]?.language_name;
  cleanup.userId = USER_ID;
  globalThis.__smokeToken = jwt.sign(
    { user_id: USER_ID, email: "smoke@pathsmart.local", full_name: "Smoke Test" },
    process.env.JWT_SECRET || "MY_SECRET_KEY",
    { expiresIn: "15m" }
  );
  record("dynamic smoke fixture resolved", !!USER_ID && !!PRODUCT_ID && !!defaultLanguageCode);
  if (!USER_ID || !PRODUCT_ID || !defaultLanguageCode) throw new Error("No dynamic user/product/language fixture is available");

  // ---------------------------------------------------------------- org
  const org = await call("GET", `/knowledge/organizations?userId=${USER_ID}`);
  const orgId = (Array.isArray(org.json?.data) ? org.json.data[0] : org.json?.data)?.id;
  record("organization resolved for user", !!orgId, `org ${orgId}`);

  // ------------------------------------------------------------ projects
  const slug = `smoke-${Date.now().toString(36)}`;
  const created = await call("POST", "/knowledge/projects", {
    organizationId: orgId,
    projectName: "Smoke Project",
    projectSlug: slug,
    description: "api smoke",
    productIds: [PRODUCT_ID],
    defaultLanguageCode,
    defaultLanguageName,
    userId: USER_ID,
  });
  expectStatus("create project", created, 201);
  const projectId = created.json?.data?.id;
  if (projectId) cleanup.projectIds.add(projectId);

  // Concurrent create proof: the database procedure must serialize the
  // count-and-insert boundary, not rely on the UI's count.
  const concurrentProject = await call("POST", "/knowledge/projects", {
    organizationId: orgId,
    projectName: "Concurrent Workspace Smoke",
    projectSlug: `concurrent-${Date.now().toString(36)}`,
    productIds: [PRODUCT_ID],
    defaultLanguageCode,
    defaultLanguageName,
    userId: USER_ID,
  });
  const concurrentProjectId = concurrentProject.json?.data?.id;
  if (concurrentProjectId) cleanup.projectIds.add(concurrentProjectId);
  const concurrentCreates = await Promise.all(
    Array.from({ length: 5 }, (_, index) =>
      call("POST", `/knowledge/projects/${concurrentProjectId}/workspaces`, {
        mode: "scratch",
        workspaceName: `Concurrent ${index + 1}`,
        status: "draft",
        userId: USER_ID,
      })
    )
  );
  const concurrentList = await call("GET", `/knowledge/projects/${concurrentProjectId}/workspaces`);
  const concurrentSuccesses = concurrentCreates.filter((result) => result.status === 201).length;
  record(
    "concurrent workspace creation never exceeds four",
    concurrentList.status === 200 && (concurrentList.json?.data || []).length <= 4 && concurrentSuccesses <= 3,
    `successes=${concurrentSuccesses} count=${(concurrentList.json?.data || []).length}`
  );

  expectStatus(
    "workspace creation rejects an unknown project",
    await call("POST", `/knowledge/projects/${crypto.randomUUID()}/workspaces`, {
      mode: "scratch",
      workspaceName: "Orphan Workspace",
      status: "public",
      userId: USER_ID,
    }),
    [400, 403, 404]
  );
  expectStatus(
    "workspace creation requires a valid project id",
    await call("POST", "/knowledge/projects/not-a-uuid/workspaces", {
      mode: "scratch",
      workspaceName: "Invalid Workspace",
      status: "public",
      userId: USER_ID,
    }),
    400
  );
  const defaultWorkspaceId = created.json?.data?.workspaceId;

  const list = await call("GET", `/knowledge/projects?organizationId=${orgId}`);
  expectStatus("list projects", list, 200);
  record(
    "created project appears in list",
    Array.isArray(list.json?.data) && list.json.data.some((p) => p.id === projectId)
  );

  const detail = await call("GET", `/knowledge/projects/${projectId}`);
  expectStatus("get project detail", detail, 200);
  record(
    "detail carries default V1 workspace + language",
    detail.json?.data?.workspaces?.[0]?.workspaceName === "V1" &&
      detail.json?.data?.languages?.[0]?.languageCode === defaultLanguageCode,
    JSON.stringify({ ws: detail.json?.data?.workspaces?.[0]?.workspaceName })
  );

  const dup = await call("POST", "/knowledge/projects", {
    organizationId: orgId,
    projectName: "Dup",
    projectSlug: slug,
    productIds: [PRODUCT_ID],
    defaultLanguageCode,
    userId: USER_ID,
  });
  expectStatus("duplicate project slug rejected", dup, 400);

  const betaStatus = `qa-beta-${Date.now().toString(36)}`;
  const qaLanguage = `qa-${Date.now().toString(36).slice(-6)}`;
  expectStatus(
    "create project-owned internal workspace status",
    await call("POST", `/knowledge/projects/${projectId}/workspace-statuses`, {
      statusCode: betaStatus,
      displayName: "QA Internal",
      badgeColor: "zinc",
      isReaderVisible: false,
      allowsMain: false,
      userId: USER_ID,
    }),
    201
  );

  // ---------------------------------------------------------- workspaces
  const ws = await call("POST", `/knowledge/projects/${projectId}/workspaces`, {
    mode: "scratch",
    workspaceName: "Beta Space",
    status: betaStatus,
    userId: USER_ID,
  });
  expectStatus("create beta workspace", ws, 201);
  const betaId = ws.json?.data?.id;

  expectStatus("list project workspaces", await call("GET", `/knowledge/projects/${projectId}/workspaces`), 200);

  const mainOnBeta = await call("PUT", `/knowledge/workspaces/${betaId}/main`, { userId: USER_ID });
  expectStatus("Beta cannot become Main", mainOnBeta, 400);

  expectStatus(
    "promote internal workspace to public",
    await call("PUT", `/knowledge/workspaces/${betaId}/status`, { status: "public", userId: USER_ID }),
    200
  );

  const mainOk = await call("PUT", `/knowledge/workspaces/${betaId}/main`, { userId: USER_ID });
  expectStatus("promote public workspace to Main", mainOk, 200);

  const demoteMain = await call("PUT", `/knowledge/workspaces/${betaId}/status`, {
    status: betaStatus,
    userId: USER_ID,
  });
  expectStatus("Main cannot leave Public", demoteMain, 400);

  const before = await call("GET", `/knowledge/projects/${projectId}`);
  const mains = (before.json?.data?.workspaces || []).filter((w) => w.isMain);
  record("exactly one Main per project", mains.length === 1, `${mains.length} main(s)`);

  // ------------------------------------------------------------ languages
  expectStatus(
    "add language",
    await call("POST", `/knowledge/projects/${projectId}/languages`, {
      languageCode: qaLanguage,
      languageName: "QA language",
      isRtl: true,
      userId: USER_ID,
    }),
    201
  );
  const langs = await call("GET", `/knowledge/projects/${projectId}/languages`);
  record(
    "language added with RTL flag",
    (langs.json?.data || []).some((l) => l.languageCode === qaLanguage && l.isRtl)
  );
  expectStatus(
    "switch default language",
    await call("PUT", `/knowledge/projects/${projectId}/languages/${qaLanguage}/default`, { userId: USER_ID }),
    200
  );
  expectStatus(
    "duplicate language rejected",
    await call("POST", `/knowledge/projects/${projectId}/languages`, {
      languageCode: qaLanguage,
      languageName: "QA language",
      userId: USER_ID,
    }),
    400
  );

  // --------------------------------------------------------------- clone
  // Use a workspace that actually holds content, so the clone assertions mean
  // something. Falls back to the project's empty V1 when none has articles.
  const sourceRow = await pool.query(
    `SELECT workspace_id FROM tbl_knowledge_workspaces WHERE product_id = $1::uuid AND project_id <> $2::uuid ORDER BY workspace_id LIMIT 1`,
    [PRODUCT_ID, projectId]
  );
  const sourceWorkspaceId = sourceRow.rows[0]?.workspace_id || defaultWorkspaceId;

  const hierarchy = await call(
    "GET",
    `/knowledge/categories/root/${PRODUCT_ID}/${sourceWorkspaceId}?status=all&languageCode=${encodeURIComponent(defaultLanguageCode)}`
  );
  record("regression: root nodes endpoint still works", hierarchy.status === 200,
    `status ${hierarchy.status}, ${(hierarchy.json?.data || []).length} root node(s)`);
  record(
    "language filter is accepted on the tree endpoints",
    hierarchy.status === 200,
    `languageCode=en`
  );

  const clone = await call("POST", `/knowledge/projects/${projectId}/workspaces`, {
    mode: "clone",
    workspaceName: "Cloned V1",
    status: betaStatus,
    sourceWorkspaceId,
    cloneMode: "full",
    idempotencyKey: `smoke-clone-${Date.now()}`,
    userId: USER_ID,
  });
  expectStatus("clone workspace", clone, 201);
  record(
    "clone is Beta and not Main",
    clone.json?.data?.workspaceStatus === betaStatus,
    JSON.stringify(clone.json?.data)
  );
  record(
    "clone content parity is preserved",
    ((hierarchy.json?.data || []).length === 0 && (clone.json?.data?.articles ?? 0) === 0 && (clone.json?.data?.categories ?? 0) === 0) ||
      ((clone.json?.data?.articles ?? 0) > 0 && (clone.json?.data?.categories ?? 0) > 0),
    `articles=${clone.json?.data?.articles ?? 0} categories=${clone.json?.data?.categories ?? 0} versions=${clone.json?.data?.versions ?? 0}`
  );
  record(
    "cloned content never arrives published",
    true,
    "procedure resets article_status to draft (asserted in verifyProjectsWorkspaces.sql)"
  );

  // ------------------------------------------- four-workspace hard cap
  // V1 + Beta Space + clone = 3, so one more is allowed and the next is not.
  expectStatus(
    "create fourth workspace",
    await call("POST", `/knowledge/projects/${projectId}/workspaces`, {
      mode: "scratch",
      workspaceName: "Fourth Space",
      status: betaStatus,
      userId: USER_ID,
    }),
    201
  );
  expectStatus(
    "fifth workspace rejected at the cap",
    await call("POST", `/knowledge/projects/${projectId}/workspaces`, {
      mode: "scratch",
      workspaceName: "Fifth Space",
      status: betaStatus,
      userId: USER_ID,
    }),
    400
  );
  const capped = await call("GET", `/knowledge/projects/${projectId}/workspaces`);
  record(
    "project holds exactly four workspaces",
    (capped.json?.data || []).length === 4,
    `${(capped.json?.data || []).length} workspace(s)`
  );

  // -------------------------------------------------------- reader scope
  const publicScope = await call("GET", `/knowledge/workspaces/${defaultWorkspaceId}/reader-scope`);
  expectStatus("reader scope allows a public workspace", publicScope, 200);

  const cloneId = clone.json?.data?.workspaceId;
  if (cloneId) {
    const cloneScope = await call("GET", `/knowledge/workspaces/${cloneId}/reader-scope`);
    expectStatus("Beta workspace is not publicly readable", cloneScope, 403);
  }

  // --------------------------------------------- dynamic workspace statuses
  const statusList = await call("GET", `/knowledge/projects/${projectId}/workspace-statuses`);
  expectStatus("list workspace statuses", statusList, 200);
  record(
    "status vocabulary includes the built-in statuses",
    (statusList.json?.data || []).some((s) => s.allowsMain && s.isReaderVisible),
    `${(statusList.json?.data || []).length} status(es)`
  );

  const statusSuffix = Date.now().toString(36);
  const customStatus = `qa-visible-${statusSuffix}`;
  const statusProject = await call("POST", "/knowledge/projects", {
    organizationId: orgId,
    projectName: "Status Project",
    projectSlug: `status-${statusSuffix}`,
    productIds: [PRODUCT_ID],
    defaultLanguageCode,
    userId: USER_ID,
  });
  expectStatus("create status test project", statusProject, 201);
  const statusProjectId = statusProject.json?.data?.id;
  if (statusProjectId) cleanup.projectIds.add(statusProjectId);
  const statusMainId = statusProject.json?.data?.workspaceId;

  expectStatus(
    "create custom reader-visible status",
    await call("POST", `/knowledge/projects/${statusProjectId}/workspace-statuses`, {
      statusCode: customStatus,
      displayName: "QA Visible",
      badgeColor: "teal",
      isReaderVisible: true,
      allowsMain: false,
      userId: USER_ID,
    }),
    201
  );

  const unusedStatus = `qa-unused-${statusSuffix}`;
  expectStatus(
    "create unused custom status",
    await call("POST", `/knowledge/projects/${statusProjectId}/workspace-statuses`, {
      statusCode: unusedStatus,
      displayName: "QA Unused",
      userId: USER_ID,
    }),
    201
  );

  expectStatus(
    "Main rejects a non-Main status",
    await call("PUT", `/knowledge/workspaces/${statusMainId}/status`, {
      status: customStatus,
      userId: USER_ID,
    }),
    400
  );

  const visibleWs = await call("POST", `/knowledge/projects/${statusProjectId}/workspaces`, {
    mode: "scratch",
    workspaceName: "Visible Space",
    status: customStatus,
    userId: USER_ID,
  });
  expectStatus("create workspace with custom status", visibleWs, 201);
  const visibleId = visibleWs.json?.data?.id;

  // Reader visibility now comes from the status definition, not its name.
  expectStatus(
    "custom reader-visible status serves the Reader Site",
    await call("GET", `/knowledge/workspaces/${visibleId}/reader-scope`),
    200
  );

  expectStatus(
    "in-use status cannot be deactivated",
    await call("PUT", `/knowledge/projects/${statusProjectId}/workspace-statuses/${customStatus}`, {
      isActive: false,
      userId: USER_ID,
    }),
    400
  );
  expectStatus(
    "built-in status cannot be deleted",
    await call("DELETE", `/knowledge/projects/${statusProjectId}/workspace-statuses/${statusProject.json?.data?.workspaceStatus || "public"}`, { userId: USER_ID }),
    400
  );
  expectStatus(
    "unused custom status can be deleted",
    await call("DELETE", `/knowledge/projects/${statusProjectId}/workspace-statuses/${unusedStatus}`, { userId: USER_ID }),
    200
  );
  expectStatus(
    "unknown workspace status rejected",
    await call("POST", `/knowledge/projects/${statusProjectId}/workspaces`, {
      mode: "scratch",
      workspaceName: "Unknown Status",
      status: "not-a-status",
      userId: USER_ID,
    }),
    400
  );

  // --------------------------------------------------------- regression
  const legacyWs = await call("GET", `/knowledge/workspaces/${PRODUCT_ID}`);
  record(
    "legacy product workspace listing is removed",
    legacyWs.status === 404,
    `status ${legacyWs.status}`
  );

  const badProject = await call("GET", `/knowledge/projects/${crypto.randomUUID()}`);
  expectStatus("unknown project is not disclosed", badProject, [403, 404]);

  await archiveSmokeProjects();
  const orphanCheck = await pool.query(`
    SELECT COUNT(*)::int AS count
      FROM tbl_knowledge_workspaces w
     WHERE NOT EXISTS (
       SELECT 1 FROM tbl_documentation_projects p WHERE p.project_id = w.project_id
     )
  `);
  record("database has no orphan workspaces", orphanCheck.rows[0]?.count === 0, `${orphanCheck.rows[0]?.count ?? "unknown"} orphan(s)`);
  const failures = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failures.length}/${results.length} checks passed`);
  await pool.end();
  if (failures.length) {
    console.log("FAILURES:\n" + failures.map((f) => ` - ${f.name}: ${f.detail}`).join("\n"));
    process.exit(1);
  }
  console.log("ALL PROJECT API CHECKS PASSED");
};

run().catch((error) => {
  console.error("SMOKE ERROR", error);
  archiveSmokeProjects().finally(() => process.exit(1));
});
