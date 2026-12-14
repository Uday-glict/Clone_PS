import type { TocEntry } from './readerTypes';

type ReaderTocProps = {
  entries: TocEntry[];
  activeId?: string | null;
  onSelect(entry: TocEntry): void;
};

/**
 * "In this article" — entries come from the article's own stored headings.
 * The column is rendered only when the article actually has headings.
 */
export function ReaderToc({ entries, activeId, onSelect }: ReaderTocProps) {
  if (entries.length === 0) return null;

  return (
    <div data-testid="viewer-toc">
      <div className="mb-4 text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)]">
        In this article
      </div>
      <nav className="max-h-[calc(100vh-220px)] space-y-1 overflow-y-auto pr-1 custom-scrollbar">
        {entries.map((entry) => {
          const active = activeId === entry.id;
          const indent =
            entry.level >= 4 ? 'pl-7' : entry.level === 3 ? 'pl-4' : 'pl-2.5';
          return (
            <button
              key={entry.id}
              onClick={() => onSelect(entry)}
              data-testid="viewer-toc-item"
              data-id={entry.id}
              title={entry.text}
              className={`block w-full border-l-2 py-1 text-left text-[13px] leading-snug transition-colors ${indent} ${
                active
                  ? 'border-[var(--db-accent)] font-medium text-[var(--db-accent)]'
                  : 'border-transparent text-[var(--db-text2)] hover:border-[var(--db-border2)] hover:text-[var(--db-text)]'
              }`}
            >
              {entry.text}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
