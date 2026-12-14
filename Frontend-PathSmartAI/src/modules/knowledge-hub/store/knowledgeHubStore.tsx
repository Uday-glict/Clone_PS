import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { DocStatus, DocRole, DocProduct, DocArticle, DocCategory } from "../types/manage-docs.types";

export type { DocStatus, DocRole, DocProduct, DocArticle, DocCategory };

// Quick Access views are workspace-scoped article lists served by
// GET /knowledge/views/:view/:productId/:workspaceId.
export type WorkspaceViewKey =
  | 'all'
  | 'favorites'
  | 'recently-opened'
  | 'recently-edited'
  | 'drafts'
  | 'review'
  | 'scheduled'
  | 'hidden'
  | 'pinned';

// The workspace pane can show a Quick Access view or the recycle bin.
export type WorkspacePaneKey = WorkspaceViewKey | 'recycle';

// Export legacy types for compatibility during refactor
export type KnowledgeArticleStatus = DocStatus;
export type KnowledgeCategory = DocCategory;
export type KnowledgeArticle = DocArticle;

type KnowledgeHubStore = {
  productId: string;
  setProductId: (id: string) => void;
  workspaceId: string;
  setWorkspaceId: (id: string) => void;

  // Documentation project scope. Empty means "not resolved yet"; the data
  // provider attaches the project that owns the active product.
  projectId: string;
  setProjectId: (id: string) => void;

  // Active content language (a dimension of the tree, not a tree level).
  // Empty means "project default".
  languageCode: string;
  setLanguageCode: (code: string) => void;
  
  userRole: DocRole;
  setUserRole: (role: DocRole) => void;

  sidebarCollapsed: boolean;
  setSidebarCollapsed: (v: boolean) => void;

  selectedCategoryId: string | null;
  setSelectedCategoryId: (id: string | null) => void;

  selectedArticleId: string | null;
  setSelectedArticleId: (id: string | null) => void;

  // Auto-save & Draft state
  isAutoSaving: boolean;
  setIsAutoSaving: (v: boolean) => void;
  lastAutoSavedAt: string | null;
  setLastAutoSavedAt: (v: string) => void;
  
  // External trigger for setup flow
  articleSetupMode: 'none' | 'manual' | 'import';
  setArticleSetupMode: (v: 'none' | 'manual' | 'import') => void;

  // Global status for content (draft/published/all). 'all' keeps review and
  // archived items visible instead of silently dropping them from the tree.
  /** Status filter value from the dynamic article-status vocabulary, or 'all'. */
  status: string;
  setStatus: (status: string) => void;

  // Quick-preview target shared between the tree context menu and the grid so
  // both open the same preview dialog instead of the editor.
  previewArticleId: string | null;
  setPreviewArticleId: (id: string | null) => void;

  // AI Assist Mode
  aiMode: boolean;
  setAiMode: (v: boolean) => void;

  // Active workspace pane (Quick Access view or recycle bin). null means the
  // category tree/grid is the view.
  activeView: WorkspacePaneKey | null;
  setActiveView: (v: WorkspacePaneKey | null) => void;

  // Ordering of the article grid.
  docSort: DocSort;
  setDocSort: (v: DocSort) => void;

  // Multi-select mode for bulk actions in the grid.
  bulkMode: boolean;
  setBulkMode: (v: boolean) => void;

  // Bumped when something outside the tree changes persisted content (for
  // example a restore from the Recycle Bin) so the tree refetches itself.
  treeRefreshToken: number;
  requestTreeRefresh: () => void;
};

export type DocSort = 'manual' | 'name' | 'modified' | 'status';

const KnowledgeHubStoreContext = createContext<KnowledgeHubStore | null>(null);

export function KnowledgeHubStoreProvider({ productId: initialProductId, children }: { productId: string; children: React.ReactNode }) {
  const [productId, setProductIdInternal] = useState(initialProductId);
  const [workspaceId, setWorkspaceIdInternal] = useState('');
  const [projectId, setProjectIdInternal] = useState('');
  const [languageCode, setLanguageCodeInternal] = useState('');

  // Switching project or language changes the content scope: selections and
  // the open Quick Access view belong to the previous scope and must not leak
  // into the new one.
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [selectedArticleId, setSelectedArticleId] = useState<string | null>(null);
  const [previewArticleId, setPreviewArticleId] = useState<string | null>(null);
  const [activeView, setActiveViewInternal] = useState<WorkspaceViewKey | null>(null);

  const setProjectId = useCallback((id: string) => {
    setProjectIdInternal(id);
    setWorkspaceIdInternal('');
    setLanguageCodeInternal('');
    setSelectedCategoryId(null);
    setSelectedArticleId(null);
    setPreviewArticleId(null);
    setActiveViewInternal(null);
  }, []);

  const setLanguageCode = useCallback((code: string) => {
    setLanguageCodeInternal(code);
    setSelectedCategoryId(null);
    setSelectedArticleId(null);
    setPreviewArticleId(null);
    setActiveViewInternal(null);
  }, []);

  const setProductId = useCallback((id: string) => {
    setProductIdInternal(id);
  }, []);

  // Shared Components (and its builders) resolve their scope from
  // localStorage.selected_product_id. Knowledge Hub owns the active product, so
  // keep that key in sync or cross-module navigation arrives with an empty id.
  useEffect(() => {
    if (typeof window === 'undefined' || !productId) return;
    localStorage.setItem('selected_product_id', productId);
  }, [productId]);
  const setWorkspaceId = useCallback((id: string) => setWorkspaceIdInternal(id), []);

  // No implicit status filter: workspaces define their own statuses, so the
  // initial view is every item until the user picks one.
  const [status, setStatusInternal] = useState<string>('all');

  const setStatus = useCallback((s: string) => {
    setStatusInternal(s);
  }, []);

  const [userRole, setUserRole] = useState<DocRole>('admin');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isAutoSaving, setIsAutoSaving] = useState(false);
  const [lastAutoSavedAt, setLastAutoSavedAt] = useState<string | null>(null);
  const [articleSetupMode, setArticleSetupMode] = useState<'none' | 'manual' | 'import'>('none');
  const [aiMode, setAiModeInternal] = useState(false);
  const [docSort, setDocSortInternal] = useState<DocSort>('manual');
  const [bulkMode, setBulkModeInternal] = useState(false);
  const [treeRefreshToken, setTreeRefreshToken] = useState(0);

  const setDocSort = useCallback((v: DocSort) => setDocSortInternal(v), []);
  const setBulkMode = useCallback((v: boolean) => setBulkModeInternal(v), []);
  const requestTreeRefresh = useCallback(() => setTreeRefreshToken((t) => t + 1), []);

  const setAiMode = useCallback((v: boolean) => {
    setAiModeInternal(v);
  }, []);

  const setActiveView = useCallback((v: WorkspaceViewKey | null) => {
    setActiveViewInternal(v);
  }, []);

  const value = useMemo(
    () => ({
      productId,
      setProductId,
      workspaceId,
      setWorkspaceId,
      projectId,
      setProjectId,
      languageCode,
      setLanguageCode,
      userRole,
      setUserRole,
      sidebarCollapsed,
      setSidebarCollapsed,
      selectedCategoryId,
      setSelectedCategoryId,
      selectedArticleId,
      setSelectedArticleId,
      previewArticleId,
      setPreviewArticleId,
      isAutoSaving,
      setIsAutoSaving,
      lastAutoSavedAt,
      setLastAutoSavedAt,
      articleSetupMode,
      setArticleSetupMode,
      status,
      setStatus,
      aiMode,
      setAiMode,
      activeView,
      setActiveView,
      docSort,
      setDocSort,
      bulkMode,
      setBulkMode,
      treeRefreshToken,
      requestTreeRefresh,
    }),
    [
      productId,
      workspaceId,
      projectId,
      setProjectId,
      languageCode,
      setLanguageCode,
      userRole,
      sidebarCollapsed,
      selectedCategoryId,
      selectedArticleId,
      previewArticleId,
      isAutoSaving,
      lastAutoSavedAt,
      articleSetupMode,
      status,
      setStatus,
      setWorkspaceId,
      aiMode,
      setAiMode,
      activeView,
      setActiveView,
      docSort,
      setDocSort,
      bulkMode,
      setBulkMode,
      treeRefreshToken,
      requestTreeRefresh,
    ],
  );

  return <KnowledgeHubStoreContext.Provider value={value}>{children}</KnowledgeHubStoreContext.Provider>;
}

export function useKnowledgeHubStore() {
  const ctx = useContext(KnowledgeHubStoreContext);
  if (!ctx) throw new Error("useKnowledgeHubStore must be used within KnowledgeHubStoreProvider");
  return ctx;
}
