import React, { useEffect, useState } from 'react';
import DOMPurify from 'dompurify';
import { X, RotateCcw, ArrowLeftRight, Clock, User } from 'lucide-react';
import { useSharedComponents } from '../store/sharedComponentsStore';
import {
  sharedComponentsService,
  getSharedContextIds,
  mapApiToComponent,
} from '../services/sharedComponentsService';

interface VersionRow {
  version_id: string;
  component_id: string;
  version_number: number;
  content_text: string | null;
  content_html: string | null;
  status: string;
  created_by: string;
  created_at: string;
}

function toVersionRows(data: unknown): VersionRow[] {
  const rows = Array.isArray(data)
    ? data
    : (data as { items?: unknown })?.items;
  if (!Array.isArray(rows)) return [];
  return (rows as Record<string, any>[]).map((r) => ({
    version_id: String(r.version_id ?? r.id ?? ''),
    component_id: String(r.component_id ?? ''),
    version_number: Number(r.version_number ?? r.versionNumber ?? 0),
    content_text: (r.content_text as string | null) ?? null,
    content_html: (r.content_html as string | null) ?? null,
    status: String(r.status ?? 'draft'),
    created_by: String(r.created_by ?? r.createdBy ?? 'Unknown'),
    created_at: String(r.created_at ?? r.createdAt ?? new Date().toISOString()),
  }));
}

export function VersionHistoryDrawer() {
  const { setVersionDrawer, updateComponent, selectedComponent, previewComponent } = useSharedComponents();
  const component = selectedComponent || previewComponent;
  const componentId = component?.id ?? null;

  const [versions, setVersions] = useState<VersionRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [restoring, setRestoring] = useState<number | null>(null);
  const [compareVersion, setCompareVersion] = useState<VersionRow | null>(null);

  useEffect(() => {
    if (!componentId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    sharedComponentsService
      .versions(componentId)
      .then((data) => {
        if (cancelled) return;
        setVersions(toVersionRows(data));
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to load versions');
        setVersions([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [componentId]);

  if (!component) return null;

  const handleRestore = async (versionNumber: number) => {
    if (!component) return;
    setRestoring(versionNumber);
    setError(null);
    try {
      const { userId } = getSharedContextIds();
      // Restore returns {success:true}, NOT a row — re-fetch get(id) for the fresh row.
      await sharedComponentsService.restore(component.id, versionNumber, userId);
      const row = await sharedComponentsService.get(component.id);
      updateComponent(mapApiToComponent(row));
      const data = await sharedComponentsService.versions(component.id);
      setVersions(toVersionRows(data));
      setVersionDrawer(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Restore failed');
    } finally {
      setRestoring(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setVersionDrawer(false)} />

      <div className="relative ml-auto w-[420px] h-full bg-[var(--db-surface)] border-l border-[var(--db-border)] shadow-2xl db-fade-in flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--db-border)]">
          <div>
            <h3 className="font-bold text-sm">Version History</h3>
            <p className="text-xs text-[var(--db-text2)]">{component.name}</p>
          </div>
          <button
            onClick={() => setVersionDrawer(false)}
            className="p-1.5 rounded-md hover:bg-[var(--db-surface2)] text-[var(--db-text2)] hover:text-[var(--db-text)]"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {compareVersion ? (
            <div>
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h4 className="text-sm font-bold">
                    v{compareVersion.version_number} ({new Date(compareVersion.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}) vs Current v{component.version}
                  </h4>
                  <p className="text-[11px] text-[var(--db-text2)]">Left: selected version · Right: current live content</p>
                </div>
                <button
                  onClick={() => setCompareVersion(null)}
                  className="text-[11px] px-2.5 py-1.5 rounded-md bg-[var(--db-surface2)] text-[var(--db-text2)] hover:text-[var(--db-text)] transition-colors border border-[var(--db-border)]"
                >
                  Close
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="db-card p-3">
                  <p className="text-[11px] font-bold mb-2">v{compareVersion.version_number} ({new Date(compareVersion.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })})</p>
                  <div
                    className="text-xs prose prose-sm max-w-none"
                    dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(compareVersion.content_html ?? '') }}
                  />
                </div>
                <div className="db-card p-3">
                  <p className="text-[11px] font-bold mb-2">Current v{component.version}</p>
                  <div
                    className="text-xs prose prose-sm max-w-none"
                    dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(component.content ?? '') }}
                  />
                </div>
              </div>
            </div>
          ) : (
          <div className="relative">
            <div className="absolute left-[17px] top-2 bottom-2 w-[2px] bg-[var(--db-border)]" />

            <div className="space-y-4">
              {loading && (
                <div className="text-center py-12">
                  <Clock size={32} className="mx-auto mb-3 text-[var(--db-border2)]" />
                  <p className="text-sm text-[var(--db-text2)]">Loading versions…</p>
                </div>
              )}

              {!loading && error && (
                <div className="text-center py-12">
                  <p className="text-sm text-red-500">{error}</p>
                </div>
              )}

              {!loading && !error && versions.length === 0 && (
                <div className="text-center py-12">
                  <Clock size={32} className="mx-auto mb-3 text-[var(--db-border2)]" />
                  <p className="text-sm text-[var(--db-text2)]">No version history yet</p>
                  <p className="text-xs text-[var(--db-text2)] mt-1">Versions will appear when you publish updates.</p>
                </div>
              )}

              {!loading && !error && versions.map((version, idx) => {
                const isLatest = idx === 0;
                return (
                  <div key={version.version_id || `${version.version_number}-${idx}`} className="relative pl-10">
                    <div
                      className={`absolute left-[11px] top-[3px] w-3 h-3 rounded-full border-2 ${
                        isLatest
                          ? 'border-[var(--db-accent)] bg-[var(--db-accent)]'
                          : 'border-[var(--db-border2)] bg-[var(--db-surface)]'
                      }`}
                    />
                    <div className="db-card p-4 hover:border-[var(--db-border2)] transition-colors">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm font-bold">v{version.version_number}</span>
                        <div className="flex gap-1.5">
                          {isLatest && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--db-accent)]/10 text-[var(--db-accent)] font-mono">
                              Latest
                            </span>
                          )}
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--db-surface2)] text-[var(--db-text2)] font-mono border border-[var(--db-border)]">
                            {version.status}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-[var(--db-text2)]">
                        <span className="flex items-center gap-1">
                          <User size={10} />
                          {version.created_by}
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock size={10} />
                          {new Date(version.created_at).toLocaleDateString('en-US', {
                            month: 'short', day: 'numeric', year: 'numeric',
                          })}
                        </span>
                      </div>
                      {!isLatest && (
                        <div className="mt-3 flex gap-2">
                          <button
                            onClick={() => handleRestore(version.version_number)}
                            disabled={restoring !== null}
                            className="flex items-center gap-1.5 text-[11px] px-2.5 py-1.5 rounded-md bg-[var(--db-accent)]/10 text-[var(--db-accent)] hover:bg-[var(--db-accent)]/20 transition-colors disabled:opacity-50"
                          >
                            <RotateCcw size={11} />
                            {restoring === version.version_number ? 'Restoring…' : 'Restore'}
                          </button>
                          <button
                            onClick={() => setCompareVersion(version)}
                            className="flex items-center gap-1.5 text-[11px] px-2.5 py-1.5 rounded-md bg-[var(--db-surface2)] text-[var(--db-text2)] hover:text-[var(--db-text)] transition-colors border border-[var(--db-border)]">
                            <ArrowLeftRight size={11} />
                            Compare
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          )}
        </div>

        <div className="p-4 border-t border-[var(--db-border)] text-center">
          <p className="text-xs text-[var(--db-text2)]">
            Current version: <span className="font-bold text-[var(--db-text)]">v{component.version}</span>
          </p>
        </div>
      </div>
    </div>
  );
}
