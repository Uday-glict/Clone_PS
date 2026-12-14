import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { knowledgeHubService } from '@/services/knowledgeHubService';
import {
  Activity,
  Copy,
  FileText,
  Folder,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';

export type ActivityScope = 'node' | 'subtree' | 'workspace';

export interface ActivityRow {
  auditLogId: string;
  action: string | null;
  details: string | null;
  createdAt: string | null;
  entityId: string | null;
  entityType: 'article' | 'category' | null;
  entityName: string | null;
  actor: { name?: string | null; email?: string | null } | null;
}

interface ActivityDrawerProps {
  open: boolean;
  onClose: () => void;
  productId: string;
  workspaceId: string;
  nodeId: string | null;
  nodeName?: string;
  initialScope?: ActivityScope;
}

const PAGE_SIZE = 25;

const SCOPE_OPTIONS: { id: ActivityScope; label: string }[] = [
  { id: 'node', label: 'This item' },
  { id: 'subtree', label: 'With children' },
  { id: 'workspace', label: 'Whole workspace' },
];

function unwrapPayload(res: any): { rows: ActivityRow[]; total: number } {
  const payload = res?.rows ? res : res?.data ?? res;
  return {
    rows: Array.isArray(payload?.rows) ? payload.rows : [],
    total: Number(payload?.total ?? 0),
  };
}

function humanizeAction(action?: string | null): string {
  if (!action) return 'Update';
  const words = String(action)
    .replace(/[_-]+/g, ' ')
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'Update';
  return words
    .map((word, index) =>
      index === 0 ? word.charAt(0).toUpperCase() + word.slice(1) : word
    )
    .join(' ');
}

function actionIcon(action?: string | null) {
  const value = (action || '').toLowerCase();
  if (value.includes('delete') || value.includes('remove')) return Trash2;
  if (value.includes('publish') || value.includes('restore')) return Upload;
  if (value.includes('clone') || value.includes('copy')) return Copy;
  if (value.includes('create') || value.includes('add')) return Plus;
  return Activity;
}

function timeAgo(value?: string | null): string {
  if (!value) return '—';
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return String(value);
  const seconds = Math.max(0, Math.floor((Date.now() - then) / 1000));
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(then).toLocaleDateString();
}

export function ActivityDrawer({
  open,
  onClose,
  productId,
  workspaceId,
  nodeId,
  nodeName,
  initialScope = 'node',
}: ActivityDrawerProps) {
  const [scope, setScope] = useState<ActivityScope>(initialScope);
  const [action, setAction] = useState<string | undefined>(undefined);
  const [rows, setRows] = useState<ActivityRow[]>([]);
  const [total, setTotal] = useState(0);
  const [knownActions, setKnownActions] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  // Every open starts from the scope the menu item asked for.
  useEffect(() => {
    if (!open) return;
    setScope(initialScope);
    setAction(undefined);
    setRows([]);
    setTotal(0);
    setKnownActions([]);
    setError(null);
  }, [open, nodeId, initialScope]);

  const fetchPage = useCallback(
    async (nextScope: ActivityScope, nextAction: string | undefined, offset: number) => {
      const requestId = ++requestRef.current;
      const isFirstPage = offset === 0;
      if (isFirstPage) {
        setLoading(true);
        setRows([]);
      } else {
        setLoadingMore(true);
      }
      setError(null);
      try {
        const res = await knowledgeHubService.getAuditLog({
          productId,
          workspaceId,
          scope: nextScope,
          nodeId: nodeId ?? undefined,
          action: nextAction,
          limit: PAGE_SIZE,
          offset,
        });
        if (requestRef.current !== requestId) return;
        const payload = unwrapPayload(res);
        setTotal(payload.total);
        setRows((prev) => (isFirstPage ? payload.rows : [...prev, ...payload.rows]));
        setKnownActions((prev) => {
          const merged = new Set(prev);
          payload.rows.forEach((row) => {
            if (row.action) merged.add(row.action);
          });
          return Array.from(merged);
        });
      } catch (err: any) {
        if (requestRef.current !== requestId) return;
        setError(err?.message || 'Could not load activity.');
      } finally {
        if (requestRef.current === requestId) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [productId, workspaceId, nodeId]
  );

  useEffect(() => {
    if (!open) return;
    if (scope !== 'workspace' && !nodeId) return;
    void fetchPage(scope, action, 0);
  }, [open, scope, action, fetchPage, nodeId]);

  const actionChips = useMemo(() => {
    const counts = new Map<string, number>();
    knownActions.forEach((value) => counts.set(value, (counts.get(value) ?? 0) + 1));
    return Array.from(counts.keys()).slice(0, 8);
  }, [knownActions]);

  const handleLoadMore = () => {
    void fetchPage(scope, action, rows.length);
  };

  const handleRefresh = () => {
    void fetchPage(scope, action, 0);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent
        className="max-w-2xl bg-[var(--db-surface)] border-[var(--db-border)] text-[var(--db-text)]"
        data-testid="activity-drawer"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Activity size={16} className="text-[var(--db-accent)]" />
            Activity
            {nodeName && (
              <span className="max-w-[16rem] truncate text-xs font-normal text-[var(--db-text3)]">
                · {nodeName}
              </span>
            )}
          </DialogTitle>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-1.5">
          {SCOPE_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              data-testid={`activity-scope-${option.id}`}
              onClick={() => setScope(option.id)}
              disabled={option.id !== 'workspace' && !nodeId}
              className={`rounded-md border px-2.5 py-1 text-[11px] transition-colors disabled:opacity-40 ${
                scope === option.id
                  ? 'border-[var(--db-accent)] bg-[var(--db-accent)]/15 text-[var(--db-accent)]'
                  : 'border-[var(--db-border)] text-[var(--db-text2)] hover:bg-[var(--db-surface2)]'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        {actionChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--db-border)] pt-2">
            <span className="text-[10px] uppercase tracking-wide text-[var(--db-text3)]">
              Filter
            </span>
            <button
              type="button"
              data-testid="activity-filter-all"
              onClick={() => setAction(undefined)}
              className={`rounded px-2 py-0.5 text-[10px] transition-colors ${
                !action
                  ? 'bg-[var(--db-surface2)] text-[var(--db-text)]'
                  : 'text-[var(--db-text3)] hover:text-[var(--db-text)]'
              }`}
            >
              All
            </button>
            {actionChips.map((value) => (
              <button
                key={value}
                type="button"
                data-testid={`activity-filter-${value}`}
                onClick={() => setAction(action === value ? undefined : value)}
                className={`rounded px-2 py-0.5 text-[10px] transition-colors ${
                  action === value
                    ? 'bg-[var(--db-surface2)] text-[var(--db-text)]'
                    : 'text-[var(--db-text3)] hover:text-[var(--db-text)]'
                }`}
              >
                {humanizeAction(value)}
              </button>
            ))}
          </div>
        )}

        <div className="-mx-1 max-h-[52vh] overflow-y-auto px-1">
          {loading && (
            <div className="flex items-center justify-center gap-2 py-10 text-xs text-[var(--db-text3)]">
              <Loader2 size={14} className="animate-spin" />
              Loading activity…
            </div>
          )}

          {!loading && error && (
            <div className="py-8 text-center">
              <p className="text-xs text-red-400">{error}</p>
              <button
                type="button"
                onClick={handleRefresh}
                className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-[var(--db-border)] px-2.5 py-1 text-[11px] text-[var(--db-text2)] hover:bg-[var(--db-surface2)]"
              >
                <RefreshCw size={12} />
                Try again
              </button>
            </div>
          )}

          {!loading && !error && rows.length === 0 && (
            <p className="py-10 text-center text-xs text-[var(--db-text3)]">
              No activity recorded yet.
            </p>
          )}

          {!loading &&
            !error &&
            rows.map((row) => {
              const Icon = actionIcon(row.action);
              return (
                <div
                  key={row.auditLogId}
                  data-testid="activity-row"
                  className="flex gap-2.5 rounded-lg px-2 py-2 hover:bg-[var(--db-surface2)]"
                >
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--db-surface2)] text-[var(--db-text2)]">
                    <Icon size={12} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--db-text2)]">
                        {humanizeAction(row.action)}
                      </span>
                      <span className="text-[10px] text-[var(--db-text3)]">
                        {timeAgo(row.createdAt)}
                      </span>
                    </div>
                    <p className="truncate text-xs text-[var(--db-text)]">
                      {row.details || row.entityName || '—'}
                    </p>
                    <div className="flex items-center gap-1.5 text-[10px] text-[var(--db-text3)]">
                      {row.entityType === 'article' ? (
                        <FileText size={10} />
                      ) : row.entityType === 'category' ? (
                        <Folder size={10} />
                      ) : null}
                      <span className="max-w-[14rem] truncate">
                        {row.entityName || 'Workspace'}
                      </span>
                      <span>·</span>
                      <span className="max-w-[12rem] truncate">
                        {row.actor?.name || row.actor?.email || 'Unknown user'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--db-border)] pt-2">
          <span className="text-[11px] text-[var(--db-text3)]" data-testid="activity-count">
            {rows.length} of {total}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRefresh}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--db-border)] px-2.5 py-1 text-[11px] text-[var(--db-text2)] hover:bg-[var(--db-surface2)]"
            >
              <RefreshCw size={12} />
              Refresh
            </button>
            {rows.length < total && (
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="inline-flex items-center gap-1.5 rounded-md bg-[var(--db-accent)] px-2.5 py-1 text-[11px] font-medium text-white disabled:opacity-60"
              >
                {loadingMore ? <Loader2 size={12} className="animate-spin" /> : null}
                Load more
              </button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default ActivityDrawer;
