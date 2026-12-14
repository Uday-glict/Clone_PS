import React, { createContext, useContext, useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { productService } from '@/services/productService';
import { knowledgeHubService } from '@/services/knowledgeHubService';
import { handleApiError } from '@/utils/errorHandler';
import { toast } from 'sonner';
import { useKnowledgeHubStore } from '../modules/knowledge-hub/store/knowledgeHubStore';

const KnowledgeHubDataContext = createContext<any>(null);

/**
 * sp_list_project_workspaces returns project columns; the rest of Knowledge Hub
 * (sidebar, switchers, export) speaks the legacy workspace shape. Normalize in
 * one place instead of at every call site.
 */
const mapWorkspaceRow = (row: any) => ({
  ...row,
  id: row.id,
  workspaceId: row.id,
  name: row.workspaceName ?? row.name ?? 'Workspace',
  status: row.workspaceStatus ?? row.status ?? '',
  isMain: !!row.isMain,
  displayOrder: Number(row.displayOrder ?? 0),
});

export function KnowledgeHubDataProvider({ children, userId, productIdOverride }: { children: React.ReactNode, userId: string, productIdOverride?: string }) {
  const {
    status,
    productId: storeProductId,
    workspaceId,
    projectId,
    languageCode,
    setProductId,
    setWorkspaceId,
    setProjectId,
    setLanguageCode,
  } = useKnowledgeHubStore();
  const [products, setProducts] = useState<any[]>([]);
  const [workspaces, setWorkspaces] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [languages, setLanguages] = useState<any[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<any>(null);
  const [rootNodes, setRootNodes] = useState<any[]>([]);
  const [allCategories, setAllCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [treeLoading, setTreeLoading] = useState<boolean>(false);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);

  const getEffectiveProductId = useCallback(
    (override?: string) =>
      override ||
      storeProductId ||
      productIdOverride ||
      selectedProduct?.id ||
      "",
    [productIdOverride, selectedProduct?.id, storeProductId]
  );

  const childCacheRef = useRef<Map<string, any[]>>(new Map());
  const childInflightRef = useRef<Map<string, Promise<any[]>>>(new Map());
  const articleCacheRef = useRef<Map<string, any>>(new Map());
  const articleInflightRef = useRef<Map<string, Promise<any>>>(new Map());
  const rootInflightRef = useRef<Map<string, Promise<any[]>>>(new Map());

  // Clear cache when status changes
  useEffect(() => {
    childCacheRef.current.clear();
    articleCacheRef.current.clear();
    rootInflightRef.current.clear();
    childInflightRef.current.clear();
    articleInflightRef.current.clear();
    setRootNodes([]);
    setAllCategories([]);
  }, [status, workspaceId, storeProductId, productIdOverride, projectId, languageCode]);

  // Fetch products on load
  const fetchProductsList = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      const data = await productService.getUserProducts(userId);
      setProducts(data || []);
      if (data && data.length > 0 && !selectedProduct) {
        setSelectedProduct(data[0]);
        setProductId(data[0].id);
      }
      return data;
    } catch (error) {
      handleApiError(error);
    } finally {
      setLoading(false);
    }
  }, [userId, selectedProduct, setProductId]);

  const fetchWorkspaces = useCallback(async (_productId: string) => {
    // A workspace is always owned by a documentation project. Never fall back
    // to the removed product-scoped workspace API.
    if (!projectId) {
      setWorkspaces([]);
      setWorkspaceId("");
      return [];
    }
    try {
      const data: any = await knowledgeHubService.getProjectWorkspaces(projectId);
      const rows = (Array.isArray(data) ? data : data?.data ?? []).map(mapWorkspaceRow);
      setWorkspaces(rows);
      if (rows.length > 0 && !rows.some((w: any) => w.id === workspaceId)) {
        setWorkspaceId((rows.find((w: any) => w.isMain) || rows[0]).id);
      }
      return rows;
    } catch (error) {
      handleApiError(error);
      return [];
    }
  }, [projectId, setWorkspaceId, workspaceId]);

  useEffect(() => {
    fetchProductsList();
  }, [fetchProductsList]);

  // Fetch root nodes when selected product changes
  const fetchRootNodes = useCallback(async (productIdParam?: string, force = false) => {
    const pId = getEffectiveProductId(productIdParam);
    if (!pId || !workspaceId) return;

    const cacheKey = `${pId}-${workspaceId}-${status}-${languageCode || 'default'}`;
    if (!force && rootNodes.length > 0 && !productIdParam) return rootNodes;

    const inflight = rootInflightRef.current.get(cacheKey);
    if (inflight) return inflight;
    
    setTreeLoading(true);
    const p = (async () => {
      try {
        const data = await knowledgeHubService.getRootNodes(pId, workspaceId, status, languageCode || undefined);
        setRootNodes(data || []);
        
        const rootCats = (data || []).filter((n: any) => n.type === 'category' || n.categoryName);
        setAllCategories(prev => {
          const others = prev.filter(p => !rootCats.some((r: any) => String(r.id) === String(p.id)));
          return [...others, ...rootCats];
        });
        
        return data;
      } catch (error) {
        handleApiError(error);
        return [];
      } finally {
        setTreeLoading(false);
        rootInflightRef.current.delete(cacheKey);
      }
    })();

    rootInflightRef.current.set(cacheKey, p);
    return p;
  }, [getEffectiveProductId, languageCode, rootNodes.length, status, workspaceId]);

  useEffect(() => {
    const pId = getEffectiveProductId();
    if (pId) void fetchWorkspaces(pId);
    if (pId && workspaceId) fetchRootNodes(pId);
  }, [fetchRootNodes, fetchWorkspaces, getEffectiveProductId, status, workspaceId]);

  // Load child nodes
  const fetchChildNodes = useCallback(async (parentId: string, force = false) => {
    if (!parentId) return [];
    const pId = getEffectiveProductId();
    if (!pId || !workspaceId) return [];
    const cacheKey = `${pId}-${workspaceId}-${status}-${languageCode || 'default'}-${parentId}`;

    if (!force) {
      const cached = childCacheRef.current.get(cacheKey);
      if (cached) return cached;
    }

    const inflight = childInflightRef.current.get(cacheKey);
    if (inflight) return inflight;

    const p = (async () => {
      try {
        const children = await knowledgeHubService.getChildNodes(
          parentId,
          pId,
          workspaceId,
          status,
          languageCode || undefined
        );
        childCacheRef.current.set(cacheKey, children || []);

        const childCats = (children || []).filter((n: any) => n.type === 'category' || n.categoryName);
        if (childCats.length > 0) {
          setAllCategories((prev) => {
            const others = prev.filter((p) => !childCats.some((r: any) => String(r.id) === String(p.id)));
            return [...others, ...childCats];
          });
        }
        return children || [];
      } catch (error) {
        handleApiError(error);
        return [];
      } finally {
        childInflightRef.current.delete(cacheKey);
      }
    })();

    childInflightRef.current.set(cacheKey, p);
    return p;
  }, [getEffectiveProductId, languageCode, status, workspaceId]);

  const getArticleDetails = useCallback(async (articleId: string, force = false) => {
    if (!articleId) return null;
    // The article-details endpoint only knows draft|published. The tree filter
    // 'all' is a listing concern, so article content falls back to draft.
    const articleStatus = status === 'all' ? 'draft' : status;
    const cacheKey = `${articleId}-${articleStatus}`;

    if (!force) {
      const cached = articleCacheRef.current.get(cacheKey);
      if (cached) return cached;
    }

    const inflight = articleInflightRef.current.get(cacheKey);
    if (inflight) return inflight;

    const p = (async () => {
      try {
        // Passing the user id turns the read into an "open" signal for the
        // Recently opened view; without it the request stays a plain read.
        const data = await knowledgeHubService.getArticle(articleId, articleStatus, userId || undefined);
        articleCacheRef.current.set(cacheKey, data);
        return data;
      } catch (error) {
        handleApiError(error);
        return null;
      } finally {
        articleInflightRef.current.delete(cacheKey);
      }
    })();

    articleInflightRef.current.set(cacheKey, p);
    return p;
  }, [status]);

  const createArticle = async (payload: {
    categoryId: string | null;
    parentId: string | null;
    articleName: string;
  }) => {
    setActionLoading(true);
    try {
      const effectiveProductId = getEffectiveProductId();
      if (!effectiveProductId || !workspaceId) throw new Error('Product and workspace are required');

      const res = await knowledgeHubService.createArticleNode({
        ...payload,
        userId,
        productId: effectiveProductId,
        workspaceId,
        createdBy: userId,
        status,
      });
      
      toast.success(res?.message || 'Article node created successfully');
      childCacheRef.current.clear();
      await fetchRootNodes(undefined, true);
      return { success: true, data: res };
    } catch (error: any) {
      handleApiError(error);
      return { success: false, error };
    } finally {
      setActionLoading(false);
    }
  };

const saveContent = async (data: {
   articleId: string;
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
   silent?: boolean;
   publish?: boolean;
   }) => {
    setSaving(true);
    try {
      const res = await knowledgeHubService.saveArticleContent({
        ...data,
        userId,
        productId: storeProductId || productIdOverride || selectedProduct?.id,
        status,
      });
      
      if (data.publish) {
        await knowledgeHubService.publishArticle(data.articleId, userId);
      }
      
      if (!data.silent) {
        toast.success(res?.message || (data.publish ? 'Article published successfully' : 'Article content saved successfully'));
      }

      // The server sanitizer reports anything it had to remove. Surface it so a
      // pasted <script>/iframe does not disappear from the author's content
      // without them knowing why.
      const warnings: string[] = Array.isArray(res?.data?.warnings) ? res.data.warnings : [];
      if (warnings.length > 0) {
        toast.warning(
          `Saved with changes: ${warnings.join(' ')}`,
          { duration: 10000 }
        );
      }
      
      articleCacheRef.current.delete(`${data.articleId}-${status}`);
      await fetchRootNodes(undefined, true);
      return { success: true, data: res };
    } catch (error: any) {
      handleApiError(error);
      return { success: false, error };
    } finally {
      setSaving(false);
    }
  };

  const deleteArticle = async (articleId: string) => {
    setActionLoading(true);
    try {
      const res = await knowledgeHubService.deleteArticle(articleId, userId);
      toast.success(res?.message || 'Article deleted successfully');
      childCacheRef.current.clear();
      await fetchRootNodes(undefined, true);
      return { success: true };
    } catch (error) {
      handleApiError(error);
      return { success: false, error };
    } finally {
      setActionLoading(false);
    }
  };

  const deleteCategory = async (categoryId: string) => {
    setActionLoading(true);
    try {
      const res = await knowledgeHubService.deleteCategory(categoryId, userId);
      toast.success(res?.message || 'Category deleted successfully');
      childCacheRef.current.clear();
      await fetchRootNodes(undefined, true);
      return { success: true };
    } catch (error) {
      handleApiError(error);
      return { success: false, error };
    } finally {
      setActionLoading(false);
    }
  };

  const cloneArticle = async (articleId: string) => {
    setActionLoading(true);
    try {
      const effectiveProductId = getEffectiveProductId();
      if (!effectiveProductId || !workspaceId || !userId) {
        throw new Error('Product, workspace and user are required to clone an article');
      }
      const res = await knowledgeHubService.cloneArticle(effectiveProductId, workspaceId, articleId, userId);
      toast.success(res?.message || 'Article cloned successfully');
      childCacheRef.current.clear();
      await fetchRootNodes(undefined, true);
      return { success: true, data: res };
    } catch (error) {
      handleApiError(error);
      return { success: false, error };
    } finally {
      setActionLoading(false);
    }
  };

  const cloneCategory = async (categoryId: string) => {
    setActionLoading(true);
    try {
      const effectiveProductId = getEffectiveProductId();
      if (!effectiveProductId || !workspaceId || !userId) {
        throw new Error('Product, workspace and user are required to clone a category');
      }
      const res = await knowledgeHubService.cloneCategory(effectiveProductId, workspaceId, categoryId, userId);
      toast.success(res?.message || 'Category cloned successfully');
      childCacheRef.current.clear();
      await fetchRootNodes(undefined, true);
      return { success: true, data: res };
    } catch (error) {
      handleApiError(error);
      return { success: false, error };
    } finally {
      setActionLoading(false);
    }
  };

  const reorderNodes = async (payload: {
    activeId: string;
    overId: string;
    parentId: string | null;
    type: 'category' | 'article';
    nodes: Array<{ id: string; type: 'category' | 'article'; orderIndex: number }>;
  }) => {
    try {
      const effectiveProductId = getEffectiveProductId();
      if (!effectiveProductId || !workspaceId) throw new Error('Product and workspace are required to reorder nodes');
      const res = await knowledgeHubService.reorderNodes({ ...payload, productId: effectiveProductId, workspaceId }, userId);
      toast.success(res?.message || 'Node order updated successfully');
      childCacheRef.current.clear();
      await fetchRootNodes(undefined, true);
      return { success: true };
    } catch (error) {
      handleApiError(error);
      return { success: false, error };
    }
  };

  const moveNode = async (payload: {
    activeId: string;
    newParentId: string | null;
    type: 'category' | 'article';
    oldParentId?: string | null;
    sourceNodes?: Array<{ id: string; type: 'category' | 'article'; orderIndex: number }>;
    destinationNodes?: Array<{ id: string; type: 'category' | 'article'; orderIndex: number }>;
  }) => {
    try {
      const effectiveProductId = getEffectiveProductId();
      if (!effectiveProductId || !workspaceId) throw new Error('Product and workspace are required to move nodes');
      const res = await knowledgeHubService.moveNode({ ...payload, productId: effectiveProductId, workspaceId }, userId);
      toast.success(res?.message || 'Node moved successfully');
      childCacheRef.current.clear(); 
      await fetchRootNodes(undefined, true);
      return { success: true };
    } catch (error) {
      handleApiError(error);
      return { success: false, error };
    }
  };

  const updateArticle = async (articleId: string, payload: any) => {
    setActionLoading(true);
    try {
      const res = await knowledgeHubService.updateArticleMetadata(articleId, payload);
      toast.success(res?.message || 'Article updated successfully');
      childCacheRef.current.delete(`${articleId}-${status}`);
      await fetchRootNodes(undefined, true);
      return { success: true };
    } catch (error) {
      handleApiError(error);
      return { success: false, error };
    } finally {
      setActionLoading(false);
    }
  };

  const updateCategory = async (categoryId: string, payload: any) => {
    setActionLoading(true);
    try {
      const res = await knowledgeHubService.updateCategory(categoryId, payload);
      toast.success(res?.message || 'Category updated successfully');
      childCacheRef.current.clear();
      await fetchRootNodes(undefined, true);
      return { success: true };
    } catch (error) {
      handleApiError(error);
      return { success: false, error };
    } finally {
      setActionLoading(false);
    }
  };

  const publishCategory = async (categoryId: string) => {
    setActionLoading(true);
    try {
      const res = await knowledgeHubService.publishCategory(categoryId, userId);
      toast.success(res?.message || 'Category published successfully');
      return { success: true };
    } catch (error) {
      handleApiError(error);
      return { success: false, error };
    } finally {
      setActionLoading(false);
    }
  };

  // --- Visibility / Lock / Pin (single toast handled by the caller) -----------

  const setArticleVisibility = async (articleId: string, isVisible: boolean) => {
    setActionLoading(true);
    try {
      await knowledgeHubService.setArticleVisibility(articleId, isVisible, userId);
      childCacheRef.current.clear();
      await fetchRootNodes(undefined, true);
      return { success: true };
    } catch (error) {
      handleApiError(error);
      return { success: false, error };
    } finally {
      setActionLoading(false);
    }
  };

  const setCategoryVisibility = async (categoryId: string, isVisible: boolean) => {
    setActionLoading(true);
    try {
      await knowledgeHubService.setCategoryVisibility(categoryId, isVisible, userId);
      childCacheRef.current.clear();
      await fetchRootNodes(undefined, true);
      return { success: true };
    } catch (error) {
      handleApiError(error);
      return { success: false, error };
    } finally {
      setActionLoading(false);
    }
  };

  const lockArticle = async (articleId: string, locked: boolean) => {
    setActionLoading(true);
    try {
      await knowledgeHubService.lockArticle(articleId, locked, userId);
      childCacheRef.current.clear();
      await fetchRootNodes(undefined, true);
      return { success: true };
    } catch (error) {
      handleApiError(error);
      return { success: false, error };
    } finally {
      setActionLoading(false);
    }
  };

  const pinArticle = async (articleId: string, isPinned: boolean) => {
    setActionLoading(true);
    try {
      await knowledgeHubService.pinArticle(articleId, isPinned, userId);
      childCacheRef.current.clear();
      await fetchRootNodes(undefined, true);
      return { success: true };
    } catch (error) {
      handleApiError(error);
      return { success: false, error };
    } finally {
      setActionLoading(false);
    }
  };

  const pinCategory = async (categoryId: string, isPinned: boolean) => {
    setActionLoading(true);
    try {
      await knowledgeHubService.pinCategory(categoryId, isPinned, userId);
      childCacheRef.current.clear();
      await fetchRootNodes(undefined, true);
      return { success: true };
    } catch (error) {
      handleApiError(error);
      return { success: false, error };
    } finally {
      setActionLoading(false);
    }
  };

  const restoreVersion = async (type: 'article' | 'category', id: string, versionId: string, options?: { status: string }) => {
    setActionLoading(true);
    try {
      if (type === 'article') {
        await knowledgeHubService.restoreArticleVersion(id, versionId, { 
          status: options?.status || 'draft',
          userId: userId 
        });
      } else {
        await knowledgeHubService.restoreCategoryVersion(id, parseInt(versionId), userId);
      }
      toast.success('Version restored successfully');
      await fetchRootNodes(undefined, true);
      return { success: true };
    } catch (error) {
      handleApiError(error);
      return { success: false, error };
    } finally {
      setActionLoading(false);
    }
  };

  const getArticleVersions = useCallback(async (articleId: string) => {
    try {
      return await knowledgeHubService.getArticleVersions(articleId);
    } catch (error) {
      handleApiError(error);
      return null;
    }
  }, []);

  const getArticleVersionDetails = useCallback(async (articleId: string, versionId: string, status: string) => {
    try {
      return await knowledgeHubService.getArticleVersionDetails(articleId, versionId, status);
    } catch (error) {
      handleApiError(error);
      return null;
    }
  }, []);

  const submitCategory = async (payload: any) => {
    setActionLoading(true);
    try {
      const effectiveProductId = getEffectiveProductId();
      if (!effectiveProductId || !workspaceId) throw new Error('Product and workspace are required');

      const res = await knowledgeHubService.createCategory({
        ...payload,
        userId,
        productId: effectiveProductId,
        workspaceId,
        createdBy: userId,
      });
      
      toast.success(res?.message || 'Category created successfully');
      childCacheRef.current.clear();
      await fetchRootNodes(undefined, true);
      return { success: true, data: res };
    } catch (error: any) {
      handleApiError(error);
      return { success: false, error };
    } finally {
      setActionLoading(false);
    }
  };

  const invalidateChildren = useCallback((parentId: string) => {
    if (!parentId) return;
    childCacheRef.current.delete(parentId);
  }, []);

  const publishArticle = async (articleId: string) => {
    setActionLoading(true);
    try {
      const res = await knowledgeHubService.publishArticle(articleId, userId);
      toast.success(res?.message || 'Article published successfully');
      await fetchRootNodes(undefined, true);
      return { success: true };
    } catch (error) {
      handleApiError(error);
      return { success: false, error };
    } finally {
      setActionLoading(false);
    }
  };

  // --- Documentation project scope ----------------------------------------
  const fetchProjects = useCallback(async () => {
    if (!userId) return [];
    try {
      const org: any = await knowledgeHubService.getOrganization(userId);
      const organizations = Array.isArray(org)
        ? org
        : Array.isArray(org?.data)
          ? org.data
          : org?.data?.id || org?.id
            ? [org?.data?.id ? org.data : org]
            : [];
      const organizationId = organizations[0]?.id ?? null;
      const list: any = await knowledgeHubService.getProjects(organizationId || undefined);
      const rows = Array.isArray(list) ? list : list?.data ?? [];
      setProjects(rows);
      return rows;
    } catch (error) {
      handleApiError(error);
      return [];
    }
  }, [userId]);

  useEffect(() => {
    void fetchProjects();
  }, [fetchProjects]);

  // Attach the project that owns the active product, so the header never shows
  // a project-less workspace list while the tree is project scoped.
  useEffect(() => {
    if (projectId || projects.length === 0) return;
    const candidate =
      projects.find((p: any) => p.productId === storeProductId) ||
      projects.find((p: any) => (p.products || []).some((x: any) => x.id === storeProductId)) ||
      null;
    if (candidate) setProjectId(candidate.id);
  }, [projects, projectId, storeProductId, setProjectId]);

  // Languages and workspaces of the active project. The language falls back to
  // the project default when the current one is not (or no longer) active.
  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    (async () => {
      try {
        const [langs, ws] = await Promise.all([
          knowledgeHubService.getProjectLanguages(projectId),
          knowledgeHubService.getProjectWorkspaces(projectId),
        ]);
        if (cancelled) return;
        const languageRows: any[] = Array.isArray(langs) ? langs : (langs as any)?.data ?? [];
        const workspaceRows: any[] = (Array.isArray(ws) ? ws : (ws as any)?.data ?? []).map(
          mapWorkspaceRow
        );
        setLanguages(languageRows);
        setWorkspaces(workspaceRows);

        const active = languageRows.find(
          (l: any) => l.languageCode === languageCode && l.status !== 'inactive'
        );
        const preferred =
          active || languageRows.find((l: any) => l.isDefault) || languageRows[0];
        if (preferred?.languageCode && preferred.languageCode !== languageCode) {
          setLanguageCode(preferred.languageCode);
        }

        if (workspaceRows.length > 0 && !workspaceRows.some((w: any) => w.id === workspaceId)) {
          const target = workspaceRows.find((w: any) => w.isMain) || workspaceRows[0];
          setWorkspaceId(target.id);
        }
      } catch (error) {
        if (!cancelled) handleApiError(error);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId, languageCode, workspaceId, setLanguageCode, setWorkspaceId]);

  /** Project switch: also moves the content scope to the project's product. */
  const selectProject = useCallback(
    (nextProjectId: string) => {
      if (!nextProjectId) return;
      const project = projects.find((p: any) => p.id === nextProjectId);
      setProjectId(nextProjectId);
      if (project?.productId && project.productId !== storeProductId) {
        setProductId(project.productId);
      }
    },
    [projects, setProjectId, setProductId, storeProductId]
  );

  /** Reload projects, languages and workspaces after a management change. */
  const refreshProjectScope = useCallback(async () => {
    if (!projectId) return;
    await fetchProjects();
    const [langs, ws] = await Promise.all([
      knowledgeHubService.getProjectLanguages(projectId),
      knowledgeHubService.getProjectWorkspaces(projectId),
    ]);
    setLanguages(Array.isArray(langs) ? langs : (langs as any)?.data ?? []);
    setWorkspaces((Array.isArray(ws) ? ws : (ws as any)?.data ?? []).map(mapWorkspaceRow));
  }, [projectId, fetchProjects]);

  const value = useMemo(() => ({
    products,
    workspaces,
    selectedProduct,
    setSelectedProduct,
    rootNodes,
    allCategories,
    loading,
    treeLoading,
    actionLoading,
    saving,
    fetchProductsList,
    projects,
    languages,
    fetchProjects,
    selectProject,
    refreshProjectScope,
    fetchWorkspaces,
    fetchRootNodes,
    fetchChildNodes,
    submitCategory,
    createArticle,
    saveContent,
    deleteArticle,
    deleteCategory,
    cloneArticle,
    cloneCategory,
    getArticleDetails,
    getArticleVersions,
    getArticleVersionDetails,
    reorderNodes,
    moveNode,
    publishArticle,
    publishCategory,
    restoreVersion,
    refreshTree: fetchRootNodes,
    invalidateChildren,
    updateArticle,
    updateCategory,
    setArticleVisibility,
    setCategoryVisibility,
    lockArticle,
    pinArticle,
    pinCategory,
  }), [
    products, workspaces, projects, languages, selectedProduct, rootNodes, allCategories, loading, treeLoading,
    actionLoading, saving, fetchProductsList, fetchWorkspaces, fetchRootNodes, fetchChildNodes,
    submitCategory, createArticle, saveContent, deleteArticle, deleteCategory, cloneArticle, cloneCategory, getArticleDetails,
    getArticleVersions, getArticleVersionDetails, reorderNodes, moveNode,
    publishArticle, publishCategory, restoreVersion, invalidateChildren,
    updateArticle, updateCategory,
    setArticleVisibility, setCategoryVisibility, lockArticle, pinArticle, pinCategory,
    fetchProjects, selectProject, refreshProjectScope
  ]);

  return <KnowledgeHubDataContext.Provider value={value}>{children}</KnowledgeHubDataContext.Provider>;
}

export function useKnowledgeHub(userId?: string, productIdOverride?: string) {
  const context = useContext(KnowledgeHubDataContext);
  if (!context) {
    throw new Error("useKnowledgeHub must be used within KnowledgeHubDataProvider");
  }
  return context;
}
