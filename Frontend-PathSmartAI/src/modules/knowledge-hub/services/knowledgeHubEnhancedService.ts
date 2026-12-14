import { apiClient } from '@/services/apiClient';
import type { DocArticle, DocCategory, DocVersion } from '../types/manage-docs.types';

/**
 * Enhanced Knowledge Hub Service - Production-Grade
 * Handles all article, category, and version operations with proper error handling
 */

// ============================================================================
// ARTICLE OPERATIONS
// ============================================================================

export interface CreateArticlePayload {
  userId: string;
  productId: string;
  categoryId: string;
  parentId: string | null;
  articleName: string;
  createdBy: string;
}

export interface SaveArticleContentPayload {
  articleId: string;
  userId: string;
  productId: string;
  articleName: string;
  contentType: 'html' | 'markdown' | 'text';
  content: string;
  file?: File;
  attachments?: File[];
  summary?: string;
}

/**
 * Create a new article or subarticle node
 * POST /knowledge/articles
 */
export async function createArticleNode(payload: CreateArticlePayload): Promise<DocArticle> {
  if (!payload.articleName?.trim()) {
    throw new Error('Article name is required');
  }
  if (!payload.categoryId) {
    throw new Error('Category is required');
  }
  
  return await apiClient.post('/knowledge/articles', {
    userId: payload.userId,
    productId: payload.productId,
    categoryId: payload.categoryId,
    parentId: payload.parentId,
    articleName: payload.articleName.trim(),
    createdBy: payload.createdBy,
  });
}

/**
 * Save article content with optional file import
 * POST /knowledge/articles/content
 * Content-Type: multipart/form-data
 */
export async function saveArticleContent(data: SaveArticleContentPayload): Promise<DocArticle> {
  if (!data.articleId) {
    throw new Error('Article ID is required');
  }
  if (!data.content?.trim() && !data.file) {
    throw new Error('Content or file is required');
  }

  const formData = new FormData();
  formData.append('articleId', data.articleId);
  formData.append('userId', data.userId);
  formData.append('productId', data.productId);
  formData.append('articleName', data.articleName || 'Untitled');
  formData.append('contentType', data.contentType);
  formData.append('content', data.content || '');

  if (typeof data.summary === 'string') {
    formData.append('summary', data.summary);
  }

  if (data.file) {
    formData.append('file', data.file);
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

/**
 * Get a single article by ID
 * GET /knowledge/articles/:id
 */
export async function getArticle(articleId: string): Promise<DocArticle> {
  if (!articleId) {
    throw new Error('Article ID is required');
  }
  return await apiClient.get(`/knowledge/articles/${articleId}`);
}

/**
 * Update article metadata (title, summary, status)
 * PUT /knowledge/articles/:id
 */
export async function updateArticleMetadata(
  articleId: string,
  updates: Partial<{
    title: string;
    summary: string;
    status: 'draft' | 'review' | 'published' | 'unpublished';
    isVisible: boolean;
  }>
): Promise<DocArticle> {
  if (!articleId) {
    throw new Error('Article ID is required');
  }
  return await apiClient.put(`/knowledge/articles/${articleId}`, updates);
}

/**
 * Delete an article and its versions
 * DELETE /knowledge/articles/:id
 */
export async function deleteArticle(articleId: string): Promise<void> {
  if (!articleId) {
    throw new Error('Article ID is required');
  }
  await apiClient.delete(`/knowledge/articles/${articleId}`);
}

/**
 * Clone an article with all its content
 * POST /knowledge/articles/:id/clone
 */
export async function cloneArticle(
  articleId: string,
  newName: string
): Promise<DocArticle> {
  if (!articleId) {
    throw new Error('Article ID is required');
  }
  return await apiClient.post(`/knowledge/articles/${articleId}/clone`, { newName });
}

// ============================================================================
// CATEGORY OPERATIONS
// ============================================================================

export interface CreateCategoryPayload {
  userId: string;
  productId: string;
  categoryName: string;
  parentId?: string | null;
  categoryType?: string;
  createdBy: string;
}

/**
 * Create a new category or subcategory
 * POST /knowledge/categories
 */
export async function createCategory(payload: CreateCategoryPayload): Promise<DocCategory> {
  if (!payload.categoryName?.trim()) {
    throw new Error('Category name is required');
  }

  return await apiClient.post('/knowledge/categories', {
    userId: payload.userId,
    productId: payload.productId,
    categoryName: payload.categoryName.trim(),
    parentId: payload.parentId || null,
    categoryType: payload.categoryType || 'folder',
    createdBy: payload.createdBy,
  });
}

/**
 * Update category metadata
 * PUT /knowledge/categories/:id
 */
export async function updateCategory(
  categoryId: string,
  updates: Partial<{
    name: string;
    categoryName: string;
    description: string;
    isVisible: boolean;
    orderIndex: number;
  }>
): Promise<DocCategory> {
  if (!categoryId) {
    throw new Error('Category ID is required');
  }
  return await apiClient.put(`/knowledge/categories/${categoryId}`, updates);
}

/**
 * Delete a category
 * DELETE /knowledge/categories/:id
 */
export async function deleteCategory(categoryId: string): Promise<void> {
  if (!categoryId) {
    throw new Error('Category ID is required');
  }
  await apiClient.delete(`/knowledge/categories/${categoryId}`);
}

/**
 * Move category to a different parent
 * PUT /knowledge/categories/:id/move
 */
export async function moveCategory(
  categoryId: string,
  newParentId: string | null
): Promise<DocCategory> {
  if (!categoryId) {
    throw new Error('Category ID is required');
  }
  return await apiClient.put(`/knowledge/categories/${categoryId}/move`, {
    newParentId,
  });
}

// ============================================================================
// TREE / HIERARCHY OPERATIONS
// ============================================================================

/**
 * Get root nodes (categories and articles) for a product
 * GET /knowledge/categories/root/:productId
 */
export async function getRootNodes(productId: string, status?: string): Promise<any[]> {
  if (!productId) {
    throw new Error('Product ID is required');
  }
  const params: any = {};
  if (status) params.status = status;
  return await apiClient.get(`/knowledge/categories/root/${productId}`, { params });
}

/**
 * Get child nodes (categories and articles) for a parent
 * GET /knowledge/nodes/:parentId
 */
export async function getChildNodes(parentId: string): Promise<any[]> {
  if (!parentId) {
    throw new Error('Parent ID is required');
  }
  return await apiClient.get(`/knowledge/nodes/${parentId}`);
}

/**
 * Get full hierarchy path for a node
 * GET /knowledge/nodes/:nodeId/path
 */
export async function getNodePath(nodeId: string): Promise<Array<{ id: string; name: string }>> {
  if (!nodeId) {
    throw new Error('Node ID is required');
  }
  return await apiClient.get(`/knowledge/nodes/${nodeId}/path`);
}

// ============================================================================
// VERSION OPERATIONS
// ============================================================================

export interface CreateVersionPayload {
  articleId: string;
  versionNumber: number;
  contentSnapshot: string;
  titleSnapshot: string;
  summarySnapshot: string;
  changeSummary: string;
  author: {
    id: string;
    name: string;
    role: 'admin' | 'editor' | 'reviewer' | 'viewer';
  };
}

/**
 * Create a new version of an article
 * POST /knowledge/articles/:id/versions
 */
export async function createVersion(
  articleId: string,
  payload: Omit<CreateVersionPayload, 'articleId'>
): Promise<DocVersion> {
  if (!articleId) {
    throw new Error('Article ID is required');
  }
  return await apiClient.post(`/knowledge/articles/${articleId}/versions`, payload);
}

/**
 * List versions for an article
 * GET /knowledge/articles/:id/versions
 */
export async function listVersions(articleId: string): Promise<DocVersion[]> {
  if (!articleId) {
    throw new Error('Article ID is required');
  }
  return await apiClient.get(`/knowledge/articles/${articleId}/versions`);
}

/**
 * Get a specific version
 * GET /knowledge/articles/:id/versions/:versionId
 */
export async function getVersion(articleId: string, versionId: string): Promise<DocVersion> {
  if (!articleId || !versionId) {
    throw new Error('Article ID and Version ID are required');
  }
  return await apiClient.get(`/knowledge/articles/${articleId}/versions/${versionId}`);
}

/**
 * Restore article to a specific version
 * POST /knowledge/articles/:id/versions/:versionId/restore
 */
export async function restoreVersion(
  articleId: string,
  versionId: string
): Promise<DocArticle> {
  if (!articleId || !versionId) {
    throw new Error('Article ID and Version ID are required');
  }
  return await apiClient.post(`/knowledge/articles/${articleId}/versions/${versionId}/restore`, {});
}

// ============================================================================
// SEARCH & FILTER OPERATIONS
// ============================================================================

/**
 * Search articles across product
 * GET /knowledge/articles/search?q=query&productId=id
 */
export async function searchArticles(
  productId: string,
  query: string,
  limit: number = 20
): Promise<DocArticle[]> {
  if (!productId || !query) {
    return [];
  }
  return await apiClient.get('/knowledge/articles/search', {
    params: { q: query, productId, limit },
  });
}

/**
 * Get all articles in a category (recursive)
 * GET /knowledge/categories/:id/articles
 */
export async function getCategoryArticles(
  categoryId: string,
  recursive: boolean = false
): Promise<DocArticle[]> {
  if (!categoryId) {
    throw new Error('Category ID is required');
  }
  return await apiClient.get(`/knowledge/categories/${categoryId}/articles`, {
    params: { recursive },
  });
}

// ============================================================================
// BULK OPERATIONS
// ============================================================================

/**
 * Bulk update article statuses
 * PUT /knowledge/articles/bulk/status
 */
export async function bulkUpdateStatus(
  articleIds: string[],
  status: 'draft' | 'review' | 'published' | 'unpublished'
): Promise<{ success: number; failed: number }> {
  if (!Array.isArray(articleIds) || articleIds.length === 0) {
    throw new Error('Article IDs are required');
  }
  return await apiClient.put('/knowledge/articles/bulk/status', {
    articleIds,
    status,
  });
}

/**
 * Bulk delete articles
 * POST /knowledge/articles/bulk/delete
 */
export async function bulkDeleteArticles(articleIds: string[]): Promise<{ deleted: number }> {
  if (!Array.isArray(articleIds) || articleIds.length === 0) {
    throw new Error('Article IDs are required');
  }
  return await apiClient.post('/knowledge/articles/bulk/delete', { articleIds });
}

// ============================================================================
// EXPORT & IMPORT OPERATIONS
// ============================================================================

/**
 * Export article as PDF
 * GET /knowledge/articles/:id/export/pdf
 */
export async function exportArticlePdf(articleId: string): Promise<Blob> {
  if (!articleId) {
    throw new Error('Article ID is required');
  }
  return await apiClient.get(`/knowledge/articles/${articleId}/export/pdf`, {
    responseType: 'blob',
  });
}

/**
 * Export article as Markdown
 * GET /knowledge/articles/:id/export/markdown
 */
export async function exportArticleMarkdown(articleId: string): Promise<string> {
  if (!articleId) {
    throw new Error('Article ID is required');
  }
  return await apiClient.get(`/knowledge/articles/${articleId}/export/markdown`);
}
