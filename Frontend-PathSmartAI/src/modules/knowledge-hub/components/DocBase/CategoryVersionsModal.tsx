import React, { useCallback, useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { knowledgeHubService } from '@/services/knowledgeHubService';
import { handleApiError } from '@/utils/errorHandler';
import { toast } from 'sonner';
import { History, Eye, RotateCcw, Folder, Loader2 } from 'lucide-react';

export interface CategoryVersionRow {
  versionId: string;
  versionNumber: number;
  versionStatus: string;
  categoryId: string;
  categoryName: string | null;
  categoryLevel: string | null;
  categoryLevelId: string | null;
  categoryType: string | null;
  isVisible: boolean | null;
  createdBy: string | null;
  createdDate: string | null;
}

export function CategoryVersionsModal({
  categoryId,
  categoryName,
  open,
  onClose,
  onRestored,
}: {
  categoryId: string | null;
  categoryName?: string;
  open: boolean;
  onClose: () => void;
  onRestored?: () => void;
}) {
  const [versions, setVersions] = useState<CategoryVersionRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState<CategoryVersionRow | null>(null);
  const [restoring, setRestoring] = useState<number | null>(null);
  const userId = localStorage.getItem('auth_user_id') || 'test_user_id';

  const load = useCallback(async () => {
    if (!categoryId) return;
    setLoading(true);
    try {
      const res = await knowledgeHubService.getCategoryVersions(categoryId);
      setVersions(Array.isArray(res) ? res : []);
    } catch (error) {
      handleApiError(error);
    } finally {
      setLoading(false);
    }
  }, [categoryId]);

  useEffect(() => {
    if (open && categoryId) {
      setPreview(null);
      load();
    }
  }, [open, categoryId, load]);

  const restore = async (v: CategoryVersionRow) => {
    if (!categoryId) return;
    if (!window.confirm(`Restore version ${v.versionNumber}? Current metadata will be rolled back.`)) return;
    setRestoring(v.versionNumber);
    try {
      await knowledgeHubService.restoreCategoryVersion(categoryId, v.versionNumber, userId);
      toast.success(`Restored to version ${v.versionNumber}`);
      await load();
      onRestored?.();
    } catch (error) {
      handleApiError(error);
    } finally {
      setRestoring(null);
    }
  };

  const fmtDate = (d: string | null) => {
    if (!d) return '—';
    try {
      return new Date(d).toLocaleString();
    } catch {
      return d;
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="bg-[var(--db-surface)] border-[var(--db-border)] text-[var(--db-text)] max-w-lg" data-testid="category-versions-modal">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <History size={16} className="text-[var(--db-accent)]" />
            Version History{categoryName ? ` — ${categoryName}` : ''}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
          {loading ? (
            <div className="flex items-center justify-center py-8 text-[var(--db-text3)]">
              <Loader2 size={18} className="animate-spin mr-2" /> Loading versions…
            </div>
          ) : versions.length === 0 ? (
            <div className="text-center py-8 text-sm text-[var(--db-text3)]">
              No versions yet. Publish or rename this category to create one.
            </div>
          ) : (
            versions.map((v) => (
              <div
                key={v.versionId}
                className="p-3 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] flex items-center gap-3"
              >
                <div className="shrink-0 w-10 h-10 rounded-md bg-[var(--db-surface3)] flex items-center justify-center font-bold text-sm">
                  V{v.versionNumber}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm truncate">{v.categoryName || '—'}</span>
                    <span
                      className="text-[9px] px-1.5 py-0.5 rounded-full uppercase font-bold border shrink-0"
                      style={
                        v.versionStatus === 'published'
                          ? { color: 'var(--db-green, #22c55e)', borderColor: 'var(--db-green, #22c55e)', background: 'rgba(34,197,94,0.1)' }
                          : { color: 'var(--db-text3)', borderColor: 'var(--db-border2)', background: 'transparent' }
                      }
                      data-testid="version-status-chip"
                    >
                      {v.versionStatus}
                    </span>
                  </div>
                  <div className="text-xs text-[var(--db-text3)] mt-0.5">{fmtDate(v.createdDate)}</div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => setPreview(preview?.versionId === v.versionId ? null : v)}
                    className="p-1.5 rounded hover:bg-[var(--db-surface3)] text-[var(--db-text2)]"
                    title="Preview snapshot"
                    data-testid="version-preview-btn"
                  >
                    <Eye size={14} />
                  </button>
                  <button
                    onClick={() => restore(v)}
                    disabled={restoring !== null}
                    className="p-1.5 rounded hover:bg-[var(--db-surface3)] text-[var(--db-text2)] disabled:opacity-50"
                    title="Restore this version"
                    data-testid="version-restore-btn"
                  >
                    <RotateCcw size={14} className={restoring === v.versionNumber ? 'animate-spin' : ''} />
                  </button>
                </div>
              </div>
            ))
          )}

          {preview && (
            <div className="p-4 rounded-lg border border-[var(--db-accent)]/40 bg-[var(--db-surface2)] space-y-2" data-testid="version-preview-panel">
              <div className="text-xs font-bold uppercase tracking-widest text-[var(--db-accent)]">Snapshot Preview</div>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div><span className="text-[var(--db-text3)]">Name:</span> {preview.categoryName || '—'}</div>
                <div><span className="text-[var(--db-text3)]">Type:</span> {preview.categoryType || '—'}</div>
                <div><span className="text-[var(--db-text3)]">Version:</span> V{preview.versionNumber} ({preview.versionStatus})</div>
                <div><span className="text-[var(--db-text3)]">Visible:</span> {preview.isVisible === null ? '—' : preview.isVisible ? 'Yes' : 'No'}</div>
                <div className="col-span-2"><span className="text-[var(--db-text3)]">Created:</span> {fmtDate(preview.createdDate)}</div>
              </div>
              <div className="text-[10px] text-[var(--db-text3)] flex items-center gap-1 pt-1">
                <Folder size={11} /> Categories store metadata only — this is the full snapshot.
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
