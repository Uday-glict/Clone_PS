export interface CreateCategoryDTO {
  userId: string;
  productId: string;
  workspaceId: string;
  categoryName: string;
  parentId?: string | null;
  categoryType: string;
  createdBy: string;
}

export interface UpdateCategoryDTO {
  categoryId: string;
  categoryName?: string;
  status?: "draft" | "review" | "published" | "archived";
  userId: string;
}

export interface CreateArticleDTO {
  userId: string;
  productId: string;
  workspaceId: string;
  categoryId: string | null;
  parentId?: string | null;
  articleName: string;
  createdBy: string;
}

export interface UpdateArticleContentDTO {
  articleId: string;
  articleName: string;
  content?: string;
  contentType: string;
  userId: string;
  productId: string;
  file?: Express.Multer.File;
  attachments?: Express.Multer.File[];
  /** Article overview shown in listings and at the top of Reader View. */
  summary?: string;
  /**
   * Draft version the client loaded. When supplied, the save is refused with
   * 409 if another session has saved since (optimistic concurrency).
   */
  baseVersionId?: string;
  // Source PDF (exact-fidelity view) produced by the import step.
  sourcePdfUrl?: string;
  sourcePdfName?: string;
  pageCount?: number;
  pdfHeadings?: string;
}

export interface ReorderNodesDTO {
  productId: string;
  workspaceId: string;
  parentId?: string | null;
  nodes: {
    id: string;
    type: "category" | "article";
    orderIndex: number;
  }[];
  userId: string;
}

export interface MoveNodeDTO {
  id: string;
  type: "category" | "article";
  newParentId: string | null;
  productId: string;
  workspaceId: string;
  oldParentId?: string | null;
  sourceNodes?: ReorderNodesDTO["nodes"];
  destinationNodes?: ReorderNodesDTO["nodes"];
  userId: string;
}

export interface CloneNodeDTO {
  productId: string;
  workspaceId: string;
  userId: string;
  name?: string;
}

export interface RestoreArticleVersionDTO {
  status: "draft" | "published" | "all";
  userId: string;
}

export interface ImportPreviewDTO {
  file: Express.Multer.File;
  userId: string;
  productId?: string;
  articleId?: string;
}
