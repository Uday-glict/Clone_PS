import assert from "node:assert/strict";
import PDFDocument from "pdfkit";
import { FileExtractorUtil } from "../src/utils/fileExtractor.util";
import { ContentBlocksUtil } from "../src/utils/contentBlocks.util";

function makePdf(): Promise<Buffer> {
  return new Promise((resolve) => {
    const document = new PDFDocument({ margin: 72 });
    const chunks: Buffer[] = [];
    document.on("data", (chunk: Buffer) => chunks.push(chunk));
    document.on("end", () => resolve(Buffer.concat(chunks)));
    document.fontSize(24).text("Production Guide");
    document.moveDown().fontSize(12).text("The first page keeps meaningful body content.");
    document.moveDown().text("1 INTRODUCTION ........................ 4");
    document.addPage();
    document.fontSize(18).text("Second Section");
    document.fontSize(12).text("The second page must not be dropped at the page boundary.");
    document.end();
  });
}

async function main() {
  const html = "<h2>Section</h2><p>Keep <strong>bold</strong> and <a href=\"https://example.test\">links</a>.</p><ul><li>One <em>formatted</em> item</li></ul><table><tr><th>Key</th><th>Value</th></tr><tr><td>A</td><td><strong>B</strong></td></tr></table>";
  const blocks = ContentBlocksUtil.fromHtml(html).blocks;
  assert.equal(blocks[1].type, "paragraph");
  assert.match((blocks[1] as { html?: string }).html ?? "", /<strong>bold<\/strong>/);
  assert.equal(blocks[2].type, "list");
  assert.match((blocks[2] as any).items[0].html, /<em>formatted<\/em>/);
  assert.equal(blocks[3].type, "table");
  assert.match((blocks[3] as any).htmlRows[1][1], /<strong>B<\/strong>/);

  const extracted = await FileExtractorUtil.extractFileContent({
    buffer: await makePdf(),
    originalname: "pipeline-check.pdf",
    mimetype: "application/pdf",
  } as Express.Multer.File);
  assert.match(extracted.html, /Production Guide/);
  assert.match(extracted.html, /Second Section/);
  assert.match(extracted.html, /data-page-break=\"2\"/);
  assert.doesNotMatch(extracted.html, /\.{4,}/);

  console.log("PASS extraction pipeline regression checks");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
