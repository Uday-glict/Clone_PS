import React, { useCallback, useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { knowledgeHubService } from '@/services/knowledgeHubService';
import { toast } from 'sonner';
import { Calendar, Loader2 } from 'lucide-react';

/** Date -> value accepted by <input type="datetime-local"> in local time. */
function toLocalInput(value: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}T${pad(
    value.getHours()
  )}:${pad(value.getMinutes())}`;
}

export function SchedulePublishDialog({
  open,
  onClose,
  articleId,
  articleName,
  userId,
  onScheduled,
}: {
  open: boolean;
  onClose: () => void;
  articleId: string | null;
  articleName?: string;
  userId?: string;
  onScheduled?: () => void;
}) {
  const [value, setValue] = useState('');
  const [current, setCurrent] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!articleId) return;
    setLoading(true);
    try {
      const res: any = await knowledgeHubService.getArticleMetadata(articleId);
      const payload = res?.metadata ? res : res?.data ?? res;
      const scheduledAt = payload?.scheduledAt ?? null;
      setCurrent(scheduledAt);
      setValue(scheduledAt ? toLocalInput(new Date(scheduledAt)) : toLocalInput(new Date(Date.now() + 60 * 60 * 1000)));
    } catch (err: any) {
      toast.error(err?.message || 'Could not load the schedule');
    } finally {
      setLoading(false);
    }
  }, [articleId]);

  useEffect(() => {
    if (!open || !articleId) return;
    setValue('');
    setCurrent(null);
    void load();
  }, [open, articleId, load]);

  const save = async (scheduledAt: string | null) => {
    if (!articleId || !userId) {
      toast.error('Sign in to schedule publishing');
      return;
    }
    setSaving(true);
    try {
      await knowledgeHubService.setArticleSchedule(articleId, { userId, scheduledAt });
      toast.success(scheduledAt ? 'Publication scheduled' : 'Schedule cancelled');
      onScheduled?.();
      onClose();
    } catch (err: any) {
      toast.error(err?.message || 'Could not update the schedule');
    } finally {
      setSaving(false);
    }
  };

  const fmt = (value?: string | null) => {
    if (!value) return null;
    try {
      return new Date(value).toLocaleString();
    } catch {
      return value;
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && !saving) onClose(); }}>
      <DialogContent
        className="max-w-md bg-[var(--db-surface)] border-[var(--db-border)] text-[var(--db-text)]"
        data-testid="schedule-dialog"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Calendar size={16} className="text-[var(--db-accent)]" />
            Schedule publish
            {articleName && (
              <span className="max-w-[14rem] truncate text-xs font-normal text-[var(--db-text3)]">
                · {articleName}
              </span>
            )}
          </DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-[var(--db-text3)]">
            <Loader2 size={14} className="animate-spin" /> Loading…
          </div>
        ) : (
          <div className="space-y-3">
            {current && (
              <p className="rounded-md border border-[var(--db-accent)]/40 bg-[var(--db-accent)]/10 px-2.5 py-1.5 text-[11px] text-[var(--db-text2)]">
                Currently scheduled for <strong>{fmt(current)}</strong>
              </p>
            )}
            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--db-text2)]">Publish at</span>
              <input
                type="datetime-local"
                data-testid="schedule-input"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className="w-full rounded-md border border-[var(--db-border)] bg-[var(--db-bg)] px-2.5 py-1.5 text-xs text-[var(--db-text)] outline-none focus:border-[var(--db-accent)]"
              />
            </label>
            <p className="text-[10px] text-[var(--db-text3)]">
              The article stays in its current status until the time passes; the scheduler then publishes it.
            </p>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 border-t border-[var(--db-border)] pt-2">
          {current && (
            <button
              type="button"
              data-testid="schedule-cancel"
              disabled={saving}
              onClick={() => void save(null)}
              className="mr-auto rounded-md border border-[var(--db-border)] px-2.5 py-1 text-[11px] text-red-400 hover:bg-red-500/10 disabled:opacity-60"
            >
              Cancel schedule
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-md border border-[var(--db-border)] px-2.5 py-1 text-[11px] text-[var(--db-text2)] hover:bg-[var(--db-surface2)] disabled:opacity-60"
          >
            Close
          </button>
          <button
            type="button"
            data-testid="schedule-save"
            disabled={saving || loading || !value}
            onClick={() => void save(new Date(value).toISOString())}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--db-accent)] px-3 py-1 text-[11px] font-medium text-white disabled:opacity-60"
          >
            {saving && <Loader2 size={12} className="animate-spin" />}
            {current ? 'Update schedule' : 'Schedule'}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default SchedulePublishDialog;
