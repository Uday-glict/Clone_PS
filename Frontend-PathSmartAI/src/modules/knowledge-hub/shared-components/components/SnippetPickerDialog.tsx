import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { X, Search, Scissors, Check, Loader2, ChevronDown } from 'lucide-react';
import { sharedComponentsService, mapApiToComponent, getSharedContextIds } from '../services/sharedComponentsService';
import type { SharedComponent } from '../types/shared-components.types';
import { cn } from '@/lib/utils';

type StatusFilter = 'all' | 'published' | 'draft';

interface SnippetPickerDialogProps {
  open: boolean;
  onClose: () => void;
  onSelect: (slug: string, name: string, content: string) => void;
}

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'published', label: 'Published' },
  { value: 'draft', label: 'Draft' },
];

export function SnippetPickerDialog({ open, onClose, onSelect }: SnippetPickerDialogProps) {
  const [snippets, setSnippets] = useState<SharedComponent[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [statusOpen, setStatusOpen] = useState(false);

  const fetchSnippets = useCallback(() => {
    if (!open) return;
    setLoading(true);
    setSelectedSlug(null);
    const { productId } = getSharedContextIds();
    sharedComponentsService.list({ productId, type: 'snippet', status: statusFilter, limit: 100 })
      .then((res: any) => {
        const items = (res?.items ?? []).map(mapApiToComponent);
        setSnippets(items);
      })
      .catch(() => setSnippets([]))
      .finally(() => setLoading(false));
  }, [open, statusFilter]);

  useEffect(() => { fetchSnippets(); }, [fetchSnippets]);

  const filtered = snippets.filter(s =>
    !search || s.name.toLowerCase().includes(search.toLowerCase()) || s.description?.toLowerCase().includes(search.toLowerCase())
  );

  const handleInsert = () => {
    const snippet = snippets.find(s => s.slug === selectedSlug);
    if (snippet) {
      onSelect(snippet.slug, snippet.name, snippet.content);
      onClose();
    }
  };

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[2000] flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-[var(--db-surface)] border border-[var(--db-border)] rounded-2xl shadow-2xl w-[520px] max-h-[70vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--db-border)]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-purple-500/10 flex items-center justify-center">
              <Scissors size={18} className="text-purple-500" />
            </div>
            <div>
              <h2 className="font-bold text-base" style={{ fontFamily: 'Sora' }}>Insert Snippet</h2>
              <p className="text-xs text-[var(--db-text2)]">Choose a snippet to insert</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-[var(--db-surface2)] transition-colors">
            <X size={16} />
          </button>
        </div>

        {/* Search + Status Filter */}
        <div className="px-6 py-3 border-b border-[var(--db-border)] flex gap-2">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--db-text3)]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search snippets..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-[var(--db-surface2)] border border-[var(--db-border)] rounded-lg text-[var(--db-text)] placeholder:text-[var(--db-text3)] focus:outline-none focus:border-[var(--db-accent)]"
            />
          </div>
          {/* Status Dropdown */}
          <div className="relative">
            <button
              onClick={() => setStatusOpen(!statusOpen)}
              className="flex items-center gap-1.5 px-3 py-2 text-sm bg-[var(--db-surface2)] border border-[var(--db-border)] rounded-lg text-[var(--db-text2)] hover:bg-[var(--db-surface3)] transition-colors whitespace-nowrap"
            >
              {STATUS_OPTIONS.find(o => o.value === statusFilter)?.label}
              <ChevronDown size={14} className={cn("transition-transform", statusOpen && "rotate-180")} />
            </button>
            {statusOpen && (
              <div className="absolute right-0 top-full mt-1 w-36 bg-[var(--db-surface)] border border-[var(--db-border)] rounded-xl shadow-xl z-50 py-1">
                {STATUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => { setStatusFilter(opt.value); setStatusOpen(false); }}
                    className={cn(
                      "w-full text-left px-3 py-2 text-sm transition-colors",
                      statusFilter === opt.value
                        ? "bg-[var(--db-accent)]/10 text-[var(--db-accent)] font-medium"
                        : "text-[var(--db-text2)] hover:bg-[var(--db-surface2)]"
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {loading ? (
            <div className="flex items-center justify-center h-32">
              <Loader2 size={24} className="animate-spin text-[var(--db-accent)]" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-32 text-[var(--db-text3)]">
              <Scissors size={28} className="mb-2 opacity-50" />
              <p className="text-sm">No snippets found</p>
              <p className="text-xs mt-1">Try changing the status filter</p>
            </div>
          ) : (
            filtered.map((snippet) => (
              <button
                key={snippet.slug}
                onClick={() => setSelectedSlug(snippet.slug)}
                className={cn(
                  "w-full flex items-center gap-3 p-3 rounded-xl border text-left transition-all",
                  selectedSlug === snippet.slug
                    ? "border-purple-500 bg-purple-500/5"
                    : "border-[var(--db-border)] hover:border-[var(--db-border2)] hover:bg-[var(--db-surface2)]"
                )}
              >
                <div className="w-8 h-8 rounded-lg bg-purple-500/10 flex items-center justify-center shrink-0">
                  <Scissors size={14} className="text-purple-500" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-[var(--db-text)] truncate">{snippet.name}</span>
                    <span className={cn(
                      "text-[10px] px-1.5 py-0.5 rounded-full font-medium",
                      snippet.status === 'published' ? "bg-green-500/10 text-green-500" : "bg-yellow-500/10 text-yellow-500"
                    )}>
                      {snippet.status}
                    </span>
                  </div>
                  <div className="text-xs text-[var(--db-text2)] truncate">{snippet.description || 'No description'}</div>
                  <div className="text-[10px] text-[var(--db-text3)] mt-0.5 font-mono">[[snippet:{snippet.slug}]]</div>
                </div>
                {selectedSlug === snippet.slug && (
                  <div className="w-5 h-5 rounded-full bg-purple-500 flex items-center justify-center shrink-0">
                    <Check size={12} className="text-white" />
                  </div>
                )}
              </button>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-[var(--db-border)]">
          <p className="text-xs text-[var(--db-text3)]">
            {selectedSlug ? `Will insert: [[snippet:${selectedSlug}]]` : 'Select a snippet above'}
          </p>
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 text-sm rounded-lg bg-[var(--db-surface2)] text-[var(--db-text2)] hover:bg-[var(--db-surface3)] transition-colors"
            >
              Cancel
            </button>
            <button
              disabled={!selectedSlug}
              onClick={handleInsert}
              className={cn(
                "px-4 py-2 text-sm rounded-lg font-semibold transition-all",
                selectedSlug
                  ? "bg-purple-500 text-white hover:opacity-90"
                  : "bg-[var(--db-surface3)] text-[var(--db-text3)] cursor-not-allowed"
              )}
            >
              Insert Snippet
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
