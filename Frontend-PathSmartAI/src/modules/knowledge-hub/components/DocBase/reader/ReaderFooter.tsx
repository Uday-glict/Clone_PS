import { useState } from 'react';
import { ChevronLeft, ChevronRight, Send, ThumbsDown, ThumbsUp } from 'lucide-react';

type ReaderFooterProps = {
  prev: { id: string; name: string } | null;
  next: { id: string; name: string } | null;
  onSelect(id: string): void;
  /** Feedback is only offered to a signed-in reader. */
  showActions: boolean;
  feedbackSent: boolean;
  feedbackBusy: boolean;
  onFeedback(rating: 1 | 5, comment?: string): void;
};

export function ReaderFooter({
  prev,
  next,
  onSelect,
  showActions,
  feedbackSent,
  feedbackBusy,
  onFeedback,
}: ReaderFooterProps) {
  const [rating, setRating] = useState<1 | 5 | null>(null);
  const [comment, setComment] = useState('');

  const choose = (value: 1 | 5) => {
    if (feedbackBusy) return;
    setRating(value);
  };

  const submit = () => {
    if (!rating || feedbackBusy) return;
    onFeedback(rating, comment.trim() || undefined);
  };

  return (
    <footer data-testid="viewer-footer" className="mt-14">
      {showActions && (
        <div
          data-testid="reader-feedback"
          className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface2)] p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="text-sm font-medium text-[var(--db-text)]">
              {feedbackSent ? 'Thanks for the feedback.' : 'Was this article helpful?'}
            </div>
            {!feedbackSent && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => choose(5)}
                  disabled={feedbackBusy}
                  aria-pressed={rating === 5}
                  data-testid="reader-helpful-yes"
                  className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-colors disabled:opacity-50 ${
                    rating === 5
                      ? 'border-[var(--db-accent)] bg-[var(--db-accent)]/10 text-[var(--db-accent)]'
                      : 'border-[var(--db-border)] bg-[var(--db-bg)] text-[var(--db-text2)] hover:border-[var(--db-accent)] hover:text-[var(--db-accent)]'
                  }`}
                >
                  <ThumbsUp size={15} /> Yes
                </button>
                <button
                  type="button"
                  onClick={() => choose(1)}
                  disabled={feedbackBusy}
                  aria-pressed={rating === 1}
                  data-testid="reader-helpful-no"
                  className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-colors disabled:opacity-50 ${
                    rating === 1
                      ? 'border-red-400 bg-red-50 text-red-600'
                      : 'border-[var(--db-border)] bg-[var(--db-bg)] text-[var(--db-text2)] hover:border-red-400 hover:text-red-500'
                  }`}
                >
                  <ThumbsDown size={15} /> No
                </button>
              </div>
            )}
          </div>

          {!feedbackSent && rating && (
            <div className="mt-4 border-t border-[var(--db-border)] pt-4">
              <label
                htmlFor="reader-feedback-comment"
                className="mb-1.5 block text-[11px] font-bold uppercase tracking-widest text-[var(--db-text3)]"
              >
                Add a comment (optional)
              </label>
              <textarea
                id="reader-feedback-comment"
                data-testid="reader-feedback-comment"
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                rows={3}
                maxLength={2000}
                placeholder="Tell us what worked or what we should improve…"
                className="w-full resize-y rounded-lg border border-[var(--db-border)] bg-[var(--db-bg)] px-3 py-2 text-sm text-[var(--db-text)] outline-none transition focus:ring-2 focus:ring-[var(--db-accent)]"
              />
              <div className="mt-2 flex items-center justify-between gap-3">
                <span className="text-[11px] text-[var(--db-text3)]">{comment.length}/2000</span>
                <button
                  type="button"
                  onClick={submit}
                  disabled={feedbackBusy}
                  data-testid="reader-feedback-submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--db-accent)] px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  <Send size={13} /> Send feedback
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {(prev || next) && (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {prev ? (
            <button
              type="button"
              onClick={() => onSelect(prev.id)}
              data-testid="viewer-prev"
              className="group rounded-xl border border-[var(--db-border)] p-4 text-left transition-colors hover:border-[var(--db-accent)]"
            >
              <div className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)]">
                <ChevronLeft size={13} /> Previous
              </div>
              <div className="text-sm font-medium text-[var(--db-text)] transition-colors group-hover:text-[var(--db-accent)]">
                {prev.name}
              </div>
            </button>
          ) : (
            <div />
          )}
          {next ? (
            <button
              type="button"
              onClick={() => onSelect(next.id)}
              data-testid="viewer-next"
              className="group rounded-xl border border-[var(--db-border)] p-4 text-right transition-colors hover:border-[var(--db-accent)]"
            >
              <div className="mb-1 flex items-center justify-end gap-1 text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)]">
                Next <ChevronRight size={13} />
              </div>
              <div className="text-sm font-medium text-[var(--db-text)] transition-colors group-hover:text-[var(--db-accent)]">
                {next.name}
              </div>
            </button>
          ) : (
            <div />
          )}
        </div>
      )}
    </footer>
  );
}
