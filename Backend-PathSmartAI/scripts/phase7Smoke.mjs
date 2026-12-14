/**
 * Non-destructive Phase 7 smoke gate.
 * Runs against the compiled Express app without starting server.ts or mutating
 * the database. Authenticated and tenant tests require a separate fixture.
 */
import http from "node:http";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const app = require("../dist/app.js").default;

const checks = [];
const check = (name, ok, detail = "") => {
  checks.push(ok);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
};

const request = (port, pathname, options = {}, body) => new Promise((resolve, reject) => {
  const req = http.request({ port, path: pathname, ...options }, (res) => {
    let data = "";
    res.setEncoding("utf8");
    res.on("data", (chunk) => { data += chunk; });
    res.on("end", () => resolve({ status: res.statusCode, body: data }));
  });
  req.on("error", reject);
  if (body) req.write(body);
  req.end();
});

const server = app.listen(0, async () => {
  const port = server.address().port;
  try {
    const health = await request(port, "/health");
    check("health endpoint", health.status === 200, `status ${health.status}`);

    for (const route of ["/knowledge/projects", "/products/lists/test", "/assets", "/shared-components"]) {
      const result = await request(port, route);
      check(`unauthenticated ${route} is rejected`, result.status === 401, `status ${result.status}`);
    }

    const malformedLogin = await request(port, "/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
    }, "{}");
    check("malformed login is validated", malformedLogin.status === 400, `status ${malformedLogin.status}`);
  } catch (error) {
    check("smoke harness", false, error.message);
  } finally {
    server.close(() => process.exitCode = checks.every(Boolean) ? 0 : 1);
  }
});
