import React from 'react';
import {
  CalendarDays,
  ChevronRight,
  Download,
  FileText,
  Folder,
  Link2,
  Loader2,
  Pencil,
} from 'lucide-react';
import type { ReaderNode } from './readerTypes';
import { countArticles } from './ReaderNav';

type ReaderCategoryProps = {
  category: ReaderNode;
  /** Ancestor category names, root first (the current category is not included). */
  path: string[];
  canEdit: boolean;
  exporting: boolean;
  onOpenCategory(id: string): void;
  onOpenArticle(id: string): void;
  onEditCategory(): void;
  onCopyLink(): void;
  onExportPdf(): void;
};

const formatDate = (value: string | null | undefined): string | null => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
};

type ArticleEntry = { node: ReaderNode; path: string[] };

/**
 * Every published article in the category subtree, in the exact sibling order
 * configured in Manage Docs. Direct articles have an empty path; articles that
 * live under a subcategory (or a child article) carry that path so the reader
 * can still see where they belong.
 */
const collectArticles = (nodes: ReaderNode[], path: string[] = []): ArticleEntry[] => {
  const out: ArticleEntry[] = [];
  for (const node of nodes) {
    if (node.type === 'article') {
      out.push({ node, path });
      out.push(...collectArticles(node.children, [...path, node.name]));
    } else {
      out.push(...collectArticles(node.children, [...path, node.name]));
    }
  }
  return out;
};

const actionButton =
  'inline-flex h-9 items-center gap-1.5 rounded-md border border-[var(--db-border)] px-2.5 text-[11px] font-semibold text-[var(--db-text2)] transition-colors hover:border-[var(--db-accent)] hover:text-[var(--db-accent)] disabled:opacity-50';

export function ReaderCategory({
  category,
  path,
  canEdit,
  exporting,
  onOpenCategory,
  onOpenArticle,
  onEditCategory,
  onCopyLink,
  onExportPdf,
}: ReaderCategoryProps) {
  const childCategories = category.children.filter((child) => child.type === 'category');
  const articles = collectArticles(category.children);
  const total = countArticles(category);

  return (
    <article data-testid="reader-category" className="pb-16">
      <header className="border-b border-[var(--db-border)] pb-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-4">
            <span className="mt-0.5 flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[var(--db-blue)]/10 text-[var(--db-blue)]">
              <Folder size={26} />
            </span>
            <div className="min-w-0">
              {path.length > 0 && (
                <div
                  data-testid="reader-category-path"
                  className="mb-1.5 flex flex-wrap items-center gap-1 text-[11px] font-semibold text-[var(--db-text3)]"
                >
                  {path.map((segment, index) => (
                    <React.Fragment key={`${segment}-${index}`}>
                      {index > 0 && <ChevronRight size={11} className="shrink-0" />}
                      <span className="truncate">{segment}</span>
                    </React.Fragment>
                  ))}
                </div>
              )}
              <h1
                data-testid="reader-category-title"
                className="text-3xl font-bold leading-tight text-[var(--db-text)] md:text-[40px]"
                style={{ fontFamily: 'Sora, sans-serif' }}
              >
                {category.name}
              </h1>
              <div
                data-testid="reader-category-count"
                className="mt-2 flex items-center gap-2 text-xs font-medium text-[var(--db-text2)]"
              >
                <FileText size={13} className="text-[var(--db-accent)]" />
                {total} {total === 1 ? 'Article' : 'Articles'}
                {childCategories.length > 0 && (
                  <>
                    <span className="h-1 w-1 rounded-full bg-[var(--db-border2)]" />
                    <Folder size={13} className="text-[var(--db-blue)]" />
                    {childCategories.length}{' '}
                    {childCategories.length === 1 ? 'Subcategory' : 'Subcategories'}
                  </>
                )}
              </div>
            </div>
          </div>

          <div
            data-testid="reader-category-actions"
            className="flex shrink-0 flex-wrap items-center justify-end gap-2"
          >
            <button type="button" onClick={onCopyLink} className={actionButton} title="Copy category link">
              <Link2 size={14} />
              <span className="hidden sm:inline">Copy link</span>
            </button>
            <button
              type="button"
              onClick={onExportPdf}
              disabled={exporting}
              className={actionButton}
              title="Export this category as PDF"
            >
              {exporting ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
              <span className="hidden sm:inline">{exporting ? 'Exporting…' : 'Export PDF'}</span>
            </button>
            {canEdit && (
              <button
                type="button"
                onClick={onEditCategory}
                className={actionButton}
                title="Edit this category in Manage Docs"
              >
                <Pencil size={14} />
                <span className="hidden sm:inline">Edit</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {childCategories.length > 0 && (
        <section className="mt-8" data-testid="reader-category-children">
          <h2 className="mb-3 text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--db-text3)]">
            Subcategories
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {childCategories.map((child) => {
              const childTotal = countArticles(child);
              return (
                <button
                  key={child.id}
                  type="button"
                  onClick={() => onOpenCategory(child.id)}
                  data-testid="reader-category-child"
                  data-id={child.id}
                  className="group flex items-center gap-3 rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] p-4 text-left transition-colors hover:border-[var(--db-accent)]/60 hover:bg-[var(--db-surface2)]"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--db-blue)]/10 text-[var(--db-blue)]">
                    <Folder size={18} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-[var(--db-text)] group-hover:text-[var(--db-accent)]">
                      {child.name}
                    </span>
                    <span className="mt-0.5 block text-[11px] text-[var(--db-text3)]">
                      {childTotal} {childTotal === 1 ? 'article' : 'articles'}
                    </span>
                  </span>
                  <ChevronRight
                    size={16}
                    className="shrink-0 text-[var(--db-text3)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--db-accent)]"
                  />
                </button>
              );
            })}
          </div>
        </section>
      )}

      <section className="mt-8" data-testid="reader-category-articles">
        <h2 className="mb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--db-text3)]">
          Articles
        </h2>
        {articles.length === 0 ? (
          <div
            data-testid="reader-category-empty"
            className="mt-4 rounded-xl border border-dashed border-[var(--db-border)] px-5 py-10 text-center text-sm text-[var(--db-text3)]"
          >
            No published articles in this category yet.
          </div>
        ) : (
          <div className="divide-y divide-[var(--db-border)]">
            {articles.map(({ node, path: articlePath }) => {
              const updated = formatDate(node.updatedDate);
              const published = formatDate(node.publishedDate);
              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => onOpenArticle(node.id)}
                  data-testid="reader-category-article"
                  data-id={node.id}
                  className="group flex w-full items-start gap-3 py-5 text-left"
                >
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--db-accent)]/10 text-[var(--db-accent)]">
                    <FileText size={17} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-base font-semibold text-[var(--db-blue)] group-hover:text-[var(--db-accent)] group-hover:underline">
                        {node.name}
                      </span>
                    </span>
                    {articlePath.length > 0 && (
                      <span className="mt-1 flex flex-wrap items-center gap-1 text-[11px] text-[var(--db-text3)]">
                        {articlePath.map((segment, index) => (
                          <React.Fragment key={`${segment}-${index}`}>
                            {index > 0 && <ChevronRight size={10} className="shrink-0" />}
                            <span>{segment}</span>
                          </React.Fragment>
                        ))}
                      </span>
                    )}
                    <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--db-text3)]">
                      {updated && (
                        <span className="inline-flex items-center gap-1">
                          <CalendarDays size={11} /> Updated {updated}
                        </span>
                      )}
                      {published && (
                        <span className="inline-flex items-center gap-1">
                          <span className="h-1 w-1 rounded-full bg-[var(--db-border2)]" />
                          Published {published}
                        </span>
                      )}
                    </span>
                    {node.summary && (
                      <span className="mt-2 block line-clamp-2 text-sm leading-relaxed text-[var(--db-text2)]">
                        {node.summary}
                      </span>
                    )}
                  </span>
                  <ChevronRight
                    size={17}
                    className="mt-1.5 shrink-0 text-[var(--db-text3)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--db-accent)]"
                  />
                </button>
              );
            })}
          </div>
        )}
      </section>
    </article>
  );
}
