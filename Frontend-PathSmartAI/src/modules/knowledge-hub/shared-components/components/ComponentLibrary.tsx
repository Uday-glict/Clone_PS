import React, { memo } from 'react';
import {
  LayoutGrid, List, Plus, Inbox, Star, Clock, Package
} from 'lucide-react';
import { useSharedComponents } from '../store/sharedComponentsStore';
import { ComponentCard } from './ComponentCard';
import { ComponentSearchBar } from './ComponentSearchBar';
import { ComponentFilters } from './ComponentFilters';
import { ComponentPreviewPanel } from './ComponentPreviewPanel';
import { LIBRARY_CATEGORIES } from '../types/shared-components.types';
import type { LibraryCategory } from '../types/shared-components.types';

const CategoryIcon = memo(function CategoryIcon({ category }: { category: typeof LIBRARY_CATEGORIES[0] }) {
  const iconMap: Record<string, React.ElementType> = {
    '📦': Package,
    '⚙️': Package,
    '📁': Package,
    '👤': Package,
    '📝': Package,
    '🕐': Clock,
    '⭐': Star,
  };
  const Icon = iconMap[category.icon] || Package;
  return <Icon size={16} />;
});

export function ComponentLibrary() {
  const {
    state, filteredComponents, setCategory, setViewMode,
    openBuilder, previewComponent
  } = useSharedComponents();

  const totalCount = state.components.length;
  const filteredCount = filteredComponents.length;

  return (
    <div className="flex h-full gap-0">
      {/* Left Panel - Categories */}
      <div className="w-[200px] shrink-0 border-r border-[var(--db-border)] flex flex-col bg-[var(--db-surface)]">
        <div className="p-3 border-b border-[var(--db-border)]">
          <button
            onClick={openBuilder}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-bold transition-all"
            style={{ backgroundColor: 'var(--db-accent)', color: 'var(--db-bg)' }}
          >
            <Plus size={15} />
            Create
          </button>
        </div>
        <div className="flex-1 overflow-y-auto py-2">
          {LIBRARY_CATEGORIES.map((cat) => {
            const count = cat.id === 'all'
              ? totalCount
              : filteredComponents.filter(c => {
                  if (cat.id === 'favorites') return c.isFavorite;
                  if (cat.id === 'draft') return c.status === 'draft';
                  return c.category === cat.id;
                }).length;

            return (
              <button
                key={cat.id}
                onClick={() => setCategory(cat.id)}
                className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm transition-all ${
                  state.libraryCategory === cat.id
                    ? 'bg-[var(--db-accent)]/8 text-[var(--db-accent)] border-l-2 border-[var(--db-accent)]'
                    : 'text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)] border-l-2 border-transparent'
                }`}
              >
                <span className="text-base shrink-0">{cat.icon}</span>
                <span className="flex-1 text-left truncate">{cat.label}</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--db-surface3)] text-[var(--db-text2)] font-mono">
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Center Panel - Component Library */}
      <div className={`flex-1 flex flex-col min-w-0 transition-all duration-300 ${
        previewComponent ? 'w-1/2' : 'w-full'
      }`}>
        <div className="p-4 border-b border-[var(--db-border)] space-y-3">
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <ComponentSearchBar />
            </div>
            <ComponentFilters />
            <div className="flex items-center gap-1 bg-[var(--db-surface2)] rounded-lg p-0.5 border border-[var(--db-border)]">
              <button
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-md transition-all ${
                  state.viewMode === 'grid'
                    ? 'bg-[var(--db-accent)] text-[var(--db-bg)]'
                    : 'text-[var(--db-text2)] hover:text-[var(--db-text)]'
                }`}
              >
                <LayoutGrid size={14} />
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={`p-1.5 rounded-md transition-all ${
                  state.viewMode === 'list'
                    ? 'bg-[var(--db-accent)] text-[var(--db-bg)]'
                    : 'text-[var(--db-text2)] hover:text-[var(--db-text)]'
                }`}
              >
                <List size={14} />
              </button>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {state.isLoading ? (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="db-card p-5 animate-pulse">
                  <div className="w-10 h-10 rounded-xl bg-[var(--db-surface3)] mb-3" />
                  <div className="h-4 w-3/4 bg-[var(--db-surface3)] rounded mb-2" />
                  <div className="h-3 w-full bg-[var(--db-surface3)] rounded mb-1" />
                  <div className="h-3 w-2/3 bg-[var(--db-surface3)] rounded" />
                </div>
              ))}
            </div>
          ) : filteredComponents.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center">
              <div className="w-20 h-20 rounded-2xl bg-[var(--db-surface2)] flex items-center justify-center text-4xl mb-4">
                <Inbox size={40} className="text-[var(--db-border2)]" />
              </div>
              <h3 className="font-bold text-lg mb-1">No Components Found</h3>
              <p className="text-sm text-[var(--db-text2)] max-w-sm mb-6">
                {state.filters.search || state.filters.types.length > 0
                  ? 'Try adjusting your search or filters to find what you\'re looking for.'
                  : 'Get started by creating your first reusable component.'}
              </p>
              {!state.filters.search && state.filters.types.length === 0 && (
                <button
                  onClick={openBuilder}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-all"
                  style={{ backgroundColor: 'var(--db-accent)', color: 'var(--db-bg)' }}
                >
                  <Plus size={15} />
                  Create First Component
                </button>
              )}
            </div>
          ) : state.viewMode === 'grid' ? (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredComponents.map((component) => (
                <ComponentCard key={component.id} component={component} viewMode="grid" />
              ))}
            </div>
          ) : (
            <div className="db-card overflow-hidden">
              <div className="flex items-center px-5 py-2 text-xs text-[var(--db-text2)] font-semibold uppercase tracking-wider border-b border-[var(--db-border)] bg-[var(--db-surface2)]">
                <div className="w-8 shrink-0" />
                <div className="flex-1">Name</div>
                <div className="w-32 hidden md:block">Updated</div>
                <div className="w-24 hidden md:block">Author</div>
                <div className="w-16" />
              </div>
              {filteredComponents.map((component) => (
                <ComponentCard key={component.id} component={component} viewMode="list" />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right Panel - Preview */}
      {previewComponent && (
        <div className="w-[420px] shrink-0 border-l border-[var(--db-border)] bg-[var(--db-surface)] flex flex-col overflow-hidden">
          <ComponentPreviewPanel />
        </div>
      )}
    </div>
  );
}
