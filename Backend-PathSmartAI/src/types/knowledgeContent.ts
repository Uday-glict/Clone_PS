/**
 * Phase 7A - canonical document model.
 *
 * `content_blocks` stores the structured form of an article's imported
 * document so the editor, the preview and the reader render one source of
 * truth instead of three different HTML transforms.
 *
 * `content` (HTML) remains authoritative for existing clients; blocks are
 * derived from it and re-derived on every save.
 */

export type DocBlockType =
  | "heading"
  | "paragraph"
  | "list"
  | "table"
  | "image"
  | "video"
  | "quote"
  | "code"
  | "divider";

export type DocBlockDir = "ltr" | "rtl";
export type DocBlockAlign = "left" | "center" | "right" | "justify";

export interface DocBlockBase {
  /** Stable id derived from position + content; used for reader anchors. */
  id: string;
  type: DocBlockType;
  /** 0..n, assigned once by the normalizer. Never re-sorted on the client. */
  order: number;
  dir?: DocBlockDir;
  align?: DocBlockAlign;
  /** 1-based source page when the document has pages. */
  page?: number;
}

export interface DocHeadingBlock extends DocBlockBase {
  type: "heading";
  level: 1 | 2 | 3 | 4 | 5 | 6;
  text: string;
  /** Sanitized inline markup; text remains the legacy fallback. */
  html?: string;
}

export interface DocParagraphBlock extends DocBlockBase {
  type: "paragraph";
  text: string;
  html?: string;
}

export interface DocListItem {
  text: string;
  html?: string;
  /** 0 = top level, 1..3 = nesting preserved from the source. */
  depth: number;
}

export interface DocListBlock extends DocBlockBase {
  type: "list";
  ordered: boolean;
  start?: number;
  items: DocListItem[];
}

export interface DocTableBlock extends DocBlockBase {
  type: "table";
  header: boolean;
  rows: string[][];
  /** Inline markup parallel to rows, retained for rich cells. */
  htmlRows?: string[][];
  caption?: string;
}

export interface DocImageBlock extends DocBlockBase {
  type: "image";
  url: string;
  /**
   * Width as a percentage of the page it sat on (PDF imports record this so the
   * picture keeps its proportion instead of being stretched to the column).
   */
  widthPct?: number;
  /** Intrinsic/placed pixel size when the source provides one. */
  width?: number;
  height?: number;
  alt?: string;
  caption?: string;
}

export interface DocVideoBlock extends DocBlockBase {
  type: "video";
  url: string;
  poster?: string;
  width?: number;
  height?: number;
}

export interface DocQuoteBlock extends DocBlockBase {
  type: "quote";
  text: string;
  html?: string;
}

export interface DocCodeBlock extends DocBlockBase {
  type: "code";
  text: string;
}

export interface DocDividerBlock extends DocBlockBase {
  type: "divider";
}

export type DocBlock =
  | DocHeadingBlock
  | DocParagraphBlock
  | DocListBlock
  | DocTableBlock
  | DocImageBlock
  | DocVideoBlock
  | DocQuoteBlock
  | DocCodeBlock
  | DocDividerBlock;

export interface ContentImportReport {
  source: "pdf" | "docx" | "html";
  headings: number;
  paragraphs: number;
  lists: number;
  tables: number;
  images: number;
  videos: number;
  wordCount: number;
  warnings: string[];
}

export interface DeriveBlocksResult {
  blocks: DocBlock[];
  report: ContentImportReport;
}

export interface ContentOutlineEntry {
  id: string;
  text: string;
  level: number;
}
