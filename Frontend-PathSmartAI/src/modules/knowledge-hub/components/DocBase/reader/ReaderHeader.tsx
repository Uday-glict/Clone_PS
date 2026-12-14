import React from 'react';
import {
  Bell,
  BellOff,
  Clock,
  Copy,
  FileDown,
  ListTree,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Pencil,
  Printer,
  Star,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { ReaderArticle } from './readerTypes';

type ReaderHeaderProps = {
  article: ReaderArticle;
  /** `Knowledge Hub / <category…>` — the last entry is the article's category. */
  breadcrumb: string[];
  canEdit: boolean;
  onEdit(): void;
  favoriteBusy: boolean;
  onToggleFavorite(): void;
  /** Engagement actions are only offered to a signed-in reader. */
  showActions: boolean;
  isFavorite: boolean;
  followBusy: boolean;
  isFollowing: boolean;
  onToggleFollow(): void;
  onPrint(): void;
  onCopyLink(): void;
  onExportPdf(): void;
  exporting: boolean;
  focusMode: boolean;
  onToggleFocus(): void;
  onOpenToc(): void;
  showTocButton: boolean;
};

const initials = (name: string): string =>
  name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

const formatDate = (value: string | null): string | null => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
};

const iconButton =
  'inline-flex h-9 w-9 items-center justify-center rounded-md border border-[var(--db-border)] text-[var(--db-text2)] transition-colors hover:border-[var(--db-accent)] hover:text-[var(--db-accent)] disabled:opacity-50';

export function ReaderHeader({
  article,
  breadcrumb,
  canEdit,
  onEdit,
  favoriteBusy,
  onToggleFavorite,
  showActions,
  isFavorite,
  followBusy,
  isFollowing,
  onToggleFollow,
  onPrint,
  onCopyLink,
  onExportPdf,
  exporting,
  focusMode,
  onToggleFocus,
  onOpenToc,
  showTocButton,
}: ReaderHeaderProps) {
  // breadcrumb = ['Knowledge Hub', ...path]; the eyebrow is the owning category.
  const categoryLabel = breadcrumb.length > 1 ? breadcrumb[breadcrumb.length - 1] : null;
  const updated = formatDate(article.updatedDate);
  const created = formatDate(article.createdDate ?? null);

  return (
    <header className="mb-8">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          {categoryLabel && (
            <div
              data-testid="reader-eyebrow"
              className="mb-2 text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--db-accent)]"
            >
              {categoryLabel}
            </div>
          )}
          <h1
            data-testid="reader-title"
            className="text-3xl font-bold leading-tight text-[var(--db-text)] md:text-[40px]"
            style={{ fontFamily: 'Sora, sans-serif' }}
          >
            {article.articleName}
          </h1>
        </div>

        <div data-testid="reader-actions" className="flex shrink-0 flex-wrap items-center justify-end gap-2">
          <span
            data-testid="reader-status"
            className="inline-flex h-7 items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700"
          >
            Published
          </span>
          {showActions && (
            <button
              type="button"
              onClick={onToggleFollow}
              disabled={followBusy}
              data-testid="reader-follow-toggle"
              aria-pressed={isFollowing}
              title={isFollowing ? 'Unfollow article' : 'Follow article'}
              className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-2.5 text-[11px] font-semibold transition-colors ${
                isFollowing
                  ? 'border-[var(--db-accent)] bg-[var(--db-accent)]/10 text-[var(--db-accent)]'
                  : 'border-[var(--db-border)] text-[var(--db-text2)] hover:border-[var(--db-accent)] hover:text-[var(--db-accent)]'
              } disabled:opacity-50`}
            >
              {isFollowing ? <BellOff size={14} /> : <Bell size={14} />}
              <span className="hidden sm:inline">{isFollowing ? 'Following' : 'Follow'}</span>
            </button>
          )}
          {showActions && (
            <button
              type="button"
              onClick={onToggleFavorite}
              disabled={favoriteBusy}
              data-testid="reader-favorite-toggle"
              aria-pressed={isFavorite}
              title={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
              className={`inline-flex h-9 w-9 items-center justify-center rounded-md border transition-colors ${
                isFavorite
                  ? 'border-[var(--db-accent)] bg-[var(--db-accent)]/10 text-[var(--db-accent)]'
                  : 'border-[var(--db-border)] text-[var(--db-text2)] hover:border-[var(--db-accent)] hover:text-[var(--db-accent)]'
              } disabled:opacity-50`}
            >
              <Star size={16} fill={isFavorite ? 'currentColor' : 'none'} />
            </button>
          )}
          <button
            type="button"
            onClick={onToggleFocus}
            data-testid="reader-focus-toggle"
            aria-pressed={focusMode}
            title={focusMode ? 'Exit focus mode' : 'Focus mode'}
            aria-label={focusMode ? 'Exit focus mode' : 'Focus mode'}
            className={iconButton}
          >
            {focusMode ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
          {showTocButton && (
            <button
              type="button"
              onClick={onOpenToc}
              data-testid="reader-toc-toggle"
              title="In this article"
              aria-label="In this article"
              className={`${iconButton} ${focusMode ? '' : 'xl:hidden'}`}
            >
              <ListTree size={16} />
            </button>
          )}
          <button
            type="button"
            onClick={onExportPdf}
            disabled={exporting}
            data-testid="reader-export-pdf"
            title="Export article as PDF"
            aria-label="Export article as PDF"
            className={iconButton}
          >
            <FileDown size={16} />
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={onEdit}
              data-testid="reader-edit"
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[var(--db-accent)] px-3 text-[11px] font-bold uppercase tracking-wider text-white transition-opacity hover:opacity-90"
            >
              <Pencil size={13} /> Edit article
            </button>
          )}
          <button
            type="button"
            onClick={onPrint}
            data-testid="reader-print"
            title="Print article"
            aria-label="Print article"
            className={iconButton}
          >
            <Printer size={16} />
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                data-testid="reader-more"
                title="More actions"
                aria-label="More actions"
                className={iconButton}
              >
                <MoreHorizontal size={16} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onClick={onCopyLink} data-testid="reader-copy-link">
                <Copy size={14} className="mr-2" /> Copy link
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onExportPdf} disabled={exporting} data-testid="reader-more-export">
                <FileDown size={14} className="mr-2" /> Export as PDF
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onPrint} data-testid="reader-more-print">
                <Printer size={14} className="mr-2" /> Print
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onEdit} disabled={!canEdit} data-testid="reader-more-edit">
                <Pencil size={14} className="mr-2" /> Edit article
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div
        data-testid="reader-meta"
        className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-[var(--db-text2)]"
      >
        {updated && (
          <span
            data-testid="reader-updated-pill"
            className="rounded bg-[#fde68a] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#92400e]"
          >
            Updated
          </span>
        )}
        {article.authorName && (
          <span className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--db-surface3)] text-[11px] font-bold text-[var(--db-text)]">
              {initials(article.authorName)}
            </span>
            <span data-testid="reader-author" className="font-medium text-[var(--db-text)]">
              {article.authorName}
            </span>
          </span>
        )}
        <span className="flex items-center gap-1.5">
          <Clock size={13} /> {article.readMinutes} min read
        </span>
        {updated && (
          <>
            <span className="h-1 w-1 rounded-full bg-[var(--db-text3)]" />
            <span data-testid="reader-updated">Updated {updated}</span>
          </>
        )}
        {created && (
          <>
            <span className="h-1 w-1 rounded-full bg-[var(--db-text3)]" />
            <span data-testid="reader-created">Published {created}</span>
          </>
        )}
      </div>

      {(article.summary || article.coverImageUrl) && (
        <div
          className={`mt-6 grid gap-5 rounded-xl border border-[var(--db-border)] bg-[var(--db-surface2)] p-5 ${
            article.coverImageUrl ? 'md:grid-cols-[minmax(0,1fr)_200px]' : ''
          }`}
        >
          {article.summary && (
            <div className="min-w-0">
              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-[var(--db-text)]">
                <span className="text-[var(--db-accent)]">✦</span> Article summary
              </div>
              <p
                data-testid="reader-summary"
                className="text-[15px] leading-[1.7] text-[var(--db-text2)]"
              >
                {article.summary}
              </p>
            </div>
          )}
          {article.coverImageUrl && (
            <img
              src={article.coverImageUrl}
              alt={article.articleName}
              data-testid="reader-cover"
              loading="lazy"
              className="h-[140px] w-full rounded-lg border border-[var(--db-border)] bg-[var(--db-surface)] object-contain md:h-full"
            />
          )}
        </div>
      )}
    </header>
  );
}
