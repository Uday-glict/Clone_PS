/**
 * Phase 7A - mirrors Backend-PathSmartAI/src/types/knowledgeContent.ts.
 * Keep the two in sync: the API returns exactly this shape in
 * `contentBlocks` (article GET) and `blocks` (import preview).
 */

export type DocBlockType =
  | 'heading'
  | 'paragraph'
  | 'list'
  | 'table'
  | 'image'
  | 'video'
  | 'quote'
  | 'code'
  | 'divider';

export type DocBlockDir = 'ltr' | 'rtl';
export type DocBlockAlign = 'left' | 'center' | 'right' | 'justify';

export interface DocBlockBase {
  id: string;
  type: DocBlockType;
  order: number;
  dir?: DocBlockDir;
  align?: DocBlockAlign;
  page?: number;
}

export interface DocHeadingBlock extends DocBlockBase {
  type: 'heading';
  level: 1 | 2 | 3 | 4 | 5 | 6;
  text: string;
  html?: string;
}

export interface DocParagraphBlock extends DocBlockBase {
  type: 'paragraph';
  text: string;
  html?: string;
}

export interface DocListBlock extends DocBlockBase {
  type: 'list';
  ordered: boolean;
  start?: number;
  items: Array<{ text: string; html?: string; depth: number }>;
}

export interface DocTableBlock extends DocBlockBase {
  type: 'table';
  header: boolean;
  rows: string[][];
  htmlRows?: string[][];
  caption?: string;
}

export interface DocImageBlock extends DocBlockBase {
  type: 'image';
  url: string;
  widthPct?: number;
  width?: number;
  height?: number;
  alt?: string;
  caption?: string;
}

export interface DocVideoBlock extends DocBlockBase {
  type: 'video';
  url: string;
  poster?: string;
  width?: number;
  height?: number;
}

export interface DocQuoteBlock extends DocBlockBase {
  type: 'quote';
  text: string;
  html?: string;
}

export interface DocCodeBlock extends DocBlockBase {
  type: 'code';
  text: string;
}

export interface DocDividerBlock extends DocBlockBase {
  type: 'divider';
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
  source: 'pdf' | 'docx' | 'html';
  headings: number;
  paragraphs: number;
  lists: number;
  tables: number;
  images: number;
  videos: number;
  wordCount: number;
  warnings: string[];
}
