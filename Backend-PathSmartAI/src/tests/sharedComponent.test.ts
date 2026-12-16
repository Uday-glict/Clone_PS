import assert from "assert";
import { SharedComponentRepository } from "../repositories/sharedComponent.repository";
import { SharedComponentService } from "../services/sharedComponent.service";

async function testListParsesOResult() {
  const fakePool = { query: async () => ({ rows: [{ o_result: { items: [{ component_id: "c1" }], pagination: { page: 1 } } }] }) };
  const repo = new SharedComponentRepository(fakePool as never);
  const res = await repo.list({ productId: "p", status: "all", page: 1, limit: 20 });
  assert.strictEqual(res.items[0].component_id, "c1");
  assert.strictEqual(res.pagination.page, 1);
}

async function testResolveContentReplacesAndSanitizes() {
  const fakeRepo = {
    getBySlug: async (productId: string, type: string, slug: string) => {
      assert.strictEqual(productId, "p1");
      if (type === "snippet" && slug === "hello") return { content_html: "<p>Hello</p>" };
      if (type === "custom-component" && slug === "hero") return { content_html: "<section>Hero</section>" };
      if (type === "custom-page" && slug === "about") return { content_html: "<article>About</article>" };
      if (type === "variable" && slug === "company") return { value_text: "Acme" };
      return null;
    },
    list: async () => ({ items: [], pagination: { page: 1 } }),
  };
  const svc = new SharedComponentService(fakeRepo as never);
  const out = await svc.resolveContent(
    "Start [[snippet:hello]] [[snippet:gone]] [[component:hero]] [[page:about]] {{variable.company}} {{variable.missing}}<script>alert(1)</script>",
    "p1"
  );
  assert.ok(out.includes("<p>Hello</p>"), "snippet placeholder replaced");
  assert.ok(out.includes("<section>Hero</section>"), "[[component:]] alias resolves via custom-component");
  assert.ok(out.includes("<article>About</article>"), "[[page:]] alias resolves via custom-page");
  assert.ok(out.includes("Acme"), "variable placeholder replaced");
  assert.ok(out.includes("shared-missing"), "missing placeholder rendered");
  assert.ok(!out.includes("<script>"), "script stripped by sanitize");
}

async function testPageRefsExpansionAndCycle() {
  const fakeRepo = {
    getBySlug: async (productId: string, type: string, slug: string) => {
      assert.strictEqual(productId, "p1");
      if (type === "snippet" && slug === "a") return { content_html: "<p>A</p>" };
      if (type === "template" && slug === "b") return { content_html: "<p>B</p>" };
      if (type === "custom-page" && slug === "combo")
        return { content_html: null, refs: [{ type: "snippet", slug: "a" }, { type: "template", slug: "b" }] };
      if (type === "custom-page" && slug === "loop")
        return { content_html: null, refs: [{ type: "custom-page", slug: "loop" }] };
      return null;
    },
    list: async () => ({ items: [], pagination: { page: 1 } }),
  };
  const svc = new SharedComponentService(fakeRepo as never);
  const combo = await svc.resolveContent("X [[page:combo]] Y", "p1");
  assert.ok(combo.includes("<p>A</p><p>B</p>"), "refs-only page expands refs in order");
  assert.ok(!combo.includes("shared-missing"), "no missing placeholder for resolvable refs");
  const looped = await Promise.race([
    svc.resolveContent("[[page:loop]]", "p1"),
    new Promise<never>((_, rej) =>
      setTimeout(() => rej(new Error("resolve hung (cycle not terminated)")), 5000)
    ),
  ]);
  assert.ok(looped.includes("shared-missing"), "self-referencing page terminates with missing placeholder");
}

async function testRemoveIssuesCallAndReturnsDeleted() {
  let seen: { text: string; params: unknown[] } | null = null;
  const fakePool = {
    query: async (text: string, params: unknown[]) => {
      seen = { text, params };
      return { rows: [] };
    },
  };
  const repo = new SharedComponentRepository(fakePool as never);
  const res = await repo.remove("c1", "u1");
  assert.deepStrictEqual(res, { deleted: true });
  assert.ok((seen as unknown as { text: string }).text.includes("sp_delete_shared_component"), "remove issues CALL sp_delete_shared_component");
  assert.deepStrictEqual((seen as unknown as { params: unknown[] }).params, ["c1", "u1"]);
}

async function testUpdateForwardsTags() {
  let seen: { text: string; params: unknown[] } | null = null;
  const fakePool = {
    query: async (text: string, params: unknown[]) => {
      seen = { text, params };
      return { rows: [] };
    },
  };
  const repo = new SharedComponentRepository(fakePool as never);
  const res = await repo.update("c1", { userId: "u1", tags: ["a", "b"] });
  assert.deepStrictEqual(res, { success: true });
  assert.ok((seen as unknown as { text: string }).text.includes("sp_update_shared_component"), "update issues CALL sp_update_shared_component");
  const params = (seen as unknown as { params: unknown[] }).params;
  assert.strictEqual(params.length, 13, "update forwards 13 args (tags appended)");
  assert.deepStrictEqual(params[12], ["a", "b"], "update forwards tags as $13");
}

async function testUpdateWithoutTagsPassesNull() {
  let seen: { text: string; params: unknown[] } | null = null;
  const fakePool = {
    query: async (text: string, params: unknown[]) => {
      seen = { text, params };
      return { rows: [] };
    },
  };
  const repo = new SharedComponentRepository(fakePool as never);
  await repo.update("c1", { userId: "u1", contentText: "hi" });
  const params = (seen as unknown as { params: unknown[] }).params;
  assert.strictEqual(params.length, 13);
  assert.strictEqual(params[12], null, "missing tags binds NULL so old calls keep prior tags");
}

async function testReaderAndUploads() {
  const service = new SharedComponentService({
    getBySlug: async (_product: string, _type: string, slug: string) =>
      slug === "logo" ? { file_url: "https://example.org/logo.png" } : { value_text: "A & B" },
    list: async () => ({ items: [] }),
  } as never, {
    saveFile: async () => ({ fileUrl: "https://example.org/image.png", storagePath: "test" }),
  } as never);
  const html = await service.resolveContent("{{variable.logo}} {{variable.name}}", "product");
  assert.ok(html.includes('src="https://example.org/logo.png"'));
  assert.ok(html.includes("A &amp; B"));
  const result = await service.upload("product", {
    size: 4, mimetype: "image/png", originalname: "test.png", buffer: Buffer.from("test")
  } as Express.Multer.File);
  assert.equal(result.fileUrl, "https://example.org/image.png");
}

async function main() {
  await testReaderAndUploads();
  await testListParsesOResult();
  await testResolveContentReplacesAndSanitizes();
  await testPageRefsExpansionAndCycle();
  await testRemoveIssuesCallAndReturnsDeleted();
  await testUpdateForwardsTags();
  await testUpdateWithoutTagsPassesNull();
  console.log("ok");
}

main().catch((e) => { console.error(e); process.exit(1); });
