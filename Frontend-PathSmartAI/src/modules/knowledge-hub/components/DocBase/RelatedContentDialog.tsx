import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { knowledgeHubService } from '@/services/knowledgeHubService';
import { toast } from 'sonner';
import { Bookmark, Loader2, Search, X } from 'lucide-react';

export interface RelationCandidate {
  id: string;
  name: string;
  type: 'article' | 'category';
}

export function RelatedContentDialog({
  open,
  onClose,
  nodeId,
  nodeName,
  nodeType,
  productId,
  workspaceId,
  userId,
  candidates,
}: {
  open: boolean;
  onClose: () => void;
  nodeId: string | null;
  nodeName?: string;
  nodeType: 'article' | 'category';
  productId?: string | null;
  workspaceId?: string | null;
  userId?: string;
  candidates: RelationCandidate[];
}) {
  const [selected, setSelected] = useState<RelationCandidate[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!nodeId) return;
    setLoading(true);
    setError(null);
    try {
      const res: any = await knowledgeHubService.getNodeRelations(nodeType, nodeId);
      const rows = res?.related ?? res?.data?.related ?? [];
      setSelected(
        (Array.isArray(rows) ? rows : []).map((row: any) => ({
          id: String(row.id),
          name: String(row.name ?? 'Untitled'),
          type: row.type === 'category' ? 'category' : 'article',
        }))
      );
    } catch (err: any) {
      setError(err?.message || 'Could not load related content.');
    } finally {
      setLoading(false);
    }
  }, [nodeId, nodeType]);

  useEffect(() => {
    if (!open || !nodeId) return;
    setQuery('');
    setSelected([]);
    void load();
  }, [open, nodeId, load]);

  const results = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const selectedIds = new Set(selected.map((entry) => entry.id));
    return candidates
      .filter((candidate) => candidate.id !== nodeId)
      .filter((candidate) => !needle || candidate.name.toLowerCase().includes(needle))
      .sort((a, b) => {
        const aSelected = selectedIds.has(a.id) ? 0 : 1;
        const bSelected = selectedIds.has(b.id) ? 0 : 1;
        return aSelected - bSelected || a.name.localeCompare(b.name);
      })
      .slice(0, 60);
  }, [candidates, nodeId, query, selected]);

  const toggle = (candidate: RelationCandidate) => {
    setSelected((prev) => {
      const exists = prev.some((entry) => entry.id === candidate.id);
      if (exists) return prev.filter((entry) => entry.id !== candidate.id);
      if (prev.length >= 12) {
        toast.error('At most 12 related items are allowed');
        return prev;
      }
      return [...prev, candidate];
    });
  };

  const save = async () => {
    if (!nodeId || !userId || !productId || !workspaceId) {
      toast.error('Select a product and workspace first');
      return;
    }
    setSaving(true);
    try {
      await knowledgeHubService.saveNodeRelations(nodeType, nodeId, {
        productId,
        workspaceId,
        userId,
        related: selected.map((entry) => ({ id: entry.id, type: entry.type })),
      });
      toast.success('Related content saved');
      onClose();
    } catch (err: any) {
      toast.error(err?.message || 'Could not save related content');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && !saving) onClose(); }}>
      <DialogContent
        className="max-w-xl bg-[var(--db-surface)] border-[var(--db-border)] text-[var(--db-text)]"
        data-testid="related-dialog"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Bookmark size={16} className="text-[var(--db-accent)]" />
            Related {nodeType === 'article' ? 'content' : 'categories'}
            {nodeName && (
              <span className="max-w-[16rem] truncate text-xs font-normal text-[var(--db-text3)]">
                · {nodeName}
              </span>
            )}
          </DialogTitle>
        </DialogHeader>

        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-2.5 text-[var(--db-text3)]" />
          <input
            data-testid="related-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search articles and categories"
            className="w-full rounded-md border border-[var(--db-border)] bg-[var(--db-bg)] py-1.5 pl-8 pr-2.5 text-xs text-[var(--db-text)] outline-none focus:border-[var(--db-accent)]"
          />
        </div>

        {selected.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {selected.map((entry) => (
              <span
                key={entry.id}
                data-testid="related-chip"
                className="inline-flex items-center gap-1 rounded-full border border-[var(--db-border)] bg-[var(--db-surface2)] px-2 py-0.5 text-[11px]"
              >
                {entry.name}
                <button
                  type="button"
                  aria-label={`Remove ${entry.name}`}
                  onClick={() => toggle(entry)}
                  className="text-[var(--db-text3)] hover:text-red-400"
                >
                  <X size={10} />
                </button>
              </span>
            ))}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-[var(--db-text3)]">
            <Loader2 size={14} className="animate-spin" /> Loading related content…
          </div>
        ) : error ? (
          <p className="py-6 text-center text-xs text-red-400">{error}</p>
        ) : (
          <div className="max-h-[42vh] overflow-y-auto rounded-md border border-[var(--db-border)]">
            {results.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs text-[var(--db-text3)]">No matches.</p>
            ) : (
              results.map((candidate) => {
                const isSelected = selected.some((entry) => entry.id === candidate.id);
                return (
                  <button
                    key={candidate.id}
                    type="button"
                    data-testid="related-option"
                    onClick={() => toggle(candidate)}
                    className={`flex w-full items-center gap-2 border-b border-[var(--db-border)] px-3 py-1.5 text-left text-xs last:border-b-0 hover:bg-[var(--db-surface2)] ${
                      isSelected ? 'text-[var(--db-accent)]' : 'text-[var(--db-text)]'
                    }`}
                  >
                    <span className="text-[9px] uppercase tracking-wide text-[var(--db-text3)]">
                      {candidate.type}
                    </span>
                    <span className="truncate">{candidate.name}</span>
                    {isSelected && <span className="ml-auto text-[10px]">selected</span>}
                  </button>
                );
              })
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 border-t border-[var(--db-border)] pt-2">
          <span className="mr-auto text-[10px] text-[var(--db-text3)]">{selected.length}/12 selected</span>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-md border border-[var(--db-border)] px-2.5 py-1 text-[11px] text-[var(--db-text2)] hover:bg-[var(--db-surface2)] disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="related-save"
            onClick={() => void save()}
            disabled={saving || loading}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--db-accent)] px-3 py-1 text-[11px] font-medium text-white disabled:opacity-60"
          >
            {saving && <Loader2 size={12} className="animate-spin" />}
            Save
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default RelatedContentDialog;
