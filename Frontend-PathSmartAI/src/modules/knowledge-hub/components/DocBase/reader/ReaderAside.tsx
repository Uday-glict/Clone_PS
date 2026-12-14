import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  FileText,
  Link2,
} from 'lucide-react';
import { ReaderToc } from './ReaderToc';
import type { ReaderFile, ReaderRelated, TocEntry } from './readerTypes';

type ReaderAsideProps = {
  files: ReaderFile[];
  tags: string[];
  related: ReaderRelated[];
  toc: TocEntry[];
  activeTocId?: string | null;
  onTocSelect(entry: TocEntry): void;
  onOpenRelated(id: string): void;
};

/**
 * Document360-style right pane: Files -> Tags -> Related articles -> In this
 * article. Every module renders only when the article really has that data.
 * The last module ("In this article") stays pinned so it never scrolls away
 * with a long Files list.
 */
function Module({
  title,
  count,
  testId,
  children,
  defaultOpen = true,
}: {
  title: string;
  count: number;
  testId: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section data-testid={testId} className="border-b border-[var(--db-border)] py-3 last:border-b-0">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full items-center gap-1.5 text-left text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)] transition-colors hover:text-[var(--db-text)]"
      >
        {open ? <ChevronDown size={12} className="shrink-0" /> : <ChevronRight size={12} className="shrink-0" />}
        <span>{title}</span>
        <span className="ml-auto rounded border border-[var(--db-border)] px-1.5 py-0.5 text-[9px] font-mono">
          {count}
        </span>
      </button>
      {open && <div className="mt-2 space-y-1">{children}</div>}
    </section>
  );
}

export function ReaderAside({
  files,
  tags,
  related,
  toc,
  activeTocId,
  onTocSelect,
  onOpenRelated,
}: ReaderAsideProps) {
  const hasModules = files.length > 0 || tags.length > 0 || related.length > 0;

  const tocModule = toc.length > 0 && (
    <ReaderToc entries={toc} activeId={activeTocId} onSelect={onTocSelect} />
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 custom-scrollbar">
        {files.length > 0 && (
          <Module title="Files" count={files.length} testId="reader-files">
            {files.map((file) => (
              <a
                key={file.id}
                href={file.url}
                target="_blank"
                rel="noreferrer"
                download={file.name}
                data-testid="reader-file-item"
                data-id={file.id}
                title={file.name}
                className="group flex items-center gap-2 rounded-md px-1.5 py-1.5 text-[13px] text-[var(--db-text2)] transition-colors hover:bg-[var(--db-surface2)] hover:text-[var(--db-accent)]"
              >
                <FileText size={14} className="shrink-0" />
                <span className="min-w-0 flex-1 truncate">{file.name}</span>
                <Download size={13} className="shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
              </a>
            ))}
          </Module>
        )}

        {tags.length > 0 && (
          <Module title="Tags" count={tags.length} testId="reader-tags">
            <div className="flex flex-wrap gap-1.5">
              {tags.map((tag) => (
                <span
                  key={tag}
                  data-testid="reader-tag"
                  className="rounded-full border border-[var(--db-border)] bg-[var(--db-surface2)] px-2.5 py-1 text-[11px] font-medium text-[var(--db-text2)]"
                >
                  {tag}
                </span>
              ))}
            </div>
          </Module>
        )}

        {related.length > 0 && (
          <Module title="Related articles" count={related.length} testId="reader-related">
            {related.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onOpenRelated(item.id)}
                data-testid="reader-related-item"
                data-id={item.id}
                className="flex w-full items-start gap-2 rounded-md px-1.5 py-1.5 text-left text-[13px] text-[var(--db-text2)] transition-colors hover:bg-[var(--db-surface2)] hover:text-[var(--db-accent)]"
              >
                <Link2 size={14} className="mt-0.5 shrink-0" />
                <span className="line-clamp-2 min-w-0">{item.name}</span>
              </button>
            ))}
          </Module>
        )}

        {!hasModules && tocModule}
      </div>

      {hasModules && toc.length > 0 && (
        <div
          data-testid="reader-toc-module"
          className="shrink-0 border-t border-[var(--db-border)] px-5 py-4"
        >
          {tocModule}
        </div>
      )}
    </div>
  );
}
