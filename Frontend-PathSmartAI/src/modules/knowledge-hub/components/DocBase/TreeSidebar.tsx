import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { Package, Folder, Star, Clock, History, FileText, Trash2, Eye, EyeOff, Bell, Pin, ArrowUpDown, Maximize2, Minimize2, Menu, Grid3X3, Settings, Home, Shield, Share2, FileJson, BookOpen, CalendarClock } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { DocBaseTree } from './DocBaseTree';
import { useKnowledgeHubStore } from '../../store/knowledgeHubStore';
import type { WorkspaceViewKey } from '../../store/knowledgeHubStore';
import type { TreeItemData } from './SortableTreeNode';
import { toast } from 'sonner';
import { CreationModal } from './CreationModal';
import { CategoryVersionsModal } from './CategoryVersionsModal';
import { ArticleVersionsModal } from './ArticleVersionsModal';
import { ReorderChildrenDialog } from './ReorderChildrenDialog';
import { MoveNodeDialog } from './MoveNodeDialog';
import { ActivityDrawer, type ActivityScope } from './ActivityDrawer';
import { NodeHealthDialog, type HealthFocus } from './NodeHealthDialog';
import { ArticleMetadataDialog, type MetadataFocus } from './ArticleMetadataDialog';
import { ArticleHistoryDialog, type HistoryFocus } from './ArticleHistoryDialog';
import { RelatedContentDialog } from './RelatedContentDialog';
import { ArticleEngagementDialog, type EngagementFocus } from './ArticleEngagementDialog';
import { SchedulePublishDialog } from './SchedulePublishDialog';
import { ConfirmDialog } from './ConfirmDialog';
import { sharedComponentsService } from '../../shared-components/services/sharedComponentsService';
import { useKnowledgeHub } from '@/hooks/useKnowledgeHub.tsx';
import { knowledgeHubService } from '@/services/knowledgeHubService';
import { handleApiError } from '@/utils/errorHandler';
import { useAuth } from '@/contexts/AuthContext';
import { buildReaderLink, copyToClipboard } from '../../utils/readerLink';
import {
  downloadArticleExport,
  downloadCategoryExport,
  printArticle,
  printCategory,
} from '../../utils/exportActions';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function TreeSidebar({ searchQuery }: { searchQuery?: string }) {
  const { productId, workspaceId, status, selectedArticleId, setSelectedArticleId, setPreviewArticleId, selectedCategoryId, setSelectedCategoryId, aiMode, activeView, setActiveView, treeRefreshToken } = useKnowledgeHubStore();
  const [searchParams, setSearchParams] = useSearchParams();
  // Badge counts come from the workspace views endpoint; null means "not loaded
  // yet" so a slow request never shows a fake 0.
  const [viewCounts, setViewCounts] = useState<{
    favorites?: number;
    recentlyOpened?: number;
    recentlyEdited?: number;
    drafts?: number;
    review?: number;
    scheduled?: number;
    hidden?: number;
    pinned?: number;
    all?: number;
  } | null>(null);
  const [items, setItems] = useState<TreeItemData[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalParentId, setModalParentId] = useState<string | null>(null);
  const [modalParentName, setModalParentName] = useState<string | undefined>();
  const [modalInitialType, setModalInitialType] = useState<'folder' | 'article' | 'sub-article' | undefined>();
  const [treeExpanded, setTreeExpanded] = useState(true);
  const [versionsCat, setVersionsCat] = useState<{ id: string; name?: string } | null>(null);
  const [versionsArticle, setVersionsArticle] = useState<{ id: string; name?: string } | null>(null);
  const [reorderTarget, setReorderTarget] = useState<{ id: string; name?: string } | null>(null);
  const [reorderChildren, setReorderChildren] = useState<TreeItemData[]>([]);
  const [reorderChildrenLoading, setReorderChildrenLoading] = useState(false);
  const [moveTarget, setMoveTarget] = useState<TreeItemData | null>(null);
  const [activityTarget, setActivityTarget] = useState<{ id: string; name?: string; scope: ActivityScope } | null>(null);
  const [healthTarget, setHealthTarget] = useState<{ id: string; name?: string; focus: HealthFocus } | null>(null);
  const [metadataTarget, setMetadataTarget] = useState<{ id: string; name?: string; focus: MetadataFocus } | null>(null);
  const [historyTarget, setHistoryTarget] = useState<{ id: string; name?: string; focus: HistoryFocus } | null>(null);
  const [relatedTarget, setRelatedTarget] = useState<{ id: string; name?: string; nodeType: 'article' | 'category' } | null>(null);
  const [engagementTarget, setEngagementTarget] = useState<{ id: string; name?: string; focus: EngagementFocus } | null>(null);
  const [scheduleTarget, setScheduleTarget] = useState<{ id: string; name?: string } | null>(null);
  const [renameTarget, setRenameTarget] = useState<TreeItemData | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [renaming, setRenaming] = useState(false);
  // Deleting moves the node (and its subtree) to the Recycle Bin, so confirm
  // first instead of acting on the context menu click directly.
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string; isArticle: boolean } | null>(null);
  const [deletingNode, setDeletingNode] = useState(false);
  const loadingChildrenRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    setItems([]);
    loadingChildrenRef.current.clear();
  }, [productId, workspaceId, status]);
  
  const { user } = useAuth();
  const userId = user?.id || '';

  // Quick Access badges are real per-workspace counts; refresh them whenever
  // the tree reloads (create/delete/publish changes the numbers).
  useEffect(() => {
    if (!productId || !workspaceId) {
      setViewCounts(null);
      return;
    }
    let cancelled = false;
    knowledgeHubService
      .getWorkspaceViewCounts(productId, workspaceId, userId || undefined)
      .then((res: any) => {
        if (!cancelled) setViewCounts(res?.data ?? res ?? null);
      })
      .catch(() => {
        if (!cancelled) setViewCounts(null);
      });
    return () => {
      cancelled = true;
    };
  }, [productId, workspaceId, userId, items]);

  const openView = useCallback(
    (view: WorkspaceViewKey) => {
      setActiveView(view);
      setSelectedArticleId(null);
      setSelectedCategoryId(null);
      setPreviewArticleId(null);
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('art');
          next.delete('cat');
          next.set('tab', 'manage-docs');
          return next;
        },
        { replace: true },
      );
    },
    [setActiveView, setPreviewArticleId, setSearchParams, setSelectedArticleId, setSelectedCategoryId],
  );

  const quickAccessItems: Array<{
    view: WorkspaceViewKey;
    label: string;
    icon: typeof Star;
    count?: number;
  }> = [
    { view: 'favorites', label: 'Favorites', icon: Star, count: viewCounts?.favorites },
    { view: 'recently-opened', label: 'Recently Opened', icon: Clock, count: viewCounts?.recentlyOpened },
    { view: 'recently-edited', label: 'Recently Edited', icon: History, count: viewCounts?.recentlyEdited },
    { view: 'drafts', label: 'Draft Queue', icon: FileText, count: viewCounts?.drafts },
    { view: 'review', label: 'Review Queue', icon: Eye, count: viewCounts?.review },
    { view: 'scheduled', label: 'Scheduled', icon: CalendarClock, count: viewCounts?.scheduled },
    { view: 'hidden', label: 'Hidden', icon: EyeOff, count: viewCounts?.hidden },
    { view: 'pinned', label: 'Featured', icon: Pin, count: viewCounts?.pinned },
  ];
  const { 
    loading, 
    rootNodes, 
    treeLoading, 
    fetchRootNodes, 
    fetchChildNodes, 
    submitCategory, 
    createArticle,
    updateArticle,
    updateCategory,
    deleteArticle,
    deleteCategory,
    cloneArticle,
    cloneCategory,
    reorderNodes,
    moveNode,
    publishArticle,
    publishCategory,
    restoreVersion,
    setArticleVisibility,
    setCategoryVisibility,
    lockArticle,
    pinArticle,
    pinCategory
  } = useKnowledgeHub(userId, productId);

  // Restores from the Recycle Bin happen outside this component, so refetch the
  // tree whenever the store asks for it.
  useEffect(() => {
    if (treeRefreshToken > 0) {
      void fetchRootNodes(productId, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [treeRefreshToken]);

  // Helper to flatten tree for searching nodes
  const getFlatNodes = useCallback((nodes: TreeItemData[]): TreeItemData[] => {
    return nodes.reduce((acc: TreeItemData[], node) => {
      acc.push(node);
      if (node.children && node.children.length > 0) {
        acc.push(...getFlatNodes(node.children));
      }
      return acc;
    }, []);
  }, []);

  // Sibling membership must be resolved by tree containment: the child-node SP
  // does not return parentId, so `node.parentId` is null for nested nodes.
  const findSiblingContext = useCallback((
    nodes: TreeItemData[],
    id: string,
    parentId: string | null = null
  ): { siblings: TreeItemData[]; parentId: string | null } | null => {
    if (nodes.some((n) => n.id === id)) return { siblings: nodes, parentId };
    for (const n of nodes) {
      if (n.children?.length) {
        const found = findSiblingContext(n.children, id, n.id);
        if (found) return found;
      }
    }
    return null;
  }, []);

  // Replace a parent's child list (parentId === null means the root list).
  const replaceChildren = useCallback((
    nodes: TreeItemData[],
    parentId: string | null,
    children: TreeItemData[]
  ): TreeItemData[] => {
    if (parentId === null) return children;
    return nodes.map((n) => {
      if (n.id === parentId) {
        return { ...n, children, childrenLoaded: true, hasChildren: children.length > 0 };
      }
      if (n.children && n.children.length > 0) {
        return { ...n, children: replaceChildren(n.children, parentId, children) };
      }
      return n;
    });
  }, []);

  // Remove a node from its current parent and append it under the new one.
  // Appending mirrors the order payload sent to PUT /knowledge/move.
  const moveTargetInTree = useCallback((
    nodes: TreeItemData[],
    target: TreeItemData,
    newParentId: string | null
  ): TreeItemData[] => {
    let moved: TreeItemData | undefined;
    const remove = (list: TreeItemData[]): TreeItemData[] =>
      list.flatMap((n) => {
        if (n.id === target.id) {
          moved = n;
          return [];
        }
        if (n.children) return [{ ...n, children: remove(n.children) }];
        return [n];
      });
    const pruned = remove(nodes);
    const nodeToInsert = { ...(moved || target), parentId: newParentId };
    if (newParentId === null) return [...pruned, nodeToInsert];

    const insert = (list: TreeItemData[]): TreeItemData[] =>
      list.map((n) => {
        if (n.id === newParentId) {
          const children = [...(n.children || []), nodeToInsert];
          return { ...n, children, childrenLoaded: true, hasChildren: true };
        }
        if (n.children) return { ...n, children: insert(n.children) };
        return n;
      });
    return insert(pruned);
  }, []);

  // A Reader View link only resolves when the article and every ancestor
  // category are published — otherwise the nav tree hides it.
  const isShareable = useCallback((target: TreeItemData): boolean => {
    const flat = getFlatNodes(items);
    let current: TreeItemData | undefined = target;
    while (current) {
      if ((current.status || '').toLowerCase() !== 'published') return false;
      current = current.parentId ? flat.find((n) => n.id === current!.parentId) : undefined;
    }
    return true;
  }, [getFlatNodes, items]);

  const formatNodes = useCallback((nodes: unknown[]): TreeItemData[] => {
    const asRecord = (v: unknown): Record<string, unknown> =>
      v && typeof v === 'object' ? (v as Record<string, unknown>) : {};

    return nodes
      .map((raw) => {
        const n = asRecord(raw);
        const id = String(n.id || n._id || '');
        const isArticle =
          n.type === 'article' ||
          n.contentType !== undefined ||
          n.articleName !== undefined ||
          n.isArticle === true ||
          !!n.contentHtml ||
          !!n.content;
        const children = Array.isArray(n.children) ? formatNodes(n.children as unknown[]) : undefined;
        // Node SPs expose snake_case flags (is_hidden / is_locked / is_pinned);
        // older feeds used camelCase — accept both.
        const rawVisible = n.isVisible !== undefined ? (n.isVisible as boolean)
          : n.is_hidden !== undefined ? !(n.is_hidden as boolean)
          : true;
        return {
          id,
          name: String(n.name || n.title || n.categoryName || n.articleName || ''),
          parentId: (n.parentId as string) || null,
          categoryId: (n.categoryId as string) || (n.category_id as string) || null,
          isArticle,
          orderIndex: (n.orderIndex as number) || (n.order_number as number) || 0,
          isVisible: rawVisible,
          status: n.status as string | undefined,
          isLocked: (n.isLocked as boolean | undefined) ?? (n.is_locked as boolean | undefined),
          isPinned: (n.isPinned as boolean | undefined) ?? (n.is_pinned as boolean | undefined),
          children,
          childrenLoaded: !!children,
          hasChildren: !!(n.hasChildren || (children && children.length > 0)),
        };
      })
      .sort((a, b) => (a.orderIndex || 0) - (b.orderIndex || 0));
  }, []);

  const mergeTrees = useCallback((prev: TreeItemData[], next: TreeItemData[]): TreeItemData[] => {
    const prevById = new Map(prev.map((n) => [n.id, n]));
    return next.map((n) => {
      const prevNode = prevById.get(n.id);
      if (!prevNode) return n;
      const mergedChildren = n.children
        ? mergeTrees(prevNode.children || [], n.children)
        : prevNode.children;
      return {
        ...n,
        children: mergedChildren,
        childrenLoaded: n.childrenLoaded || prevNode.childrenLoaded,
        hasChildren: n.hasChildren || prevNode.hasChildren || !!(mergedChildren && mergedChildren.length > 0),
        categoryId: n.categoryId ?? prevNode.categoryId,
      };
    });
  }, []);

  const updateNodeChildren = useCallback((tree: TreeItemData[], nodeId: string, children: TreeItemData[]): TreeItemData[] => {
    return tree.map((n) => {
      if (n.id === nodeId) {
        return {
          ...n,
          children,
          childrenLoaded: true,
          hasChildren: children.length > 0,
        };
      }
      if (n.children && n.children.length > 0) {
        return { ...n, children: updateNodeChildren(n.children, nodeId, children) };
      }
      return n;
    });
  }, []);

  useEffect(() => {
    if (rootNodes) {
      const next = formatNodes(rootNodes);
      setItems((prev) => mergeTrees(prev, next));
    }
  }, [formatNodes, mergeTrees, rootNodes]);

  const handleExpand = async (id: string, isExpanded: boolean) => {
    if (!isExpanded) return;
    if (loadingChildrenRef.current.has(id)) return;

    const findNode = (nodes: TreeItemData[]): TreeItemData | undefined => {
      for (const n of nodes) {
        if (n.id === id) return n;
        if (n.children) {
          const found = findNode(n.children);
          if (found) return found;
        }
      }
      return undefined;
    };

    const node = findNode(items);
    if (node?.childrenLoaded) return;

    loadingChildrenRef.current.add(id);
    try {
      const childrenNodes = await fetchChildNodes(id);
      const formatted = formatNodes(childrenNodes || []);
      setItems((prev) => updateNodeChildren(prev, id, formatted));
    } catch (err) {
      handleApiError(err);
    } finally {
      loadingChildrenRef.current.delete(id);
    }
  };

  const handleSelect = (id: string) => {
    const findNodeById = (nodes: TreeItemData[], targetId: string): TreeItemData | undefined => {
      for (const n of nodes) {
        if (n.id === targetId) return n;
        if (n.children) {
          const found = findNodeById(n.children, targetId);
          if (found) return found;
        }
      }
      return undefined;
    };
    
    const resolveCategoryId = (node: TreeItemData | undefined): string | null => {
      if (!node) return null;
      if (!node.isArticle) return node.id;
      if (node.categoryId) return node.categoryId;

      let currentParent = node.parentId;
      while (currentParent) {
        const parent = findNodeById(items, currentParent);
        if (!parent) break;
        if (!parent.isArticle) return parent.id;
        if (parent.categoryId) return parent.categoryId;
        currentParent = parent.parentId;
      }
      return null;
    };

    const node = findNodeById(items, id);
    if (!node) return;

    // Picking a node leaves any Quick Access view and returns to the tree.
    setActiveView(null);

    if (node.isArticle) {
       if (selectedArticleId === id) return;
       setSelectedArticleId(id);
       setSelectedCategoryId(resolveCategoryId(node));
    } else {
       if (selectedCategoryId === id && selectedArticleId === null) return;
       setSelectedCategoryId(id);
       setSelectedArticleId(null);
    }
  };

  const handleReorder = async (activeId: string, overId: string, newParentId: string | null) => {
    // 1. Find the active node and its type
    const findNodeById = (nodes: TreeItemData[], targetId: string): TreeItemData | undefined => {
      for (const n of nodes) {
        if (n.id === targetId) return n;
        if (n.children) {
          const found = findNodeById(n.children, targetId);
          if (found) return found;
        }
      }
      return undefined;
    };

    const activeNode = findNodeById(items, activeId);
    if (!activeNode) return;

    // Safety: Prevent moving a category into an article (categories must be parents or root)
    const overNode = findNodeById(items, overId);
    if (!activeNode.isArticle && overNode?.isArticle && newParentId === overId) {
      toast.error("Categories cannot be nested inside articles");
      return;
    }

    const oldParentId = activeNode.parentId;
    const type = activeNode.isArticle ? 'article' : 'category';

    // 2. Perform optimistic update
    const moveNodeInTree = (nodes: TreeItemData[]): TreeItemData[] => {
      // a. Remove node from its current position
      let removedNode: TreeItemData | undefined;
      const remove = (list: TreeItemData[]): TreeItemData[] => {
        return list.flatMap(n => {
          if (n.id === activeId) {
            removedNode = n;
            return [];
          }
          if (n.children) {
            return [{ ...n, children: remove(n.children) }];
          }
          return [n];
        });
      };

      const filteredItems = remove([...nodes]);
      if (!removedNode) return nodes;

      // b. Update node's parent and metadata
      const updatedNode = { ...removedNode, parentId: newParentId };

      // c. Insert node into its new position
      const insert = (list: TreeItemData[]): TreeItemData[] => {
        if (newParentId === null) {
          // Inserting into root
          const overIndex = list.findIndex(n => n.id === overId);
          const next = [...list];
          if (overIndex === -1) next.push(updatedNode);
          else next.splice(overIndex, 0, updatedNode);
          return next;
        }

        return list.map(n => {
          if (n.id === newParentId) {
            const children = [...(n.children || [])];
            const overIndex = children.findIndex(c => c.id === overId);
            if (overIndex === -1) children.push(updatedNode);
            else children.splice(overIndex, 0, updatedNode);
            return { ...n, children, hasChildren: true, childrenLoaded: true };
          }
          if (n.children) {
            return { ...n, children: insert(n.children) };
          }
          return n;
        });
      };

      return insert(filteredItems);
    };

    const cloneTree = (nodes: TreeItemData[]): TreeItemData[] =>
      nodes.map((node) => ({ ...node, children: node.children ? cloneTree(node.children) : node.children }));
    const previousItems = cloneTree(items);
    const nextItems = moveNodeInTree(previousItems);
    const getSiblings = (nodes: TreeItemData[], parentId: string | null): TreeItemData[] => {
      if (parentId === null) return nodes;
      for (const node of nodes) {
        if (node.id === parentId) return node.children || [];
        if (node.children) {
          const found = getSiblings(node.children, parentId);
          if (found.length > 0) return found;
        }
      }
      return [];
    };
    const toOrderPayload = (nodes: TreeItemData[]) =>
      nodes.map((node, index) => ({
        id: node.id,
        type: node.isArticle ? 'article' as const : 'category' as const,
        orderIndex: index,
      }));
    const destinationNodes = toOrderPayload(getSiblings(nextItems, newParentId));
    const sourceNodes = toOrderPayload(getSiblings(previousItems, oldParentId).filter((node) => node.id !== activeId));
    setItems(nextItems);
    const toastId = toast.loading("Updating structure...");

    // 3. Call API
    try {
      let result: { success: boolean; error?: any };
      if (oldParentId === newParentId) {
        // Reorder within same parent
        result = await reorderNodes({
          activeId,
          overId,
          parentId: newParentId,
          type: type as 'category' | 'article',
          nodes: destinationNodes,
        });
      } else {
        // Move to different parent
        result = await moveNode({
          activeId,
          oldParentId,
          newParentId,
          type: type as 'category' | 'article',
          sourceNodes,
          destinationNodes,
        });
      }
      if (result?.success === false) {
        // Rollback on failure; backend message already toasted by handleApiError
        setItems(previousItems);
        toast.dismiss(toastId);
        return;
      }
      toast.success(`${activeNode.isArticle ? 'Article' : 'Category'} moved successfully`, { id: toastId });
    } catch (err) {
      // Rollback on failure
      setItems(previousItems);
      toast.dismiss(toastId);
      handleApiError(err);
    }
  };

  const copyLink = useCallback(async (link: string) => {
    if (await copyToClipboard(link)) {
      toast.success('Link copied to clipboard');
    } else {
      // Clipboard API can be blocked (insecure context / permissions).
      toast.info(`Share link: ${link}`);
    }
  }, []);

  const handleAction = async (type: string, id: string) => {
    try {
      const node = getFlatNodes(items).find(n => n.id === id);
      const label = node?.isArticle ? 'Article' : 'Category';

      // --- PUBLISH ---
      if (type === 'publish') {
        const toastId = toast.loading(`Publishing ${label.toLowerCase()}...`);
        try {
          const result = node?.isArticle
            ? await publishArticle(id)
            : await publishCategory(id);
          if (result?.success === false) {
            // Backend message already toasted by handleApiError
            toast.dismiss(toastId);
            return;
          }
          toast.success(`${label} published successfully`, { id: toastId });
          await fetchRootNodes(productId, true);
        } catch (err) {
          toast.dismiss(toastId);
          handleApiError(err);
        }
        return;
      }

      // --- STATUS CHANGES ---
      if (type === 'status-draft' || type === 'status-review' || type === 'status-published') {
        const statusMap: Record<string, 'draft' | 'review' | 'published'> = { 'status-draft': 'draft', 'status-review': 'review', 'status-published': 'published' };
        const newStatus = statusMap[type];
        try {
          if (node?.isArticle) {
            await knowledgeHubService.updateArticleMetadata(id, { status: newStatus, userId });
          } else {
            await knowledgeHubService.updateCategory(id, { status: newStatus, userId });
          }
          toast.success(`${label} status updated to ${newStatus}`);
          fetchRootNodes(productId, true);
        } catch (err) {
          handleApiError(err);
        }
        return;
      }

      // --- ARCHIVE ---
      if (type === 'archive') {
        try {
          if (node?.isArticle) {
            await knowledgeHubService.updateArticleMetadata(id, { status: 'archived', userId });
          } else {
            await knowledgeHubService.updateCategory(id, { status: 'archived', userId });
          }
          toast.success(`${label} archived`);
          fetchRootNodes(productId, true);
        } catch (err) {
          handleApiError(err);
        }
        return;
      }


      // --- CREATE (from tree context menu) ---
      if (type === 'add-article' || type === 'add-sub-article' || type === 'add-category') {
        setModalParentId(id);
        const n = getFlatNodes(items).find(x => x.id === id);
        setModalParentName(n?.name);
        if (type === 'add-article') setModalInitialType('article');
        else if (type === 'add-sub-article') setModalInitialType('sub-article');
        else if (type === 'add-category') setModalInitialType('folder');
        setModalOpen(true);
        return;
      }

      // --- ADD SIBLING (create at the same level) ---
      if (type === 'add-sibling') {
        const n = getFlatNodes(items).find(x => x.id === id);
        const siblingParentId = n?.parentId || null;
        const siblingParentName = siblingParentId
          ? getFlatNodes(items).find(x => x.id === siblingParentId)?.name || 'Root'
          : 'Root';
        setModalParentId(siblingParentId);
        setModalParentName(siblingParentName);
        setModalInitialType(n?.isArticle ? 'article' : 'folder');
        setModalOpen(true);
        return;
      }


      // --- DELETE (goes to the Recycle Bin after confirmation) ---
      if (type === 'delete') {
        const named = getFlatNodes(items).find(x => x.id === id);
        setDeleteTarget({
          id,
          name: named?.name || label,
          isArticle: Boolean(node?.isArticle ?? named?.isArticle),
        });
        return;
      }

      // --- CLONE ---
      if (type === 'clone') {
        const toastId = toast.loading(`Cloning ${label.toLowerCase()}...`);
        const result = node?.isArticle ? await cloneArticle(id) : await cloneCategory(id);
        if (result?.success === false) {
          toast.dismiss(toastId);
          return;
        }
        toast.success(`${label} cloned`, { id: toastId });
        return;
      }

      // --- RENAME ---
      if (type === 'rename') {
        if (!node) return;
        setRenameTarget(node);
        setRenameValue(node.name);
        return;
      }

      // --- MOVE TO PARENT ---
      if (type === 'move') {
        if (!node) return;
        setMoveTarget(node);
        return;
      }

      // --- SHARE ---
      if (type === 'share') {
        if (!node?.isArticle) {
          toast.info('Category share links are not available yet');
          return;
        }
        if (!isShareable(node)) {
          toast.info('Publish this article (and its categories) to share it in Reader View');
          return;
        }
        await copyLink(buildReaderLink(id));
        return;
      }

      // --- VISIBILITY ---
      if (type === 'toggle-visibility') {
        const nextVisibility = !node?.isVisible;
        const res = node?.isArticle
          ? await setArticleVisibility(id, nextVisibility)
          : await setCategoryVisibility(id, nextVisibility);
        if (res.success) {
          toast.success(`${label} ${nextVisibility ? 'shown' : 'hidden'}`);
        }
        return;
      }

      // --- LOCK (articles only; per-user lock) ---
      if (type === 'lock') {
        if (!node?.isArticle) {
          toast.info("Categories cannot be locked");
          return;
        }
        const nextLock = !node?.isLocked;
        const res = await lockArticle(id, nextLock);
        if (res.success) {
          toast.success(`${label} ${nextLock ? 'locked' : 'unlocked'}`);
        }
        return;
      }

      // --- QUICK PREVIEW ---
      if (type === 'quick-preview') {
        if (node?.isArticle) {
          setPreviewArticleId(id);
          return;
        }
        toast.info('Quick preview is available for articles');
        return;
      }

      // --- EDIT / PREVIEW (articles only) ---
      if (type === 'edit' && node?.isArticle) {
        setSelectedArticleId(id);
        return;
      }
      if (type === 'preview' && node?.isArticle) {
        // Read-only preview dialog (shared with the grid), not the editor.
        setPreviewArticleId(id);
        return;
      }

      // --- MOVE UP / MOVE DOWN ---
      if (type === 'move-up' || type === 'move-down') {
        const context = findSiblingContext(items, id);
        if (!context) return;
        const index = context.siblings.findIndex((n) => n.id === id);
        const targetIndex = type === 'move-up' ? index - 1 : index + 1;
        if (targetIndex < 0 || targetIndex >= context.siblings.length) {
          toast.info(type === 'move-up' ? 'Already first' : 'Already last');
          return;
        }
        const active = context.siblings[index];
        const reordered = [...context.siblings];
        [reordered[index], reordered[targetIndex]] = [reordered[targetIndex], reordered[index]];
        const previousItems = items;
        setItems(replaceChildren(items, context.parentId, reordered));
        const result = await reorderNodes({
          activeId: id,
          overId: reordered[targetIndex].id,
          parentId: context.parentId,
          type: active.isArticle ? 'article' : 'category',
          nodes: reordered.map((n, i) => ({
            id: n.id,
            type: n.isArticle ? 'article' as const : 'category' as const,
            orderIndex: i,
          })),
        });
        if (result?.success === false) setItems(previousItems);
        return;
      }

      // --- PIN (Featured on Dashboard) ---
      if (type === 'pin') {
        const nextPin = !node?.isPinned;
        const res = node?.isArticle
          ? await pinArticle(id, nextPin)
          : await pinCategory(id, nextPin);
        if (res.success) {
          toast.success(nextPin ? `${label} pinned to Featured` : `${label} removed from Featured`);
        }
        return;
      }

      // --- RESTORE (un-archive back to draft) ---
      if (type === 'restore') {
        try {
          if (node?.isArticle) {
            // Restore returns the article to the workspace's first active status;
            // there is no built-in "draft" status to fall back to.
            const res: any = await knowledgeHubService.getArticleStatuses(workspaceId);
            const list = (Array.isArray(res) ? res : res?.data ?? []).filter((s: any) => s.isActive);
            if (!list.length) {
              toast.error('Add a status in Manage statuses before restoring an article');
              return;
            }
            await knowledgeHubService.updateArticleMetadata(id, {
              status: list[0].statusCode,
              userId,
            });
            toast.success(`${label} restored to ${list[0].displayName}`);
          } else {
            await knowledgeHubService.updateCategory(id, { status: 'draft', userId });
            toast.success(`${label} restored`);
          }
          fetchRootNodes(productId, true);
        } catch (err) {
          handleApiError(err);
        }
        return;
      }

      // --- COPY LINK ---
      if (type === 'copy-link') {
        if (!node?.isArticle) {
          toast.info('Copy link is available for articles');
          return;
        }
        if (!isShareable(node)) {
          toast.info('Publish this article (and its categories) to share it in Reader View');
          return;
        }
        await copyLink(buildReaderLink(id));
        return;
      }

      // --- EXPORT / PRINT (real: server-side PDF/DOCX + iframe print) ---
      const exportActions = ['export-pdf', 'export-docx', 'print'];
      if (exportActions.includes(type)) {
        const format = type === 'export-docx' ? 'docx' : 'pdf';
        const label = type === 'print' ? 'Print' : `Export ${format.toUpperCase()}`;
        const nodeName = node?.name || (node?.isArticle ? 'Article' : 'Category');
        try {
          if (!node?.isArticle && !productId) {
            throw new Error('Select a product before exporting');
          }

          if (type === 'print') {
            if (node?.isArticle) {
              await printArticle(id, nodeName);
            } else {
              await printCategory(id, nodeName, productId, workspaceId);
            }
            return;
          }

          if (node?.isArticle) {
            await downloadArticleExport(id, nodeName, format, 'draft');
          } else {
            await downloadCategoryExport(id, nodeName, format, 'all');
          }
          toast.success(`${label} ready`, { description: `${nodeName} is downloading.` });
        } catch (err: any) {
          if (err?.message) {
            toast.error(`${label} failed`, { description: err.message });
          } else {
            handleApiError(err);
          }
        }
        return;
      }

      // --- VERSION HISTORY (real modal; category or article) ---
      if (type === 'version-history') {
        if (node?.isArticle) {
          setVersionsArticle({ id, name: node?.name });
          return;
        }
        setVersionsCat({ id, name: node?.name });
        return;
      }

      // --- REORDER CHILDREN (categories only) ---
      if (type === 'reorder') {
        if (node?.isArticle) {
          toast.info('Reorder Children is available for categories');
          return;
        }
        setReorderTarget({ id, name: node?.name });
        const cachedChildren = node?.childrenLoaded ? (node.children ?? []) : null;
        if (cachedChildren) {
          setReorderChildren(cachedChildren);
          return;
        }
        // Children were never loaded: fetch and register them before opening so
        // the dialog shows the real list instead of an empty one.
        setReorderChildren([]);
        setReorderChildrenLoading(true);
        try {
          const formatted = formatNodes(await fetchChildNodes(id, true));
          setReorderChildren(formatted);
          setItems((prev) => updateNodeChildren(prev, id, formatted));
        } catch (err) {
          handleApiError(err);
        } finally {
          setReorderChildrenLoading(false);
        }
        return;
      }

      // --- ACTIVITY (real audit trail: node, subtree or workspace) ---
      if (
        type === 'view-activity' ||
        type === 'activity-timeline' ||
        type === 'activity-history' ||
        type === 'audit-history'
      ) {
        const scope: ActivityScope =
          type === 'view-activity'
            ? 'node'
            : type === 'audit-history'
              ? 'workspace'
              : 'subtree';
        setActivityTarget({ id, name: node?.name, scope });
        return;
      }

      // --- HEALTH & READING TIME (derived from the stored content) ---
      if (type === 'health' || type === 'reading-time') {
        setHealthTarget({
          id,
          name: node?.name,
          focus: type === 'reading-time' ? 'reading' : 'health',
        });
        return;
      }

      // --- METADATA (tags, labels, SEO; articles only) ---
      if (type === 'tags' || type === 'labels' || type === 'seo') {
        if (!node?.isArticle) {
          toast.info('Tags, labels and SEO are available on articles');
          return;
        }
        setMetadataTarget({
          id,
          name: node?.name,
          focus: type === 'tags' ? 'tags' : type === 'labels' ? 'labels' : 'seo',
        });
        return;
      }

      // --- HISTORY: revision list & version comparison (articles) ---
      if (type === 'revision-history' || type === 'compare-versions') {
        if (!node?.isArticle) {
          toast.info('Revision history is available on articles');
          return;
        }
        setHistoryTarget({
          id,
          name: node?.name,
          focus: type === 'compare-versions' ? 'compare' : 'revisions',
        });
        return;
      }

      // --- RELATED CONTENT ---
      if (type === 'related') {
        setRelatedTarget({
          id,
          name: node?.name,
          nodeType: node?.isArticle ? 'article' : 'category',
        });
        return;
      }

      // --- FAVORITE / FOLLOW (direct toggles) ---
      if (type === 'favorite' || type === 'follow') {
        if (!node?.isArticle) {
          toast.info('Favorite and follow are available on articles');
          return;
        }
        if (!userId) {
          toast.error('Sign in to use this');
          return;
        }
        try {
          const res: any = await knowledgeHubService.getArticleEngagement(id, userId);
          const mine = res?.mine ?? res?.data?.mine ?? {};
          const isFavorite = type === 'favorite' ? !mine.isFavorite : undefined;
          const isFollowing = type === 'follow' ? !mine.isFollowing : undefined;
          await knowledgeHubService.updateArticleEngagement(id, { userId, isFavorite, isFollowing });
          toast.success(
            type === 'favorite'
              ? isFavorite
                ? 'Added to favorites'
                : 'Removed from favorites'
              : isFollowing
                ? 'Following article'
                : 'Stopped following'
          );
        } catch (err) {
          handleApiError(err);
        }
        return;
      }

      // --- RATING / FEEDBACK ---
      if (type === 'rating' || type === 'feedback') {
        if (!node?.isArticle) {
          toast.info('Ratings and feedback are available on articles');
          return;
        }
        setEngagementTarget({
          id,
          name: node?.name,
          focus: type === 'rating' ? 'rating' : 'feedback',
        });
        return;
      }

      // --- SCHEDULE PUBLISH ---
      if (type === 'schedule') {
        if (!node?.isArticle) {
          toast.info('Scheduling is available on articles');
          return;
        }
        setScheduleTarget({ id, name: node?.name });
        return;
      }

      // --- REUSABLE / SNIPPET (copy into Shared Components) ---
      if (type === 'create-reusable' || type === 'create-snippet') {
        if (!node?.isArticle) return;
        if (!userId || !productId) {
          toast.error('Select a product first');
          return;
        }
        try {
          const res: any = await knowledgeHubService.getArticle(id, 'draft');
          const contentHtml = res?.content ?? res?.articleContent ?? res?.data?.content ?? '';
          if (!contentHtml) {
            toast.info('This article has no saved content yet');
            return;
          }
          await sharedComponentsService.create({
            userId,
            productId,
            createdBy: userId,
            type: type === 'create-snippet' ? 'snippet' : 'template',
            name: `${node.name} ${type === 'create-snippet' ? 'Snippet' : 'Reusable'}`.slice(0, 50),
            contentHtml,
            tags: ['knowledge-hub'],
            visibility: 'team',
          });
          toast.success(
            type === 'create-snippet'
              ? 'Snippet created in Shared Components'
              : 'Reusable article created in Shared Components'
          );
        } catch (err) {
          handleApiError(err);
        }
        return;
      }

      // --- AI (placeholder) ---
      const placeholderActions = [
        'ai-suggest-structure', 'ai-related-categories', 'ai-child-categories',
        'ai-generate-hierarchy', 'ai-suggest-articles', 'ai-optimize',
        'ai-improve', 'ai-rewrite', 'ai-summarize',
        'ai-tags', 'ai-seo', 'ai-faq', 'ai-related', 'ai-categories', 'ai-labels',
        'expand-all', 'collapse-all', 'quick-preview'
      ];
      if (placeholderActions.includes(type)) {
        const labels: Record<string, string> = {
          tags: 'Tags', labels: 'Labels', seo: 'SEO', related: 'Related',
          'quick-preview': 'Quick Preview',
          health: 'Health Metrics', 'reading-time': 'Reading Time', feedback: 'Feedback',
          rating: 'Rating', follow: 'Follow', favorite: 'Favorite',
          'version-history': 'Version History', 'revision-history': 'Revision History',
          reorder: 'Reordering', 'compare-versions': 'Compare Versions',
          'activity-timeline': 'Activity Timeline', 'audit-history': 'Audit History',
          'activity-history': 'Activity History',
          'ai-suggest-structure': 'AI Suggest Structure', 'ai-related-categories': 'AI Suggest Related Categories',
          'ai-child-categories': 'AI Suggest Child Categories', 'ai-generate-hierarchy': 'AI Generate Hierarchy',
          'ai-suggest-articles': 'AI Suggest Articles', 'ai-optimize': 'AI Optimize',
          'ai-improve': 'AI Improve', 'ai-rewrite': 'AI Rewrite', 'ai-summarize': 'AI Summarize',
          'ai-tags': 'AI Suggest Tags', 'ai-seo': 'AI Generate SEO',
          'ai-faq': 'AI Generate FAQ', 'ai-related': 'AI Suggest Related',
          'ai-categories': 'AI Suggest Category', 'ai-labels': 'AI Generate Labels'
        };
        toast.info(`${labels[type] || type} coming soon`);
        return;
      }
    } catch (error) {
      handleApiError(error);
    }
  };

  const confirmDeleteNode = async () => {
    if (!deleteTarget) return;
    setDeletingNode(true);
    try {
      if (deleteTarget.isArticle) {
        await deleteArticle(deleteTarget.id);
      } else {
        await deleteCategory(deleteTarget.id);
      }
      toast.success(`${deleteTarget.name} moved to the Recycle Bin`);
      setDeleteTarget(null);
    } catch (error) {
      handleApiError(error);
    } finally {
      setDeletingNode(false);
    }
  };

  const commitRename = async () => {
    if (!renameTarget) return;
    const newName = renameValue.trim();
    if (!newName || newName === renameTarget.name) {
      setRenameTarget(null);
      return;
    }
    setRenaming(true);
    try {
      const result = renameTarget.isArticle
        // Backend contract is `articleName` (see updateArticleMetaSchema).
        ? await updateArticle(renameTarget.id, { articleName: newName, userId })
        : await updateCategory(renameTarget.id, { categoryName: newName, userId });
      if (result?.success !== false) setRenameTarget(null);
    } catch (error) {
      handleApiError(error);
    } finally {
      setRenaming(false);
    }
  };

  const handleCreateConfirm = async (name: string, type: 'folder' | 'article' | 'sub-article', parentIdFromModal: string | null) => {
    try {
      if (type === 'folder') {
        const res = await submitCategory({
          categoryName: name,
          parentId: parentIdFromModal || null, // null from header, ID from three-dot
          categoryType: 'folder'
        });
        if (res.success) {
          fetchRootNodes(productId, true);
        }
      } else {
        // ARTICLE OR SUB-ARTICLE CREATION LOGIC
        // Header "Article" means a true root article. Do not reuse the
        // previously selected category from the sidebar.
        let categoryId = type === 'article' && !parentIdFromModal ? null : selectedCategoryId;
        // parent_article_id is only set when the parent is an Article (resolved below)
        let finalParentId: string | null = null;

        // If created from three-dot (parentIdFromModal is present), derive categoryId from parent node
        if (parentIdFromModal) {
          const parentNode = getFlatNodes(items).find(n => n.id === parentIdFromModal);
          if (parentNode?.isArticle) {
            // Parent is an Article: link via parent_article_id, categoryId from its category (null = root article)
            categoryId = parentNode.categoryId ?? selectedCategoryId ?? null;
            finalParentId = parentNode.id;
          } else if (parentNode) {
            // Parent is a Category: link via categoryId only — never set parent_article_id to a category
            categoryId = parentNode.id;
            finalParentId = null;
          }
        }
        // Header-created article with no category selected → root-level article (categoryId null)
        // Backend accepts null categoryId and the hierarchy shows it as a top-level parent

        const res = await createArticle({
          articleName: name,
          categoryId: categoryId,
          parentId: finalParentId
        });
        
        if (res.success) {
          const newId = res.data?.articleId || res.data?.id || res.data?._id;
          if (newId && newId !== 'undefined') {
            setSelectedArticleId(String(newId));
          }
          fetchRootNodes(productId, true);
        }
      }
    } catch (e) {
      handleApiError(e);
    }
  };

  const flatCategories = useMemo(() => {
    const flat: { id: string; name: string }[] = [];
    const traverse = (nodes: TreeItemData[]) => {
      nodes.forEach(n => {
        if (!n.isArticle) {
          flat.push({ id: n.id, name: n.name });
          if (n.children) traverse(n.children);
        }
      });
    };
    traverse(items);
    return flat;
  }, [items]);

  const visibleItems = useMemo(() => {
    const q = (searchQuery || '').trim().toLowerCase();
    if (!q) return items;

    const filterTree = (nodes: TreeItemData[]): TreeItemData[] => {
      const out: TreeItemData[] = [];
      for (const n of nodes) {
        const nameMatch = (n.name || '').toLowerCase().includes(q);
        const childMatches = n.children ? filterTree(n.children) : [];
        if (nameMatch || childMatches.length > 0) {
          out.push({ ...n, children: childMatches.length > 0 ? childMatches : n.children });
        }
      }
      return out;
    };

    return filterTree(items);
  }, [items, searchQuery]);

  const sidebarMenuItems = [
    { id: 'all-categories', label: 'All Categories', icon: Folder, section: 'manage-docs' },
    { id: 'all-articles', label: 'All Articles', icon: FileText, section: 'manage-docs' },
    { id: 'divider-1', divider: true },
    { id: 'dashboard', label: 'Dashboard', icon: Home, section: 'dashboard' },
    { id: 'assets', label: 'Assets', icon: Grid3X3, section: 'assets' },
    { id: 'shared', label: 'Shared Components', icon: Share2, section: 'shared' },
    { id: 'compliance', label: 'Compliance', icon: Shield, section: 'compliance' },
    { id: 'settings', label: 'Settings', icon: Settings, section: 'settings' },
    { id: 'divider-2', divider: true },
    { id: 'templates', label: 'Templates', icon: BookOpen },
    { id: 'custom-pages', label: 'Custom Pages', icon: FileJson },
  ];

  const navigateToSection = (section?: string) => {
    if (!section) { toast.info("Coming soon"); return; }
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      next.set('tab', section);
      return next;
    });
  };

  return (
    <div className="flex flex-col h-full bg-[var(--db-surface)] dark:bg-[var(--db-bg)] border-r border-[var(--db-border)] w-full overflow-hidden">
      <div className="px-4 py-3 border-b border-[var(--db-border)] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <Package size={13} className="text-[var(--db-text3)]" />
          <span className="text-[10px] font-bold text-[var(--db-text3)] uppercase tracking-[0.1em]">Workspace</span>
        </div>
        <div className="flex items-center gap-1.5">
          {loading && <div className="w-3 h-3 rounded-full border-2 border-[var(--db-accent)] border-t-transparent animate-spin" />}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="p-1.5 rounded-lg hover:bg-[var(--db-surface2)] text-[var(--db-text3)] hover:text-[var(--db-text)] transition-all">
                <Menu size={15} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="bg-[var(--db-surface)] border-[var(--db-border)] w-56 z-[1000] p-1">
              <div className="px-3 py-1.5 text-[9px] font-bold text-purple-400 uppercase tracking-widest">Quick Access</div>
              {quickAccessItems.map((item) => {
                const ItemIcon = item.icon;
                const isActive = activeView === item.view;
                return (
                  <DropdownMenuItem
                    key={item.view}
                    onClick={() => openView(item.view)}
                    data-testid={`quick-access-${item.view}`}
                    className={`gap-2.5 ${isActive ? 'bg-[var(--db-accent)]/10 text-[var(--db-accent)]' : ''}`}
                  >
                    <ItemIcon size={13} /> {item.label}
                    {typeof item.count === 'number' && (
                      <span className="ml-auto text-[9px] text-[var(--db-text3)] bg-[var(--db-surface2)] px-1.5 py-0.5 rounded-full font-semibold">
                        {item.count}
                      </span>
                    )}
                  </DropdownMenuItem>
                );
              })}
              <DropdownMenuSeparator className="bg-[var(--db-border)] my-1" />
              <div className="px-3 py-1.5 text-[9px] font-bold text-[var(--db-text3)] uppercase tracking-widest">Navigation</div>
              <DropdownMenuItem onClick={() => navigateToSection('dashboard')} className="gap-2.5"><Home size={13} /> Dashboard</DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigateToSection('manage-docs')} className="gap-2.5"><Folder size={13} className="text-green-500" /> Manage Docs</DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigateToSection('assets')} className="gap-2.5"><Grid3X3 size={13} /> Assets</DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigateToSection('shared')} className="gap-2.5"><Share2 size={13} /> Shared Components</DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigateToSection('compliance')} className="gap-2.5"><Shield size={13} /> Compliance</DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigateToSection('settings')} className="gap-2.5"><Settings size={13} /> Settings</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="px-5 py-2.5 border-b border-[var(--db-border)] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Folder size={13} className="text-[var(--db-text3)]" />
          <span className="text-[10px] font-bold text-[var(--db-text3)] uppercase tracking-[0.1em]">Categories</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => {
              setTreeExpanded(true);
              const expandAll = (nodes: TreeItemData[]): string[] => {
                const ids: string[] = [];
                for (const n of nodes) {
                  if (!n.isArticle) ids.push(n.id);
                  if (n.children) ids.push(...expandAll(n.children));
                }
                return ids;
              };
              const ids = expandAll(items);
              ids.forEach(id => handleExpand(id, true));
              toast.info("All categories expanded");
            }}
            className="p-1 rounded-md hover:bg-[var(--db-surface2)] text-[var(--db-text3)] hover:text-[var(--db-text)] transition-all"
            title="Expand All"
          >
            <Maximize2 size={11} />
          </button>
          <button
            onClick={() => {
              setTreeExpanded(false);
              toast.info("All categories collapsed");
            }}
            className="p-1 rounded-md hover:bg-[var(--db-surface2)] text-[var(--db-text3)] hover:text-[var(--db-text)] transition-all"
            title="Collapse All"
          >
            <Minimize2 size={11} />
          </button>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto py-3 px-2 custom-scrollbar">
        {treeLoading && items.length === 0 ? (
          <div className="p-4 space-y-3 animate-pulse">
            {[1, 2, 3, 4, 5, 6, 7, 8].map(i => (
              <div key={i} className="flex items-center gap-3">
                <div className="w-4 h-4 bg-[var(--db-surface2)] rounded" />
                <div className="h-4 bg-[var(--db-surface2)] rounded w-full" />
              </div>
            ))}
          </div>
        ) : items.length === 0 && !treeLoading ? (
          <div className="flex flex-col items-center justify-center py-16 text-center px-4">
            <div className="w-12 h-12 rounded-2xl bg-[var(--db-surface2)] border border-[var(--db-border)] flex items-center justify-center mb-4 text-[var(--db-text3)]">
              <Package size={22} />
            </div>
            <p className="text-xs font-bold text-[var(--db-text2)] uppercase tracking-widest mb-1">No categories yet</p>
            <p className="text-[10px] text-[var(--db-text3)]">Create your first category to get started</p>
          </div>
        ) : (
          <DocBaseTree 
            items={visibleItems} 
            selectedId={selectedArticleId || selectedCategoryId} 
            onSelect={handleSelect}
            onReorder={handleReorder}
            onAction={handleAction}
            onExpand={handleExpand}
          />
        )}
      </div>

      <CreationModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onConfirm={handleCreateConfirm}
        categories={flatCategories}
        initialParentId={modalParentId}
        initialParentName={modalParentName}
        initialType={modalInitialType}
      />
      <CategoryVersionsModal
        categoryId={versionsCat?.id ?? null}
        categoryName={versionsCat?.name}
        open={!!versionsCat}
        onClose={() => setVersionsCat(null)}
        onRestored={() => { fetchRootNodes(productId, true); }}
      />
      <ArticleVersionsModal
        articleId={versionsArticle?.id ?? null}
        articleName={versionsArticle?.name}
        open={!!versionsArticle}
        onClose={() => setVersionsArticle(null)}
        onRestored={() => { fetchRootNodes(productId, true); }}
      />
      <ReorderChildrenDialog
        open={!!reorderTarget}
        parentId={reorderTarget?.id ?? null}
        parentName={reorderTarget?.name}
        children={reorderChildren}
        loading={reorderChildrenLoading}
        onClose={() => setReorderTarget(null)}
        onSave={async (ordered) => {
          const target = reorderTarget;
          if (!target) return;
          const previousItems = items;
          setItems((prev) => replaceChildren(prev, target.id, ordered));
          const result = await reorderNodes({
            activeId: ordered[0]?.id ?? '',
            overId: ordered[ordered.length - 1]?.id ?? '',
            parentId: target.id,
            type: ordered[0]?.isArticle ? 'article' : 'category',
            nodes: ordered.map((n, i) => ({
              id: n.id,
              type: n.isArticle ? 'article' as const : 'category' as const,
              orderIndex: i,
            })),
          });
          if (result?.success === false) {
            setItems(previousItems);
            return;
          }
          setReorderTarget(null);
        }}
      />
      <MoveNodeDialog
        open={!!moveTarget}
        node={moveTarget}
        nodes={items}
        currentParentId={findSiblingContext(items, moveTarget?.id ?? '')?.parentId ?? null}
        onClose={() => setMoveTarget(null)}
        onConfirm={async (newParentId) => {
          const target = moveTarget;
          if (!target) return;
          const source = findSiblingContext(items, target.id);
          if (!source) return;
          if ((source.parentId ?? null) === newParentId) {
            toast.info('Already in that location');
            return;
          }

          let destinationSiblings = newParentId
            ? (getFlatNodes(items).find((n) => n.id === newParentId)?.children ?? [])
            : items;
          let loadedChildren: TreeItemData[] | null = null;
          if (newParentId) {
            const parentNode = getFlatNodes(items).find((n) => n.id === newParentId);
            if (parentNode && !parentNode.childrenLoaded) {
              loadedChildren = formatNodes(await fetchChildNodes(newParentId, true));
              destinationSiblings = loadedChildren;
            }
          }

          const orderedDestination = [...destinationSiblings.filter((n) => n.id !== target.id), target];
          const orderedSource = source.siblings.filter((n) => n.id !== target.id);

          const previousItems = items;
          setItems((prev) => {
            let base = prev;
            if (newParentId && loadedChildren) {
              const destNode = getFlatNodes(prev).find((n) => n.id === newParentId);
              if (destNode && !destNode.childrenLoaded) {
                base = updateNodeChildren(prev, newParentId, loadedChildren);
              }
            }
            return moveTargetInTree(base, target, newParentId);
          });

          const result = await moveNode({
            activeId: target.id,
            oldParentId: source.parentId,
            newParentId,
            type: target.isArticle ? 'article' : 'category',
            sourceNodes: orderedSource.map((n, i) => ({
              id: n.id,
              type: n.isArticle ? 'article' as const : 'category' as const,
              orderIndex: i,
            })),
            destinationNodes: orderedDestination.map((n, i) => ({
              id: n.id,
              type: n.isArticle ? 'article' as const : 'category' as const,
              orderIndex: i,
            })),
          });
          if (result?.success === false) {
            setItems(previousItems);
            throw new Error('Move failed');
          }
          setMoveTarget(null);
        }}
      />
      <ActivityDrawer
        open={!!activityTarget}
        onClose={() => setActivityTarget(null)}
        productId={productId}
        workspaceId={workspaceId}
        nodeId={activityTarget?.id ?? null}
        nodeName={activityTarget?.name}
        initialScope={activityTarget?.scope ?? 'node'}
      />
      <NodeHealthDialog
        open={!!healthTarget}
        onClose={() => setHealthTarget(null)}
        articleId={healthTarget?.id ?? null}
        articleName={healthTarget?.name}
        focus={healthTarget?.focus ?? 'health'}
      />
      <ArticleMetadataDialog
        open={!!metadataTarget}
        onClose={() => setMetadataTarget(null)}
        articleId={metadataTarget?.id ?? null}
        articleName={metadataTarget?.name}
        focus={metadataTarget?.focus ?? 'tags'}
        userId={userId}
        productId={productId ?? undefined}
        workspaceId={workspaceId ?? undefined}
      />
      <ArticleHistoryDialog
        open={!!historyTarget}
        onClose={() => setHistoryTarget(null)}
        articleId={historyTarget?.id ?? null}
        articleName={historyTarget?.name}
        focus={historyTarget?.focus ?? 'revisions'}
        userId={userId}
        onRestored={() => fetchRootNodes(productId, true)}
      />
      <RelatedContentDialog
        open={!!relatedTarget}
        onClose={() => setRelatedTarget(null)}
        nodeId={relatedTarget?.id ?? null}
        nodeName={relatedTarget?.name}
        nodeType={relatedTarget?.nodeType ?? 'article'}
        productId={productId}
        workspaceId={workspaceId}
        userId={userId}
        candidates={getFlatNodes(items).map((n) => ({
          id: n.id,
          name: n.name,
          type: n.isArticle ? ('article' as const) : ('category' as const),
        }))}
      />
      <ArticleEngagementDialog
        open={!!engagementTarget}
        onClose={() => setEngagementTarget(null)}
        articleId={engagementTarget?.id ?? null}
        articleName={engagementTarget?.name}
        userId={userId}
        focus={engagementTarget?.focus ?? 'rating'}
      />
      <SchedulePublishDialog
        open={!!scheduleTarget}
        onClose={() => setScheduleTarget(null)}
        articleId={scheduleTarget?.id ?? null}
        articleName={scheduleTarget?.name}
        userId={userId}
        onScheduled={() => fetchRootNodes(productId, true)}
      />
      <Dialog
        open={!!renameTarget}
        onOpenChange={(open) => {
          if (!open && !renaming) setRenameTarget(null);
        }}
      >
        <DialogContent className="max-w-md bg-[var(--db-bg)] border-[var(--db-border)]">
          <DialogHeader>
            <DialogTitle>Rename {renameTarget?.isArticle ? 'Article' : 'Category'}</DialogTitle>
          </DialogHeader>
          <Input
            autoFocus
            value={renameValue}
            data-testid="rename-input"
            onChange={(e) => setRenameValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void commitRename();
              }
            }}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenameTarget(null)} disabled={renaming}>
              Cancel
            </Button>
            <Button
              onClick={() => void commitRename()}
              disabled={renaming || !renameValue.trim()}
              data-testid="rename-submit"
            >
              {renaming ? 'Saving…' : 'Rename'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={deleteTarget ? `Delete ${deleteTarget.isArticle ? 'article' : 'category'}?` : 'Delete?'}
        description={
          deleteTarget
            ? `"${deleteTarget.name}" is moved to the Recycle Bin together with everything inside it. You can restore it within 30 days.`
            : undefined
        }
        confirmLabel="Move to Recycle Bin"
        destructive
        busy={deletingNode}
        onConfirm={() => void confirmDeleteNode()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
