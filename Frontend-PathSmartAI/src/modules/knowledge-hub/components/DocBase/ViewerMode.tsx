import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronRight,
  FileText,
  Loader2,
  Menu,
  Minimize2,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { knowledgeHubService } from '@/services/knowledgeHubService';
import { useAuth } from '@/contexts/AuthContext';
import { renderArticleHtml } from '../../utils/contentRender';
import { sanitizeHtml } from '../../utils/mediaHandling';
import { downloadArticleExport, downloadCategoryExport } from '../../utils/exportActions';
import {
  sharedComponentsService,
  getSharedContextIds,
} from '../../shared-components/services/sharedComponentsService';
import { ReaderHeader } from './reader/ReaderHeader';
import { ReaderNav } from './reader/ReaderNav';
import { ReaderToc } from './reader/ReaderToc';
import { ReaderAside } from './reader/ReaderAside';
import { ReaderFooter } from './reader/ReaderFooter';
import { ReaderCategory } from './reader/ReaderCategory';
import {
  ReaderImageLightbox,
  type ReaderImage,
} from './reader/ReaderImageLightbox';
import { resolveBlockReferences } from '../../utils/resolveBlockReferences';
import { BlockRenderer } from '../ContentBlocks/BlockRenderer';
import type { DocBlock } from '../../types/knowledgeContent';
import type {
  FavoriteItem,
  ReaderArticle,
  ReaderFile,
  ReaderNode,
  ReaderRelated,
  TocEntry,
} from './reader/readerTypes';

const isUuid = (v: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

const normalizeNode = (raw: any): ReaderNode => ({
  id: raw.id,
  name: raw.name || 'Untitled',
  type: raw.type === 'article' ? 'article' : 'category',
  status: String(raw.status || '').toLowerCase(),
  isHidden: !!(raw.is_hidden ?? raw.isHidden),
  children: [],
  summary:
    typeof raw.summary === 'string' && raw.summary.trim() ? raw.summary.trim() : null,
  publishedDate: raw.publishedDate ?? raw.published_date ?? null,
  updatedDate: raw.modifiedDate ?? raw.modified_date ?? null,
  createdDate: raw.createdDate ?? raw.created_date ?? null,
});

/** Reader sees only visible + published nodes. */
const isVisiblePublished = (n: ReaderNode) => !n.isHidden && n.status === 'published';

const searchTree = (nodes: ReaderNode[], q: string): ReaderNode[] => {
  if (!q) return nodes;
  const needle = q.toLowerCase();
  const walk = (n: ReaderNode): ReaderNode | null => {
    const children = n.children.map(walk).filter(Boolean) as ReaderNode[];
    if (n.name.toLowerCase().includes(needle) || children.length > 0) {
      return { ...n, children };
    }
    return null;
  };
  return nodes.map(walk).filter(Boolean) as ReaderNode[];
};

const flattenArticles = (
  nodes: ReaderNode[],
  path: string[] = []
): { id: string; name: string; path: string[] }[] => {
  const out: { id: string; name: string; path: string[] }[] = [];
  for (const n of nodes) {
    if (n.type === 'article') {
      out.push({ id: n.id, name: n.name, path });
      out.push(...flattenArticles(n.children, [...path, n.name]));
    } else {
      out.push(...flattenArticles(n.children, [...path, n.name]));
    }
  }
  return out;
};

const findNode = (nodes: ReaderNode[], id: string): ReaderNode | null => {
  for (const node of nodes) {
    if (node.id === id) return node;
    const found = findNode(node.children, id);
    if (found) return found;
  }
  return null;
};

/** Root → target node path, or null when the node is not in the published tree. */
const findNodePath = (
  nodes: ReaderNode[],
  id: string,
  trail: ReaderNode[] = []
): ReaderNode[] | null => {
  for (const node of nodes) {
    const next = [...trail, node];
    if (node.id === id) return next;
    const found = findNodePath(node.children, id, next);
    if (found) return found;
  }
  return null;
};

const estimateReadMinutes = (html: string): number => {
  const el = document.createElement('div');
  el.innerHTML = html;
  const words = (el.textContent || '').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
};

const initials = (name: string): string =>
  name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

const formatDate = (value: string | null): string | null => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
};

export function ViewerMode({
  productId,
  workspaceId,
  productName,
  workspaceName,
  languageCode,
  artId,
  catId,
  onArtChange,
  onCatChange,
  onBack,
  onEditArticle,
  onEditCategory,
}: {
  productId: string;
  workspaceId: string;
  productName?: string | null;
  workspaceName?: string | null;
  /** Content language of the reader tree; empty means the project default. */
  languageCode?: string | null;
  artId: string | null;
  catId: string | null;
  onArtChange: (id: string | null) => void;
  onCatChange: (id: string | null) => void;
  onBack: () => void;
  onEditArticle: (id: string) => void;
  onEditCategory: (id: string) => void;
}) {
  const { user } = useAuth();
  const userId = user?.id || '';
  const userName = user?.name || '';
  const canEdit = !!userId;

  const [tree, setTree] = useState<ReaderNode[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [navOpen, setNavOpen] = useState(false);
  const [navHidden, setNavHidden] = useState(false);
  const [tocOpen, setTocOpen] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [article, setArticle] = useState<ReaderArticle | null>(null);
  const [articleLoading, setArticleLoading] = useState(false);
  const [articleError, setArticleError] = useState<string | null>(null);
  const [toc, setToc] = useState<TocEntry[]>([]);
  const [activeTocId, setActiveTocId] = useState<string | null>(null);
  const [isFavorite, setIsFavorite] = useState(false);
  const [favoriteBusy, setFavoriteBusy] = useState(false);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [favoritesLoading, setFavoritesLoading] = useState(false);
  const [feedbackSent, setFeedbackSent] = useState(false);
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [categoryExporting, setCategoryExporting] = useState(false);
  const [lightbox, setLightbox] = useState<{ images: ReaderImage[]; index: number } | null>(null);

  const bodyRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  // Keyed by product+workspace: the workspace is resolved asynchronously by the
  // data provider, so the first render must not lock in an empty workspace.
  const loadedForRef = useRef<string | null>(null);
  // True while a category landing page is showing. An article request that was
  // already in flight must not replace it when it resolves. The ref answers the
  // stale-request question inside async code; the state drives the layout
  // (wide category column, no right rail), so every write goes through one
  // helper that updates both.
  const categoryActiveRef = useRef(false);
  const [categoryActive, setCategoryActive] = useState(false);
  const setCategoryActiveState = (next: boolean) => {
    categoryActiveRef.current = next;
    setCategoryActive(next);
  };

  const effectiveProductId = productId || '';
  const searchActive = query.trim().length > 0;

  // Reading order is the nav order: the tree already carries the configured
  // sibling sequence (articles and categories interleaved), so flatten it
  // verbatim instead of grouping by node type.
  const allArticles = useMemo(() => flattenArticles(tree || []), [tree]);

  const selectedCategory = useMemo(
    () => (catId ? findNode(tree || [], catId) : null),
    [catId, tree]
  );
  const selectedCategoryPath = useMemo(
    () => (catId ? findNodePath(tree || [], catId) ?? [] : []),
    [catId, tree]
  );
  const categoryBreadcrumb = useMemo(
    () => ['Knowledge Hub', ...selectedCategoryPath.map((node) => node.name)],
    [selectedCategoryPath]
  );

  /** Load the published hierarchy in one request, then build the tree locally. */
  const loadTree = useCallback(
    async (pId: string) => {
      setLoadError(null);
      setArticleError(null);
      try {
        // Public reader scope: the server refuses Beta and Deprecated
        // workspaces (403), so a reader link can never expose non-public
        // content even when the caller knows the workspace id.
        await knowledgeHubService.getReaderScope(workspaceId);
        const flat = (await knowledgeHubService.getFullHierarchy(
          pId,
          workspaceId,
          'published',
          languageCode || undefined
        )) as unknown as any[];
        const rawById = new Map((flat || []).map((candidate) => [String(candidate.id), candidate]));
        const visible = (flat || [])
          .map(normalizeNode)
          .filter(isVisiblePublished);
        const byId = new Map(visible.map((node) => [node.id, node]));
        const childrenByParent = new Map<string | null, ReaderNode[]>();
        for (const node of visible) {
          const raw = rawById.get(node.id);
          const parentId = raw?.parentId ?? raw?.parent_id ?? null;
          if (parentId && !byId.has(String(parentId))) continue;
          const key = parentId ? String(parentId) : null;
          const siblings = childrenByParent.get(key) ?? [];
          siblings.push(node);
          childrenByParent.set(key, siblings);
        }
        const sortNodes = (nodes: ReaderNode[]) =>
          [...nodes].sort((a, b) => {
            const aRaw = rawById.get(a.id);
            const bRaw = rawById.get(b.id);
            return Number(aRaw?.orderIndex ?? 0) - Number(bRaw?.orderIndex ?? 0) ||
              a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
          });
        const build = (node: ReaderNode, ancestors: Set<string>): ReaderNode => {
          if (ancestors.has(node.id)) return { ...node, children: [] };
          const nextAncestors = new Set(ancestors).add(node.id);
          const children = sortNodes(childrenByParent.get(node.id) ?? []).map((child) =>
            build(child, nextAncestors)
          );
          return { ...node, children };
        };
        const treeOut = sortNodes(childrenByParent.get(null) ?? []).map((node) =>
          build(node, new Set())
        );
        setTree(treeOut);
        return treeOut;
      } catch (err: any) {
        setLoadError(err?.message || 'Failed to load documentation');
        setArticleError(err?.message || 'Failed to load documentation');
        setTree([]);
        return [];
      }
    },
    [workspaceId, languageCode]
  );

  /** Favorites rail — the same workspace view the Quick Access panel uses. */
  const loadFavorites = useCallback(async () => {
    if (!userId || !effectiveProductId || !workspaceId) {
      setFavorites([]);
      return;
    }
    setFavoritesLoading(true);
    try {
      const res: any = await knowledgeHubService.getWorkspaceView(
        effectiveProductId,
        workspaceId,
        'favorites',
        { userId, limit: 5 }
      );
      const payload = res?.items ? res : res?.data ?? res;
      const rows = Array.isArray(payload?.items) ? payload.items : [];
      setFavorites(
        rows.slice(0, 5).map((row: any) => ({
          id: row.id,
          name: row.name,
          categoryName: row.categoryName ?? null,
        }))
      );
    } catch (err) {
      console.warn('Reader favorites unavailable', err);
      setFavorites([]);
    } finally {
      setFavoritesLoading(false);
    }
  }, [effectiveProductId, userId, workspaceId]);

  const openArticle = useCallback(
    async (entry: { id: string; name: string; path: string[] }) => {
      setArticleLoading(true);
      setArticleError(null);
      setToc([]);
      setFeedbackSent(false);
      setIsFavorite(false);
      setIsFollowing(false);
      setTocOpen(false);
      try {
        const pid = isUuid(effectiveProductId)
          ? effectiveProductId
          : getSharedContextIds().productId;

        // The article is required; metadata, engagement and relations are
        // optional and must never block the body (their failures resolve to
        // empty values).
        const [data, meta, engagement, relations] = (await Promise.all([
          knowledgeHubService.getArticle(entry.id, 'published'),
          knowledgeHubService
            .getArticleMetadata(entry.id, {
              productId: effectiveProductId || undefined,
              workspaceId: workspaceId || undefined,
            })
            .catch((err) => {
              console.warn('Reader metadata unavailable', err);
              return null;
            }),
          userId
            ? knowledgeHubService.getArticleEngagement(entry.id, userId).catch((err) => {
                console.warn('Reader engagement unavailable', err);
                return null;
              })
            : Promise.resolve(null),
          knowledgeHubService.getNodeRelations('article', entry.id).catch((err) => {
            console.warn('Reader relations unavailable', err);
            return [];
          }),
        ])) as [any, any, any, any];

        const rawHtml = renderArticleHtml(data?.content, data?.contentType);
        let html = sanitizeHtml(rawHtml);
        try {
          if (rawHtml.trim() && pid) html = sanitizeHtml(await sharedComponentsService.resolve(rawHtml, pid));
        } catch {
          // keep local sanitized html when placeholder resolution is unavailable
        }

        // A category page replaced this article while the request was running.
        if (categoryActiveRef.current) return;

        const metadata = meta?.metadata ?? null;

        // `content_blocks` lives on the article row, not on the version row, so
        // it can be newer than the published snapshot. Render blocks only when
        // the draft anchor still equals the published anchor; otherwise fall
        // back to the published HTML so an unsaved-to-the-public edit cannot
        // leak into Reader View.
        const draftVersionId = data?.draftVersionId ?? null;
        const publishedVersionId = data?.publishedVersionId ?? null;
        const allBlocks: DocBlock[] | null = Array.isArray(data?.contentBlocks)
          ? data.contentBlocks
          : null;
        const useBlocks =
          !!allBlocks &&
          allBlocks.length > 0 &&
          !!draftVersionId &&
          draftVersionId === publishedVersionId;
        const contentBlocks: DocBlock[] | null = useBlocks && allBlocks
          ? await resolveBlockReferences(allBlocks, pid, sharedComponentsService.resolve)
          : null;
        if (categoryActiveRef.current) return;

        // TOC is built from the HTML string, not the live DOM: ids must exist
        // before the body renders. Only stored article content is considered —
        // there is no PDF heading source in Reader View.
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const headingEls = Array.from(doc.querySelectorAll('h2, h3, h4'));
        headingEls.forEach((el, i) => {
          el.id = `viewer-h-${i}`;
        });
        let tocEntries: TocEntry[] = headingEls.map((el, i) => ({
          id: `viewer-h-${i}`,
          text: el.textContent || `Section ${i + 1}`,
          level: Number(el.tagName.substring(1)) || 2,
        }));
        html = doc.body.innerHTML;

        // Canonical blocks drive the TOC when the article renders from blocks.
        const blockHeadings = (contentBlocks ?? [])
          .filter(
            (b: any) =>
              b?.type === 'heading' &&
              (b.level === 2 || b.level === 3 || b.level === 4)
          )
          .map((b: any) => ({
            id: `block-${b.id}`,
            text: String(b.text ?? ''),
            level: Number(b.level) || 2,
          }))
          .filter((e: TocEntry) => e.text.length > 0);
        if (blockHeadings.length > 0) tocEntries = blockHeadings;

        const wordCount = typeof data?.wordCount === 'number' ? data.wordCount : null;

        const cover =
          metadata?.seo?.ogImageUrl ||
          doc.querySelector('img[src]')?.getAttribute('src') ||
          null;
        // Summary is shown only when the author saved one. No excerpt is
        // invented from the body.
        const summary =
          (typeof data?.summary === 'string' && data.summary.trim()) ||
          (typeof metadata?.summary === 'string' && metadata.summary.trim()) ||
          null;

        // Real assets and relations. No placeholders: an empty list hides the
        // corresponding right-pane module.
        const files: ReaderFile[] = Array.isArray(data?.media)
          ? data.media
              .filter((item: any) => item && item.url)
              .map((item: any) => ({
                id: String(item.mediaId ?? item.url),
                name: String(item.name || 'Attachment'),
                url: String(item.url),
                mediaType: item.mediaType ?? null,
                createdDate: item.createdDate ?? null,
              }))
          : [];
        const related: ReaderRelated[] = Array.isArray(relations)
          ? relations
              .filter((item: any) => item && item.id && item.name)
              .map((item: any) => ({
                id: String(item.id),
                type: item.type === 'category' ? 'category' : 'article',
                name: String(item.name),
                status: String(item.status ?? ''),
              }))
          : [];

        setArticle({
          articleId: entry.id,
          articleName: data?.articleName || entry.name,
          path: entry.path,
          html,
          updatedDate:
            data?.publishedDate ?? data?.lastSavedAt ?? data?.modifiedDate ?? null,
          readMinutes: wordCount
            ? Math.max(1, Math.round(wordCount / 200))
            : estimateReadMinutes(html),
          contentBlocks,
          wordCount,
          createdDate: data?.createdDate ?? data?.created_date ?? null,
          publishedDate: data?.publishedDate ?? data?.published_date ?? null,
          authorName: typeof data?.authorName === 'string' ? data.authorName : null,
          summary,
          coverImageUrl: cover,
          tags: Array.isArray(metadata?.tags) ? metadata.tags : [],
          files,
          related,
        });
        setToc(tocEntries);
        setActiveTocId(tocEntries[0]?.id ?? null);
        setIsFavorite(!!engagement?.mine?.isFavorite);
        setIsFollowing(!!engagement?.mine?.isFollowing);
        scrollRef.current?.scrollTo({ top: 0 });
      } catch (err: any) {
        setArticleError(err?.message || 'Failed to load article');
        setArticle(null);
        setToc([]);
      } finally {
        setArticleLoading(false);
      }
    },
    [effectiveProductId, userId, workspaceId]
  );

  // Initial tree load + default/deep-linked article selection.
  // Wait for the workspace: requesting root nodes without it hits a 404.
  useEffect(() => {
    if (!effectiveProductId || !workspaceId) return;
    const loadKey = `${effectiveProductId}:${workspaceId}:${languageCode || 'default'}`;
    if (loadedForRef.current === loadKey) return;
    loadedForRef.current = loadKey;
    (async () => {
      const treeOut = await loadTree(effectiveProductId);
      const articles = flattenArticles(treeOut);

      // An article link wins over a category link when both are present
      // (legacy shared URLs), because the article is the more specific target.
      const deepLink = artId ? articles.find((a) => a.id === artId) : null;
      if (artId && !deepLink) {
        // The link points at something not visible in the published tree
        // (draft/review/archived article, or a draft category).
        setArticleError('This article is not available in the Reader View yet. Publish it first.');
        setArticle(null);
        return;
      }

      if (artId && deepLink) {
        onArtChange(deepLink.id);
        return;
      }

      if (catId) {
        const category = findNode(treeOut, catId);
        if (!category || category.type !== 'category') {
          setArticleError(
            'This category is not available in the Reader View yet. Publish it first.'
          );
          setArticle(null);
          return;
        }
        setArticle(null);
        setArticleError(null);
        const trail = findNodePath(treeOut, catId) ?? [];
        setCollapsed((previous) => {
          const next = new Set(previous);
          trail.forEach((node) => next.delete(node.id));
          return next;
        });
        return;
      }

      const target = articles[0];
      if (target) onArtChange(target.id);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveProductId, workspaceId, languageCode]);

  useEffect(() => {
    void loadFavorites();
  }, [loadFavorites]);

  // External navigation (prev/next or URL change) opens the article
  const currentIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!artId || artId === currentIdRef.current || !tree) return;
    const entry = allArticles.find((a) => a.id === artId);
    if (entry) {
      currentIdRef.current = artId;
      void openArticle(entry);
    }
  }, [artId, tree, allArticles, openArticle]);

  // External navigation (browser back/forward, direct category URL) opens the
  // category landing page. An article URL always wins when both are present.
  useEffect(() => {
    if (!catId || artId) {
      setCategoryActiveState(false);
      return;
    }
    if (!tree) return;
    const category = findNode(tree, catId);
    if (!category || category.type !== 'category') {
      setCategoryActiveState(false);
      setArticleError(
        'This category is not available in the Reader View yet. Publish it first.'
      );
      setArticle(null);
      return;
    }
    setCategoryActiveState(true);
    setArticle(null);
    setArticleError(null);
    setArticleLoading(false);
    setToc([]);
    setActiveTocId(null);
    const trail = findNodePath(tree, catId) ?? [];
    setCollapsed((previous) => {
      const next = new Set(previous);
      trail.forEach((node) => next.delete(node.id));
      return next;
    });
  }, [artId, catId, tree]);

  const selectArticle = (id: string, fallbackName?: string) => {
    currentIdRef.current = id;
    setCategoryActiveState(false);
    onCatChange(null);
    onArtChange(id);
    setNavOpen(false);
    const entry =
      allArticles.find((a) => a.id === id) ??
      (fallbackName ? { id, name: fallbackName, path: [] } : null);
    if (entry) void openArticle(entry);
  };

  const selectCategory = (id: string) => {
    currentIdRef.current = null;
    setCategoryActiveState(true);
    setArticle(null);
    setArticleError(null);
    setArticleLoading(false);
    setToc([]);
    setActiveTocId(null);
    setTocOpen(false);
    setNavOpen(false);
    onArtChange(null);
    onCatChange(id);
    scrollRef.current?.scrollTo({ top: 0 });
    const trail = findNodePath(tree || [], id) ?? [];
    setCollapsed((previous) => {
      const next = new Set(previous);
      trail.forEach((node) => next.delete(node.id));
      return next;
    });
  };

  // Keep the active item visible in the nav when it changes (prev/next, deep-link)
  useEffect(() => {
    if (!article) return;
    const ancestorIds = new Set<string>();
    const findAncestors = (nodes: ReaderNode[], ancestors: string[]): boolean => {
      for (const node of nodes) {
        if (node.id === article.articleId) {
          ancestors.forEach((id) => ancestorIds.add(id));
          return true;
        }
        if (node.children.length > 0 && findAncestors(node.children, [...ancestors, node.id])) {
          return true;
        }
      }
      return false;
    };
    findAncestors(tree || [], []);
    if (ancestorIds.size > 0) {
      setCollapsed((previous) => {
        const next = new Set(previous);
        ancestorIds.forEach((id) => next.delete(id));
        return next;
      });
    }
    const el = document.querySelector(
      `[data-testid="viewer-nav-item"][data-id="${article.articleId}"]`
    );
    el?.scrollIntoView({ block: 'nearest' });
  }, [article, tree]);

  // Active TOC entry tracks the headings actually on screen.
  useEffect(() => {
    if (!article) {
      return;
    }
    const root = bodyRef.current;
    if (!root) return;
    const headings = Array.from(root.querySelectorAll('h2, h3, h4'));
    if (headings.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) setActiveTocId(visible[0].target.id);
      },
      { rootMargin: '-96px 0px -60% 0px', threshold: [0, 1] }
    );
    headings.forEach((heading) => observer.observe(heading));
    return () => observer.disconnect();
  }, [article]);

  // Heading anchors: every stored heading gets a real deep link. The anchor is
  // injected into the rendered body (HTML or blocks) and removed on article
  // change, so it never accumulates.
  useEffect(() => {
    if (!article) return;
    const root = bodyRef.current;
    if (!root) return;
    const headings = Array.from(root.querySelectorAll<HTMLHeadingElement>('h2, h3, h4'));
    const cleanups: (() => void)[] = [];
    headings.forEach((heading) => {
      if (!heading.id) return;
      const anchor = document.createElement('a');
      anchor.href = `#${heading.id}`;
      anchor.className = 'reader-anchor';
      anchor.setAttribute('aria-label', 'Copy link to this section');
      anchor.title = 'Copy link to this section';
      anchor.textContent = '#';
      const onClick = (event: MouseEvent) => {
        event.preventDefault();
        event.stopPropagation();
        const url = `${window.location.origin}${window.location.pathname}${window.location.search}#${heading.id}`;
        history.replaceState(null, '', `#${heading.id}`);
        navigator.clipboard.writeText(url).then(
          () => toast.success('Section link copied'),
          () => toast.error('Could not copy the section link')
        );
      };
      anchor.addEventListener('click', onClick);
      heading.appendChild(anchor);
      cleanups.push(() => {
        anchor.removeEventListener('click', onClick);
        anchor.remove();
      });
    });
    return () => cleanups.forEach((cleanup) => cleanup());
  }, [article]);

  // Direct `#heading` links keep working after the article renders.
  useEffect(() => {
    if (!article) return;
    const hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    const target = document.getElementById(hash);
    if (!target) return;
    const frame = requestAnimationFrame(() =>
      target.scrollIntoView({ block: 'start' })
    );
    return () => cancelAnimationFrame(frame);
  }, [article]);

  // Click an inline image to open the viewer; click a code block to copy it.
  const onBodyClick = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('a')) return;

    const image = target.closest('img') as HTMLImageElement | null;
    if (image && bodyRef.current?.contains(image) && image.src) {
      const images = Array.from(bodyRef.current.querySelectorAll('img'))
        .filter((el): el is HTMLImageElement => !!el.src)
        .map((el) => ({ url: el.src, alt: el.alt || article?.articleName || '' }));
      const index = images.findIndex((item) => item.url === image.src);
      setLightbox({ images, index: index >= 0 ? index : 0 });
      return;
    }

    const pre = target.closest('pre');
    if (!pre) return;
    navigator.clipboard.writeText(pre.textContent || '').then(
      () => toast.success('Copied to clipboard'),
      () => toast.error('Copy failed')
    );
  };

  const onTocSelect = (entry: TocEntry) => {
    setActiveTocId(entry.id);
    document.getElementById(entry.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const toggleFavorite = async () => {
    if (!userId || !article || favoriteBusy) return;
    const next = !isFavorite;
    setFavoriteBusy(true);
    try {
      await knowledgeHubService.updateArticleEngagement(article.articleId, {
        userId,
        isFavorite: next,
      });
      setIsFavorite(next);
      await loadFavorites();
    } catch (err) {
      console.warn('Favorite update failed', err);
      toast.error('Could not update favorites');
    } finally {
      setFavoriteBusy(false);
    }
  };

  const toggleFollow = async () => {
    if (!userId || !article || followBusy) return;
    const next = !isFollowing;
    setFollowBusy(true);
    try {
      await knowledgeHubService.updateArticleEngagement(article.articleId, {
        userId,
        isFollowing: next,
      });
      setIsFollowing(next);
    } catch (err) {
      console.warn('Follow update failed', err);
      toast.error('Could not update follow');
    } finally {
      setFollowBusy(false);
    }
  };

  const onPrint = () => window.print();

  const onCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Link copied to clipboard');
    } catch {
      toast.error('Could not copy the link');
    }
  };

  const onExportPdf = async () => {
    if (!article || exporting) return;
    setExporting(true);
    try {
      await downloadArticleExport(article.articleId, article.articleName, 'pdf', 'published');
      toast.success('PDF export started');
    } catch (err: any) {
      console.warn('Export failed', err);
      toast.error(err?.message || 'Could not export the article');
    } finally {
      setExporting(false);
    }
  };

  const onExportCategoryPdf = async () => {
    if (!selectedCategory || categoryExporting) return;
    setCategoryExporting(true);
    try {
      await downloadCategoryExport(selectedCategory.id, selectedCategory.name, 'pdf', 'published');
      toast.success('PDF export started');
    } catch (err: any) {
      console.warn('Category export failed', err);
      toast.error(err?.message || 'Could not export the category');
    } finally {
      setCategoryExporting(false);
    }
  };

  const submitFeedback = async (rating: 1 | 5, comment?: string) => {
    if (!userId || !article || feedbackBusy) return;
    setFeedbackBusy(true);
    try {
      await knowledgeHubService.addArticleFeedback(article.articleId, {
        userId,
        rating,
        comment: comment ?? null,
      });
      setFeedbackSent(true);
      toast.success('Thanks for the feedback');
    } catch (err) {
      console.warn('Feedback failed', err);
      toast.error('Could not send feedback');
    } finally {
      setFeedbackBusy(false);
    }
  };

  const filteredTree = useMemo(() => searchTree(tree || [], query.trim()), [tree, query]);

  const articleIndex = article ? allArticles.findIndex((a) => a.id === article.articleId) : -1;
  const prev = articleIndex > 0 ? allArticles[articleIndex - 1] : null;
  const next =
    articleIndex >= 0 && articleIndex < allArticles.length - 1
      ? allArticles[articleIndex + 1]
      : null;

  const toggleCategory = (id: string) => {
    setCollapsed((prevSet) => {
      const nextSet = new Set(prevSet);
      if (nextSet.has(id)) nextSet.delete(id);
      else nextSet.add(id);
      return nextSet;
    });
  };

  // Related articles are only linked when they are reachable in the published
  // tree; a relation to a draft/hidden article is not shown in the reader.
  const relatedForReader = useMemo(
    () =>
      (article?.related ?? []).filter(
        (item) => item.type === 'article' && allArticles.some((entry) => entry.id === item.id)
      ),
    [article, allArticles]
  );

  const breadcrumb = article
    ? ['Knowledge Hub', ...(article.path ?? [])]
    : categoryBreadcrumb;
  const updatedLabel = formatDate(article?.updatedDate ?? selectedCategory?.updatedDate ?? null);

  return (
    <div
      className="db-theme db-reader flex h-screen w-full flex-col overflow-hidden antialiased"
      data-testid="viewer-mode"
      data-focus={focusMode ? 'true' : 'false'}
    >
      <style>{`
        @media print {
          [data-testid="reader-topbar"],
          [data-testid="reader-breadcrumb-band"],
          [data-testid="viewer-nav"],
          [data-testid="reader-right-rail"],
          [data-testid="reader-actions"],
          [data-testid="reader-focus-exit"],
          [data-testid="reader-toc-drawer"],
          [data-testid="viewer-footer"] { display: none !important; }
          [data-testid="viewer-mode"] { height: auto !important; }
          [data-testid="viewer-article"] { overflow: visible !important; }
        }
      `}</style>
      {!focusMode && (
        <header
          data-testid="reader-topbar"
          className="z-20 flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[var(--db-border)] bg-[var(--db-bg)] px-4 md:px-6"
        >
          <div className="flex min-w-0 items-center gap-2">
            <button
              onClick={() => setNavOpen((v) => !v)}
              data-testid="viewer-nav-toggle"
              className="-ml-1 p-2 text-[var(--db-text2)] hover:text-[var(--db-text)] lg:hidden"
              aria-label="Toggle navigation"
            >
              <Menu size={20} />
            </button>
            <button
              onClick={() => setNavHidden((value) => !value)}
              data-testid="reader-nav-hide"
              className="hidden p-2 text-[var(--db-text2)] hover:text-[var(--db-text)] lg:inline-flex"
              aria-label={navHidden ? 'Show navigation' : 'Hide navigation'}
              title={navHidden ? 'Show navigation' : 'Hide navigation'}
            >
              {navHidden ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
            </button>
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[var(--db-accent)] text-white">
                <Package size={14} />
              </div>
              <div className="flex min-w-0 flex-col leading-tight">
                <span
                  data-testid="reader-brand"
                  className="truncate text-base font-bold text-[var(--db-text)]"
                  style={{ fontFamily: 'Sora, sans-serif' }}
                >
                  Knowledge Hub
                </span>
                {(productName || workspaceName) && (
                  <span
                    data-testid="reader-context"
                    className="truncate text-[10px] font-medium text-[var(--db-text3)]"
                    title={[productName, workspaceName].filter(Boolean).join(' / ')}
                  >
                    {[productName, workspaceName].filter(Boolean).join(' / ')}
                  </span>
                )}
              </div>
            </div>
          </div>

          <label className="relative hidden max-w-md flex-1 md:block">
            <span className="sr-only">Search documentation</span>
            <Search
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--db-text3)]"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              data-testid="viewer-search"
              placeholder="Search documentation..."
              className="w-full rounded-lg border border-[var(--db-border)] bg-[var(--db-surface2)] py-2 pl-9 pr-3 text-sm text-[var(--db-text)] outline-none transition focus:ring-2 focus:ring-[var(--db-accent)]"
            />
          </label>

          <div className="flex shrink-0 items-center gap-3">
            {userName && (
              <div
                data-testid="reader-user"
                className="flex items-center gap-2"
                title={userName}
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--db-surface3)] text-[11px] font-bold text-[var(--db-text)]">
                  {initials(userName)}
                </span>
                <span className="hidden max-w-[140px] truncate text-xs font-medium text-[var(--db-text2)] sm:block">
                  {userName}
                </span>
              </div>
            )}
            <button
              onClick={onBack}
              data-testid="viewer-back"
              className="flex items-center gap-1 text-xs font-medium text-[var(--db-text2)] hover:text-[var(--db-text)]"
            >
              Admin <ChevronRight size={13} />
            </button>
          </div>
        </header>
      )}

      {/* Breadcrumb band */}
      {!focusMode && (
        <div
          data-testid="reader-breadcrumb-band"
          className="z-10 flex h-12 shrink-0 items-center justify-between gap-4 bg-[#0f2a4a] px-4 text-white md:px-6"
        >
          <nav className="flex min-w-0 items-center gap-1.5 overflow-hidden text-[12px]">
            {breadcrumb.map((segment, i) => (
              <React.Fragment key={`${segment}-${i}`}>
                {i > 0 && <ChevronRight size={12} className="shrink-0 text-white/40" />}
                <span
                  className={
                    i === breadcrumb.length - 1
                      ? 'truncate font-semibold text-white'
                      : 'shrink-0 text-white/70'
                  }
                >
                  {segment}
                </span>
              </React.Fragment>
            ))}
            {article && (
              <>
                <ChevronRight size={12} className="shrink-0 text-white/40" />
                <span className="truncate font-semibold text-white">{article.articleName}</span>
              </>
            )}
          </nav>
          {updatedLabel && (
            <span className="hidden shrink-0 text-[11px] text-white/70 sm:block">
              Updated {updatedLabel}
            </span>
          )}
        </div>
      )}

      {/* Focus mode: one floating exit control replaces the whole chrome. */}
      {focusMode && (
        <button
          type="button"
          onClick={() => setFocusMode(false)}
          data-testid="reader-focus-exit"
          className="fixed right-4 top-4 z-50 inline-flex items-center gap-1.5 rounded-full border border-[var(--db-border)] bg-[var(--db-bg)] px-3 py-2 text-xs font-semibold text-[var(--db-text2)] shadow-lg transition-colors hover:text-[var(--db-accent)]"
        >
          <Minimize2 size={15} /> Exit focus mode
        </button>
      )}

      {/* Mobile drawer backdrops */}
      {!focusMode && navOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={() => setNavOpen(false)}
        />
      )}
      {tocOpen && (
        <div
          className={`fixed inset-0 z-30 bg-black/40 ${focusMode ? '' : 'xl:hidden'}`}
          onClick={() => setTocOpen(false)}
        />
      )}

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Left rail — static from lg, drawer below */}
        {!focusMode && (!navHidden || navOpen) && (
          <aside
            data-testid="viewer-nav"
            className={`fixed inset-y-0 left-0 z-40 h-full w-[280px] shrink-0 border-r border-[var(--db-border)] bg-[var(--db-bg)] transition-transform duration-200 lg:static lg:z-auto lg:w-[272px] lg:translate-x-0 ${
              navOpen ? 'translate-x-0' : '-translate-x-full'
            }`}
          >
            <div className="flex h-12 items-center justify-between border-b border-[var(--db-border)] px-4 lg:hidden">
              <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)]">
                Navigation
              </span>
              <button
                onClick={() => setNavOpen(false)}
                className="text-[var(--db-text2)] hover:text-[var(--db-text)]"
                aria-label="Close navigation"
              >
                <X size={16} />
              </button>
            </div>
            <div className="h-[calc(100%-3rem)] lg:h-full">
              <ReaderNav
                tree={filteredTree}
                treeLoading={tree === null}
                loadError={loadError}
                query={query}
                onQueryChange={setQuery}
                collapsed={collapsed}
                onToggleCategory={toggleCategory}
                activeId={article?.articleId ?? null}
                activeCategoryId={catId}
                onSelect={(id) => {
                  const favorite = favorites.find((f) => f.id === id);
                  selectArticle(id, favorite?.name);
                }}
                onSelectCategory={selectCategory}
                favorites={favorites}
                favoritesLoading={favoritesLoading}
              />
            </div>
          </aside>
        )}

        {/* Article column */}
        <main
          ref={scrollRef}
          className="min-w-0 flex-1 overflow-y-auto scroll-smooth"
          data-testid="viewer-article"
        >
          <div
            className={
              categoryActive
                ? 'mx-auto w-full max-w-[1040px] px-5 py-8 md:px-8 lg:px-10 lg:py-10'
                : focusMode
                  ? 'mx-auto w-full max-w-[880px] px-6 py-10 md:px-10'
                  : 'mx-auto w-full max-w-[820px] px-5 py-8 md:px-8 lg:px-10 lg:py-10'
            }
          >
            {articleLoading && (
              <div
                className="flex items-center gap-2 py-10 text-sm text-[var(--db-text3)]"
                data-testid="viewer-loading"
              >
                <Loader2 size={16} className="animate-spin" /> Loading article...
              </div>
            )}
            {articleError && (
              <div
                className="flex items-start gap-2 py-10 text-sm text-red-600"
                data-testid="viewer-article-error"
              >
                <AlertCircle size={16} className="mt-0.5 shrink-0" /> {articleError}
              </div>
            )}
            {!articleLoading && !articleError && !article && selectedCategory && (
              <ReaderCategory
                category={selectedCategory}
                path={selectedCategoryPath.slice(0, -1).map((node) => node.name)}
                canEdit={canEdit}
                exporting={categoryExporting}
                onOpenCategory={selectCategory}
                onOpenArticle={(id) => selectArticle(id)}
                onEditCategory={() => onEditCategory(selectedCategory.id)}
                onCopyLink={() => void onCopyLink()}
                onExportPdf={() => void onExportCategoryPdf()}
              />
            )}

            {!articleLoading && !articleError && !article && !selectedCategory && (
              <div
                className="flex flex-col items-center justify-center py-24 text-[var(--db-text3)]"
                data-testid="viewer-empty"
              >
                <FileText size={40} className="mb-4 opacity-40" />
                <div className="text-lg font-medium">No article selected</div>
                <div className="mt-1 text-sm">
                  Choose a document from the navigation to start reading.
                </div>
              </div>
            )}

            {!articleLoading && article && (
              <>
                <ReaderHeader
                  article={article}
                  breadcrumb={breadcrumb}
                  canEdit={canEdit}
                  onEdit={() => onEditArticle(article.articleId)}
                  favoriteBusy={favoriteBusy}
                  onToggleFavorite={() => void toggleFavorite()}
                  showActions={canEdit}
                  isFavorite={isFavorite}
                  followBusy={followBusy}
                  isFollowing={isFollowing}
                  onToggleFollow={() => void toggleFollow()}
                  onPrint={onPrint}
                  onCopyLink={() => void onCopyLink()}
                  onExportPdf={() => void onExportPdf()}
                  exporting={exporting}
                  focusMode={focusMode}
                  onToggleFocus={() => setFocusMode((value) => !value)}
                  onOpenToc={() => setTocOpen(true)}
                  showTocButton={toc.length > 0}
                />

                {article.contentBlocks && article.contentBlocks.length > 0 ? (
                  <div
                    ref={bodyRef}
                    onClick={onBodyClick}
                    className="db-reader-body"
                    data-testid="viewer-body"
                  >
                    <BlockRenderer blocks={article.contentBlocks} />
                  </div>
                ) : (
                  <div
                    ref={bodyRef}
                    onClick={onBodyClick}
                    className="prose prose-slate max-w-none break-words db-reader-body"
                    data-testid="viewer-body"
                    dangerouslySetInnerHTML={{ __html: article.html }}
                  />
                )}

                <ReaderFooter
                  key={article.articleId}
                  prev={prev ? { id: prev.id, name: prev.name } : null}
                  next={next ? { id: next.id, name: next.name } : null}
                  onSelect={(id) => selectArticle(id)}
                  showActions={canEdit}
                  feedbackSent={feedbackSent}
                  feedbackBusy={feedbackBusy}
                  onFeedback={(rating, comment) => void submitFeedback(rating, comment)}
                />
              </>
            )}
          </div>
        </main>

        {/* Right rail — Files, Tags, Related articles, In this article.
            A category landing page uses the full content width instead. */}
        {!focusMode && !categoryActive && (
          <aside
            data-testid="reader-right-rail"
            className="hidden w-[288px] shrink-0 border-l border-[var(--db-border)] xl:block"
          >
            <ReaderAside
              files={article?.files ?? []}
              tags={article?.tags ?? []}
              related={relatedForReader}
              toc={toc}
              activeTocId={activeTocId}
              onTocSelect={onTocSelect}
              onOpenRelated={(id) => selectArticle(id)}
            />
          </aside>
        )}
      </div>

      {/* Tablet/mobile "In this article" drawer */}
      {tocOpen && (
        <aside
          data-testid="reader-toc-drawer"
          className={`fixed inset-y-0 right-0 z-40 w-[300px] max-w-[85vw] overflow-y-auto border-l border-[var(--db-border)] bg-[var(--db-bg)] shadow-xl ${
            focusMode ? '' : 'xl:hidden'
          }`}
        >
          <div className="flex h-12 items-center justify-between border-b border-[var(--db-border)] px-4">
            <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)]">
              On this page
            </span>
            <button
              onClick={() => setTocOpen(false)}
              className="text-[var(--db-text2)] hover:text-[var(--db-text)]"
              aria-label="Close in this article"
            >
              <X size={16} />
            </button>
          </div>
          <div className="px-5 py-4">
            <ReaderToc
              entries={toc}
              activeId={activeTocId}
              onSelect={(entry) => {
                onTocSelect(entry);
                setTocOpen(false);
              }}
            />
          </div>
        </aside>
      )}

      {lightbox && (
        <ReaderImageLightbox
          images={lightbox.images}
          index={lightbox.index}
          onIndexChange={(nextIndex) =>
            setLightbox((current) => (current ? { ...current, index: nextIndex } : current))
          }
          onClose={() => setLightbox(null)}
        />
      )}
    </div>
  );
}
