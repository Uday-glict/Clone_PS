import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useKnowledgeHub } from '@/hooks/useKnowledgeHub';
import { History, Eye, RotateCcw, Loader2 } from 'lucide-react';

export interface ArticleVersionRow {
  versionId: string;
  versionNumber: number;
  versionStatus: string | null;
  articleName?: string | null;
  contentType?: string | null;
  createdBy?: string | null;
  createdDate?: string | null;
  content?: string | null;
}

export function ArticleVersionsModal({
  articleId,
  articleName,
  open,
  onClose,
  onRestored,
}: {
  articleId: string | null;
  articleName?: string;
  open: boolean;
  onClose: () => void;
  onRestored?: () => void;
}) {
  const { getArticleVersions, getArticleVersionDetails, restoreVersion } = useKnowledgeHub();
  const [versions, setVersions] = useState<ArticleVersionRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState<ArticleVersionRow | null>(null);
  const [previewContent, setPreviewContent] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const previewRequestRef = useRef(0);

  const load = useCallback(async () => {
    if (!articleId) return;
    setLoading(true);
    try {
      const res = await getArticleVersions(articleId);
      const rows = Array.isArray(res) ? res : ((res as any)?.versions ?? []);
      setVersions(Array.isArray(rows) ? rows : []);
    } finally {
      setLoading(false);
    }
  }, [articleId, getArticleVersions]);

  useEffect(() => {
    if (!open || !articleId) return;
    previewRequestRef.current += 1;
    setVersions([]);
    setPreview(null);
    setPreviewContent('');
    setPreviewLoading(false);
    setConfirmingId(null);
    setRestoringId(null);
    load();
  }, [open, articleId, load]);

  const togglePreview = async (v: ArticleVersionRow) => {
    if (preview?.versionId === v.versionId) {
      previewRequestRef.current += 1;
      setPreview(null);
      setPreviewContent('');
      setPreviewLoading(false);
      return;
    }

    const requestId = ++previewRequestRef.current;
    setPreview(v);
    setPreviewContent('');
    setPreviewLoading(true);
    try {
      const res = await getArticleVersionDetails(articleId as string, String(v.versionId), v.versionStatus || 'draft');
      if (previewRequestRef.current !== requestId) return;
      setPreviewContent((res as any)?.content || (res as any)?.article_content || '');
    } finally {
      if (previewRequestRef.current === requestId) setPreviewLoading(false);
    }
  };

  const restore = async (v: ArticleVersionRow) => {
    if (!articleId) return;
    setRestoringId(v.versionId);
    try {
      const res = await restoreVersion('article', articleId, String(v.versionId), {
        status: v.versionStatus || 'draft',
      });
      if (res?.success === false) return;
      setConfirmingId(null);
      setPreview(null);
      setPreviewContent('');
      await load();
      onRestored?.();
    } finally {
      setRestoringId(null);
    }
  };

  const fmtDate = (d?: string | null) => {
    if (!d) return '—';
    try {
      return new Date(d).toLocaleString();
    } catch {
      return d;
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent
        className="bg-[var(--db-surface)] border-[var(--db-border)] text-[var(--db-text)] max-w-2xl"
        data-testid="article-versions-modal"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <History size={16} className="text-[var(--db-accent)]" />
            Version History{articleName ? ` — ${articleName}` : ''}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
          {loading ? (
            <div className="flex items-center justify-center py-8 text-[var(--db-text3)]">
              <Loader2 size={18} className="animate-spin mr-2" /> Loading versions…
            </div>
          ) : versions.length === 0 ? (
            <div className="text-center py-8 text-sm text-[var(--db-text3)]" data-testid="article-versions-empty">
              No versions yet. Save or publish this article to create one.
            </div>
          ) : (
            versions.map((v) => (
              <div
                key={v.versionId}
                className="p-3 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] flex items-center gap-3"
                data-testid="article-version-row"
              >
                <div className="shrink-0 w-10 h-10 rounded-md bg-[var(--db-surface3)] flex items-center justify-center font-bold text-sm">
                  V{v.versionNumber}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm truncate">{v.articleName || articleName || '—'}</span>
                    <span
                      className="text-[9px] px-1.5 py-0.5 rounded-full uppercase font-bold border shrink-0"
                      style={
                        v.versionStatus === 'published'
                          ? { color: 'var(--db-green, #22c55e)', borderColor: 'var(--db-green, #22c55e)', background: 'rgba(34,197,94,0.1)' }
                          : { color: 'var(--db-text3)', borderColor: 'var(--db-border2)', background: 'transparent' }
                      }
                      data-testid="version-status-chip"
                    >
                      {v.versionStatus || 'draft'}
                    </span>
                  </div>
                  <div className="text-xs text-[var(--db-text3)] mt-0.5">{fmtDate(v.createdDate)}</div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => togglePreview(v)}
                    className="p-1.5 rounded hover:bg-[var(--db-surface3)] text-[var(--db-text2)]"
                    title="Preview snapshot"
                    data-testid="version-preview-btn"
                  >
                    <Eye size={14} />
                  </button>
                  {confirmingId === v.versionId ? (
                    <>
                      <button
                        onClick={() => restore(v)}
                        disabled={restoringId !== null}
                        className="px-2 py-1 rounded text-xs font-semibold bg-[var(--db-accent)] text-[var(--db-bg)] disabled:opacity-50"
                        data-testid="version-restore-confirm-btn"
                      >
                        {restoringId === v.versionId ? 'Restoring…' : 'Confirm restore'}
                      </button>
                      <button
                        onClick={() => setConfirmingId(null)}
                        disabled={restoringId !== null}
                        className="px-1.5 py-1 rounded text-xs text-[var(--db-text3)] hover:text-[var(--db-text)] disabled:opacity-50"
                        data-testid="version-restore-cancel-btn"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() => setConfirmingId(v.versionId)}
                      disabled={restoringId !== null}
                      className="p-1.5 rounded hover:bg-[var(--db-surface3)] text-[var(--db-text2)] disabled:opacity-50"
                      title="Restore this version"
                      data-testid="version-restore-btn"
                    >
                      <RotateCcw size={14} />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}

          {preview && (
            <div
              className="p-4 rounded-lg border border-[var(--db-accent)]/40 bg-[var(--db-surface2)] space-y-2"
              data-testid="version-preview-panel"
            >
              <div className="text-xs font-bold uppercase tracking-widest text-[var(--db-accent)]">
                Snapshot Preview — V{preview.versionNumber} ({preview.versionStatus || 'draft'})
              </div>
              {previewLoading ? (
                <div className="flex items-center py-4 text-sm text-[var(--db-text3)]">
                  <Loader2 size={16} className="animate-spin mr-2" /> Loading snapshot…
                </div>
              ) : (
                <div
                  className="prose prose-invert max-w-none text-sm max-h-[40vh] overflow-y-auto"
                  data-testid="version-preview-content"
                  dangerouslySetInnerHTML={{ __html: previewContent || '<p>No content in this version.</p>' }}
                />
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
