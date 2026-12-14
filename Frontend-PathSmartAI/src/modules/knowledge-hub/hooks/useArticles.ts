import { useState, useCallback, useEffect } from 'react';
import { toast } from 'sonner';
import {
  createArticleNode,
  saveArticleContent,
  getArticle,
  deleteArticle,
  cloneArticle,
  getRootNodes,
  getChildNodes,
  listVersions,
  createVersion
} from '../services/knowledgeHubEnhancedService';
import { handleApiError } from '@/utils/errorHandler';
import type { DocArticle, DocVersion } from '../types/manage-docs.types';

/**
 * useArticles Hook - Production-Grade
 * Manages article CRUD operations with proper error handling and state management
 */
export function useArticles(userId: string, productId: string) {
  // State
  const [articles, setArticles] = useState<DocArticle[]>([]);
  const [selectedArticle, setSelectedArticle] = useState<DocArticle | null>(null);
  const [rootNodes, setRootNodes] = useState<any[]>([]);
  const [versions, setVersions] = useState<DocVersion[]>([]);

  // Loading states
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Fetch root nodes
  const fetchRootNodes = useCallback(async () => {
    if (!productId) return;
    setLoading(true);
    try {
      const nodes = await getRootNodes(productId);
      setRootNodes(nodes || []);
      return nodes;
    } catch (error) {
      handleApiError(error);
      return [];
    } finally {
      setLoading(false);
    }
  }, [productId]);

  // Fetch child nodes
  const fetchChildNodes = useCallback(async (parentId: string) => {
    try {
      const children = await getChildNodes(parentId);
      return children || [];
    } catch (error) {
      handleApiError(error);
      return [];
    }
  }, []);

  // Fetch article details
  const fetchArticle = useCallback(
    async (articleId: string) => {
      try {
        const article = await getArticle(articleId);
        setSelectedArticle(article);

        // Fetch versions
        try {
          const versionList = await listVersions(articleId);
          setVersions(Array.isArray(versionList) ? versionList : []);
        } catch {
          setVersions([]);
        }

        return article;
      } catch (error) {
        handleApiError(error);
        return null;
      }
    },
    []
  );

  // Create article
  const createArticle = useCallback(
    async (payload: {
      categoryId: string;
      parentId: string | null;
      articleName: string;
    }) => {
      setCreating(true);
      try {
        if (!payload.articleName?.trim()) {
          throw new Error('Article name is required');
        }

        const newArticle = await createArticleNode({
          userId,
          productId,
          categoryId: payload.categoryId,
          parentId: payload.parentId,
          articleName: payload.articleName,
          createdBy: userId,
        });

        // Refresh root nodes
        await fetchRootNodes();

        // Auto-select created article
        setSelectedArticle(newArticle);

        toast.success(`Article "${payload.articleName}" created successfully`);
        return newArticle;
      } catch (error: any) {
        handleApiError(error);
        toast.error(error.message || 'Failed to create article');
        throw error;
      } finally {
        setCreating(false);
      }
    },
    [userId, productId, fetchRootNodes]
  );

  // Save article content
  const updateArticle = useCallback(
    async (articleId: string, data: {
      content: string;
      title?: string;
      contentType?: 'html' | 'markdown' | 'text';
      attachments?: File[];
    }) => {
      setSaving(true);
      try {
        const result = await saveArticleContent({
          articleId,
          userId,
          productId,
          articleName: data.title || selectedArticle?.title || 'Untitled',
          contentType: data.contentType || 'html',
          content: data.content,
          attachments: data.attachments,
        });

        setSelectedArticle(result);
        toast.success('Article saved successfully');

        // Create version snapshot
        try {
          await createVersion(articleId, {
            versionNumber: versions.length + 1,
            contentSnapshot: data.content,
            titleSnapshot: data.title || selectedArticle?.title || 'Untitled',
            summarySnapshot: selectedArticle?.summary || '',
            changeSummary: 'Content update',
            author: {
              id: userId,
              name: 'Current User',
              role: 'editor'
            }
          });

          // Refresh versions
          const updatedVersions = await listVersions(articleId);
          setVersions(Array.isArray(updatedVersions) ? updatedVersions : []);
        } catch (error) {
          console.error('Failed to create version:', error);
        }

        return result;
      } catch (error: any) {
        handleApiError(error);
        toast.error(error.message || 'Failed to save article');
        throw error;
      } finally {
        setSaving(false);
      }
    },
    [userId, productId, selectedArticle, versions]
  );

  // Delete article
  const removeArticle = useCallback(
    async (articleId: string) => {
      setDeleting(true);
      try {
        await deleteArticle(articleId);

        if (selectedArticle?.id === articleId) {
          setSelectedArticle(null);
          setVersions([]);
        }

        // Refresh root nodes
        await fetchRootNodes();

        toast.success('Article deleted successfully');
      } catch (error: any) {
        handleApiError(error);
        toast.error(error.message || 'Failed to delete article');
        throw error;
      } finally {
        setDeleting(false);
      }
    },
    [selectedArticle, fetchRootNodes]
  );

  // Clone article
  const duplicateArticle = useCallback(
    async (articleId: string, newName?: string) => {
      try {
        const cloned = await cloneArticle(
          articleId,
          newName || `${selectedArticle?.title || 'Article'} (Copy)`
        );

        // Refresh root nodes
        await fetchRootNodes();

        toast.success('Article cloned successfully');
        return cloned;
      } catch (error: any) {
        handleApiError(error);
        toast.error(error.message || 'Failed to clone article');
        throw error;
      }
    },
    [selectedArticle, fetchRootNodes]
  );

  // Initialize: Fetch root nodes on mount
  useEffect(() => {
    if (productId) {
      fetchRootNodes();
    }
  }, [productId, fetchRootNodes]);

  return {
    // State
    articles,
    selectedArticle,
    rootNodes,
    versions,

    // Loading states
    loading,
    creating,
    saving,
    deleting,

    // Methods
    fetchRootNodes,
    fetchChildNodes,
    fetchArticle,
    createArticle,
    updateArticle,
    removeArticle,
    duplicateArticle,
  };
}
