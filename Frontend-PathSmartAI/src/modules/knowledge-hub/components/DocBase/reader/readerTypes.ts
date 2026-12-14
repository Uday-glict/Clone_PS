/**
 * Reader View data contract.
 *
 * Every field here is populated from a real API response or derived from
 * fetched content. There is deliberately no default/placeholder article: an
 * empty field is rendered as an omitted element, never as invented text.
 */

import type { DocBlock } from '../../../types/knowledgeContent';

export type ReaderNode = {
  id: string;
  name: string;
  type: 'category' | 'article';
  status: string;
  isHidden: boolean;
  children: ReaderNode[];
  /** Stored summary (articles only). Never invented from the body. */
  summary?: string | null;
  /** Article publish date / category updated date, from the hierarchy API. */
  publishedDate?: string | null;
  updatedDate?: string | null;
  createdDate?: string | null;
};

/** One row from `tbl_media_details` (attachments, source files, uploads). */
export type ReaderFile = {
  id: string;
  name: string;
  url: string;
  mediaType: string | null;
  createdDate: string | null;
};

/** One row from `tbl_knowledge_relations` for this article. */
export type ReaderRelated = {
  id: string;
  type: 'article' | 'category';
  name: string;
  status: string;
};

export type ReaderArticle = {
  articleId: string;
  articleName: string;
  /** Category names from the published tree, root first. Empty for root articles. */
  path: string[];
  /** Sanitized article HTML with generated heading ids for the TOC. */
  html: string;
  updatedDate: string | null;
  readMinutes: number;
  /** `tbl_users.full_name` of the article owner/publisher/creator. */
  authorName: string | null;
  summary: string | null;
  coverImageUrl: string | null;
  tags: string[];
  /** Real article assets from `getArticle().media`. */
  files: ReaderFile[];
  /** Real related nodes from `GET /knowledge/relations/article/:id`. */
  related: ReaderRelated[];
  /** Phase 7B: canonical blocks from the API; null for legacy articles. */
  contentBlocks?: DocBlock[] | null;
  /** Backend word count, when the article has blocks. */
  wordCount?: number | null;
  createdDate?: string | null;
  publishedDate?: string | null;
};

export type TocEntry = {
  id: string;
  text: string;
  level: number;
};

export type FavoriteItem = {
  id: string;
  name: string;
  categoryName?: string | null;
};

