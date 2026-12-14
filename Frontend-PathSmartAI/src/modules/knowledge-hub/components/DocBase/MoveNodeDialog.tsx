import React, { useEffect, useMemo, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { TreeItemData } from './SortableTreeNode';
import { CornerDownRight, FileText, Folder, Loader2, MoveRight, Search } from 'lucide-react';

interface DestinationRow {
  node: TreeItemData;
  depth: number;
  ancestors: string[];
}

function flattenDestinations(nodes: TreeItemData[], depth = 0, ancestors: string[] = []): DestinationRow[] {
  const rows: DestinationRow[] = [];
  for (const node of nodes) {
    rows.push({ node, depth, ancestors });
    if (node.children?.length) {
      rows.push(...flattenDestinations(node.children, depth + 1, [...ancestors, node.id]));
    }
  }
  return rows;
}

export function MoveNodeDialog({
  open,
  node,
  nodes,
  currentParentId,
  onClose,
  onConfirm,
}: {
  open: boolean;
  node: TreeItemData | null;
  nodes: TreeItemData[];
  currentParentId: string | null;
  onClose: () => void;
  onConfirm: (newParentId: string | null) => Promise<void> | void;
}) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setSearch('');
      setSelected(null);
      setError(null);
      setSaving(false);
    }
  }, [open]);

  const rows = useMemo(() => {
    if (!node) return [];
    const all = flattenDestinations(nodes);
    const movedIsArticle = node.isArticle;
    return all.filter((row) => {
      if (row.node.id === node.id) return false;
      // Exclude everything inside the moved node's subtree.
      if (row.ancestors.includes(node.id)) return false;
      // Categories can only live under categories; articles may nest under
      // either categories or other articles.
      if (!movedIsArticle && row.node.isArticle) return false;
      return true;
    });
  }, [node, nodes]);

  const query = search.trim().toLowerCase();
  const visibleRows = query
    ? rows.filter((row) => (row.node.name || '').toLowerCase().includes(query))
    : rows;

  const confirm = async () => {
    setSaving(true);
    setError(null);
    try {
      await onConfirm(selected);
      onClose();
    } catch (e: any) {
      setError(e?.message || 'Could not move this item');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !saving) onClose(); }}>
      <DialogContent
        className="bg-[var(--db-surface)] border-[var(--db-border)] text-[var(--db-text)] max-w-md"
        data-testid="move-node-dialog"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <MoveRight size={16} className="text-[var(--db-accent)]" />
            Move “{node?.name || 'item'}” to…
          </DialogTitle>
        </DialogHeader>

        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--db-text3)]" />
          <Input
            autoFocus
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search destinations…"
            className="pl-8"
            data-testid="move-search"
          />
        </div>

        <div className="max-h-[45vh] overflow-y-auto rounded-lg border border-[var(--db-border)] divide-y divide-[var(--db-border)]">
          <button
            type="button"
            onClick={() => setSelected(null)}
            disabled={currentParentId === null}
            className={`w-full flex items-center gap-2 px-3 py-2 text-left text-sm transition-colors ${
              selected === null ? 'bg-[var(--db-accent)]/15 text-[var(--db-accent)]' : 'hover:bg-[var(--db-surface2)]'
            } disabled:opacity-40 disabled:cursor-not-allowed`}
            data-testid="move-destination"
          >
            <CornerDownRight size={13} className="shrink-0" />
            <span className="font-semibold flex-1">Root level</span>
            {currentParentId === null && (
              <span className="text-[9px] uppercase tracking-wide text-[var(--db-text3)]">current</span>
            )}
          </button>

          {visibleRows.map((row) => {
            const isCurrent = row.node.id === currentParentId;
            const isSelected = selected === row.node.id;
            return (
              <button
                key={row.node.id}
                type="button"
                onClick={() => setSelected(row.node.id)}
                disabled={isCurrent}
                className={`w-full flex items-center gap-2 px-3 py-2 text-left text-sm transition-colors ${
                  isSelected ? 'bg-[var(--db-accent)]/15 text-[var(--db-accent)]' : 'hover:bg-[var(--db-surface2)]'
                } disabled:opacity-40 disabled:cursor-not-allowed`}
                style={{ paddingLeft: `${12 + row.depth * 16}px` }}
                data-testid="move-destination"
              >
                {row.depth > 0 && <CornerDownRight size={12} className="shrink-0 opacity-50" />}
                {row.node.isArticle ? <FileText size={13} className="shrink-0" /> : <Folder size={13} className="shrink-0" />}
                <span className="truncate flex-1">{row.node.name || '—'}</span>
                {isCurrent && (
                  <span className="text-[9px] uppercase tracking-wide text-[var(--db-text3)]">current</span>
                )}
              </button>
            );
          })}

          {visibleRows.length === 0 && (
            <div className="px-3 py-6 text-center text-xs text-[var(--db-text3)]">
              {query ? 'No matching destinations' : 'No destinations available'}
            </div>
          )}
        </div>

        {error && (
          <div className="text-xs text-red-500" data-testid="move-error">{error}</div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={() => void confirm()} disabled={saving} data-testid="move-confirm">
            {saving ? <Loader2 size={14} className="animate-spin" /> : 'Move here'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
