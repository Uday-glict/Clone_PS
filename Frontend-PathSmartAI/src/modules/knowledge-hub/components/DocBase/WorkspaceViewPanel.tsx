import { useCallback, useEffect, useState } from 'react';
import {
  CalendarClock,
  Clock,
  Eye,
  EyeOff,
  FileText,
  FolderOpen,
  History,
  Pin,
  RefreshCw,
  Star,
} from 'lucide-react';
import { useKnowledgeHubStore } from '../../store/knowledgeHubStore';
import type { WorkspaceViewKey } from '../../store/knowledgeHubStore';
import { knowledgeHubService } from '@/services/knowledgeHubService';
import { useAuth } from '@/contexts/AuthContext';
import { handleApiError } from '@/utils/errorHandler';
import { StatusPill } from './StatusPill';
import { Button } from '@/components/ui/button';

type ViewRow = {
  id: string;
  name: string;
  status: string;
  categoryId: string | null;
  categoryName: string | null;
  modifiedAt: string | null;
  lastSavedAt: string | null;
  publishedAt: string | null;
  scheduledAt: string | null;
  lastOpenedAt: string | null;
  isPinned: boolean;
  isVisible: boolean;
  isFavorite: boolean;
};

const VIEW_META: Record<
  WorkspaceViewKey,
  { label: string; hint: string; icon: typeof Star; empty: string }
> = {
  all: {
    label: 'All Articles',
    hint: 'Every article in this workspace, newest first',
    icon: FileText,
    empty: 'This workspace has no articles yet.',
  },
  favorites: {
    label: 'Favorites',
    hint: 'Articles you marked as favorite',
    icon: Star,
    empty: 'No favorites yet — open an article and mark it as favorite.',
  },
  'recently-opened': {
    label: 'Recently Opened',
    hint: 'Articles you read, most recent first',
    icon: Clock,
    empty: 'Nothing opened yet in this workspace.',
  },
  'recently-edited': {
    label: 'Recently Edited',
    hint: 'Articles with the most recent saves',
    icon: History,
    empty: 'No saved edits yet in this workspace.',
  },
  drafts: {
    label: 'Draft Queue',
    hint: 'Articles still in draft',
    icon: FileText,
    empty: 'No drafts in this workspace.',
  },
  review: {
    label: 'Review Queue',
    hint: 'Articles waiting for review',
    icon: Eye,
    empty: 'Nothing is waiting for review.',
  },
  scheduled: {
    label: 'Scheduled',
    hint: 'Articles with a publish time',
    icon: CalendarClock,
    empty: 'No scheduled articles.',
  },
  hidden: {
    label: 'Hidden',
    hint: 'Articles hidden from Reader View',
    icon: EyeOff,
    empty: 'No hidden articles.',
  },
  pinned: {
    label: 'Featured',
    hint: 'Pinned articles',
    icon: Pin,
    empty: 'No pinned articles.',
  },
};

function formatDate(value?: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function WorkspaceViewPanel({
  view,
  onOpenArticle,
  onPreview,
}: {
  view: WorkspaceViewKey;
  onOpenArticle: (id: string) => void;
  onPreview: (id: string) => void;
}) {
  const { productId, workspaceId } = useKnowledgeHubStore();
  const { user } = useAuth();
  const userId = user?.id;

  const [rows, setRows] = useState<ViewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const meta = VIEW_META[view];

  const load = useCallback(async () => {
    if (!productId || !workspaceId) {
      setRows([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res: any = await knowledgeHubService.getWorkspaceView(productId, workspaceId, view, {
        userId,
      });
      const payload = res?.items ? res : res?.data ?? res;
      setRows(Array.isArray(payload?.items) ? payload.items : []);
    } catch (err) {
      setError('Could not load this view.');
      handleApiError(err);
    } finally {
      setLoading(false);
    }
  }, [productId, userId, view, workspaceId]);

  useEffect(() => {
    void load();
  }, [load]);

  const Icon = meta.icon;

  return (
    <div className="flex flex-col h-full bg-[var(--db-bg)]" data-testid="workspace-view-panel">
      <div className="flex items-center justify-between px-6 py-5 border-b border-[var(--db-border)] bg-[var(--db-bg)] sticky top-0 z-20">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-xl font-bold font-heading text-[var(--db-text)] tracking-tight flex items-center gap-2">
            <Icon size={18} className="text-[var(--db-accent)]" />
            {meta.label}
          </h2>
          <div className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)]">
            <span>{meta.hint}</span>
            <span className="w-1 h-1 rounded-full bg-[var(--db-border2)]" />
            <span data-testid="workspace-view-count">
              {rows.length} {rows.length === 1 ? 'Article' : 'Articles'}
            </span>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void load()}
          disabled={loading}
          className="h-8 px-3 rounded-lg border-[var(--db-border)] hover:bg-[var(--db-surface2)] text-xs font-bold gap-1.5"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : undefined} /> Refresh
        </Button>
      </div>

      <div className="flex-1 overflow-auto custom-scrollbar">
        {loading ? (
          <div className="p-6 space-y-3">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-12 rounded-lg bg-[var(--db-surface2)]/60 animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="h-full flex flex-col items-center justify-center gap-4 p-12 text-center">
            <p className="text-sm font-semibold text-[var(--db-text2)]">{error}</p>
            <Button variant="outline" size="sm" onClick={() => void load()}>
              <RefreshCw size={14} className="mr-2" /> Try again
            </Button>
          </div>
        ) : rows.length === 0 ? (
          <div
            className="h-full flex flex-col items-center justify-center gap-3 p-12 text-center"
            data-testid="workspace-view-empty"
          >
            <div className="w-14 h-14 rounded-2xl bg-[var(--db-surface2)] border border-[var(--db-border)] flex items-center justify-center text-[var(--db-text3)]">
              <Icon size={22} />
            </div>
            <p className="text-sm font-semibold text-[var(--db-text2)]">{meta.empty}</p>
          </div>
        ) : (
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[var(--db-border)] bg-[var(--db-surface2)]/30 sticky top-0 z-10">
                <th className="px-6 py-3 text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)] w-[45%]">
                  Name
                </th>
                <th className="px-3 py-3 text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)] w-[15%]">
                  Status
                </th>
                <th className="px-3 py-3 text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)] w-[22%]">
                  {view === 'recently-opened' ? 'Last Opened' : view === 'scheduled' ? 'Scheduled For' : 'Last Modified'}
                </th>
                <th className="px-6 py-3 text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)] w-[18%] text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--db-border)]">
              {rows.map((row) => (
                <tr
                  key={row.id}
                  className="group hover:bg-[var(--db-surface2)]/50 transition-colors cursor-pointer"
                  onClick={() => onOpenArticle(row.id)}
                  data-testid="workspace-view-row"
                >
                  <td className="px-6 py-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-[var(--db-accent)]/10 text-[var(--db-accent)]">
                        <FileText size={16} />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="font-semibold text-sm text-[var(--db-text)] truncate group-hover:text-[var(--db-accent)] transition-colors flex items-center gap-2">
                          {row.name || 'Untitled'}
                          {row.isPinned ? <Pin size={11} className="text-[var(--db-accent)]" /> : null}
                          {row.isFavorite ? <Star size={11} className="text-yellow-500" /> : null}
                          {row.isVisible === false ? (
                            <EyeOff size={11} className="text-[var(--db-text3)]" />
                          ) : null}
                        </span>
                        <span className="text-[10px] text-[var(--db-text3)] font-medium uppercase tracking-tighter truncate">
                          {row.categoryName || 'Workspace level'}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <StatusPill status={row.status} />
                  </td>
                  <td className="px-3 py-3 text-xs text-[var(--db-text2)]">
                    {view === 'recently-opened'
                      ? formatDate(row.lastOpenedAt)
                      : view === 'scheduled'
                        ? formatDate(row.scheduledAt)
                        : formatDate(row.lastSavedAt || row.modifiedAt)}
                  </td>
                  <td className="px-6 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        title="Quick preview"
                        onClick={(e) => {
                          e.stopPropagation();
                          onPreview(row.id);
                        }}
                        className="p-1.5 rounded-md text-[var(--db-text3)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)] transition-all"
                      >
                        <Eye size={14} />
                      </button>
                      <button
                        type="button"
                        title="Open in editor"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenArticle(row.id);
                        }}
                        className="p-1.5 rounded-md text-[var(--db-text3)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)] transition-all"
                      >
                        <FolderOpen size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
