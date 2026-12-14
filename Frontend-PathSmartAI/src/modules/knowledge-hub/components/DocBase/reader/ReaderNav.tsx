import React from 'react';
import { AlertCircle, ChevronRight, Loader2, Search, Star } from 'lucide-react';
import type { FavoriteItem, ReaderNode } from './readerTypes';

/** Total published articles under a node (nav count badges). */
export function countArticles(node: ReaderNode): number {
  return (
    (node.type === 'article' ? 1 : 0) +
    node.children.reduce((sum, child) => sum + countArticles(child), 0)
  );
}

type ReaderNavProps = {
  tree: ReaderNode[];
  treeLoading: boolean;
  loadError: string | null;
  query: string;
  onQueryChange(q: string): void;
  collapsed: Set<string>;
  onToggleCategory(id: string): void;
  activeId: string | null;
  activeCategoryId: string | null;
  onSelect(id: string): void;
  onSelectCategory(id: string): void;
  favorites: FavoriteItem[];
  favoritesLoading: boolean;
};

const articleButtonClass = (active: boolean) =>
  `block w-full text-left px-3 py-1.5 text-[13px] rounded-md transition-colors ${
    active
      ? 'text-[var(--db-accent)] font-semibold bg-[var(--db-accent)]/10'
      : 'text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)]'
  }`;

export function ReaderNav({
  tree,
  treeLoading,
  loadError,
  query,
  onQueryChange,
  collapsed,
  onToggleCategory,
  activeId,
  activeCategoryId,
  onSelect,
  onSelectCategory,
  favorites,
  favoritesLoading,
}: ReaderNavProps) {
  const searchActive = query.trim().length > 0;

  const renderArticle = (node: ReaderNode, depth: number): React.ReactNode => {
    const hasChildren = node.children.length > 0;
    const isCollapsed = !searchActive && collapsed.has(node.id);

    return (
      <div key={node.id}>
        <div className="flex items-start gap-1">
          {hasChildren ? (
            <button
              type="button"
              onClick={() => onToggleCategory(node.id)}
              aria-label={`${isCollapsed ? 'Expand' : 'Collapse'} ${node.name}`}
              aria-expanded={!isCollapsed}
              className="mt-1.5 shrink-0 rounded p-0.5 text-[var(--db-text3)] hover:bg-[var(--db-surface2)] hover:text-[var(--db-text)]"
            >
              <ChevronRight
                size={12}
                className={`transition-transform ${isCollapsed ? '' : 'rotate-90'}`}
              />
            </button>
          ) : (
            <span className="w-5 shrink-0" />
          )}
          <button
            onClick={() => onSelect(node.id)}
            data-testid="viewer-nav-item"
            data-id={node.id}
            className={`${articleButtonClass(activeId === node.id)} min-w-0 flex-1 ${depth > 0 ? 'pl-2' : ''}`}
          >
            <span className="line-clamp-2">{node.name}</span>
          </button>
        </div>
        {hasChildren && !isCollapsed && (
          <div className="ml-3 space-y-0.5 border-l border-[var(--db-border)] pl-2">
            {node.children.map((child) =>
              child.type === 'article'
                ? renderArticle(child, depth + 1)
                : renderCategory(child, depth + 1)
            )}
          </div>
        )}
      </div>
    );
  };

  const renderCategory = (node: ReaderNode, depth: number): React.ReactNode => {
    const total = countArticles(node);
    const isCollapsed = !searchActive && collapsed.has(node.id);
    const isActive = activeCategoryId === node.id;
    const headerClass =
      depth === 0
        ? 'text-[11px] font-bold'
        : 'text-xs font-semibold';

    return (
      <div key={node.id} className={depth > 0 ? 'pl-1' : ''}>
        <div className="flex items-start gap-0.5">
          {total > 0 ? (
            <button
              type="button"
              onClick={() => onToggleCategory(node.id)}
              aria-label={`${isCollapsed ? 'Expand' : 'Collapse'} ${node.name}`}
              aria-expanded={!isCollapsed}
              className="mt-1.5 shrink-0 rounded p-0.5 text-[var(--db-text3)] hover:bg-[var(--db-surface2)] hover:text-[var(--db-text)]"
            >
              <ChevronRight
                size={12}
                className={`transition-transform ${isCollapsed ? '' : 'rotate-90'}`}
              />
            </button>
          ) : (
            <span className="w-[18px] shrink-0" />
          )}
          <button
            type="button"
            onClick={() => onSelectCategory(node.id)}
            data-testid="viewer-nav-category"
            data-id={node.id}
            aria-current={isActive ? 'page' : undefined}
            className={`flex min-w-0 flex-1 items-center gap-1.5 rounded-md px-2 py-1.5 text-left transition-colors ${headerClass} ${
              isActive
                ? 'bg-[var(--db-accent)]/10 text-[var(--db-accent)]'
                : 'text-[var(--db-text)] hover:bg-[var(--db-surface2)]'
            }`}
          >
            <span className="truncate">{node.name}</span>
            {total > 0 && (
              <span
                className={`ml-auto rounded border px-1.5 py-0.5 text-[9px] font-mono ${
                  isActive
                    ? 'border-[var(--db-accent)]/40 text-[var(--db-accent)]'
                    : 'border-[var(--db-border)] text-[var(--db-text3)]'
                }`}
              >
                {total}
              </span>
            )}
          </button>
        </div>
        {total > 0 && !isCollapsed && (
          <div className="ml-2 space-y-0.5 border-l border-[var(--db-border)] pl-2">
            {node.children.length > 0 ? (
              node.children.map((child) =>
                child.type === 'article'
                  ? renderArticle(child, depth + 1)
                  : renderCategory(child, depth + 1)
              )
            ) : (
              <div className="px-3 py-1 text-[11px] italic text-[var(--db-text3)]">
                No articles yet
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto px-4 py-5 custom-scrollbar">
      {/* The docs360 reference puts the browse search at the top of the rail,
          so it stays visible at every breakpoint (the top bar keeps its own). */}
      <label className="relative mb-5 block">
        <span className="sr-only">Search documentation</span>
        <Search
          size={15}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--db-text3)]"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          data-testid="viewer-search-mobile"
          placeholder="Search"
          className="w-full rounded-lg border border-[var(--db-border)] bg-[var(--db-surface2)] py-2 pl-9 pr-16 text-sm text-[var(--db-text)] outline-none transition focus:ring-2 focus:ring-[var(--db-accent)]"
        />
        <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-[var(--db-border)] bg-[var(--db-bg)] px-1.5 py-0.5 text-[9px] font-mono text-[var(--db-text3)]">
          CTRL+K
        </span>
      </label>

      {/* Favorites — real GET /knowledge/views/favorites rows, empty state otherwise. */}
      <section data-testid="reader-favorites" className="mb-6">
        <div className="mb-2 flex items-center gap-2 px-2">
          <Star size={13} className="text-[var(--db-accent)]" />
          <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)]">
            Favorites
          </span>
        </div>
        {favoritesLoading ? (
          <div className="flex items-center gap-2 px-2 py-1 text-xs text-[var(--db-text3)]">
            <Loader2 size={12} className="animate-spin" /> Loading...
          </div>
        ) : favorites.length === 0 ? (
          <div className="px-2 py-1 text-[11px] italic text-[var(--db-text3)]">
            No favorites yet.
          </div>
        ) : (
          <div className="space-y-0.5">
            {favorites.map((item) => (
              <button
                key={item.id}
                onClick={() => onSelect(item.id)}
                data-testid="reader-favorite-item"
                data-id={item.id}
                className={`block w-full rounded-md px-2 py-1.5 text-left text-[13px] transition-colors ${
                  activeId === item.id
                    ? 'bg-[var(--db-surface2)] font-medium text-[var(--db-accent)]'
                    : 'text-[var(--db-text2)] hover:bg-[var(--db-surface2)] hover:text-[var(--db-text)]'
                }`}
              >
                <span className="line-clamp-1">{item.name}</span>
                {item.categoryName && (
                  <span className="mt-0.5 block truncate text-[10px] text-[var(--db-text3)]">
                    {item.categoryName}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="border-t border-[var(--db-border)] pt-5">
        <div
          data-testid="reader-nav-title"
          className="mb-2 px-2 text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)]"
        >
          Explore articles
        </div>

        {loadError && (
          <div className="mb-3 flex items-start gap-2 px-2 text-xs text-red-500">
            <AlertCircle size={13} className="mt-0.5 shrink-0" /> {loadError}
          </div>
        )}

        {treeLoading && !loadError && (
          <div
            className="flex items-center gap-2 px-2 text-xs text-[var(--db-text3)]"
            data-testid="viewer-loading"
          >
            <Loader2 size={13} className="animate-spin" /> Loading...
          </div>
        )}

        {tree.length > 0 && (
          <div className="space-y-1.5">
            {tree.map((node) =>
              node.type === 'article'
                ? renderArticle(node, 0)
                : renderCategory(node, 0)
            )}
          </div>
        )}

        {!treeLoading && !loadError && tree.length === 0 && (
          <div className="px-2 text-xs text-[var(--db-text3)]" data-testid="viewer-empty">
            {searchActive ? 'No matching documentation.' : 'No published documentation yet.'}
          </div>
        )}
      </section>
    </div>
  );
}
