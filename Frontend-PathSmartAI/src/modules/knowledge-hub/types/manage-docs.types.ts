export type DocStatus = 'draft' | 'review' | 'published' | 'unpublished' | 'archived';
export type DocRole = 'admin' | 'editor' | 'reviewer' | 'viewer';

export interface DocProduct {
  id: string;
  name: string;
  description?: string;
}

export interface DocVersion {
  versionId: string;
  versionNumber: number;
  versionStatus: string;
  createdBy: string;
  createdDate: string;
  articleName?: string;
  content?: string;
  article_content?: string;
  contentType?: string | null;
  isCurrent?: boolean;
  isDraft?: boolean;
  isPublished?: boolean;
  contentSnapshot?: string; 
  titleSnapshot?: string;
  summarySnapshot?: string;
  publishedBy?: string | null;
  publishedDate?: string | null;
  modifiedBy?: string | null;
  modifiedDate?: string | null;
}

export interface DocAsset {
  id: string;
  name: string;
  url: string;
  type: 'image' | 'pdf' | 'docx' | 'other';
  size: number;
  folderId: string | null;
  createdAt: string;
}

export interface DocMediaFolder {
  id: string;
  name: string;
  parentId: string | null;
}

export interface DocArticle {
  /** Source PDF stored at import time (rendered exactly by the PdfViewer). */
  sourcePdfUrl?: string | null;
  sourcePdfName?: string | null;
  pageCount?: number | null;
  /** Headings extracted from the source PDF (with page numbers) for the TOC. */
  headings?: { text: string; level: number; page: number }[] | null;
  /** Overview text persisted with the article metadata. */
  summary?: string | null;
  wordCount?: number | null;
  articleId: string;
  articleName: string;
  slug: string;
  productId: string;
  userId: string;
  categoryId: string;
  articleLevel: string;
  articleStatus: DocStatus;
  isActive: boolean;
  isLocked: boolean;
  lockedBy: string | null;
  lockedAt: string | null;
  articleHideShow: boolean;
  currentVersionId: string;
  draftVersionId: string;
  publishedVersionId: string | null;
  versionId: string;
  versionNumber: number;
  versionStatus: string;
  content: string | null;
  contentType: 'html' | 'markdown' | 'text' | null;
  category: {
    categoryId: string;
    categoryName: string;
    categoryType: string;
    categoryLevel: string;
  };
  ordering: {
    parentId: string | null;
    orderNumber: number;
    nodeType: string;
  };
  media: any[];
  lockDetails: {
    lockStatus: boolean;
    lockBy: string | null;
    unlockBy: string;
  };
  visibilityDetails: {
    visibilityStatus: boolean;
    hideBy: string | null;
    showBy: string;
  };
  versionHistory: DocVersion[];
  createdDate: string;
  lastSavedAt: string;
}

export interface DocCategory {
  id: string;
  parentId: string | null;
  name: string;
  orderIndex: number;
  isVisible: boolean;
  type: 'folder' | 'article'; // Added this
  description?: string;
}
