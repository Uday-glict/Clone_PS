import { useCallback, useEffect, useState } from 'react';
import { FileText, FolderTree, Loader2, RefreshCw, RotateCcw, Trash2 } from 'lucide-react';
import { useKnowledgeHubStore } from '../../store/knowledgeHubStore';
import { knowledgeHubService } from '@/services/knowledgeHubService';
import { useAuth } from '@/contexts/AuthContext';
import { handleApiError } from '@/utils/errorHandler';
import { Button } from '@/components/ui/button';
import { StatusPill } from './StatusPill';
import { ConfirmDialog } from './ConfirmDialog';
import { toast } from 'sonner';

type RecycleItem = {
  recycleId: string;
  entityType: 'article' | 'category';
  entityId: string;
  name: string;
  status: string | null;
};

type RecycleBatch = {
  batchId: string;
  deletedAt: string;
  expiresAt: string;
  daysLeft: number;
  categories: number;
  articles: number;
  items: RecycleItem[];
};

function formatDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * Recycle bin view: every delete is a batch snapshot (a category carries its
 * subtree). Restore revives the whole batch, purge and "empty bin" are permanent
 * and therefore go through the shared ConfirmDialog.
 */
export function RecycleBinPanel() {
  const { productId, workspaceId, requestTreeRefresh } = useKnowledgeHubStore();
  const { user } = useAuth();
  const userId = user?.id;

  const [batches, setBatches] = useState<RecycleBatch[]>([]);
  const [retentionDays, setRetentionDays] = useState(30);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyBatch, setBusyBatch] = useState<string | null>(null);
  const [purgeTarget, setPurgeTarget] = useState<RecycleBatch | null>(null);
  const [emptyOpen, setEmptyOpen] = useState(false);
  const [emptying, setEmptying] = useState(false);

  const load = useCallback(async () => {
    if (!productId || !workspaceId) {
      setBatches([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res: any = await knowledgeHubService.getRecycleBin(productId, workspaceId);
      const payload = res?.batches ? res : res?.data ?? res;
      setBatches(Array.isArray(payload?.batches) ? payload.batches : []);
      if (typeof payload?.retentionDays === 'number') setRetentionDays(payload.retentionDays);
    } catch (err) {
      setError('Could not load the recycle bin.');
      handleApiError(err);
    } finally {
      setLoading(false);
    }
  }, [productId, workspaceId]);

  useEffect(() => {
    void load();
  }, [load]);

  const restore = async (batch: RecycleBatch) => {
    if (!userId) return;
    setBusyBatch(batch.batchId);
    try {
      await knowledgeHubService.restoreRecycleItem(batch.items[0].recycleId, userId);
      toast.success(
        `Restored ${batch.items.length} ${batch.items.length === 1 ? 'item' : 'items'}`,
      );
      await load();
      requestTreeRefresh();
    } catch (err) {
      handleApiError(err);
    } finally {
      setBusyBatch(null);
    }
  };

  const confirmPurge = async () => {
    if (!userId || !purgeTarget) return;
    setBusyBatch(purgeTarget.batchId);
    try {
      await knowledgeHubService.purgeRecycleItem(purgeTarget.items[0].recycleId, userId);
      toast.success('Deleted permanently');
      setPurgeTarget(null);
      await load();
    } catch (err) {
      handleApiError(err);
    } finally {
      setBusyBatch(null);
    }
  };

  const confirmEmpty = async () => {
    if (!userId || !productId || !workspaceId) return;
    setEmptying(true);
    try {
      await knowledgeHubService.emptyRecycleBin(productId, workspaceId, userId);
      toast.success('Recycle bin emptied');
      setEmptyOpen(false);
      await load();
    } catch (err) {
      handleApiError(err);
    } finally {
      setEmptying(false);
    }
  };

  const totalItems = batches.reduce((sum, batch) => sum + batch.items.length, 0);

  return (
    <div className="flex flex-col h-full bg-[var(--db-bg)]" data-testid="recycle-bin-panel">
      <div className="flex items-center justify-between px-6 py-5 border-b border-[var(--db-border)] bg-[var(--db-bg)] sticky top-0 z-20">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-xl font-bold font-heading text-[var(--db-text)] tracking-tight flex items-center gap-2">
            <Trash2 size={18} className="text-[var(--db-accent)]" />
            Recycle Bin
          </h2>
          <div className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)]">
            <span>Deleted items stay here for {retentionDays} days</span>
            <span className="w-1 h-1 rounded-full bg-[var(--db-border2)]" />
            <span data-testid="recycle-bin-count">
              {totalItems} {totalItems === 1 ? 'Item' : 'Items'}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void load()}
            disabled={loading}
            className="h-8 px-3 rounded-lg border-[var(--db-border)] hover:bg-[var(--db-surface2)] text-xs font-bold gap-1.5"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : undefined} /> Refresh
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setEmptyOpen(true)}
            disabled={loading || totalItems === 0}
            data-testid="recycle-empty-bin"
            className="h-8 px-3 rounded-lg border-red-500/40 text-red-500 hover:bg-red-500/10 text-xs font-bold gap-1.5"
          >
            <Trash2 size={13} /> Empty Bin
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-auto custom-scrollbar p-6 space-y-4">
        {loading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-24 rounded-xl bg-[var(--db-surface2)]/60 animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="h-full flex flex-col items-center justify-center gap-4 p-12 text-center">
            <p className="text-sm font-semibold text-[var(--db-text2)]">{error}</p>
            <Button variant="outline" size="sm" onClick={() => void load()}>
              <RefreshCw size={14} className="mr-2" /> Try again
            </Button>
          </div>
        ) : batches.length === 0 ? (
          <div
            className="h-full flex flex-col items-center justify-center gap-3 p-12 text-center"
            data-testid="recycle-bin-empty-state"
          >
            <div className="w-14 h-14 rounded-2xl bg-[var(--db-surface2)] border border-[var(--db-border)] flex items-center justify-center text-[var(--db-text3)]">
              <Trash2 size={22} />
            </div>
            <p className="text-sm font-semibold text-[var(--db-text2)]">
              The recycle bin is empty. Deleted categories and articles land here first.
            </p>
          </div>
        ) : (
          batches.map((batch) => (
            <div
              key={batch.batchId}
              data-testid="recycle-batch"
              className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] overflow-hidden"
            >
              <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[var(--db-border)] bg-[var(--db-surface2)]/40">
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="text-sm font-bold text-[var(--db-text)]">
                    Deleted {formatDateTime(batch.deletedAt)}
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)]">
                    {batch.categories} {batch.categories === 1 ? 'category' : 'categories'} ·{' '}
                    {batch.articles} {batch.articles === 1 ? 'article' : 'articles'} ·{' '}
                    {batch.daysLeft} {batch.daysLeft === 1 ? 'day' : 'days'} left
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void restore(batch)}
                    disabled={busyBatch === batch.batchId}
                    data-testid="recycle-restore"
                    className="h-8 px-3 rounded-lg border-[var(--db-border)] hover:bg-[var(--db-surface2)] text-xs font-bold gap-1.5"
                  >
                    {busyBatch === batch.batchId ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <RotateCcw size={13} />
                    )}
                    Restore
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPurgeTarget(batch)}
                    disabled={busyBatch === batch.batchId}
                    data-testid="recycle-purge"
                    className="h-8 px-3 rounded-lg border-red-500/40 text-red-500 hover:bg-red-500/10 text-xs font-bold gap-1.5"
                  >
                    <Trash2 size={13} /> Delete permanently
                  </Button>
                </div>
              </div>
              <ul className="divide-y divide-[var(--db-border)]">
                {batch.items.map((item) => (
                  <li
                    key={item.recycleId}
                    data-testid="recycle-item"
                    className="flex items-center gap-3 px-4 py-2.5"
                  >
                    <span className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 bg-[var(--db-surface2)] text-[var(--db-text3)]">
                      {item.entityType === 'category' ? <FolderTree size={14} /> : <FileText size={14} />}
                    </span>
                    <span className="flex-1 min-w-0 text-sm font-medium text-[var(--db-text)] truncate">
                      {item.name}
                    </span>
                    {item.status ? <StatusPill status={item.status} /> : null}
                    <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)]">
                      {item.entityType}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </div>

      <ConfirmDialog
        open={Boolean(purgeTarget)}
        title="Delete permanently?"
        description={
          purgeTarget
            ? `${purgeTarget.items.length} ${purgeTarget.items.length === 1 ? 'item' : 'items'} will be removed from the bin. This cannot be undone.`
            : undefined
        }
        confirmLabel="Delete permanently"
        destructive
        busy={Boolean(purgeTarget && busyBatch === purgeTarget.batchId)}
        onConfirm={() => void confirmPurge()}
        onClose={() => setPurgeTarget(null)}
      />

      <ConfirmDialog
        open={emptyOpen}
        title="Empty the recycle bin?"
        description={`All ${totalItems} ${totalItems === 1 ? 'item' : 'items'} in this workspace bin will be deleted permanently. This cannot be undone.`}
        confirmLabel="Empty bin"
        destructive
        busy={emptying}
        onConfirm={() => void confirmEmpty()}
        onClose={() => setEmptyOpen(false)}
      />
    </div>
  );
}
