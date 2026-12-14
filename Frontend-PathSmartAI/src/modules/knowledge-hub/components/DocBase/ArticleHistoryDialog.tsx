import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { knowledgeHubService } from '@/services/knowledgeHubService';
import { toast } from 'sonner';
import {
  ArrowRightLeft,
  Clock,
  Eye,
  History,
  Loader2,
  RotateCcw,
  X,
} from 'lucide-react';

export type HistoryFocus = 'revisions' | 'compare';

interface VersionRow {
  versionId: string;
  versionNumber: number;
  versionStatus?: string | null;
  createdDate?: string | null;
  contentType?: string | null;
  content?: string | null;
}

interface DiffRow {
  type: 'same' | 'add' | 'del';
  text: string;
}

// Rendering tens of thousands of diff lines freezes the dialog; the summary
// still reports the true totals.
const DIFF_RENDER_LIMIT = 800;

/** Block-level HTML becomes line breaks, then tags are stripped. */
export function htmlToDiffLines(html: string): string[] {
  if (!html) return [];
  const withBreaks = html
    .replace(/<\s*(br|\/p|\/div|\/h[1-6]|\/li|\/tr|\/table|\/ul|\/ol|\/blockquote)\s*>/gi, '\n')
    .replace(/<\s*(p|div|h[1-6]|li|tr|table|ul|ol|blockquote)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
  return withBreaks
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line, index, all) => line.length > 0 || (index > 0 && all[index - 1].length > 0))
    .slice(0, 4000);
}

/** Line-level LCS diff — enough to review content edits. */
export function diffLines(before: string[], after: string[]): DiffRow[] {
  const n = before.length;
  const m = after.length;
  // Guard the O(n*m) table so a pathological document cannot freeze the tab.
  if (n * m > 4_000_000) {
    return [
      ...before.map((text) => ({ type: 'del' as const, text })),
      ...after.map((text) => ({ type: 'add' as const, text })),
    ];
  }
  const table: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      table[i][j] =
        before[i] === after[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const rows: DiffRow[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (before[i] === after[j]) {
      rows.push({ type: 'same', text: before[i] });
      i += 1;
      j += 1;
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      rows.push({ type: 'del', text: before[i] });
      i += 1;
    } else {
      rows.push({ type: 'add', text: after[j] });
      j += 1;
    }
  }
  while (i < n) {
    rows.push({ type: 'del', text: before[i] });
    i += 1;
  }
  while (j < m) {
    rows.push({ type: 'add', text: after[j] });
    j += 1;
  }
  return rows;
}

export function ArticleHistoryDialog({
  open,
  onClose,
  articleId,
  articleName,
  focus = 'revisions',
  userId,
  onRestored,
}: {
  open: boolean;
  onClose: () => void;
  articleId: string | null;
  articleName?: string;
  focus?: HistoryFocus;
  userId?: string;
  onRestored?: () => void;
}) {
  const [tab, setTab] = useState<HistoryFocus>(focus);
  const [versions, setVersions] = useState<VersionRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ versionNumber: number; content: string } | null>(null);
  const [leftId, setLeftId] = useState<string>('');
  const [rightId, setRightId] = useState<string>('');
  const [diff, setDiff] = useState<{ rows: DiffRow[]; added: number; removed: number } | null>(null);
  const [diffLoading, setDiffLoading] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const requestRef = useRef(0);

  const load = useCallback(async () => {
    if (!articleId) return;
    const requestId = ++requestRef.current;
    setLoading(true);
    setError(null);
    try {
      const res: any = await knowledgeHubService.getArticleVersions(articleId);
      if (requestRef.current !== requestId) return;
      const rows = Array.isArray(res) ? res : res?.versions ?? res?.data?.versions ?? [];
      const list: VersionRow[] = (Array.isArray(rows) ? rows : []).map((v: any) => ({
        versionId: String(v.versionId ?? v.version_id ?? ''),
        versionNumber: Number(v.versionNumber ?? v.version_number ?? 0),
        versionStatus: v.versionStatus ?? v.version_status ?? null,
        createdDate: v.createdDate ?? v.created_date ?? null,
        contentType: v.contentType ?? v.article_content_type ?? null,
      }));
      list.sort((a, b) => b.versionNumber - a.versionNumber);
      setVersions(list);
    } catch (err: any) {
      if (requestRef.current !== requestId) return;
      setError(err?.message || 'Could not load versions.');
    } finally {
      if (requestRef.current === requestId) setLoading(false);
    }
  }, [articleId]);

  useEffect(() => {
    if (!open || !articleId) return;
    setTab(focus);
    setVersions([]);
    setPreview(null);
    setDiff(null);
    setLeftId('');
    setRightId('');
    void load();
  }, [open, articleId, focus, load]);

  useEffect(() => {
    if (versions.length < 2) return;
    setLeftId((prev) => prev || versions[versions.length - 1].versionId);
    setRightId((prev) => prev || versions[0].versionId);
  }, [versions]);

  const fetchContent = useCallback(
    async (version: VersionRow) => {
      if (!articleId) return '';
      const res: any = await knowledgeHubService.getArticleVersionDetails(
        articleId,
        version.versionId,
        version.versionStatus || 'draft'
      );
      return String(res?.content ?? res?.article_content ?? res?.data?.content ?? '');
    },
    [articleId]
  );

  const computeDiff = useCallback(async () => {
    const left = versions.find((v) => v.versionId === leftId);
    const right = versions.find((v) => v.versionId === rightId);
    if (!left || !right) return;
    setDiffLoading(true);
    try {
      const [leftHtml, rightHtml] = await Promise.all([fetchContent(left), fetchContent(right)]);
      const rows = diffLines(htmlToDiffLines(leftHtml), htmlToDiffLines(rightHtml));
      setDiff({
        rows,
        added: rows.filter((r) => r.type === 'add').length,
        removed: rows.filter((r) => r.type === 'del').length,
      });
    } catch (err: any) {
      toast.error(err?.message || 'Could not compare these versions');
    } finally {
      setDiffLoading(false);
    }
  }, [versions, leftId, rightId, fetchContent]);

  const openPreview = async (version: VersionRow) => {
    if (preview?.versionNumber === version.versionNumber) {
      setPreview(null);
      return;
    }
    try {
      const html = await fetchContent(version);
      setPreview({ versionNumber: version.versionNumber, content: html });
    } catch (err: any) {
      toast.error(err?.message || 'Could not load this revision');
    }
  };

  const restore = async (version: VersionRow) => {
    if (!articleId || !userId) return;
    setRestoringId(version.versionId);
    try {
      const res: any = await knowledgeHubService.restoreArticleVersion(articleId, version.versionId, {
        status: version.versionStatus || 'draft',
        userId,
      });
      if (res?.success === false) return;
      toast.success(`Restored version ${version.versionNumber}`);
      setPreview(null);
      await load();
      onRestored?.();
    } catch (err: any) {
      toast.error(err?.message || 'Restore failed');
    } finally {
      setRestoringId(null);
    }
  };

  const fmt = (value?: string | null) => {
    if (!value) return '—';
    try {
      return new Date(value).toLocaleString();
    } catch {
      return value;
    }
  };

  const compareSummary = useMemo(() => {
    if (!diff) return null;
    const base = `${diff.added} added · ${diff.removed} removed`;
    return diff.rows.length > DIFF_RENDER_LIMIT
      ? `${base} · showing first ${DIFF_RENDER_LIMIT} of ${diff.rows.length} lines`
      : base;
  }, [diff]);

  const visibleDiffRows = useMemo(
    () => (diff ? diff.rows.slice(0, DIFF_RENDER_LIMIT) : []),
    [diff]
  );

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogContent
        className="max-w-4xl bg-[var(--db-surface)] border-[var(--db-border)] text-[var(--db-text)]"
        data-testid="history-dialog"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <History size={16} className="text-[var(--db-accent)]" />
            {tab === 'compare' ? 'Compare versions' : 'Revision history'}
            {articleName && (
              <span className="max-w-[16rem] truncate text-xs font-normal text-[var(--db-text3)]">
                · {articleName}
              </span>
            )}
          </DialogTitle>
        </DialogHeader>

        <div className="flex items-center gap-1 border-b border-[var(--db-border)] pb-2">
          {[
            { id: 'revisions' as const, label: 'Revisions' },
            { id: 'compare' as const, label: 'Compare' },
          ].map((entry) => (
            <button
              key={entry.id}
              type="button"
              data-testid={`history-tab-${entry.id}`}
              onClick={() => setTab(entry.id)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${
                tab === entry.id
                  ? 'bg-[var(--db-accent)]/15 text-[var(--db-accent)]'
                  : 'text-[var(--db-text3)] hover:bg-[var(--db-surface2)]'
              }`}
            >
              {entry.label}
            </button>
          ))}
          {versions.length > 0 && (
            <span className="ml-auto text-[10px] text-[var(--db-text3)]">
              {versions.length} saved version{versions.length === 1 ? '' : 's'}
            </span>
          )}
        </div>

        {loading && (
          <div className="flex items-center justify-center gap-2 py-10 text-xs text-[var(--db-text3)]">
            <Loader2 size={14} className="animate-spin" /> Loading versions…
          </div>
        )}

        {!loading && error && (
          <div className="py-8 text-center text-xs text-red-400">{error}</div>
        )}

        {!loading && !error && versions.length === 0 && (
          <div className="py-8 text-center text-xs text-[var(--db-text3)]" data-testid="history-empty">
            No versions yet. Save or publish this article to create one.
          </div>
        )}

        {!loading && !error && versions.length > 0 && tab === 'revisions' && (
          <div className="max-h-[58vh] space-y-1.5 overflow-y-auto pr-1">
            {versions.map((version) => (
              <div
                key={version.versionId}
                data-testid="history-version-row"
                className="rounded-lg border border-[var(--db-border)] bg-[var(--db-surface2)] px-2.5 py-2"
              >
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold">v{version.versionNumber}</span>
                  {version.versionStatus && (
                    <span className="rounded-sm border border-[var(--db-border)] px-1 text-[9px] uppercase text-[var(--db-text3)]">
                      {version.versionStatus}
                    </span>
                  )}
                  <span className="flex items-center gap-1 text-[10px] text-[var(--db-text3)]">
                    <Clock size={10} /> {fmt(version.createdDate)}
                  </span>
                  <div className="ml-auto flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void openPreview(version)}
                      className="inline-flex items-center gap-1 rounded border border-[var(--db-border)] px-2 py-0.5 text-[10px] text-[var(--db-text2)] hover:bg-[var(--db-surface)]"
                    >
                      {preview?.versionNumber === version.versionNumber ? <X size={10} /> : <Eye size={10} />}
                      {preview?.versionNumber === version.versionNumber ? 'Hide' : 'View'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLeftId(version.versionId);
                        setTab('compare');
                      }}
                      className="inline-flex items-center gap-1 rounded border border-[var(--db-border)] px-2 py-0.5 text-[10px] text-[var(--db-text2)] hover:bg-[var(--db-surface)]"
                    >
                      <ArrowRightLeft size={10} /> Compare
                    </button>
                    {userId && (
                      <button
                        type="button"
                        disabled={restoringId === version.versionId}
                        onClick={() => void restore(version)}
                        className="inline-flex items-center gap-1 rounded bg-[var(--db-accent)] px-2 py-0.5 text-[10px] text-white disabled:opacity-60"
                      >
                        {restoringId === version.versionId ? (
                          <Loader2 size={10} className="animate-spin" />
                        ) : (
                          <RotateCcw size={10} />
                        )}
                        Restore
                      </button>
                    )}
                  </div>
                </div>
                {preview?.versionNumber === version.versionNumber && (
                  <div
                    data-testid="history-preview"
                    className="mt-2 max-h-48 overflow-y-auto rounded border border-[var(--db-border)] bg-[var(--db-bg)] p-2 text-[11px] leading-relaxed text-[var(--db-text2)]"
                    dangerouslySetInnerHTML={{ __html: preview.content || '<em>Empty version</em>' }}
                  />
                )}
              </div>
            ))}
          </div>
        )}

        {!loading && !error && versions.length > 0 && tab === 'compare' && (
          <div className="space-y-2">
            <div className="flex items-end gap-2">
              <label className="flex-1 space-y-1">
                <span className="text-[10px] uppercase tracking-wide text-[var(--db-text3)]">Before</span>
                <select
                  data-testid="history-compare-left"
                  value={leftId}
                  onChange={(e) => setLeftId(e.target.value)}
                  className="w-full rounded-md border border-[var(--db-border)] bg-[var(--db-bg)] px-2 py-1 text-xs text-[var(--db-text)]"
                >
                  {versions.map((v) => (
                    <option key={v.versionId} value={v.versionId}>
                      v{v.versionNumber} · {fmt(v.createdDate)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex-1 space-y-1">
                <span className="text-[10px] uppercase tracking-wide text-[var(--db-text3)]">After</span>
                <select
                  data-testid="history-compare-right"
                  value={rightId}
                  onChange={(e) => setRightId(e.target.value)}
                  className="w-full rounded-md border border-[var(--db-border)] bg-[var(--db-bg)] px-2 py-1 text-xs text-[var(--db-text)]"
                >
                  {versions.map((v) => (
                    <option key={v.versionId} value={v.versionId}>
                      v{v.versionNumber} · {fmt(v.createdDate)}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                data-testid="history-compare-run"
                disabled={diffLoading || !leftId || !rightId}
                onClick={() => void computeDiff()}
                className="inline-flex items-center gap-1.5 rounded-md bg-[var(--db-accent)] px-3 py-1 text-[11px] font-medium text-white disabled:opacity-60"
              >
                {diffLoading ? <Loader2 size={12} className="animate-spin" /> : <ArrowRightLeft size={12} />}
                Compare
              </button>
            </div>

            {compareSummary && (
              <p data-testid="history-diff-summary" className="text-[11px] text-[var(--db-text3)]">
                {compareSummary}
              </p>
            )}

            {diff && (
              <div
                data-testid="history-diff"
                className="max-h-[46vh] overflow-y-auto rounded-lg border border-[var(--db-border)] bg-[var(--db-bg)] p-2 font-mono text-[11px] leading-relaxed"
              >
                {visibleDiffRows.map((row, index) => (
                  <div
                    key={`${row.type}-${index}`}
                    className={
                      row.type === 'add'
                        ? 'bg-emerald-500/10 text-emerald-300'
                        : row.type === 'del'
                          ? 'bg-rose-500/10 text-rose-300'
                          : 'text-[var(--db-text2)]'
                    }
                  >
                    <span className="mr-1 select-none opacity-60">
                      {row.type === 'add' ? '+' : row.type === 'del' ? '-' : ' '}
                    </span>
                    {row.text}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-end border-t border-[var(--db-border)] pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[var(--db-border)] px-2.5 py-1 text-[11px] text-[var(--db-text2)] hover:bg-[var(--db-surface2)]"
          >
            Close
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default ArticleHistoryDialog;
