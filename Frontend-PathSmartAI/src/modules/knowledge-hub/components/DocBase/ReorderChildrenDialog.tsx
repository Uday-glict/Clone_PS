import React, { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { TreeItemData } from './SortableTreeNode';
import { ArrowUpDown, ChevronDown, ChevronUp, FileText, Folder, Loader2 } from 'lucide-react';

export function ReorderChildrenDialog({
  open,
  parentId,
  parentName,
  children,
  loading = false,
  onClose,
  onSave,
}: {
  open: boolean;
  parentId: string | null;
  parentName?: string;
  children: TreeItemData[];
  loading?: boolean;
  onClose: () => void;
  onSave: (ordered: TreeItemData[]) => Promise<void> | void;
}) {
  const [ordered, setOrdered] = useState<TreeItemData[]>(children);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setOrdered(children);
  }, [open, children]);

  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= ordered.length) return;
    const next = [...ordered];
    [next[index], next[target]] = [next[target], next[index]];
    setOrdered(next);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(ordered);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !saving) onClose(); }}>
      <DialogContent
        className="bg-[var(--db-surface)] border-[var(--db-border)] text-[var(--db-text)] max-w-lg"
        data-testid="reorder-children-dialog"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <ArrowUpDown size={16} className="text-[var(--db-accent)]" />
            Reorder Children{parentName ? ` — ${parentName}` : ''}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-2 max-h-[55vh] overflow-y-auto pr-1">
          {loading ? (
            <div className="flex items-center justify-center py-8 text-[var(--db-text3)]">
              <Loader2 size={18} className="animate-spin mr-2" /> Loading children…
            </div>
          ) : ordered.length === 0 ? (
            <div className="text-center py-8 text-sm text-[var(--db-text3)]">
              No children to reorder
            </div>
          ) : (
            ordered.map((child, index) => (
              <div
                key={child.id}
                className="p-2.5 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] flex items-center gap-3"
                data-testid="reorder-child-row"
              >
                <div className="shrink-0 w-7 h-7 rounded-md bg-[var(--db-surface3)] flex items-center justify-center">
                  {child.isArticle ? <FileText size={13} /> : <Folder size={13} />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold truncate">{child.name || '—'}</div>
                  <div className="text-[10px] uppercase tracking-wide text-[var(--db-text3)]">
                    {child.isArticle ? 'Article' : 'Category'}
                  </div>
                </div>
                <span className="text-[10px] font-bold text-[var(--db-text3)] shrink-0">
                  #{index + 1}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => move(index, -1)}
                    disabled={index === 0}
                    className="p-1.5 rounded hover:bg-[var(--db-surface3)] text-[var(--db-text2)] disabled:opacity-30"
                    title="Move up"
                    data-testid="reorder-child-up"
                  >
                    <ChevronUp size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => move(index, 1)}
                    disabled={index === ordered.length - 1}
                    className="p-1.5 rounded hover:bg-[var(--db-surface3)] text-[var(--db-text2)] disabled:opacity-30"
                    title="Move down"
                    data-testid="reorder-child-down"
                  >
                    <ChevronDown size={14} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            onClick={() => void handleSave()}
            disabled={saving || ordered.length < 2}
            data-testid="reorder-save"
          >
            {saving ? 'Saving…' : 'Save order'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
