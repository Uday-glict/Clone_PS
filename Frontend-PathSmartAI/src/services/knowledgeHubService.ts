import { apiClient } from './apiClient';
import type { DocCategory } from '@/modules/knowledge-hub/types/manage-docs.types';

/**
 * Service for Knowledge Hub-related API calls
 */
export const knowledgeHubService = {
  /**
   * Create a new category or subcategory
   * POST /knowledge/categories
   */
  createCategory: async (payload: {
    userId: string;
    productId: string;
    workspaceId: string;
    categoryName: string;
    parentId?: string | null;
    categoryType?: string;
    createdBy: string;
    status?: string;
  }) => {
    return await apiClient.post('/knowledge/categories', payload);
  },

  /**
   * STEP 1: CREATE ARTICLE / SUBARTICLE (Sidebar node only)
   * POST /knowledge/articles
   */
  createArticleNode: async (payload: {
    userId: string;
    productId: string;
    workspaceId: string;
    categoryId: string | null;
    parentId: string | null;
    articleName: string;
    createdBy: string;
    status?: string;
  }) => {
    return await apiClient.post('/knowledge/articles', payload);
  },

  /**
   * Import PDF/DOCX content for preview
   * POST /knowledge/articles/import-preview
   */
  importPreview: async (data: {
    file: File;
    articleId: string;
    userId: string;
    productId: string;
  }) => {
    const formData = new FormData();
    formData.append('file', data.file);
    formData.append('articleId', data.articleId);
    formData.append('userId', data.userId);
    formData.append('productId', data.productId);

    return await apiClient.post('/knowledge/articles/import-preview', formData, {
      timeout: 120_000, // Includes embedded media uploads and source storage.
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  /**
   * STEP 2: ADD / EDIT ARTICLE CONTENT
   * POST /knowledge/articles/content
   * Content-Type: multipart/form-data
   */
saveArticleContent: async (data: {
   articleId: string;
   userId: string;
   productId: string;
   articleName: string;
   contentType: 'html' | 'markdown' | 'text';
   content: string;
   file?: File;
   attachments?: File[];
   sourcePdfUrl?: string;
   sourcePdfName?: string;
   pageCount?: number;
   pdfHeadings?: string;
   summary?: string;
   baseVersionId?: string;
   status?: string;
   }) => {
   const formData = new FormData();
   formData.append("articleId", data.articleId);
   formData.append("userId", data.userId);
   formData.append("productId", data.productId);
   formData.append("articleName", data.articleName);
   formData.append("contentType", data.contentType);
   formData.append("content", data.content);

   // Overview text is a metadata field, persisted separately from content.
   if (typeof data.summary === "string") {
   formData.append("summary", data.summary);
   }

   // Optimistic concurrency: the draft version this editor loaded. The server
   // refuses the save with 409 if another session saved in the meantime.
   if (data.baseVersionId) {
   formData.append("baseVersionId", data.baseVersionId);
   }

   // Source PDF reference produced by the import step (the file itself was
   // already stored server-side, so it is never re-uploaded here).
   if (data.sourcePdfUrl) {
   formData.append("sourcePdfUrl", data.sourcePdfUrl);
   }
   if (data.sourcePdfName) {
   formData.append("sourcePdfName", data.sourcePdfName);
   }
   if (typeof data.pageCount === "number") {
   formData.append("pageCount", String(data.pageCount));
   }
   if (data.pdfHeadings) {
   formData.append("pdfHeadings", data.pdfHeadings);
   }
    
    if (data.status) {
      formData.append("status", data.status);
    }
    
    if (data.file) {
      formData.append("file", data.file);
    }
    
    if (data.attachments && data.attachments.length > 0) {
      data.attachments.forEach((file, index) => {
        formData.append(`attachments[${index}]`, file);
      });
    }

    return await apiClient.put('/knowledge/articles/content', formData);
  },

  /**
   * Fetch article details
   * GET /knowledge/articles/:articleId
   */
  getArticle: async (articleId: string, status?: string, userId?: string) => {
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    // Reading with a userId records the open for the "Recently opened" view.
    if (userId) params.set('userId', userId);
    const qs = params.toString();
    return await apiClient.get(`/knowledge/articles/${articleId}${qs ? `?${qs}` : ''}`);
  },

  /**
   * Quick Access views
   * GET /knowledge/views/:view/:productId/:workspaceId
   */
  getWorkspaceView: async (
    productId: string,
    workspaceId: string,
    view: string,
    opts?: { userId?: string; search?: string; limit?: number },
  ) => {
    const params = new URLSearchParams();
    if (opts?.userId) params.set('userId', opts.userId);
    if (opts?.search) params.set('search', opts.search);
    if (opts?.limit) params.set('limit', String(opts.limit));
    const qs = params.toString();
    return await apiClient.get(`/knowledge/views/${view}/${productId}/${workspaceId}${qs ? `?${qs}` : ''}`);
  },

  /**
   * Badge counts for every Quick Access view
   * GET /knowledge/views/counts/:productId/:workspaceId
   */
  getWorkspaceViewCounts: async (productId: string, workspaceId: string, userId?: string) => {
    const qs = userId ? `?userId=${userId}` : '';
    return await apiClient.get(`/knowledge/views/counts/${productId}/${workspaceId}${qs}`);
  },

  /**
   * Update category
   * PUT /knowledge/categories/:categoryId
   */
  updateCategory: async (
    categoryId: string,
    payload: Partial<DocCategory> & { status?: string; userId?: string }
  ) => {
    return await apiClient.put(`/knowledge/categories/${categoryId}`, payload);
  },

  /**
   * Publish category
   * PUT /knowledge/categories/:categoryId/publish
   */
  publishCategory: async (categoryId: string, userId: string) => {
    return await apiClient.put(`/knowledge/categories/${categoryId}/publish`, { userId });
  },

  /**
   * Hide / show article
   * PUT /knowledge/articles/:articleId/visibility
   */
  setArticleVisibility: async (articleId: string, isVisible: boolean, userId: string) => {
    return await apiClient.put(`/knowledge/articles/${articleId}/visibility`, { isVisible, userId });
  },

  /**
   * Hide / show category
   * PUT /knowledge/categories/:categoryId/visibility
   */
  setCategoryVisibility: async (categoryId: string, isVisible: boolean, userId: string) => {
    return await apiClient.put(`/knowledge/categories/${categoryId}/visibility`, { isVisible, userId });
  },

  /**
   * Lock / unlock article (per-user lock)
   * PUT /knowledge/articles/:articleId/lock
   */
  lockArticle: async (articleId: string, locked: boolean, userId: string) => {
    return await apiClient.put(`/knowledge/articles/${articleId}/lock`, { locked, userId });
  },

  /**
   * Pin / unpin article (Featured on Dashboard)
   * PUT /knowledge/articles/:articleId/pin
   */
  pinArticle: async (articleId: string, isPinned: boolean, userId: string) => {
    return await apiClient.put(`/knowledge/articles/${articleId}/pin`, { isPinned, userId });
  },

  /**
   * Pin / unpin category (Featured on Dashboard)
   * PUT /knowledge/categories/:categoryId/pin
   */
  pinCategory: async (categoryId: string, isPinned: boolean, userId: string) => {
    return await apiClient.put(`/knowledge/categories/${categoryId}/pin`, { isPinned, userId });
  },

  /**
   * Pinned published items for the Dashboard Featured section
   * GET /knowledge/pinned?productId=
   */
  getPinned: async (productId?: string) => {
    const url = productId ? `/knowledge/pinned?productId=${productId}` : `/knowledge/pinned`;
    return await apiClient.get(url);
  },

  /**
   * Load category versions
   * GET /knowledge/categories/:categoryId/versions
   */
  getCategoryVersions: async (categoryId: string) => {
    return await apiClient.get(`/knowledge/categories/${categoryId}/versions`);
  },

  /**
   * Load article versions
   * GET /knowledge/articles/:articleId/versions?status=all
   */
  getArticleVersions: async (articleId: string) => {
    return await apiClient.get(`/knowledge/articles/${articleId}/versions?status=all`);
  },

  /**
   * Fetch specific article version details
   * GET /knowledge/articles/:articleId/version/:versionId?status=:status
   */
  getArticleVersionDetails: async (articleId: string, versionId: string, status: string = 'draft') => {
    return await apiClient.get(`/knowledge/articles/${articleId}/version/${versionId}?status=${status}`);
  },

  /**
   * Restore category version
   * POST /knowledge/categories/:categoryId/restore
   */
  restoreCategoryVersion: async (categoryId: string, versionNumber: number, userId: string) => {
    return await apiClient.post(`/knowledge/categories/${categoryId}/restore`, { versionNumber, userId });
  },

  /**
   * Restore article version
   * POST /knowledge/articles/:articleId/restore/:versionId
   */
  restoreArticleVersion: async (articleId: string, versionId: string, payload: { status: string; userId: string }) => {
    return await apiClient.post(`/knowledge/articles/${articleId}/restore/${versionId}`, payload);
  },

  /**
   * Publish article
   * PUT /knowledge/articles/:articleId/publish
   */
  publishArticle: async (articleId: string, userId: string) => {
    return await apiClient.put(`/knowledge/articles/${articleId}/publish`, { userId });
  },

  /**
   * Delete article
   * DELETE /knowledge/articles/:articleId
   */
  deleteArticle: async (articleId: string, userId?: string) => {
    return await apiClient.delete(`/knowledge/articles/${articleId}`, { data: userId ? { userId } : {} } as any);
  },

  /**
   * Delete category
   * DELETE /knowledge/categories/:categoryId
   */
  deleteCategory: async (categoryId: string, userId?: string) => {
    return await apiClient.delete(`/knowledge/categories/${categoryId}`, { data: userId ? { userId } : {} } as any);
  },

  /**
   * Load full hierarchy for a product
   * GET /knowledge/hierarchy/:productId
   */
  getFullHierarchy: async (
    productId: string,
    workspaceId: string,
    status?: string,
    languageCode?: string
  ) => {
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    if (languageCode) params.set('languageCode', languageCode);
    const qs = params.toString();
    return await apiClient.get(`/knowledge/hierarchy/${productId}/${workspaceId}${qs ? `?${qs}` : ''}`);
  },

  /**
   * Reorder nodes (same parent)
   * PUT /knowledge/reorder
   */
  reorderNodes: async (payload: {
    nodes: Array<{ id: string; type: 'category' | 'article'; orderIndex: number }>;
    parentId: string | null;
    productId?: string;
    workspaceId?: string;
    activeId?: string;
    overId?: string;
  }, userId: string) => {
    return await apiClient.put('/knowledge/reorder', {
      nodes: payload.nodes,
      parentId: payload.parentId,
      productId: payload.productId,
      workspaceId: payload.workspaceId,
      userId,
    });
  },

  /**
   * Move node (different parent)
   * PUT /knowledge/move
   */
  moveNode: async (payload: {
    activeId: string;
    newParentId: string | null;
    type: 'category' | 'article';
    productId?: string;
    workspaceId?: string;
    oldParentId?: string | null;
    sourceNodes?: Array<{ id: string; type: 'category' | 'article'; orderIndex: number }>;
    destinationNodes?: Array<{ id: string; type: 'category' | 'article'; orderIndex: number }>;
  }, userId: string) => {
    return await apiClient.put('/knowledge/move', {
      id: payload.activeId,
      type: payload.type,
      newParentId: payload.newParentId,
      productId: payload.productId,
      workspaceId: payload.workspaceId,
      oldParentId: payload.oldParentId,
      sourceNodes: payload.sourceNodes,
      destinationNodes: payload.destinationNodes,
      userId,
    });
  },

  /**
   * Update article metadata (title, status, visibility, etc.)
   * PUT /knowledge/articles/:articleId
   */
  updateArticleMetadata: async (id: string, updates: any) => {
    return await apiClient.put(`/knowledge/articles/${id}`, updates);
  },

  /**
   * Clone an article (deep copy of the article + its sub-articles)
   * POST /knowledge/articles/:articleId/clone
   */
  cloneArticle: async (productId: string, workspaceId: string, articleId: string, userId: string) => {
    return await apiClient.post(`/knowledge/articles/${articleId}/clone`, {
      productId,
      workspaceId,
      userId,
    });
  },

  /**
   * Clone a category subtree (categories + articles + draft content)
   * POST /knowledge/categories/:categoryId/clone
   */
  cloneCategory: async (
    productId: string,
    workspaceId: string,
    categoryId: string,
    userId: string,
    name?: string
  ) => {
    return await apiClient.post(`/knowledge/categories/${categoryId}/clone`, {
      productId,
      workspaceId,
      userId,
      name,
    });
  },

  /**
   * Fetch root nodes for a product
   * GET /knowledge/categories/root/:productId
   */
  getRootNodes: async (
    productId: string,
    workspaceId: string,
    status?: string,
    languageCode?: string
  ) => {
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    if (languageCode) params.set('languageCode', languageCode);
    const qs = params.toString();
    return await apiClient.get(
      `/knowledge/categories/root/${productId}/${workspaceId}${qs ? `?${qs}` : ''}`
    );
  },

  /**
   * Fetch child nodes for a parent
   * GET /knowledge/nodes/:parentId
   */
  getChildNodes: async (
    parentId: string,
    productId: string,
    workspaceId: string,
    status?: string,
    languageCode?: string
  ) => {
    const params = new URLSearchParams({ productId, workspaceId, status: status || 'draft' });
    if (languageCode) params.set('languageCode', languageCode);
    const url = `/knowledge/nodes/${parentId}?${params.toString()}`;
    return await apiClient.get(url);
  },

  /**
   * Audit trail for a node, its subtree, or the whole workspace.
   * GET /knowledge/audit
   */
  getAuditLog: async (params: {
    productId: string;
    workspaceId: string;
    scope: 'node' | 'subtree' | 'workspace';
    nodeId?: string | null;
    action?: string;
    limit?: number;
    offset?: number;
  }) => {
    const query = new URLSearchParams({
      productId: params.productId,
      workspaceId: params.workspaceId,
      scope: params.scope,
      limit: String(params.limit ?? 25),
      offset: String(params.offset ?? 0),
    });
    if (params.nodeId) query.set('nodeId', params.nodeId);
    if (params.action) query.set('action', params.action);
    return await apiClient.get(`/knowledge/audit?${query.toString()}`);
  },

  /**
   * Derived content health for an article (word count, reading time, checks).
   * GET /knowledge/articles/:articleId/health
   */
  getArticleHealth: async (articleId: string) =>
    apiClient.get(`/knowledge/articles/${articleId}/health`),

  /**
   * Article metadata (tags, labels, SEO).
   * GET /knowledge/articles/:articleId/metadata
   */
  getArticleMetadata: async (
    articleId: string,
    scope?: { productId?: string; workspaceId?: string }
  ) => {
    const query = new URLSearchParams();
    if (scope?.productId) query.set('productId', scope.productId);
    if (scope?.workspaceId) query.set('workspaceId', scope.workspaceId);
    const suffix = query.toString() ? `?${query.toString()}` : '';
    return await apiClient.get(`/knowledge/articles/${articleId}/metadata${suffix}`);
  },

  /**
   * Patch article metadata. Sends only the changed parts; the server merges.
   * PUT /knowledge/articles/:articleId/metadata
   */
  saveArticleMetadata: async (
    articleId: string,
    patch: {
      summary?: string;
      tags?: string[];
      labels?: string[];
      seo?: Record<string, unknown>;
      userId?: string;
      productId?: string;
      workspaceId?: string;
    }
  ) => {
    return await apiClient.put(`/knowledge/articles/${articleId}/metadata`, patch);
  },

  /**
   * Distinct tags/labels already used in a workspace.
   * GET /knowledge/metadata/facets
   */
  getMetadataFacets: async (productId: string, workspaceId: string) => {
    const query = new URLSearchParams({ productId, workspaceId });
    return await apiClient.get(`/knowledge/metadata/facets?${query.toString()}`);
  },

  /**
   * Related articles / categories for one node.
   * GET /knowledge/relations/:type/:id
   */
  getNodeRelations: async (type: 'article' | 'category', id: string) =>
    apiClient.get(`/knowledge/relations/${type}/${id}`),

  /** Replace the relation set. PUT /knowledge/relations/:type/:id */
  saveNodeRelations: async (
    type: 'article' | 'category',
    id: string,
    payload: {
      productId: string;
      workspaceId: string;
      userId: string;
      related: { id: string; type: 'article' | 'category' }[];
    }
  ) => apiClient.put(`/knowledge/relations/${type}/${id}`, payload),

  /** Per-user favorite/follow/rating plus the feedback list. */
  getArticleEngagement: async (articleId: string, userId?: string) => {
    const query = userId ? `?userId=${encodeURIComponent(userId)}` : '';
    return apiClient.get(`/knowledge/articles/${articleId}/engagement${query}`);
  },

  updateArticleEngagement: async (
    articleId: string,
    payload: { userId: string; isFavorite?: boolean; isFollowing?: boolean; rating?: number | null }
  ) => apiClient.put(`/knowledge/articles/${articleId}/engagement`, payload),

  addArticleFeedback: async (
    articleId: string,
    payload: { userId: string; rating?: number | null; comment?: string | null }
  ) => apiClient.post(`/knowledge/articles/${articleId}/feedback`, payload),

  /** Schedule or cancel publication. PUT /knowledge/articles/:articleId/schedule */
  setArticleSchedule: async (
    articleId: string,
    payload: { userId: string; scheduledAt: string | null }
  ) => apiClient.put(`/knowledge/articles/${articleId}/schedule`, payload),

  /**
   * Recycle bin for a workspace (deleted batches + retention).
   * GET /knowledge/recycle/:productId/:workspaceId
   */
  getRecycleBin: async (productId: string, workspaceId: string) =>
    apiClient.get(`/knowledge/recycle/${productId}/${workspaceId}`),

  /** Restore the delete operation that contains this item. */
  restoreRecycleItem: async (recycleId: string, userId: string) =>
    apiClient.post(`/knowledge/recycle/${recycleId}/restore`, { userId }),

  /** Permanently delete one recycled batch. */
  purgeRecycleItem: async (recycleId: string, userId: string) =>
    apiClient.delete(`/knowledge/recycle/${recycleId}`, { data: { userId } }),

  /** Empty the whole workspace recycle bin. */
  emptyRecycleBin: async (productId: string, workspaceId: string, userId: string) =>
    apiClient.delete(`/knowledge/recycle/${productId}/${workspaceId}`, { data: { userId } }),

  /**
   * Upload media files (images, videos)
   * POST /knowledge/media
   */
  uploadMedia: async (file: File, productId?: string, userId?: string) => {
    const formData = new FormData();
    formData.append('file', file);
    if (productId) formData.append('productId', productId);
    if (userId) formData.append('userId', userId);
    return await apiClient.post('/knowledge/media/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  // --- Documentation projects ---------------------------------------------

  /** Personal organization of the signed-in user (created on demand). */
  getOrganization: async (userId: string) =>
    apiClient.get(`/knowledge/organizations?userId=${encodeURIComponent(userId)}`),

  getProjects: async (organizationId?: string) =>
    apiClient.get(
      organizationId
        ? `/knowledge/projects?organizationId=${encodeURIComponent(organizationId)}`
        : '/knowledge/projects'
    ),

  getProject: async (projectId: string) => apiClient.get(`/knowledge/projects/${projectId}`),

  createProject: async (payload: {
    organizationId: string;
    projectName: string;
    description?: string | null;
    projectSlug?: string | null;
    productIds: string[];
    defaultLanguageCode?: string;
    defaultLanguageName?: string;
    userId: string;
  }) => apiClient.post('/knowledge/projects', payload),

  updateProject: async (
    projectId: string,
    payload: {
      projectName?: string;
      description?: string | null;
      defaultLanguageCode?: string;
      userId: string;
    }
  ) => apiClient.put(`/knowledge/projects/${projectId}`, payload),

  setProjectStatus: async (projectId: string, status: 'active' | 'draft' | 'archived', userId: string) =>
    apiClient.put(`/knowledge/projects/${projectId}/status`, { status, userId }),

  /** Deletes an empty project (all its workspaces must be empty). */
  deleteProject: async (projectId: string, userId: string) =>
    apiClient.delete(`/knowledge/projects/${projectId}`, { data: { userId } }),

  // --- Workspaces of a project --------------------------------------------

  getProjectWorkspaces: async (projectId: string) =>
    apiClient.get(`/knowledge/projects/${projectId}/workspaces`),

  createProjectWorkspace: async (
    projectId: string,
    payload: {
      mode?: 'scratch' | 'clone';
      workspaceName: string;
      workspaceSlug?: string | null;
      description?: string | null;
      status?: string;
      sourceWorkspaceId?: string | null;
      cloneMode?: 'full' | 'selection';
      selectedCategoryIds?: string[];
      idempotencyKey?: string | null;
      userId: string;
    }
  ) => apiClient.post(`/knowledge/projects/${projectId}/workspaces`, payload),

  setWorkspaceStatus: async (workspaceId: string, status: string, userId: string) =>
    apiClient.put(`/knowledge/workspaces/${workspaceId}/status`, { status, userId }),

  // --- Workspace status vocabulary (owned by one project) ------------------

  getWorkspaceStatuses: async (projectId: string, includeInactive = false) =>
    apiClient.get(
      `/knowledge/projects/${projectId}/workspace-statuses${includeInactive ? '?includeInactive=true' : ''}`
    ),

  createWorkspaceStatus: async (
    projectId: string,
    payload: {
      statusCode: string;
      displayName: string;
      description?: string | null;
      badgeColor?: string;
      isReaderVisible?: boolean;
      allowsMain?: boolean;
      orderIndex?: number | null;
      userId: string;
    }
  ) => apiClient.post(`/knowledge/projects/${projectId}/workspace-statuses`, payload),

  updateWorkspaceStatusDefinition: async (
    projectId: string,
    statusCode: string,
    payload: {
      displayName?: string;
      description?: string | null;
      badgeColor?: string;
      isReaderVisible?: boolean;
      allowsMain?: boolean;
      isActive?: boolean;
      orderIndex?: number | null;
      userId: string;
    }
  ) =>
    apiClient.put(
      `/knowledge/projects/${projectId}/workspace-statuses/${statusCode}`,
      payload
    ),

  deleteWorkspaceStatusDefinition: async (
    projectId: string,
    statusCode: string,
    userId: string
  ) =>
    apiClient.delete(
      `/knowledge/projects/${projectId}/workspace-statuses/${statusCode}`,
      { data: { userId } }
    ),

  // --- Article status vocabulary (owned by one workspace, Manage Docs) ----

  getArticleStatuses: async (workspaceId: string, includeInactive = false) =>
    apiClient.get(
      `/knowledge/workspaces/${workspaceId}/article-statuses${includeInactive ? '?includeInactive=true' : ''}`
    ),

  createArticleStatus: async (
    workspaceId: string,
    payload: {
      statusCode: string;
      displayName: string;
      description?: string | null;
      badgeColor?: string;
      isReaderVisible?: boolean;
      isArchived?: boolean;
      orderIndex?: number | null;
      userId: string;
    }
  ) => apiClient.post(`/knowledge/workspaces/${workspaceId}/article-statuses`, payload),

  updateArticleStatusDefinition: async (
    workspaceId: string,
    statusCode: string,
    payload: {
      displayName?: string;
      description?: string | null;
      badgeColor?: string;
      isReaderVisible?: boolean;
      isArchived?: boolean;
      isActive?: boolean;
      orderIndex?: number | null;
      userId: string;
    }
  ) =>
    apiClient.put(
      `/knowledge/workspaces/${workspaceId}/article-statuses/${statusCode}`,
      payload
    ),

  deleteArticleStatusDefinition: async (
    workspaceId: string,
    statusCode: string,
    userId: string
  ) =>
    apiClient.delete(`/knowledge/workspaces/${workspaceId}/article-statuses/${statusCode}`, {
      data: { userId },
    }),

  setMainWorkspace: async (workspaceId: string, userId: string) =>
    apiClient.put(`/knowledge/workspaces/${workspaceId}/main`, { userId }),

  reorderProjectWorkspaces: async (projectId: string, workspaceIds: string[], userId: string) =>
    apiClient.put(`/knowledge/projects/${projectId}/workspaces/reorder`, { workspaceIds, userId }),

  deleteProjectWorkspace: async (workspaceId: string, userId: string) =>
    apiClient.delete(`/knowledge/workspaces/${workspaceId}`, { data: { userId } }),

  getCloneHistory: async (projectId: string) =>
    apiClient.get(`/knowledge/projects/${projectId}/clone-history`),

  // --- Languages -----------------------------------------------------------

  getProjectLanguages: async (projectId: string) =>
    apiClient.get(`/knowledge/projects/${projectId}/languages`),

  createProjectLanguage: async (
    projectId: string,
    payload: { languageCode: string; languageName: string; isRtl?: boolean; userId: string }
  ) => apiClient.post(`/knowledge/projects/${projectId}/languages`, payload),

  updateProjectLanguage: async (
    projectId: string,
    languageCode: string,
    payload: { languageName?: string; status?: 'active' | 'inactive'; isRtl?: boolean; orderIndex?: number }
  ) => apiClient.put(`/knowledge/projects/${projectId}/languages/${languageCode}`, payload),

  setDefaultProjectLanguage: async (projectId: string, languageCode: string, userId: string) =>
    apiClient.put(`/knowledge/projects/${projectId}/languages/${languageCode}/default`, { userId }),

  /** Public reader scope: resolves the project and refuses Beta/Deprecated. */
  getReaderScope: async (workspaceId: string) =>
    apiClient.get(`/knowledge/workspaces/${workspaceId}/reader-scope`),
};
