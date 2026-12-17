import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { 
  PanelLeftClose, Search, Folder, 
  FileText, ArrowLeft, RefreshCw 
} from 'lucide-react';
import { useKnowledgeHubStore } from '../../store/knowledgeHubStore';
import { Button } from '@/components/ui/button';
import { ManageDocsHeader } from './ManageDocsHeader';
import { TreeSidebar } from './TreeSidebar';
import { ArticleEditor } from '../ArticleEditor/ArticleEditor';
import { ArticleGridView } from './ArticleGridView';
import { ArticlePreviewDialog } from './ArticlePreviewDialog';
import { WorkspaceViewPanel } from './WorkspaceViewPanel';
import { RecycleBinPanel } from './RecycleBinPanel';
import { ConfirmDialog } from './ConfirmDialog';
import { getCategoryPath } from '../../services/categoryService';
import type { DocArticle } from '../../types/manage-docs.types';
import { toast } from 'sonner';
import { CreationModal } from './CreationModal';
import { useKnowledgeHub } from '@/hooks/useKnowledgeHub.tsx';
import { knowledgeHubService } from '@/services/knowledgeHubService';
import { handleApiError } from '@/utils/errorHandler';
import { useAuth } from '@/contexts/AuthContext';
import { buildReaderLink, copyToClipboard } from '../../utils/readerLink';

export function EditorModule(props: { className?: string }) {
  const { className } = props;
  const { 
    productId, projectId, workspaceId, selectedArticleId, setSelectedArticleId,
    previewArticleId, setPreviewArticleId,
    selectedCategoryId, setSelectedCategoryId,
    activeView, setActiveView, setArticleSetupMode,
    docSort, bulkMode, setBulkMode
  } = useKnowledgeHubStore();

  // A selection only makes sense inside the scope that produced it. When the
  // product or workspace changes, ids from the previous tree stay in the store
  // and the pane rendered their stale names over an empty grid.
  const selectionScopeRef = useRef(`${projectId ?? ''}::${productId ?? ''}::${workspaceId ?? ''}`);
  const [treeSidebarOpen, setTreeSidebarOpen] = useState(true);
  useEffect(() => {
    const scope = `${projectId ?? ''}::${productId ?? ''}::${workspaceId ?? ''}`;
    if (selectionScopeRef.current === scope) return;
    selectionScopeRef.current = scope;
    setSelectedArticleId(null);
    setPreviewArticleId(null);
    setSelectedCategoryId(null);
    setActiveView(null);
  }, [productId, workspaceId, setSelectedArticleId, setPreviewArticleId, setSelectedCategoryId, setActiveView]);

  // Opening a category or an article always leaves the Quick Access view, so
  // the pane can never show a view header over an article editor.
  useEffect(() => {
    if (selectedCategoryId || selectedArticleId) setActiveView(null);
  }, [selectedCategoryId, selectedArticleId, setActiveView]);

  // Give an open article the full document canvas. The tree remains available
  // through the narrow rail and returns automatically when leaving the article.
  useEffect(() => {
    if (selectedArticleId || previewArticleId) setTreeSidebarOpen(false);
    else setTreeSidebarOpen(true);
  }, [selectedArticleId, previewArticleId]);

  const { user } = useAuth();
  const userId = user?.id || '';
  const { 
    loading, 
    rootNodes, 
    allCategories,
    submitCategory, 
    createArticle,
    cloneArticle,
    refreshTree,
    fetchChildNodes,
    getArticleDetails
  } = useKnowledgeHub(userId, productId);

  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedArticle, setSelectedArticle] = useState<DocArticle | null>(null);
  const [articleLoading, setArticleLoading] = useState(false);
  const [articleError, setArticleError] = useState<string | null>(null);
  const [currentCategoryItems, setCurrentCategoryItems] = useState<unknown[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [treeSearchQuery, setTreeSearchQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [modalType, setModalType] = useState<'folder' | 'article' | 'sub-article'>('folder');
  const [modalParentId, setModalParentId] = useState<string | null>(null);

  const navigateToManageDocs = useCallback(() => {
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      next.set('tab', 'manage-docs');
      return next;
    });
  }, [setSearchParams]);

  // Load items for the selected category
  useEffect(() => {
    if (selectedCategoryId) {
      const loadCategoryData = async () => {
        try {
          setDataLoading(true);
          const nodes = await fetchChildNodes(selectedCategoryId);
          
          // Sort items by order_number
          const sortedItems = [...(nodes || [])].sort((a, b) => 
            (a.order_number || a.orderIndex || 0) - (b.order_number || b.orderIndex || 0)
          );
          
          setCurrentCategoryItems(sortedItems);
        } catch (err) {
          handleApiError(err);
        } finally {
          setDataLoading(false);
        }
      };
      loadCategoryData();
    } else {
      setCurrentCategoryItems([]);
    }
  }, [selectedCategoryId, fetchChildNodes]);

  const loadSequence = useRef(0);
  const loadSelectedArticle = useCallback(async (id: string) => {
    const sequence = ++loadSequence.current;
    setArticleLoading(true);
    setArticleError(null);
    const toastId = toast.info("Loading article...", { duration: 2000 });
    try {
      const art = await getArticleDetails(id);
      if (sequence !== loadSequence.current) return;
      if (art) {
        setSelectedArticle(art as DocArticle);
        toast.dismiss(toastId);
      } else {
        setArticleError("Failed to load article details. Please try again.");
        toast.error("Failed to load article", { id: toastId });
      }
    } catch (err) {
      if (sequence !== loadSequence.current) return;
      setSelectedArticle(null);
      setArticleError("Failed to load article details. Please try again.");
      toast.dismiss(toastId);
      handleApiError(err);
    } finally {
      if (sequence === loadSequence.current) setArticleLoading(false);
      else toast.dismiss(toastId);
    }
  }, [getArticleDetails]);

  useEffect(() => {
    if (!selectedArticleId) {
      ++loadSequence.current;
      setArticleLoading(false);
      setSelectedArticle(null);
      return;
    }
    loadSelectedArticle(selectedArticleId);
  }, [loadSelectedArticle, selectedArticleId]);

  const currentCategoryArticles = useMemo(() => {
    return currentCategoryItems
      .filter((n) => {
        const obj = n as Record<string, unknown>;
        return obj?.type === 'article' || typeof obj?.articleName === 'string';
      })
      .map((raw) => {
        const a = raw as Record<string, unknown>;
        return {
          id: String(a.id || a._id || ''),
          categoryId: selectedCategoryId,
          title: String(a.name || a.title || a.articleName || ''),
          status: String(a.status || 'draft'),
          updatedAt: String(a.updatedAt || new Date().toISOString()),
          contentHtml: String(a.contentHtml || a.content || ''),
          orderIndex: Number(a.order_number || a.orderIndex || 0),
        };
      });
  }, [currentCategoryItems, selectedCategoryId]);

  const currentCategoryFolders = useMemo(() => {
    return currentCategoryItems
      .filter((n) => {
        const obj = n as Record<string, unknown>;
        return obj?.type === 'category' || obj?.type === 'folder' || (!!obj?.categoryName && obj?.isArticle !== true);
      })
      .map((raw) => {
      const c = raw as unknown as Record<string, unknown>;
        return {
          id: String(c.id || c._id || ''),
          name: String(c.name || c.categoryName || ''),
          orderIndex: Number(c.order_number || c.orderIndex || 0),
        };
      });
  }, [currentCategoryItems]);

  // Header → Sort Options applies to the grid only; the tree keeps its saved
  // manual order.
  const sortedCategoryItems = useMemo(() => {
    const rows = [...currentCategoryItems] as any[];
    const nameOf = (n: any) => String(n.name ?? n.categoryName ?? n.articleName ?? '');
    if (docSort === 'name') {
      return rows.sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
    }
    if (docSort === 'modified') {
      const time = (n: any) => new Date(n.updatedAt || n.modified_date || 0).getTime() || 0;
      return rows.sort((a, b) => time(b) - time(a));
    }
    if (docSort === 'status') {
      return rows.sort((a, b) => String(a.status || '').localeCompare(String(b.status || '')));
    }
    return rows;
  }, [currentCategoryItems, docSort]);

  const currentCategory = useMemo(() => {
    if (!selectedCategoryId) return null;
    return allCategories.find(c => String(c.id || c._id) === String(selectedCategoryId)) || null;
  }, [allCategories, selectedCategoryId]);

  const breadcrumbs = useMemo(() => {
    if (!selectedCategoryId) return [];
    const path = getCategoryPath(allCategories, selectedCategoryId);
    return path.map((raw) => {
      const c = raw as unknown as Record<string, unknown>;
      return { id: String(c.id || c._id || ''), name: String(c.name || c.categoryName || '') };
    });
  }, [allCategories, selectedCategoryId]);

  const handleSearch = (query: string) => {
    setTreeSearchQuery(query);
  };

  const handleHeaderCreateCategory = async () => {
    setModalType('folder');
    setModalParentId(null); // Default to root level
    setModalOpen(true);
  };

  const handleHeaderCreateArticle = async () => {
    setModalType('article');
    setModalParentId(null); // Default to root level
    setModalOpen(true);
  };

  // "Import PDF / DOCX" is a create action: a draft is created first (inside
  // the selected category when there is one), then the editor opens straight
  // on its upload step, which is what actually persists the extracted content.
  const [importCreating, setImportCreating] = useState(false);
  const handleImportCreate = useCallback(async () => {
    if (importCreating) return;
    setImportCreating(true);
    try {
      const res = await createArticle({
        articleName: 'Untitled import',
        categoryId: selectedCategoryId || null,
        parentId: null,
      });
      const newId = res?.data?.articleId || res?.data?.id;
      if (res?.success && newId) {
        setSelectedArticleId(String(newId));
        setArticleSetupMode('import');
        await loadSelectedArticle(String(newId));
        refreshTree();
      }
    } finally {
      setImportCreating(false);
    }
  }, [createArticle, importCreating, loadSelectedArticle, refreshTree, selectedCategoryId, setArticleSetupMode, setSelectedArticleId]);

  // --- Bulk actions -------------------------------------------------------
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<{ ids: string[] } | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setSelectedIds([]);
  }, [selectedCategoryId, bulkMode]);

  const reloadCategory = useCallback(async () => {
    if (!selectedCategoryId) return;
    const nodes = await fetchChildNodes(selectedCategoryId, true);
    setCurrentCategoryItems(nodes || []);
  }, [fetchChildNodes, selectedCategoryId]);

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);

  const toggleSelectAll = useCallback(() => {
    const articleIds = sortedCategoryItems
      .filter((n: any) => n.type === 'article' || (!n.type && n.articleName))
      .map((n: any) => String(n.id ?? n._id));
    setSelectedIds((prev) => (prev.length === articleIds.length ? [] : articleIds));
  }, [sortedCategoryItems]);

  const handleBulkPublish = useCallback(async () => {
    if (!selectedIds.length || !userId) return;
    let published = 0;
    let failed = 0;
    for (const id of selectedIds) {
      try {
        await knowledgeHubService.publishArticle(id, userId);
        published += 1;
      } catch {
        failed += 1;
      }
    }
    if (published) toast.success(`${published} article${published === 1 ? '' : 's'} published`);
    if (failed) toast.error(`${failed} article${failed === 1 ? '' : 's'} could not be published`);
    setSelectedIds([]);
    refreshTree();
    await reloadCategory();
  }, [reloadCategory, refreshTree, selectedIds, userId]);

  const confirmDelete = useCallback(async () => {
    if (!deleteTarget || !userId || deleting) return;
    setDeleting(true);
    let removed = 0;
    for (const id of deleteTarget.ids) {
      try {
        await knowledgeHubService.deleteArticle(id, userId);
        removed += 1;
      } catch {
        // keep going: one failure must not hide the rest
      }
    }
    setDeleting(false);
    setDeleteTarget(null);
    setSelectedIds([]);
    if (removed) toast.success(`${removed} article${removed === 1 ? '' : 's'} deleted`);
    refreshTree();
    await reloadCategory();
  }, [deleteTarget, deleting, reloadCategory, refreshTree, userId]);

  const handleNavigateModule = useCallback(
    (tab: string, create?: string) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('tab', tab);
          if (create) next.set('create', create);
          else next.delete('create');
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const handleCreateConfirm = async (name: string, type: 'folder' | 'article' | 'sub-article', parentIdFromModal: string | null) => {
    try {
      if (type === 'folder') {
        const res = await submitCategory({
          categoryName: name,
          parentId: parentIdFromModal || null,
          categoryType: 'folder'
        });
        if (res.success) {
          refreshTree();
          navigateToManageDocs();
        }
      } else {
        // ARTICLE OR SUB-ARTICLE CREATION LOGIC
        // Header "Article" means a true root article. Do not reuse the
        // previously selected category from the sidebar.
        let categoryId = type === 'article' && !parentIdFromModal ? null : selectedCategoryId;
        // parent_article_id is only set when the parent is an Article
        let finalParentId: string | null = null;

        if (parentIdFromModal) {
          // If created from three-dot (parentIdFromModal is present), derive categoryId from parent node
          const parentNode = allCategories.find(c => String(c.id || c._id) === String(parentIdFromModal));
          if (parentNode) {
            // Parent is a Category: link via categoryId only — never set parent_article_id to a category
            categoryId = parentNode.id || parentNode._id;
          } else {
            // Not in allCategories → it is an Article parent: link via parent_article_id
            finalParentId = parentIdFromModal;
            // Article parents are not included in allCategories. Resolve their
            // persisted category so nested articles cannot inherit stale UI state.
            const parentArticle = await getArticleDetails(parentIdFromModal);
            categoryId = parentArticle?.categoryId ?? parentArticle?.category_id ?? null;
          }
        }
        // Header-created article with no category selected → root-level article (categoryId null).
        // Backend accepts null and the hierarchy shows it as a top-level parent.

        const res = await createArticle({
          articleName: name,
          categoryId: categoryId,
          parentId: finalParentId
        });

        if (res.success) {
          const newId = res.data?.articleId || res.data?.id || res.data?._id;
          if (newId && newId !== 'undefined') {
            setSelectedArticleId(String(newId));
            await loadSelectedArticle(String(newId));
          }
          setSelectedCategoryId(categoryId);
          refreshTree();
          navigateToManageDocs();
        }
      }
    } catch (e) {
      handleApiError(e);
    }
  };

  return (
    <div className={`flex flex-col h-full -m-6 overflow-hidden bg-[var(--db-bg)] p-6 ${className}`}>
      {/* UNIFIED TOP BAR */}
      <ManageDocsHeader 
        onSearch={handleSearch}
        onCreateArticle={handleHeaderCreateArticle}
        onCreateCategory={handleHeaderCreateCategory}
        onImport={handleImportCreate}
        onNavigateModule={handleNavigateModule}
        submitCategory={submitCategory}
        createArticle={createArticle}
        refreshTree={refreshTree}
        selectedCategoryId={selectedCategoryId}
      />

      <div className="flex flex-1 overflow-hidden">
        {/* RECURSIVE SIDEBAR */}
        <div
          className={`shrink-0 overflow-hidden transition-[width] duration-200 ${treeSidebarOpen ? 'w-[300px]' : 'w-10'}`}
          data-testid="docbase-tree-sidebar-shell"
        >
          {treeSidebarOpen ? (
            <TreeSidebar searchQuery={treeSearchQuery} />
          ) : (
            <div className="h-full w-10 border-r border-[var(--db-border)] bg-[var(--db-surface)] flex items-start justify-center pt-3">
              <button
                type="button"
                aria-label="Open document tree"
                title="Open document tree"
                data-testid="open-docbase-tree"
                className="rounded-md p-2 text-[var(--db-text2)] hover:bg-[var(--db-surface2)] hover:text-[var(--db-text)] transition-colors"
                onClick={() => setTreeSidebarOpen(true)}
              >
                <PanelLeftClose size={16} className="rotate-180" />
              </button>
            </div>
          )}
        </div>

        {/* MAIN CONTENT WORKSPACE */}
        <div className="flex-1 overflow-hidden relative bg-[var(--db-surface)]">
          {selectedArticleId && articleLoading ? (
            <div className="h-full flex flex-col items-center justify-center p-20 space-y-8 animate-pulse">
               <div className="w-full max-w-4xl space-y-4">
                  <div className="h-10 bg-[var(--db-surface2)] rounded-lg w-3/4" />
                  <div className="h-6 bg-[var(--db-surface2)] rounded-lg w-1/2" />
                  <div className="h-px bg-[var(--db-border)] w-full my-8" />
                  <div className="space-y-3">
                     <div className="h-4 bg-[var(--db-surface2)] rounded w-full" />
                     <div className="h-4 bg-[var(--db-surface2)] rounded w-full" />
                     <div className="h-4 bg-[var(--db-surface2)] rounded w-5/6" />
                  </div>
               </div>
               <div className="flex items-center gap-3 text-[var(--db-text2)]">
                <div className="w-4 h-4 rounded-full border-2 border-[var(--db-accent)] border-t-transparent animate-spin" />
                <span className="text-sm font-medium">Fetching article content...</span>
              </div>
            </div>
          ) : articleError ? (
            <div className="h-full flex flex-col items-center justify-center p-12 text-center space-y-6">
               <div className="w-20 h-20 rounded-full bg-red-500/10 flex items-center justify-center text-red-500">
                  <RefreshCw size={40} />
               </div>
               <div className="space-y-2">
                  <h3 className="text-xl font-bold text-[var(--db-text)]">Load Failed</h3>
                  <p className="text-[var(--db-text2)] max-w-md">{articleError}</p>
               </div>
               <Button 
                  onClick={() => selectedArticleId && loadSelectedArticle(selectedArticleId)}
                  className="bg-[var(--db-accent)] text-[var(--db-bg)] font-bold"
               >
                  <RefreshCw size={16} className="mr-2" /> Retry Loading
               </Button>
            </div>
          ) : selectedArticle && selectedArticle.articleId === selectedArticleId ? (
            <ArticleEditor 
              article={selectedArticle}
              breadcrumbItems={breadcrumbs} 
              onBreadcrumbClick={(id) => setSelectedCategoryId(id)}
              onRefresh={refreshTree}
            />
          ) : selectedArticleId && !articleLoading ? (
            <div className="h-full flex flex-col items-center justify-center p-12 text-center space-y-6">
               <div className="w-20 h-20 rounded-full bg-yellow-500/10 flex items-center justify-center text-yellow-500">
                  <FileText size={40} />
               </div>
               <div className="space-y-2">
                  <h3 className="text-xl font-bold text-[var(--db-text)]">Article Not Found</h3>
                  <p className="text-[var(--db-text2)] max-w-md">We couldn't retrieve the details for this article.</p>
               </div>
               <Button 
                  onClick={() => selectedArticleId && loadSelectedArticle(selectedArticleId)}
                  className="bg-[var(--db-accent)] text-[var(--db-bg)] font-bold"
               >
                  <RefreshCw size={16} className="mr-2" /> Try Again
               </Button>
            </div>
          ) : activeView === 'recycle' ? (
            <RecycleBinPanel />
          ) : activeView ? (
            <WorkspaceViewPanel
              view={activeView}
              onOpenArticle={(id) => setSelectedArticleId(id)}
              onPreview={(id) => setPreviewArticleId(id)}
            />
          ) : selectedCategoryId && currentCategory ? (
            <div className="h-full overflow-y-auto custom-scrollbar">
              <ArticleGridView 
                title={currentCategory.name || currentCategory.categoryName || ''}
                items={sortedCategoryItems}
                bulkMode={bulkMode}
                selectedIds={selectedIds}
                onToggleSelect={toggleSelect}
                onToggleAll={toggleSelectAll}
                onClearSelection={() => setSelectedIds([])}
                onBulkPublish={handleBulkPublish}
                onBulkDelete={() => setDeleteTarget({ ids: selectedIds })}
                onFolderClick={(id) => setSelectedCategoryId(id)}
onEdit={(id) => setSelectedArticleId(id)}
   onPreview={(id) => setPreviewArticleId(id || null)}
                onStatusChange={async (id, status) => {
                   try {
                      await knowledgeHubService.updateArticleMetadata(id, { status });
                      toast.success(`Article status updated to ${status}`);
                      refreshTree();
                   } catch (err) {
                      handleApiError(err);
                   }
                }}
                onDelete={(id) => setDeleteTarget({ ids: [id] })}
                onAction={async (type, id) => {
                   // The grid menu must behave exactly like the tree menu:
                   // call the real endpoints, never a fake "coming soon".
                   switch (type) {
                     case 'clone':
                        await cloneArticle(id);
                        break;
                     case 'share': {
                        const item = currentCategoryItems.find((n: any) => (n.id || n._id) === id) as any;
                        if (item && String(item.status || '').toLowerCase() !== 'published') {
                           toast.info('Publish this article to share it in Reader View');
                           break;
                        }
                        const link = buildReaderLink(id);
                        if (await copyToClipboard(link)) {
                           toast.success('Link copied to clipboard');
                        } else {
                           toast.info(`Share link: ${link}`);
                        }
                        break;
                     }
                     case 'version-history':
                        // The version panel lives inside the article editor.
                        setSelectedArticleId(id);
                        break;
                     default:
                        // Move / Metadata / Metrics / Schedule land in later phases.
                        toast.info(`${type.replace(/-/g, ' ')} is not available yet`);
                        break;
                   }
                }}
              />
            </div>
          ) : (
            // Nothing valid is selected: keep the workspace blank instead of
            // rendering a category header with no data behind it.
            <div className="h-full bg-[var(--db-surface)]" data-testid="docbase-empty-pane" />
          )}
        </div>
      </div>

      <CreationModal 
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onConfirm={handleCreateConfirm}
        categories={allCategories.map(c => ({ id: c.id || c._id, name: c.name || c.categoryName }))}
        initialParentId={modalParentId}
        initialType={modalType}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title={
          deleteTarget && deleteTarget.ids.length > 1
            ? `Delete ${deleteTarget.ids.length} articles?`
            : 'Delete this article?'
        }
        description="The article moves to the Recycle Bin with its versions. You can restore it within 30 days."
        confirmLabel="Move to Recycle Bin"
        destructive
        busy={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleteTarget(null)}
      />

      {/* Single preview dialog for both the tree menu and the grid rows. */}
      <ArticlePreviewDialog
        articleId={previewArticleId}
        onClose={() => setPreviewArticleId(null)}
        onEdit={(id) => {
          setPreviewArticleId(null);
          setSelectedArticleId(id);
        }}
      />

      <style>{`
        .custom-scrollbar::-webkit-scrollbar { width: 6px; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: var(--db-border); border-radius: 10px; }
      `}</style>
    </div>
  );
}
