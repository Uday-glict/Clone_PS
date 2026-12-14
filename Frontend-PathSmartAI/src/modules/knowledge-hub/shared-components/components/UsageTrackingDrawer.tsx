import React, { useEffect, useState } from 'react';
import { X, BarChart3, FileText, AlertTriangle, Clock } from 'lucide-react';
import { useSharedComponents } from '../store/sharedComponentsStore';
import { sharedComponentsService } from '../services/sharedComponentsService';

interface UsageRow {
  usage_id: string;
  component_id: string;
  article_id: string;
  inserted_by: string | null;
  inserted_at: string;
}

function toUsageRows(data: unknown): UsageRow[] {
  const rows = Array.isArray(data)
    ? data
    : (data as { items?: unknown })?.items;
  if (!Array.isArray(rows)) return [];
  return (rows as Record<string, any>[]).map((r) => ({
    usage_id: String(r.usage_id ?? r.id ?? ''),
    component_id: String(r.component_id ?? ''),
    article_id: String(r.article_id ?? r.articleId ?? ''),
    inserted_by: (r.inserted_by as string | null) ?? null,
    inserted_at: String(r.inserted_at ?? r.insertedAt ?? new Date().toISOString()),
  }));
}

export function UsageTrackingDrawer() {
  const { setUsageDrawer, selectedComponent, previewComponent } = useSharedComponents();
  const component = selectedComponent || previewComponent;
  const componentId = component?.id ?? null;

  const [rows, setRows] = useState<UsageRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!componentId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    sharedComponentsService
      .getUsage(componentId)
      .then((data) => {
        if (cancelled) return;
        setRows(toUsageRows(data));
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to load usage');
        setRows([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [componentId]);

  if (!component) return null;

  return (
    <div className="fixed inset-0 z-50 flex">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setUsageDrawer(false)} />

      <div className="relative ml-auto w-[420px] h-full bg-[var(--db-surface)] border-l border-[var(--db-border)] shadow-2xl db-fade-in flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--db-border)]">
          <div>
            <h3 className="font-bold text-sm">Usage Tracking</h3>
            <p className="text-xs text-[var(--db-text2)]">{component.name}</p>
          </div>
          <button
            onClick={() => setUsageDrawer(false)}
            className="p-1.5 rounded-md hover:bg-[var(--db-surface2)] text-[var(--db-text2)] hover:text-[var(--db-text)]"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <div className="db-card p-5">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 rounded-2xl bg-[var(--db-accent)]/10 flex items-center justify-center">
                <BarChart3 size={24} style={{ color: 'var(--db-accent)' }} />
              </div>
              <div>
                <div className="text-3xl font-bold" style={{ fontFamily: 'Sora', color: 'var(--db-accent)' }}>
                  {component.usageCount}
                </div>
                <div className="text-xs text-[var(--db-text2)]">Total usage across articles</div>
              </div>
            </div>
          </div>

          {component.usageCount > 0 && (
            <div className="db-card p-4 border-l-2" style={{ borderLeftColor: 'var(--db-yellow)' }}>
              <div className="flex items-start gap-2">
                <AlertTriangle size={16} className="shrink-0 mt-0.5" style={{ color: 'var(--db-yellow)' }} />
                <div>
                  <p className="text-sm font-medium">Impact Warning</p>
                  <p className="text-xs text-[var(--db-text2)] mt-1">
                    This component is currently used in <strong className="text-[var(--db-text)]">{component.usageCount}</strong> articles.
                    Editing may affect published content across your knowledge base.
                  </p>
                </div>
              </div>
            </div>
          )}

          <div>
            <h4 className="text-sm font-bold mb-3 flex items-center gap-2">
              <FileText size={14} style={{ color: 'var(--db-blue)' }} />
              Used In ({loading ? '…' : rows.length} {rows.length === 1 ? 'article' : 'articles'})
            </h4>

            {loading ? (
              <div className="text-center py-8">
                <Clock size={32} className="mx-auto mb-3 text-[var(--db-border2)]" />
                <p className="text-sm text-[var(--db-text2)]">Loading usage…</p>
              </div>
            ) : error ? (
              <div className="text-center py-8">
                <p className="text-sm text-red-500">{error}</p>
              </div>
            ) : rows.length === 0 ? (
              <div className="text-center py-8">
                <p className="text-sm text-[var(--db-text2)]">This component is not used in any articles yet.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {rows.map((row) => (
                  <div
                    key={row.usage_id || `${row.article_id}-${row.inserted_at}`}
                    className="flex items-center gap-3 p-3 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] hover:border-[var(--db-border2)] transition-colors cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-lg bg-[var(--db-blue)]/10 flex items-center justify-center text-sm">
                      📄
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">{row.article_id}</div>
                      <div className="text-[10px] text-[var(--db-text2)] font-mono">
                        {new Date(row.inserted_at).toLocaleDateString('en-US', {
                          month: 'short', day: 'numeric', year: 'numeric',
                        })}
                      </div>
                    </div>
                    <div className="text-[10px] px-2 py-1 rounded-full border border-[var(--db-border2)] text-[var(--db-text2)]">
                      Published
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="db-card p-4">
            <h4 className="text-sm font-bold mb-3">Usage Analytics</h4>
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--db-text2)]">Unique articles</span>
                <span className="font-bold">{rows.length}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--db-text2)]">Total views (estimated)</span>
                <span className="font-bold">{component.usageCount * 150}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--db-text2)]">Last used</span>
                <span className="font-bold">
                  {loading ? (
                    '…'
                  ) : rows.length === 0 ? (
                    '—'
                  ) : (
                    new Date(
                      rows.reduce(
                        (max, r) => (r.inserted_at > max ? r.inserted_at : max),
                        rows[0].inserted_at
                      )
                    ).toLocaleDateString('en-US', {
                      month: 'short', day: 'numeric', year: 'numeric',
                    })
                  )}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
