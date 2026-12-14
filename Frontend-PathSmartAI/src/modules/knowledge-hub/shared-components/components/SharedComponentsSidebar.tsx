import React from 'react';
import { useSharedComponents } from '../store/sharedComponentsStore';
import { NAV_SECTIONS, STATUS_SECTIONS } from '../types/shared-components.types';
import type { LibraryCategory } from '../types/shared-components.types';

export function SharedComponentsSidebar() {
  const { state, setNavSection, setCategory } = useSharedComponents();

  const getCount = (id: string) => {
    if (id === 'all') return state.components.length;
    const typesMap: Record<string, string[]> = {
      templates: ['custom-template'],
      snippets: ['snippet'],
      variables: ['variable'],
      glossary: ['glossary'],
      'custom-pages': ['custom-page'],
      'custom-components': ['custom', 'html', 'rich-content', 'custom-block'],
    };
    const types = typesMap[id];
    if (types) return state.components.filter(c => types.includes(c.type)).length;
    return 0;
  };

  const getStatusCount = (id: string) => {
    switch (id) {
      case 'favorites': return state.components.filter(c => c.isFavorite).length;
      case 'recent': return state.components.filter(c => {
        const cutoff = new Date(Date.now() - 7 * 86400000);
        return new Date(c.updatedAt) > cutoff;
      }).length;
      case 'draft': return state.components.filter(c => c.status === 'draft').length;
      case 'published': return state.components.filter(c => c.status === 'published').length;
      case 'archived': return state.components.filter(c => c.status === 'archived').length;
      default: return 0;
    }
  };

  return (
    <div className="w-[220px] shrink-0 border-r border-[var(--db-border)] bg-[var(--db-surface)] flex flex-col h-full overflow-hidden">
      <div className="flex-1 overflow-y-auto custom-scrollbar py-3">
        <div className="px-3 py-1.5 text-[9px] font-bold text-[var(--db-text3)] uppercase tracking-[0.12em]">Types</div>
        {NAV_SECTIONS.map((section) => {
          const count = getCount(section.id);
          return (
            <button
              key={section.id}
              onClick={() => setNavSection(section.id)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm transition-all ${
                state.navSection === section.id
                  ? 'bg-[var(--db-accent)]/8 text-[var(--db-accent)] border-l-2 border-[var(--db-accent)] font-medium'
                  : 'text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)] border-l-2 border-transparent'
              }`}
            >
              <span className="text-base shrink-0">{section.icon}</span>
              <span className="flex-1 text-left truncate">{section.label}</span>
              {count > 0 && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--db-surface3)] text-[var(--db-text2)] font-mono">{count}</span>
              )}
            </button>
          );
        })}
        <div className="mt-3 mb-1 mx-3 h-px bg-[var(--db-border)]" />
        <div className="px-3 py-1.5 text-[9px] font-bold text-[var(--db-text3)] uppercase tracking-[0.12em]">Status</div>
        {STATUS_SECTIONS.map((section) => {
          const count = getStatusCount(section.id);
          return (
            <button
              key={section.id}
              onClick={() => setCategory(section.id as LibraryCategory)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm transition-all ${
                state.libraryCategory === section.id
                  ? 'bg-[var(--db-accent)]/8 text-[var(--db-accent)] border-l-2 border-[var(--db-accent)] font-medium'
                  : 'text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)] border-l-2 border-transparent'
              }`}
            >
              <span className="text-base shrink-0">{section.icon}</span>
              <span className="flex-1 text-left truncate">{section.label}</span>
              {count > 0 && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--db-surface3)] text-[var(--db-text2)] font-mono">{count}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
