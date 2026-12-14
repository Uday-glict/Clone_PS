import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { knowledgeHubService } from '@/services/knowledgeHubService';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  Heading1,
  Image as ImageIcon,
  Link2,
  Loader2,
  RefreshCw,
  Table2,
  XCircle,
} from 'lucide-react';

export type HealthFocus = 'health' | 'reading';

interface HealthCheck {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

interface HealthPayload {
  articleId: string;
  articleName: string;
  status?: string;
  isVisible?: boolean;
  contentSource?: string;
  modifiedAt?: string | null;
  publishedAt?: string | null;
  score: number;
  wordCount: number;
  readingMinutes: number;
  headingCount: number;
  maxHeadingDepth: number;
  emptyHeadings: number;
  imageCount: number;
  imagesMissingAlt: number;
  imagesMissingSource: number;
  tableCount: number;
  tablesMissingHeader: number;
  linkCount: number;
  emptyLinks: number;
  codeBlockCount: number;
  listCount: number;
  staleDays: number | null;
  checks: HealthCheck[];
}

interface NodeHealthDialogProps {
  open: boolean;
  onClose: () => void;
  articleId: string | null;
  articleName?: string;
  focus?: HealthFocus;
}

function scoreTone(score: number) {
  if (score >= 85) return { text: 'text-emerald-400', ring: 'ring-emerald-400/30', label: 'Healthy' };
  if (score >= 60) return { text: 'text-amber-400', ring: 'ring-amber-400/30', label: 'Needs attention' };
  return { text: 'text-rose-400', ring: 'ring-rose-400/30', label: 'Weak' };
}

function CheckIcon({ status }: { status: HealthCheck['status'] }) {
  if (status === 'pass') return <CheckCircle2 size={13} className="text-emerald-400" />;
  if (status === 'warn') return <AlertTriangle size={13} className="text-amber-400" />;
  return <XCircle size={13} className="text-rose-400" />;
}

export function NodeHealthDialog({
  open,
  onClose,
  articleId,
  articleName,
  focus = 'health',
}: NodeHealthDialogProps) {
  const [data, setData] = useState<HealthPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const requestRef = useRef(0);

  const load = useCallback(async () => {
    if (!articleId) return;
    const requestId = ++requestRef.current;
    setLoading(true);
    setError(null);
    try {
      const res: any = await knowledgeHubService.getArticleHealth(articleId);
      if (requestRef.current !== requestId) return;
      const payload = res?.checks ? res : res?.data ?? res;
      setData(payload as HealthPayload);
    } catch (err: any) {
      if (requestRef.current !== requestId) return;
      setError(err?.message || 'Could not analyse this article.');
    } finally {
      if (requestRef.current === requestId) setLoading(false);
    }
  }, [articleId]);

  useEffect(() => {
    if (!open || !articleId) return;
    setData(null);
    void load();
  }, [open, articleId, load]);

  const tone = scoreTone(data?.score ?? 0);

  const metrics = data
    ? [
        {
          id: 'words',
          icon: FileText,
          label: 'Words',
          value: data.wordCount.toLocaleString(),
        },
        {
          id: 'reading-time',
          icon: Clock,
          label: 'Reading time',
          value: `${data.readingMinutes} min`,
          highlight: focus === 'reading',
        },
        {
          id: 'headings',
          icon: Heading1,
          label: 'Headings',
          value: String(data.headingCount),
        },
        {
          id: 'images',
          icon: ImageIcon,
          label: 'Images',
          value: String(data.imageCount),
        },
        {
          id: 'tables',
          icon: Table2,
          label: 'Tables',
          value: String(data.tableCount),
        },
        {
          id: 'links',
          icon: Link2,
          label: 'Links',
          value: String(data.linkCount),
        },
      ]
    : [];

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent
        className="max-w-xl bg-[var(--db-surface)] border-[var(--db-border)] text-[var(--db-text)]"
        data-testid="health-dialog"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Clock size={16} className="text-[var(--db-accent)]" />
            {focus === 'reading' ? 'Reading time' : 'Content health'}
            {(data?.articleName || articleName) && (
              <span className="max-w-[16rem] truncate text-xs font-normal text-[var(--db-text3)]">
                · {data?.articleName || articleName}
              </span>
            )}
          </DialogTitle>
        </DialogHeader>

        {loading && (
          <div className="flex items-center justify-center gap-2 py-10 text-xs text-[var(--db-text3)]">
            <Loader2 size={14} className="animate-spin" />
            Analysing content…
          </div>
        )}

        {!loading && error && (
          <div className="py-8 text-center">
            <p className="text-xs text-red-400">{error}</p>
            <button
              type="button"
              onClick={() => void load()}
              className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-[var(--db-border)] px-2.5 py-1 text-[11px] text-[var(--db-text2)] hover:bg-[var(--db-surface2)]"
            >
              <RefreshCw size={12} />
              Try again
            </button>
          </div>
        )}

        {!loading && !error && data && (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div
                data-testid="health-score"
                className={`flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-full ring-2 ${tone.ring} ${tone.text}`}
              >
                <span className="text-xl font-semibold leading-none">{data.score}</span>
                <span className="text-[9px] uppercase tracking-wide opacity-80">score</span>
              </div>
              <div className="min-w-0">
                <p className={`text-sm font-medium ${tone.text}`}>{tone.label}</p>
                <p className="text-[11px] text-[var(--db-text3)]">
                  {data.contentSource ? `Analysed ${data.contentSource} content` : 'Analysed stored content'}
                  {data.modifiedAt ? ` · updated ${new Date(data.modifiedAt).toLocaleDateString()}` : ''}
                  {data.staleDays != null ? ` · ${data.staleDays}d since edit` : ''}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {metrics.map((metric) => {
                const Icon = metric.icon;
                return (
                  <div
                    key={metric.id}
                    data-testid={`health-metric-${metric.id}`}
                    className={`rounded-lg border px-2.5 py-2 ${
                      metric.highlight
                        ? 'border-[var(--db-accent)]/60 bg-[var(--db-accent)]/10'
                        : 'border-[var(--db-border)] bg-[var(--db-surface2)]'
                    }`}
                  >
                    <div className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-[var(--db-text3)]">
                      <Icon size={11} />
                      {metric.label}
                    </div>
                    <p className="mt-0.5 text-sm font-semibold text-[var(--db-text)]">
                      {metric.value}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="max-h-[32vh] space-y-1.5 overflow-y-auto border-t border-[var(--db-border)] pt-3">
              {data.checks.map((check) => (
                <div
                  key={check.id}
                  data-testid="health-check"
                  className="flex items-start gap-2 text-xs"
                >
                  <span className="mt-0.5">
                    <CheckIcon status={check.status} />
                  </span>
                  <div className="min-w-0">
                    <span className="text-[var(--db-text)]">{check.label}</span>
                    <span className="text-[var(--db-text3)]"> — {check.detail}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 border-t border-[var(--db-border)] pt-2">
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--db-border)] px-2.5 py-1 text-[11px] text-[var(--db-text2)] hover:bg-[var(--db-surface2)] disabled:opacity-60"
          >
            <RefreshCw size={12} />
            Re-run
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-[var(--db-accent)] px-3 py-1 text-[11px] font-medium text-white"
          >
            Close
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default NodeHealthDialog;
