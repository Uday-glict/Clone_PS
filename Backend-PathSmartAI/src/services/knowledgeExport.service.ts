import PDFDocument from "pdfkit";
import {
  AlignmentType,
  Document as DocxDocument,
  Footer,
  HeadingLevel,
  ImageRun,
  PageNumber,
  Packer,
  PageBreak,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import { KnowledgeService } from "./knowledge.service";
import { KnowledgeRepository } from "../repositories/knowledge.repository";
import { AppError } from "../errors/AppError";
import {
  ExportBlock,
  InlineRun,
  htmlToBlocks,
  loadImage,
  runsToText,
  toFileStem,
} from "../utils/documentExport.util";

export type ExportFormat = "pdf" | "docx";

type ExportSection = {
  title: string;
  /** 1 = article/category top level inside the export, 2+ = nested */
  depth: number;
  blocks: ExportBlock[];
};

export type ExportFile = {
  buffer: Buffer;
  filename: string;
  contentType: string;
};

const MAX_SECTIONS = 300;
const MAX_NESTING = 12;

const CONTENT_TYPES: Record<ExportFormat, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

export class KnowledgeExportService {
  /** GET /knowledge/articles/:articleId/export/:format */
  static async exportArticle(
    articleId: string,
    status: "draft" | "published",
    format: ExportFormat
  ): Promise<ExportFile> {
    const article = await KnowledgeService.getArticleDetails(articleId, status);
    const blocks = htmlToBlocks(article?.content || "");
    if (!blocks.length) {
      throw new AppError("This article has no content to export", 400);
    }

    const title = article?.articleName || "Article";
    const metaLine = [
      article?.category?.categoryName || null,
      status === "published" ? "Published version" : "Draft version",
      `Exported ${formatDate(new Date())}`,
    ]
      .filter(Boolean)
      .join("  ·  ");

    return KnowledgeExportService.build(title, metaLine, [{ title, depth: 1, blocks }], format);
  }

  /** GET /knowledge/categories/:categoryId/export/:format */
  static async exportCategory(
    categoryId: string,
    status: "draft" | "published" | "all",
    format: ExportFormat
  ): Promise<ExportFile> {
    const root = await KnowledgeRepository.getCategoryMeta(categoryId);
    if (!root) {
      throw new AppError("Category not found", 404);
    }

    const sections: ExportSection[] = [];
    const visited = new Set<string>([categoryId]);
    const scope = { productId: root.productId, workspaceId: root.workspaceId, status };

    const addArticle = async (id: string, name: string, depth: number) => {
      if (sections.length >= MAX_SECTIONS) return;
      let blocks: ExportBlock[] = [];
      try {
        const article = await KnowledgeService.getArticleDetails(
          id,
          status === "published" ? "published" : "draft"
        );
        blocks = htmlToBlocks(article?.content || "");
      } catch {
        // A draft article without a published version cannot be exported as
        // published; skip it instead of failing the whole category.
        return;
      }
      sections.push({ title: articleName(name), depth, blocks });
      if (depth < MAX_NESTING) await addChildren(id, depth + 1);
    };

    const addChildren = async (parentId: string, depth: number) => {
      if (sections.length >= MAX_SECTIONS) return;
      const children: any[] = await KnowledgeRepository.getChildNodes(
        parentId,
        scope.productId,
        scope.workspaceId,
        scope.status
      );
      for (const child of children || []) {
        if (sections.length >= MAX_SECTIONS) return;
        if (visited.has(child.id)) continue;
        visited.add(child.id);
        if (child.type === "category") {
          sections.push({ title: articleName(child.name), depth, blocks: [] });
          await addChildren(child.id, depth + 1);
        } else {
          await addArticle(child.id, child.name, depth);
        }
      }
    };

    await addChildren(categoryId, 1);

    const contentSections = sections.filter((s) => s.blocks.length);
    if (!contentSections.length) {
      throw new AppError("This category has no content to export", 400);
    }

    const title = root.categoryName || "Category";
    const metaLine = [
      status === "published" ? "Published content" : "Current content",
      `${contentSections.length} article${contentSections.length === 1 ? "" : "s"}`,
      `Exported ${formatDate(new Date())}`,
    ].join("  ·  ");

    return KnowledgeExportService.build(title, metaLine, sections, format);
  }

  /** GET /knowledge/workspaces/:productId/:workspaceId/export/:format */
  static async exportWorkspace(
    productId: string,
    workspaceId: string,
    status: "draft" | "published" | "all",
    format: ExportFormat
  ): Promise<ExportFile> {
    const workspace = await KnowledgeRepository.getWorkspaceMeta(workspaceId);
    if (!workspace || workspace.productId !== productId) {
      throw new AppError("Workspace not found", 404);
    }

    const rows: any[] = await KnowledgeRepository.getFullHierarchy(productId, workspaceId);
    const visible = rows.filter((row) => status === "all" || row.status === status);
    if (!visible.length) {
      throw new AppError("This workspace has no content to export", 400);
    }

    const childrenByParent = new Map<string, any[]>();
    for (const row of visible) {
      const key = String(row.parentId ?? "root");
      const list = childrenByParent.get(key) ?? [];
      list.push(row);
      childrenByParent.set(key, list);
    }
    for (const list of childrenByParent.values()) {
      list.sort(
        (a, b) =>
          (a.orderIndex ?? 0) - (b.orderIndex ?? 0) ||
          String(a.name).localeCompare(String(b.name))
      );
    }

    const sections: ExportSection[] = [];
    const visited = new Set<string>();

    const walk = async (parentKey: string, depth: number) => {
      for (const node of childrenByParent.get(parentKey) ?? []) {
        if (sections.length >= MAX_SECTIONS || depth > MAX_NESTING) return;
        if (visited.has(node.id)) continue;
        visited.add(node.id);

        if (node.type === "category") {
          sections.push({ title: articleName(node.name), depth, blocks: [] });
          await walk(node.id, depth + 1);
        } else {
          let blocks: ExportBlock[] = [];
          try {
            const article = await KnowledgeService.getArticleDetails(
              node.id,
              status === "published" ? "published" : "draft"
            );
            blocks = htmlToBlocks(article?.content || "");
          } catch {
            // Never fail a whole workspace export over one unreadable article.
            continue;
          }
          sections.push({ title: articleName(node.name), depth, blocks });
          // Sub-articles hang off their parent article.
          await walk(node.id, depth + 1);
        }
      }
    };

    await walk("root", 1);

    const contentSections = sections.filter((section) => section.blocks.length);
    if (!contentSections.length) {
      throw new AppError("This workspace has no content to export", 400);
    }

    const metaLine = [
      status === "published" ? "Published content" : status === "draft" ? "Draft content" : "Current content",
      `${contentSections.length} article${contentSections.length === 1 ? "" : "s"}`,
      `Exported ${formatDate(new Date())}`,
    ].join("  ·  ");

    return KnowledgeExportService.build(workspace.name || "Workspace", metaLine, sections, format);
  }

  private static async build(
    title: string,
    metaLine: string,
    sections: ExportSection[],
    format: ExportFormat
  ): Promise<ExportFile> {
    const buffer =
      format === "docx"
        ? await buildDocx(title, metaLine, sections)
        : await buildPdf(title, metaLine, sections);

    return {
      buffer,
      filename: `${toFileStem(title, "knowledge")}.${format}`,
      contentType: CONTENT_TYPES[format],
    };
  }
}

function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function articleName(name: string | null | undefined): string {
  return (name || "Untitled").trim() || "Untitled";
}

/* -------------------------------------------------------------------------- */
/*                                    PDF                                     */
/* -------------------------------------------------------------------------- */

const PDF_FONT = {
  regular: "Helvetica",
  bold: "Helvetica-Bold",
  italic: "Helvetica-Oblique",
  boldItalic: "Helvetica-BoldOblique",
  mono: "Courier",
};

async function buildPdf(title: string, metaLine: string, sections: ExportSection[]): Promise<Buffer> {
  const doc = new PDFDocument({
    size: "A4",
    margins: { top: 64, bottom: 64, left: 56, right: 56 },
    bufferPages: true,
    info: {
      Title: title,
      Author: "PathSmart Knowledge Hub",
      Creator: "PathSmart Knowledge Hub",
    },
  });

  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  doc.font(PDF_FONT.bold).fontSize(24).fillColor("#111827").text(title);
  doc.moveDown(0.3);
  doc.font(PDF_FONT.regular).fontSize(9.5).fillColor("#6b7280").text(metaLine);
  doc.moveDown(0.6);

  const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;

  let renderedSections = 0;
  for (const section of sections) {
    if (!section.blocks.length) {
      if (section.depth > 1) {
        // Category with no exportable content: keep it as an outline heading.
        ensureSpace(doc, 40);
        doc
          .font(PDF_FONT.bold)
          .fontSize(section.depth === 1 ? 18 : 14)
          .fillColor("#111827")
          .text(section.title);
        doc.moveDown(0.4);
      }
      continue;
    }

    if (renderedSections > 0) doc.addPage();
    renderedSections += 1;

    if (sections.length > 1 || section.depth > 1) {
      doc
        .font(PDF_FONT.bold)
        .fontSize(section.depth <= 1 ? 20 : section.depth === 2 ? 15 : 13)
        .fillColor("#111827")
        .text(section.title);
      doc.moveDown(0.4);
    }

    for (const block of section.blocks) {
      await renderPdfBlock(doc, block, contentWidth);
    }
  }

  // Page numbers ("Page X of Y") once all content has flushed. Writing below
  // the bottom margin makes pdfkit append a page, so the margin is neutralised
  // while the footer is drawn.
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i += 1) {
    doc.switchToPage(range.start + i);
    const savedBottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc
      .font(PDF_FONT.regular)
      .fontSize(8.5)
      .fillColor("#9ca3af")
      .text(
        `${title}  ·  Page ${i + 1} of ${range.count}`,
        doc.page.margins.left,
        doc.page.height - 42,
        { width: contentWidth, align: "center", lineBreak: false }
      );
    doc.page.margins.bottom = savedBottom;
  }

  doc.end();
  return done;
}

function ensureSpace(doc: PDFKit.PDFDocument, needed: number) {
  const bottom = doc.page.height - doc.page.margins.bottom;
  if (doc.y + needed > bottom) doc.addPage();
}

async function renderPdfBlock(doc: PDFKit.PDFDocument, block: ExportBlock, contentWidth: number) {
  switch (block.type) {
    case "heading": {
      const sizes: Record<number, number> = { 1: 18, 2: 15, 3: 13, 4: 12, 5: 11, 6: 11 };
      const size = sizes[block.level] ?? 12;
      ensureSpace(doc, size + 24);
      doc.moveDown(0.5);
      renderPdfRuns(doc, block.runs, { size, font: PDF_FONT.bold, color: "#111827", width: contentWidth });
      doc.moveDown(0.25);
      return;
    }
    case "paragraph": {
      ensureSpace(doc, 20);
      renderPdfRuns(doc, block.runs, { size: 10.5, font: PDF_FONT.regular, color: "#1f2937", width: contentWidth });
      doc.moveDown(0.45);
      return;
    }
    case "quote": {
      ensureSpace(doc, 24);
      renderPdfRuns(doc, block.runs, {
        size: 10.5,
        font: PDF_FONT.italic,
        color: "#4b5563",
        width: contentWidth - 24,
        indent: 24,
      });
      doc.moveDown(0.45);
      return;
    }
    case "code": {
      const lines = block.text.split("\n");
      ensureSpace(doc, Math.min(lines.length, 3) * 12 + 12);
      doc.font(PDF_FONT.mono).fontSize(8.5).fillColor("#111827");
      doc.text(block.text, { width: contentWidth, lineGap: 1 });
      doc.moveDown(0.4);
      return;
    }
    case "list": {
      const indent = 16 + block.depth * 14;
      block.items.forEach((item, index) => {
        ensureSpace(doc, 18);
        const marker = block.ordered ? `${index + 1}.` : "•";
        doc.font(PDF_FONT.regular).fontSize(10.5).fillColor("#1f2937");
        doc.text(`${marker}  `, doc.page.margins.left + indent, doc.y, { continued: true });
        renderPdfRuns(doc, item, {
          size: 10.5,
          font: PDF_FONT.regular,
          color: "#1f2937",
          width: contentWidth - indent - 18,
          continuedFromMarker: true,
        });
        doc.moveDown(0.2);
      });
      doc.moveDown(0.3);
      return;
    }
    case "table": {
      await renderPdfTable(doc, block.rows, contentWidth, block.hasHeader);
      doc.moveDown(0.5);
      return;
    }
    case "image": {
      const image = await loadImage(block.src);
      if (!image) {
        if (block.alt) {
          renderPdfRuns(doc, [{ text: `[Image: ${block.alt}]`, italic: true }], {
            size: 9.5,
            font: PDF_FONT.italic,
            color: "#9ca3af",
            width: contentWidth,
          });
          doc.moveDown(0.4);
        }
        return;
      }
      let drawWidth = Math.min(contentWidth, image.width);
      let drawHeight = (image.height / image.width) * drawWidth;
      const maxHeight = 460;
      if (drawHeight > maxHeight) {
        drawHeight = maxHeight;
        drawWidth = (image.width / image.height) * drawHeight;
      }
      ensureSpace(doc, drawHeight + 12);
      if (doc.y + drawHeight > doc.page.height - doc.page.margins.bottom) doc.addPage();
      const x = doc.page.margins.left + Math.max(0, (contentWidth - drawWidth) / 2);
      doc.image(image.buffer, x, doc.y, { width: drawWidth, height: drawHeight });
      doc.y += drawHeight;
      doc.moveDown(0.5);
      return;
    }
    case "hr": {
      ensureSpace(doc, 16);
      doc
        .moveTo(doc.page.margins.left, doc.y)
        .lineTo(doc.page.margins.left + contentWidth, doc.y)
        .strokeColor("#d1d5db")
        .stroke();
      doc.moveDown(0.6);
      return;
    }
  }
}

function pdfFontFor(run: InlineRun, base: string): string {
  if (run.code) return PDF_FONT.mono;
  if (run.bold && run.italic) return PDF_FONT.boldItalic;
  if (run.bold) return PDF_FONT.bold;
  if (run.italic) return PDF_FONT.italic;
  return base;
}

type PdfRunOptions = {
  size: number;
  font: string;
  color: string;
  width: number;
  indent?: number;
  continuedFromMarker?: boolean;
};

/** Render inline runs as one flowing paragraph, respecting bold/italic/code. */
function renderPdfRuns(doc: PDFKit.PDFDocument, runs: InlineRun[], options: PdfRunOptions) {
  const cleaned = runs.filter((r) => r.text && r.text.length > 0);
  if (!cleaned.length) return;

  const x = options.indent ? doc.page.margins.left + options.indent : doc.page.margins.left;
  const width = Math.max(60, options.width);

  if (!options.continuedFromMarker) {
    doc.font(options.font).fontSize(options.size).fillColor(options.color);
    if (options.indent) doc.x = x;
  }

  cleaned.forEach((run, index) => {
    const isLast = index === cleaned.length - 1;
    doc.font(pdfFontFor(run, options.font)).fontSize(run.code ? options.size - 1.2 : options.size);
    const text = run.text.replace(/\n/g, " ");
    if (index === 0 && !options.continuedFromMarker) {
      doc.text(text, x, doc.y, { width, continued: !isLast, lineGap: 2 });
    } else {
      doc.text(text, { width, continued: !isLast, lineGap: 2 });
    }
  });
}

async function renderPdfTable(
  doc: PDFKit.PDFDocument,
  rows: string[][],
  contentWidth: number,
  hasHeader: boolean
) {
  if (!rows.length) return;
  const columns = Math.max(...rows.map((r) => r.length), 1);
  const cellPadding = 4;
  const fontSize = 8.8;
  const lineHeight = fontSize + 2.6;
  const colWidth = contentWidth / columns;

  doc.font(PDF_FONT.regular).fontSize(fontSize);

  for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
    const cells = rows[rowIndex];
    const heights = cells.map((cell) =>
      doc.heightOfString(cell || " ", { width: colWidth - cellPadding * 2 })
    );
    const rowHeight = Math.max(...heights, lineHeight) + cellPadding * 2;

    if (doc.y + rowHeight > doc.page.height - doc.page.margins.bottom) {
      doc.addPage();
      doc.font(PDF_FONT.regular).fontSize(fontSize);
    }

    const startY = doc.y;
    const startX = doc.page.margins.left;

    for (let col = 0; col < columns; col += 1) {
      const cellText = cells[col] || "";
      const x = startX + col * colWidth;
      doc
        .rect(x, startY, colWidth, rowHeight)
        .lineWidth(0.5)
        .strokeColor("#d1d5db")
        .stroke();

      const isHeaderRow = hasHeader && rowIndex === 0;
      if (isHeaderRow) {
        doc.rect(x, startY, colWidth, rowHeight).fillColor("#f3f4f6").fill();
        doc.rect(x, startY, colWidth, rowHeight).lineWidth(0.5).strokeColor("#d1d5db").stroke();
      }

      doc
        .font(isHeaderRow ? PDF_FONT.bold : PDF_FONT.regular)
        .fontSize(fontSize)
        .fillColor("#111827")
        .text(cellText || " ", x + cellPadding, startY + cellPadding, {
          width: colWidth - cellPadding * 2,
        });
    }

    doc.y = startY + rowHeight;
    doc.x = startX;
  }
}

/* -------------------------------------------------------------------------- */
/*                                    DOCX                                    */
/* -------------------------------------------------------------------------- */

async function buildDocx(title: string, metaLine: string, sections: ExportSection[]): Promise<Buffer> {
  const children: Array<Paragraph | Table> = [
    new Paragraph({ text: title, heading: HeadingLevel.TITLE }),
    new Paragraph({
      children: [new TextRun({ text: metaLine, size: 18, color: "6B7280" })],
      spacing: { after: 240 },
    }),
  ];

  let renderedSections = 0;
  for (const section of sections) {
    if (!section.blocks.length) {
      if (section.depth > 1) {
        children.push(
          new Paragraph({ text: section.title, heading: headingForDepth(section.depth) })
        );
      }
      continue;
    }

    if (renderedSections > 0) {
      children.push(new Paragraph({ children: [new PageBreak()] }));
    }
    renderedSections += 1;

    if (sections.length > 1 || section.depth > 1) {
      children.push(new Paragraph({ text: section.title, heading: headingForDepth(section.depth) }));
    }

    for (const block of section.blocks) {
      children.push(...(await renderDocxBlock(block)));
    }
  }

  const doc = new DocxDocument({
    creator: "PathSmart Knowledge Hub",
    title,
    sections: [
      {
        properties: {},
        // Footer is export-only chrome: it is written into the generated file,
        // never into stored content or the reader. Mirrors the PDF footer
        // (title + "Page X of Y") so the two exports read the same.
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ text: `${title}  ·  Page `, size: 17, color: "9CA3AF" }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 17, color: "9CA3AF" }),
                  new TextRun({ text: " of ", size: 17, color: "9CA3AF" }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 17, color: "9CA3AF" }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  return Packer.toBuffer(doc);
}

function headingForDepth(depth: number): (typeof HeadingLevel)[keyof typeof HeadingLevel] {
  if (depth <= 1) return HeadingLevel.HEADING_1;
  if (depth === 2) return HeadingLevel.HEADING_2;
  if (depth === 3) return HeadingLevel.HEADING_3;
  return HeadingLevel.HEADING_4;
}

function docxRuns(runs: InlineRun[]): TextRun[] {
  return runs
    .filter((run) => run.text)
    .map(
      (run) =>
        new TextRun({
          text: run.text.replace(/\n/g, " "),
          bold: run.bold,
          italics: run.italic,
          font: run.code ? "Consolas" : undefined,
          color: run.link ? "1D4ED8" : undefined,
          underline: run.link ? {} : undefined,
        })
    );
}

async function renderDocxBlock(block: ExportBlock): Promise<Array<Paragraph | Table>> {
  switch (block.type) {
    case "heading": {
      const levels = [
        HeadingLevel.HEADING_2,
        HeadingLevel.HEADING_3,
        HeadingLevel.HEADING_4,
        HeadingLevel.HEADING_5,
        HeadingLevel.HEADING_6,
        HeadingLevel.HEADING_6,
      ];
      return [
        new Paragraph({
          children: docxRuns(block.runs),
          heading: levels[Math.min(Math.max(block.level - 1, 0), levels.length - 1)],
          spacing: { before: 240, after: 120 },
        }),
      ];
    }
    case "paragraph":
      return [new Paragraph({ children: docxRuns(block.runs), spacing: { after: 140 } })];
    case "quote":
      return [
        new Paragraph({
          children: docxRuns(block.runs),
          indent: { left: 480 },
          spacing: { after: 140 },
        }),
      ];
    case "code":
      return [
        new Paragraph({
          children: [new TextRun({ text: block.text, font: "Consolas", size: 18 })],
          spacing: { after: 160 },
        }),
      ];
    case "list":
      return block.items.map(
        (item, index) =>
          new Paragraph({
            children: [
              new TextRun({
                text: block.ordered ? `${index + 1}.  ` : "•  ",
                bold: false,
              }),
              ...docxRuns(item),
            ],
            indent: { left: 360 + block.depth * 360 },
            spacing: { after: 60 },
          })
      );
    case "table": {
      const columns = Math.max(...block.rows.map((r) => r.length), 1);
      return [
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: block.rows.map(
            (row, rowIndex) =>
              new TableRow({
                children: Array.from({ length: columns }).map((_, col) => {
                  const text = row[col] || "";
                  return new TableCell({
                    children: [
                      new Paragraph({
                        children: [
                          new TextRun({ text, bold: block.hasHeader && rowIndex === 0, size: 18 }),
                        ],
                      }),
                    ],
                  });
                }),
              })
          ),
        }),
        new Paragraph({ text: "", spacing: { after: 160 } }),
      ];
    }
    case "image": {
      const image = await loadImage(block.src);
      if (!image) {
        return block.alt
          ? [new Paragraph({ children: [new TextRun({ text: `[Image: ${block.alt}]`, italics: true })] })]
          : [];
      }
      const type = imageType(image.buffer);
      if (!type) return [];
      const maxWidth = 500;
      const maxHeight = 600;
      let width = Math.min(image.width, maxWidth);
      let height = (image.height / image.width) * width;
      if (height > maxHeight) {
        height = maxHeight;
        width = (image.width / image.height) * height;
      }
      return [
        new Paragraph({
          children: [
            new ImageRun({
              data: image.buffer,
              transformation: { width: Math.round(width), height: Math.round(height) },
              type,
            }),
          ],
          spacing: { after: 160 },
        }),
      ];
    }
    case "hr":
      return [
        new Paragraph({
          text: "",
          border: { bottom: { color: "D1D5DB", size: 6, style: "single", space: 1 } },
          spacing: { after: 160 },
        }),
      ];
  }
}

function imageType(buffer: Buffer): "png" | "jpg" | "gif" | "bmp" | null {
  if (buffer.length > 8 && buffer[0] === 0x89 && buffer[1] === 0x50) return "png";
  if (buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8) return "jpg";
  if (buffer.length > 3 && buffer[0] === 0x47 && buffer[1] === 0x49) return "gif";
  if (buffer.length > 2 && buffer[0] === 0x42 && buffer[1] === 0x4d) return "bmp";
  return null;
}

/** Re-exported for tests/tools that want the plain-text view of a body. */
export function articleTextForExport(html: string): string {
  return htmlToBlocks(html)
    .map((block) => ("runs" in block ? runsToText(block.runs) : ""))
    .filter(Boolean)
    .join("\n");
}
