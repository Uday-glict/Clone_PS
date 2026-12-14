import React, { useCallback, useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { knowledgeHubService } from '@/services/knowledgeHubService';
import { toast } from 'sonner';
import { Bell, Loader2, MessageSquare, Star, ThumbsUp } from 'lucide-react';

export type EngagementFocus = 'rating' | 'feedback';

interface FeedbackRow {
  feedbackId: string;
  userId: string;
  userName?: string | null;
  rating?: number | null;
  comment?: string | null;
  createdAt?: string | null;
}

interface EngagementPayload {
  favorites: number;
  followers: number;
  ratingCount: number;
  avgRating: number | null;
  feedbackCount: number;
  mine: { isFavorite: boolean; isFollowing: boolean; rating: number | null };
  feedback: FeedbackRow[];
}

const EMPTY: EngagementPayload = {
  favorites: 0,
  followers: 0,
  ratingCount: 0,
  avgRating: null,
  feedbackCount: 0,
  mine: { isFavorite: false, isFollowing: false, rating: null },
  feedback: [],
};

function Stars({
  value,
  onChange,
  readOnly,
}: {
  value: number | null;
  onChange?: (next: number) => void;
  readOnly?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          disabled={readOnly}
          data-testid={`rating-star-${star}`}
          aria-label={`${star} star${star === 1 ? '' : 's'}`}
          onClick={() => onChange?.(star)}
          className={readOnly ? 'cursor-default' : 'cursor-pointer'}
        >
          <Star
            size={15}
            className={star <= (value ?? 0) ? 'fill-amber-400 text-amber-400' : 'text-[var(--db-text3)]'}
          />
        </button>
      ))}
    </span>
  );
}

export function ArticleEngagementDialog({
  open,
  onClose,
  articleId,
  articleName,
  userId,
  focus = 'rating',
}: {
  open: boolean;
  onClose: () => void;
  articleId: string | null;
  articleName?: string;
  userId?: string;
  focus?: EngagementFocus;
}) {
  const [data, setData] = useState<EngagementPayload>(EMPTY);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [comment, setComment] = useState('');
  const [feedbackRating, setFeedbackRating] = useState<number | null>(null);

  const load = useCallback(async () => {
    if (!articleId) return;
    setLoading(true);
    try {
      const res: any = await knowledgeHubService.getArticleEngagement(articleId, userId);
      const payload = res?.mine ? res : res?.data ?? res;
      setData({ ...EMPTY, ...(payload ?? {}), mine: { ...EMPTY.mine, ...(payload?.mine ?? {}) } });
    } catch (err: any) {
      toast.error(err?.message || 'Could not load engagement');
    } finally {
      setLoading(false);
    }
  }, [articleId, userId]);

  useEffect(() => {
    if (!open || !articleId) return;
    setComment('');
    setFeedbackRating(null);
    void load();
  }, [open, articleId, load]);

  const patch = async (payload: { isFavorite?: boolean; isFollowing?: boolean; rating?: number | null }) => {
    if (!articleId || !userId) return;
    setSaving(true);
    try {
      const res: any = await knowledgeHubService.updateArticleEngagement(articleId, { userId, ...payload });
      const next = res?.mine ? res : res?.data ?? res;
      if (next) {
        setData((prev) => ({ ...prev, ...next, mine: { ...prev.mine, ...(next.mine ?? {}) } }));
      } else {
        await load();
      }
    } catch (err: any) {
      toast.error(err?.message || 'Could not update');
    } finally {
      setSaving(false);
    }
  };

  const submitFeedback = async () => {
    if (!articleId || !userId) return;
    if (!comment.trim() && feedbackRating == null) {
      toast.error('Add a rating or a comment');
      return;
    }
    setSaving(true);
    try {
      const res: any = await knowledgeHubService.addArticleFeedback(articleId, {
        userId,
        rating: feedbackRating,
        comment: comment.trim() || null,
      });
      const next = res?.mine ? res : res?.data ?? res;
      if (next) {
        setData({ ...EMPTY, ...next, mine: { ...EMPTY.mine, ...(next.mine ?? {}) } });
      } else {
        await load();
      }
      setComment('');
      setFeedbackRating(null);
      toast.success('Feedback saved');
    } catch (err: any) {
      toast.error(err?.message || 'Could not save feedback');
    } finally {
      setSaving(false);
    }
  };

  const fmt = (value?: string | null) => {
    if (!value) return '';
    try {
      return new Date(value).toLocaleString();
    } catch {
      return value;
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogContent
        className="max-w-lg bg-[var(--db-surface)] border-[var(--db-border)] text-[var(--db-text)]"
        data-testid="engagement-dialog"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Star size={16} className="text-[var(--db-accent)]" />
            {focus === 'feedback' ? 'Feedback' : 'Rating'}
            {articleName && (
              <span className="max-w-[16rem] truncate text-xs font-normal text-[var(--db-text3)]">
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
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={saving || !userId}
                data-testid="engagement-favorite"
                onClick={() => void patch({ isFavorite: !data.mine.isFavorite })}
                className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] disabled:opacity-60 ${
                  data.mine.isFavorite
                    ? 'border-amber-400/50 bg-amber-400/10 text-amber-300'
                    : 'border-[var(--db-border)] text-[var(--db-text2)]'
                }`}
              >
                <Star size={12} className={data.mine.isFavorite ? 'fill-amber-300' : ''} />
                {data.mine.isFavorite ? 'Favorited' : 'Favorite'}
                <span className="text-[10px] text-[var(--db-text3)]">{data.favorites}</span>
              </button>
              <button
                type="button"
                disabled={saving || !userId}
                data-testid="engagement-follow"
                onClick={() => void patch({ isFollowing: !data.mine.isFollowing })}
                className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] disabled:opacity-60 ${
                  data.mine.isFollowing
                    ? 'border-sky-400/50 bg-sky-400/10 text-sky-300'
                    : 'border-[var(--db-border)] text-[var(--db-text2)]'
                }`}
              >
                <Bell size={12} />
                {data.mine.isFollowing ? 'Following' : 'Follow'}
                <span className="text-[10px] text-[var(--db-text3)]">{data.followers}</span>
              </button>
            </div>

            <div className="rounded-lg border border-[var(--db-border)] bg-[var(--db-surface2)] px-2.5 py-2">
              <div className="flex items-center gap-2">
                <Stars
                  value={data.mine.rating}
                  onChange={(rating) => void patch({ rating })}
                  readOnly={saving || !userId}
                />
                <span className="text-[11px] text-[var(--db-text3)]" data-testid="engagement-rating-summary">
                  {data.avgRating != null ? `${data.avgRating} avg` : 'No ratings'} · {data.ratingCount} rating
                  {data.ratingCount === 1 ? '' : 's'}
                </span>
                {data.mine.rating != null && (
                  <button
                    type="button"
                    onClick={() => void patch({ rating: null })}
                    className="ml-auto text-[10px] text-[var(--db-text3)] underline hover:text-[var(--db-text)]"
                  >
                    Clear my rating
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2 rounded-lg border border-[var(--db-border)] bg-[var(--db-surface2)] px-2.5 py-2">
              <div className="flex items-center gap-2 text-[11px] text-[var(--db-text2)]">
                <MessageSquare size={12} /> Share feedback
              </div>
              <div className="flex items-center gap-2">
                <Stars value={feedbackRating} onChange={setFeedbackRating} readOnly={saving} />
                <span className="text-[10px] text-[var(--db-text3)]">optional</span>
              </div>
              <textarea
                data-testid="feedback-input"
                value={comment}
                rows={2}
                onChange={(e) => setComment(e.target.value)}
                placeholder="What worked, what didn’t?"
                className="w-full resize-none rounded-md border border-[var(--db-border)] bg-[var(--db-bg)] px-2 py-1.5 text-xs text-[var(--db-text)] outline-none focus:border-[var(--db-accent)]"
              />
              <button
                type="button"
                data-testid="feedback-submit"
                disabled={saving || !userId}
                onClick={() => void submitFeedback()}
                className="inline-flex items-center gap-1.5 rounded-md bg-[var(--db-accent)] px-3 py-1 text-[11px] font-medium text-white disabled:opacity-60"
              >
                {saving ? <Loader2 size={12} className="animate-spin" /> : <ThumbsUp size={12} />}
                Submit feedback
              </button>
            </div>

            <div className="space-y-1.5">
              <p className="text-[10px] uppercase tracking-wide text-[var(--db-text3)]">
                {data.feedbackCount} feedback entr{data.feedbackCount === 1 ? 'y' : 'ies'}
              </p>
              <div className="max-h-[28vh] space-y-1.5 overflow-y-auto pr-1">
                {data.feedback.length === 0 ? (
                  <p className="text-[11px] text-[var(--db-text3)]">No feedback yet.</p>
                ) : (
                  data.feedback.map((row) => (
                    <div
                      key={row.feedbackId}
                      data-testid="feedback-row"
                      className="rounded-md border border-[var(--db-border)] bg-[var(--db-bg)] px-2.5 py-1.5"
                    >
                      <div className="flex items-center gap-2 text-[10px] text-[var(--db-text3)]">
                        <span className="text-[var(--db-text2)]">{row.userName || 'Unknown user'}</span>
                        {row.rating != null && <Stars value={row.rating} readOnly />}
                        <span className="ml-auto">{fmt(row.createdAt)}</span>
                      </div>
                      {row.comment && (
                        <p className="mt-0.5 text-[11px] text-[var(--db-text)]">{row.comment}</p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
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

export default ArticleEngagementDialog;
