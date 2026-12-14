export type NodeStatus = "draft" | "published";

export interface KnowledgeNode {
  id: string;
  productId: string;
  name: string;
  parentId: string | null;
  type: "category" | "article";
  status: NodeStatus;
  version: number;
  isLocked: boolean;
  isHidden: boolean;
  orderIndex: number;
  slug: string;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ArticleVersion {
  versionId: string;
  articleId: string;
  content: string;
  contentType: string;
  versionNumber: number;
  createdBy: string;
  createdAt: Date;
}

export interface CategoryVersion {
  versionId: string;
  categoryId: string;
  categoryName: string;
  versionNumber: number;
  createdBy: string;
  createdAt: Date;
}

export interface HierarchyNode extends KnowledgeNode {
  children: HierarchyNode[];
}
