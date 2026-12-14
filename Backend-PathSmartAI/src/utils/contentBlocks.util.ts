import * as cheerio from "cheerio";
import type { AnyNode, Element } from "domhandler";
import { createHash } from "crypto";
import type {
  ContentImportReport,
  ContentOutlineEntry,
  DeriveBlocksResult,
  DocBlock,
  DocBlockDir,
  DocHeadingBlock,
  DocImageBlock,
  DocListBlock,
  DocTableBlock,
} from "../types/knowledgeContent";

/**
 * Phase 7A - document blocks.
 *
 * The existing extractors (pdfStructureExtractor / FileExtractorUtil) already
 * recover reading order, headings, tables and uploaded media into HTML. This
 * utility projects that HTML into the structured `content_blocks` model, which
 * is the single shape the editor, preview and reader render.
 *
 * It deliberately re-parses the produced HTML instead of duplicating the two
 * extractors, so PDF and DOCX keep one extraction path each.
 */

const RTL_SCRIPT = /[\u0591-\u07FF\uFB1D-\uFDFD\uFE70-\uFEFC]/;
const HEADING_TAGS = new Set(["h1", "h2", "h3", "h4", "h5", "h6"]);
const BLOCK_CONTAINERS = new Set(["div", "section", "article", "main", "body", "header", "footer"]);

export interface DeriveBlocksOptions {
  source?: "pdf" | "docx" | "html";
}

export class ContentBlocksUtil {
  /** Project extractor HTML into canonical blocks plus an import report. */
  static fromHtml(html: string, options: DeriveBlocksOptions = {}): DeriveBlocksResult {
    const source = options.source ?? "html";
    const warnings: string[] = [];
    const raw: Array<{ block: DocBlock; page?: number }> = [];

    if (!html || !html.trim()) {
      return {
        blocks: [],
        report: {
          source,
          headings: 0,
          paragraphs: 0,
          lists: 0,
          tables: 0,
          images: 0,
          videos: 0,
          wordCount: 0,
          warnings,
        },
      };
    }

    const $ = cheerio.load(html);
    let currentPage: number | undefined;

    const push = (block: DocBlock, page?: number) => {
      raw.push({ block, page });
    };

    const clean = (value: string): string =>
      (value || "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();

    const innerHtml = ($el: cheerio.Cheerio<Element>): string =>
      ($el.html() || "").trim();

    const imageFrom = ($img: cheerio.Cheerio<Element>): DocImageBlock | null => {
      const url = ($img.attr("src") || "").trim();
      if (!url) return null;

      const widthAttr = ($img.attr("width") || "").trim();
      const heightAttr = Number(($img.attr("height") || "").trim());
      let widthPct: number | undefined;
      let width: number | undefined;

      if (widthAttr.endsWith("%")) {
        const pct = Number(widthAttr.slice(0, -1));
        if (Number.isFinite(pct) && pct > 0) widthPct = Math.min(100, pct);
      } else if (widthAttr) {
        const px = Number(widthAttr.replace(/px$/i, ""));
        if (Number.isFinite(px) && px > 0) width = px;
      }

      return {
        id: "",
        order: 0,
        type: "image",
        url,
        widthPct,
        width,
        height: Number.isFinite(heightAttr) && heightAttr > 0 ? heightAttr : undefined,
        alt: clean($img.attr("alt") || "") || undefined,
        align: "center",
      };
    };

    const walkList = ($list: cheerio.Cheerio<Element>, depth: number, items: DocListBlock["items"]) => {
      $list.children("li").each((_, li) => {
        const $li = $(li);
        const own = $li.clone();
        own.children("ul, ol").remove();
        const text = clean(own.text());
        if (text) items.push({ text, html: innerHtml(own), depth });
        $li.children("ul, ol").each((__, nested) => {
          walkList($(nested), depth + 1, items);
        });
      });
    };

    const walk = (nodes: AnyNode[]) => {
      for (const node of nodes) {
        if (node.type === "text") {
          const text = clean((node as { data?: string }).data ?? "");
          if (text) push({ id: "", order: 0, type: "paragraph", text }, currentPage);
          continue;
        }
        if (node.type !== "tag") continue;

        const el = node as Element;
        const tag = (el.name || "").toLowerCase();
        const $el = $(el);
        const className = $el.attr("class") || "";

        // Page separators emitted by the PDF extractor: annotate, do not render.
        if (className.includes("pdf-page-break")) {
          const page = Number($el.attr("data-page-break"));
          if (Number.isFinite(page) && page > 0) currentPage = page;
          continue;
        }

        if (HEADING_TAGS.has(tag)) {
          const text = clean($el.text());
          if (text) {
            const level = Math.min(6, Math.max(1, Number(tag.slice(1)))) as DocHeadingBlock["level"];
            push({ id: "", order: 0, type: "heading", level, text, html: innerHtml($el) }, currentPage);
          }
          continue;
        }

        if (tag === "p") {
          const text = clean($el.text());
          const images = $el.find("img").toArray();
          for (const img of images) {
            const image = imageFrom($(img));
            if (image) push(image, currentPage);
          }
          if (text) {
            if (className.includes("subtitle")) {
              push({ id: "", order: 0, type: "heading", level: 3, text, html: innerHtml($el) }, currentPage);
            } else {
              push({ id: "", order: 0, type: "paragraph", text, html: innerHtml($el) }, currentPage);
            }
          }
          continue;
        }

        if (tag === "ul" || tag === "ol") {
          const items: DocListBlock["items"] = [];
          walkList($el, 0, items);
          if (items.length > 0) {
            const startAttr = Number(($el.attr("start") || "").trim());
            push(
              {
                id: "",
                order: 0,
                type: "list",
                ordered: tag === "ol",
                start: tag === "ol" && Number.isFinite(startAttr) && startAttr !== 1 ? startAttr : undefined,
                items,
              },
              currentPage
            );
          }
          continue;
        }

        if (tag === "table") {
          const rows = $el
            .find("tr")
            .toArray()
            .map((tr) =>
              $(tr)
                .find("th, td")
                .toArray()
                .map((cell) => clean($(cell).text()))
            )
            .filter((row) => row.length > 0);

          const htmlRows = $el
            .find("tr")
            .toArray()
            .map((tr) =>
              $(tr)
                .find("th, td")
                .toArray()
                .map((cell) => ($(cell).html() || "").trim())
            )
            .filter((row) => row.length > 0);

          if (rows.length > 0) {
            const width = Math.max(...rows.map((row) => row.length));
            const padded = rows.map((row) => {
              const next = row.slice(0, width);
              while (next.length < width) next.push("");
              return next;
            });
            const hasTh = $el.find("th").length > 0;
            const header =
              hasTh ||
              (padded.length > 1 &&
                padded[0].every((cell) => !/\d/.test(cell)) &&
                padded.slice(1).some((row) => row.some((cell) => /\d/.test(cell))));

            if (width >= 2) {
              push(
                {
                  id: "",
                  order: 0,
                  type: "table",
                  header,
                  rows: padded,
                  htmlRows: htmlRows.map((row) => {
                    const next = row.slice(0, width);
                    while (next.length < width) next.push("");
                    return next;
                  }),
                  caption: clean($el.find("caption").first().text()) || undefined,
                },
                currentPage
              );
            } else {
              warnings.push("A table with a single column was kept as text.");
            }
          }
          continue;
        }

        if (tag === "img") {
          const image = imageFrom($el);
          if (image) push(image, currentPage);
          continue;
        }

        if (tag === "figure") {
          const $img = $el.find("img").first();
          const image = $img.length ? imageFrom($img) : null;
          if (image) {
            const caption = clean($el.find("figcaption").first().text());
            if (caption) image.caption = caption;
            push(image, currentPage);
          }
          continue;
        }

        if (tag === "video") {
          const url = ($el.attr("src") || "").trim();
          if (url) {
            const width = Number(($el.attr("width") || "").replace("%", ""));
            push(
              {
                id: "",
                order: 0,
                type: "video",
                url,
                poster: ($el.attr("poster") || "").trim() || undefined,
                width: Number.isFinite(width) && width > 0 ? width : undefined,
              },
              currentPage
            );
          }
          continue;
        }

        if (tag === "blockquote") {
          const text = clean($el.text());
          if (text) push({ id: "", order: 0, type: "quote", text, html: innerHtml($el) }, currentPage);
          continue;
        }

        if (tag === "pre") {
          const text = $el.text().replace(/\s+$/, "");
          if (text.trim()) push({ id: "", order: 0, type: "code", text }, currentPage);
          continue;
        }

        if (tag === "hr") {
          push({ id: "", order: 0, type: "divider" }, currentPage);
          continue;
        }

        if (BLOCK_CONTAINERS.has(tag)) {
          walk(el.children as AnyNode[]);
          continue;
        }

        // Inline wrapper at block level (strong, span, a, ...): keep its text.
        const inlineText = clean($el.text());
        if (inlineText) push({ id: "", order: 0, type: "paragraph", text: inlineText }, currentPage);
      }
    };

    walk($("body").children().toArray() as AnyNode[]);

    const blocks = ContentBlocksUtil.normalize(raw);
    const report: ContentImportReport = {
      source,
      headings: blocks.filter((b) => b.type === "heading").length,
      paragraphs: blocks.filter((b) => b.type === "paragraph").length,
      lists: blocks.filter((b) => b.type === "list").length,
      tables: blocks.filter((b) => b.type === "table").length,
      images: blocks.filter((b) => b.type === "image").length,
      videos: blocks.filter((b) => b.type === "video").length,
      wordCount: ContentBlocksUtil.countWords(blocks),
      warnings,
    };

    return { blocks, report };
  }

  /** Drop empties, assign ids/order/direction and pad tables. */
  private static normalize(raw: Array<{ block: DocBlock; page?: number }>): DocBlock[] {
    const kept: DocBlock[] = [];

    for (const entry of raw) {
      const block = entry.block;
      switch (block.type) {
        case "divider":
          kept.push(block);
          break;
        case "table":
          if (block.rows.length > 0 && block.rows[0].length >= 2) kept.push(block);
          break;
        case "list":
          if (block.items.length > 0) kept.push(block);
          break;
        case "image":
        case "video":
          if (block.url) kept.push(block);
          break;
        case "heading":
        case "paragraph":
        case "quote":
        case "code": {
          const text = (block.text || "").trim();
          if (text) kept.push({ ...block, text });
          break;
        }
        default:
          break;
      }
    }

    return kept.map((block, index) => {
      const text = ContentBlocksUtil.blockText(block);
      const seed = `${index}|${block.type}|${text.slice(0, 120)}`;
      const id = `${block.type.slice(0, 2)}-${createHash("sha1").update(seed).digest("hex").slice(0, 8)}`;
      const dir: DocBlockDir = RTL_SCRIPT.test(text) ? "rtl" : "ltr";
      return { ...block, id, order: index, dir: block.dir ?? dir, page: block.page ?? undefined };
    });
  }

  static blockText(block: DocBlock): string {
    switch (block.type) {
      case "heading":
      case "paragraph":
      case "quote":
      case "code":
        return block.text;
      case "list":
        return block.items.map((item) => item.text).join(" ");
      case "table":
        return block.rows.flat().join(" ");
      case "image":
        return block.alt ?? block.caption ?? "";
      default:
        return "";
    }
  }

  static countWords(blocks: DocBlock[]): number {
    let words = 0;
    for (const block of blocks) {
      const text = ContentBlocksUtil.blockText(block);
      if (!text) continue;
      words += text.split(/\s+/).filter((token) => token.length > 0).length;
    }
    return words;
  }

  static direction(blocks: DocBlock[]): DocBlockDir {
    let rtl = 0;
    let ltr = 0;
    for (const block of blocks) {
      const text = ContentBlocksUtil.blockText(block);
      if (!text) continue;
      if (RTL_SCRIPT.test(text)) rtl += text.length;
      else ltr += text.length;
    }
    return rtl > ltr ? "rtl" : "ltr";
  }

  /** Headings for the reader's "In this article" list. */
  static outline(blocks: DocBlock[], maxEntries = 12): ContentOutlineEntry[] {
    return blocks
      .filter((block): block is DocHeadingBlock => block.type === "heading")
      .filter((block) => block.level === 2 || block.level === 3)
      .slice(0, maxEntries)
      .map((block) => ({ id: `block-${block.id}`, text: block.text, level: block.level }));
  }
}
