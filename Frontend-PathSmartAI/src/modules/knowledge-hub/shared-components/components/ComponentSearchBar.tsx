import React, { useCallback, useRef, useEffect } from 'react';
import { Search, X, SlidersHorizontal } from 'lucide-react';
import { useSharedComponents } from '../store/sharedComponentsStore';

export function ComponentSearchBar() {
  const { state, setFilters, resetFilters } = useSharedComponents();
  const inputRef = useRef<HTMLInputElement>(null);
  const hasFilters = state.filters.search.length > 0 || state.filters.types.length > 0 ||
    state.filters.status.length > 0 || state.filters.visibility.length > 0;

  const debounceTimer = useRef<ReturnType<typeof setTimeout>>();

  const handleSearch = useCallback((value: string) => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => {
      setFilters({ search: value });
    }, 250);
  }, [setFilters]);

  useEffect(() => {
    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    };
  }, []);

  return (
    <div className="flex items-center gap-3">
      <div className="relative flex-1 group">
        <Search
          size={16}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--db-text3)] group-focus-within:text-[var(--db-accent)] transition-colors"
        />
        <input
          ref={inputRef}
          type="text"
          defaultValue={state.filters.search}
          onChange={(e) => handleSearch(e.target.value)}
          placeholder="Search by name, type, tags, author..."
          className="w-full h-10 pl-10 pr-10 bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] rounded-lg focus:outline-none focus:border-[var(--db-accent)]/50 focus:ring-1 focus:ring-[var(--db-accent)]/20 transition-all placeholder:text-[var(--db-text3)]"
        />
        {state.filters.search && (
          <button
            onClick={() => { setFilters({ search: '' }); if (inputRef.current) inputRef.current.value = ''; }}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--db-text3)] hover:text-[var(--db-text)] transition-colors"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {hasFilters && (
        <button
          onClick={resetFilters}
          className="text-xs text-[var(--db-accent)] hover:text-[var(--db-accent2)] transition-colors whitespace-nowrap"
        >
          Clear all filters
        </button>
      )}
    </div>
  );
}
