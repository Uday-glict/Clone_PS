import React, { useState } from 'react';
import { Filter, X, ArrowUpDown, ChevronDown } from 'lucide-react';
import { useSharedComponents } from '../store/sharedComponentsStore';
import { COMPONENT_TYPE_CONFIG } from '../types/shared-components.types';
import type { ComponentType, ComponentStatus, ComponentVisibility } from '../types/shared-components.types';

interface FilterSectionProps {
  label: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}

function FilterSection({ label, children, defaultOpen = true }: FilterSectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-[var(--db-border)] pb-3 mb-3 last:border-0 last:mb-0 last:pb-0">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center justify-between w-full text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-2"
      >
        {label}
        <ChevronDown size={12} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && children}
    </div>
  );
}

export function ComponentFilters() {
  const { state, setFilters, resetFilters } = useSharedComponents();
  const [isOpen, setIsOpen] = useState(false);

  const hasFilters = state.filters.types.length > 0 || state.filters.status.length > 0 ||
    state.filters.visibility.length > 0;

  const toggleType = (type: ComponentType) => {
    const current = state.filters.types;
    const next = current.includes(type) ? current.filter(t => t !== type) : [...current, type];
    setFilters({ types: next });
  };

  const toggleStatus = (status: ComponentStatus) => {
    const current = state.filters.status;
    const next = current.includes(status) ? current.filter(s => s !== status) : [...current, status];
    setFilters({ status: next });
  };

  const toggleVisibility = (visibility: ComponentVisibility) => {
    const current = state.filters.visibility;
    const next = current.includes(visibility) ? current.filter(v => v !== visibility) : [...current, visibility];
    setFilters({ visibility: next });
  };

  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-all border ${
          hasFilters
            ? 'bg-[var(--db-accent)]/10 border-[var(--db-accent)]/30 text-[var(--db-accent)]'
            : 'bg-[var(--db-surface2)] border-[var(--db-border)] text-[var(--db-text2)] hover:text-[var(--db-text)]'
        }`}
      >
        <Filter size={14} />
        Filters
        {hasFilters && (
          <span className="w-5 h-5 rounded-full bg-[var(--db-accent)] text-[var(--db-bg)] text-[10px] font-bold flex items-center justify-center">
            {state.filters.types.length + state.filters.status.length + state.filters.visibility.length}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute top-full mt-2 right-0 w-72 bg-[var(--db-surface)] border border-[var(--db-border)] rounded-xl shadow-2xl z-50 p-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-bold">Filters</span>
            {hasFilters && (
              <button onClick={resetFilters} className="text-xs text-[var(--db-accent)] hover:underline">
                Reset all
              </button>
            )}
          </div>

          <FilterSection label="Component Type">
            <div className="flex flex-wrap gap-1.5">
              {(Object.entries(COMPONENT_TYPE_CONFIG) as [ComponentType, typeof COMPONENT_TYPE_CONFIG['warning']][]).map(([type, config]) => (
                <button
                  key={type}
                  onClick={() => toggleType(type)}
                  className={`text-[11px] px-2 py-1 rounded-md border transition-all ${
                    state.filters.types.includes(type)
                      ? 'border-[var(--db-accent)] bg-[var(--db-accent)]/10 text-[var(--db-accent)]'
                      : 'border-[var(--db-border2)] text-[var(--db-text2)] hover:text-[var(--db-text)]'
                  }`}
                >
                  {config.icon} {config.label}
                </button>
              ))}
            </div>
          </FilterSection>

          <FilterSection label="Status">
            <div className="flex gap-2">
              {(['draft', 'published', 'archived'] as ComponentStatus[]).map(status => (
                <button
                  key={status}
                  onClick={() => toggleStatus(status)}
                  className={`text-xs px-3 py-1.5 rounded-md border transition-all capitalize ${
                    state.filters.status.includes(status)
                      ? 'border-[var(--db-accent)] bg-[var(--db-accent)]/10 text-[var(--db-accent)]'
                      : 'border-[var(--db-border2)] text-[var(--db-text2)] hover:text-[var(--db-text)]'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </FilterSection>

          <FilterSection label="Visibility">
            <div className="flex gap-2">
              {(['private', 'team', 'product', 'global'] as ComponentVisibility[]).map(visibility => (
                <button
                  key={visibility}
                  onClick={() => toggleVisibility(visibility)}
                  className={`text-xs px-3 py-1.5 rounded-md border transition-all capitalize ${
                    state.filters.visibility.includes(visibility)
                      ? 'border-[var(--db-accent)] bg-[var(--db-accent)]/10 text-[var(--db-accent)]'
                      : 'border-[var(--db-border2)] text-[var(--db-text2)] hover:text-[var(--db-text)]'
                  }`}
                >
                  {visibility}
                </button>
              ))}
            </div>
          </FilterSection>

          <FilterSection label="Sort By" defaultOpen={true}>
            <div className="flex items-center gap-2">
              <select
                value={state.filters.sortBy}
                onChange={(e) => setFilters({ sortBy: e.target.value as 'name' | 'usage' | 'updated' | 'created' })}
                className="flex-1 bg-[var(--db-surface2)] border border-[var(--db-border)] rounded-md px-2 py-1.5 text-xs text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50"
              >
                <option value="updated">Last Updated</option>
                <option value="created">Date Created</option>
                <option value="name">Name</option>
                <option value="usage">Usage Count</option>
              </select>
              <button
                onClick={() => setFilters({ sortOrder: state.filters.sortOrder === 'asc' ? 'desc' : 'asc' })}
                className="p-1.5 rounded-md bg-[var(--db-surface2)] border border-[var(--db-border)] text-[var(--db-text2)] hover:text-[var(--db-text)]"
              >
                <ArrowUpDown size={14} />
              </button>
            </div>
          </FilterSection>
        </div>
      )}
    </div>
  );
}
