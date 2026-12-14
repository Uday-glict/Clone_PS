import { apiClient } from "@/services/apiClient";
import type { DocArticle, DocStatus } from "../types/manage-docs.types";

/**
 * Service for Article-related API calls using the centralized apiClient
 */

export async function listArticles(productId: string, categoryId?: string): Promise<DocArticle[]> {
  if (categoryId) {
    const data = await apiClient.get(`/knowledge/nodes/${categoryId}`);
    return (data || []).filter((n: any) => n.type === 'article' || n.articleName);
  }
  return [];
}

export async function getArticle(productId: string, id: string): Promise<DocArticle | null> {
  return await apiClient.get(`/knowledge/articles/${id}`);
}

/**
 * STEP 1: CREATE ARTICLE / SUBARTICLE (Sidebar node only)
 * POST /knowledge/articles
 */
export async function createArticleNode(payload: {
  userId: string;
  productId: string;
  categoryId: string;
  parentId: string | null;
  articleName: string;
  createdBy: string;
}): Promise<DocArticle> {
  return await apiClient.post('/knowledge/articles', payload);
}

/**
 * STEP 2: ADD / EDIT ARTICLE CONTENT
 * POST /knowledge/articles/content
 * Content-Type: multipart/form-data
 */
export async function saveArticleContent(data: {
  articleId: string;
  userId: string;
  productId: string;
  articleName: string;
  contentType: 'html' | 'markdown' | 'text';
  content: string;
  file?: File;
  attachments?: File[];
  summary?: string;
}): Promise<DocArticle> {
  const formData = new FormData();
  formData.append("articleId", data.articleId);
  formData.append("userId", data.userId);
  formData.append("productId", data.productId);
  formData.append("articleName", data.articleName);
  formData.append("contentType", data.contentType);
  formData.append("content", data.content);

  if (typeof data.summary === "string") {
    formData.append("summary", data.summary);
  }
  
  if (data.file) {
    formData.append("file", data.file);
  }
  
  if (data.attachments && data.attachments.length > 0) {
    data.attachments.forEach((file, index) => {
      formData.append(`attachments[${index}]`, file);
    });
  }

  return await apiClient.put('/knowledge/articles/content', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
}

export async function deleteArticle(productId: string, id: string): Promise<void> {
  await apiClient.delete(`/knowledge/articles/${id}`);
}

export async function cloneArticle(productId: string, articleId: string): Promise<DocArticle> {
  const original = await getArticle(productId, articleId);
  if (!original) throw new Error("Article not found");
  
  return await createArticleNode({
    userId: original.userId || "dynamic_user_id",
    productId: productId,
    categoryId: original.categoryId,
    parentId: original.parentId || null,
    articleName: `${original.title || (original as any).articleName} (Clone)`,
    createdBy: original.userId || "dynamic_user_id",
  });
}
