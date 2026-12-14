import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { knowledgeHubService } from '@/services/knowledgeHubService';
import { PdfViewer } from '../PdfViewer/PdfViewer';
import { BlockRenderer } from '../ContentBlocks/BlockRenderer';
import { AIInsightCard } from './AIInsightCard';
import { StatusPill } from './StatusPill';
import type { DocArticle, DocStatus } from '../../types/manage-docs.types';

/**
 * Read-only quick preview, shared by the tree context menu and the grid.
 * Mounted once in EditorModule so it works even when no category is selected.
 */
export function ArticlePreviewDialog({
  articleId,
  onClose,
  onEdit,
}: {
  articleId: string | null;
  onClose: () => void;
  onEdit: (id: string) => void;
}) {
  const [article, setArticle] = useState<DocArticle | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The editable extracted article is the primary preview. Exact PDF is an
  // optional reference view, not the published editor output.
  const [mode, setMode] = useState<'pdf' | 'text'>('text');

  // Rows/menu entries only carry metadata, so fetch the real article
  // (content + source PDF) before showing anything.
  useEffect(() => {
    if (!articleId) {
      setArticle(null);
      setError(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    setMode('text');
    setArticle(null);
    knowledgeHubService
      .getArticle(articleId)
      .then((data: any) => {
        if (cancelled) return;
        setArticle({
          ...(data ?? {}),
          id: data?.articleId || data?.id || articleId,
          title: data?.articleName || data?.title || 'Untitled',
          status: (data?.articleStatus || data?.status || 'draft') as DocStatus,
          contentHtml: data?.content || '',
          updatedAt: data?.lastSavedAt || new Date().toISOString(),
        } as DocArticle);
        // Prefer extracted/editor content when persisted; use PDF only when
        // the article has no saved content yet.
        setMode(data?.content?.trim() ? 'text' : 'pdf');
      })
      .catch((err: any) => {
        if (!cancelled) setError(err?.message || 'Failed to load article');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [articleId]);

  const data = article as any;

  return (
    <Dialog
      open={!!articleId}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-w-4xl max-h-[85vh] overflow-hidden flex flex-col bg-[var(--db-bg)] border-[var(--db-border)] p-0">
        <DialogHeader className="p-6 border-b border-[var(--db-border)] shrink-0">
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <DialogTitle className="text-2xl font-bold font-heading">
                {data?.title || 'Loading…'}
              </DialogTitle>
              <div className="flex items-center gap-4 text-xs text-[var(--db-text2)] uppercase font-bold tracking-widest">
                <span className="flex items-center gap-1.5"><StatusPill status={data?.status || 'draft'} /></span>
                <span>Updated: {new Date(data?.updatedAt || Date.now()).toLocaleDateString()}</span>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              data-testid="preview-edit-article"
              className="border-[var(--db-accent)] text-[var(--db-accent)]"
              onClick={() => {
                if (article) onEdit(data?.id);
                setArticle(null);
                onClose();
              }}
            >
              Edit Article
            </Button>
          </div>
        </DialogHeader>
        <div className="flex-1 overflow-y-auto p-10 custom-scrollbar bg-white dark:bg-[var(--db-bg)]">
          <div className="flex gap-8 max-w-5xl mx-auto">
            <div className="flex-1 min-w-0" data-testid="preview-body">
              {loading && (
                <div className="flex items-center justify-center gap-2 py-20 text-sm text-[var(--db-text3)]">
                  <Loader2 size={16} className="animate-spin" /> Loading preview…
                </div>
              )}
              {!loading && error && (
                <div className="py-20 text-center text-sm text-red-400">{error}</div>
              )}
              {!loading && !error && article && (
                <>
                  {article.sourcePdfUrl && (
                    <div className="flex items-center gap-1 mb-4 bg-[var(--db-surface2)] border border-[var(--db-border)] rounded-lg p-1 w-fit">
                      <button
                        data-testid="quick-preview-mode-pdf"
                        onClick={() => setMode('pdf')}
                        className={cn('px-3 py-1 text-[10px] font-bold rounded-md transition-all',
                          mode === 'pdf' ? 'bg-[var(--db-accent)] text-[var(--db-bg)]' : 'text-[var(--db-text3)] hover:text-[var(--db-text)]')}
                      >
                        Exact PDF
                      </button>
                      <button
                        data-testid="quick-preview-mode-text"
                        onClick={() => setMode('text')}
                        className={cn('px-3 py-1 text-[10px] font-bold rounded-md transition-all',
                          mode === 'text' ? 'bg-[var(--db-accent)] text-[var(--db-bg)]' : 'text-[var(--db-text3)] hover:text-[var(--db-text)]')}
                      >
                        Extracted text
                      </button>
                    </div>
                  )}
                  {mode === 'pdf' && article.sourcePdfUrl ? (
                    <PdfViewer
                      src={article.sourcePdfUrl}
                      pageCount={article.pageCount ?? undefined}
                      title={data?.title}
                      layout="panel"
                    />
                  ) : (
                    <>
                      {data?.summary && (
                        <p className="text-lg text-[var(--db-text3)] mb-10 italic border-l-4 border-[var(--db-accent)] pl-6 py-2">
                          {data?.summary}
                        </p>
                      )}
                      {/* Phase 7A: structured blocks when the article has them,
                          sanitized HTML for articles imported before blocks existed. */}
                      {Array.isArray(data?.contentBlocks) && data.contentBlocks.length > 0 ? (
                        <BlockRenderer blocks={data.contentBlocks} />
                      ) : (
                        <div
                          className="doc-body prose dark:prose-invert max-w-none tiptap-docbase"
                          dangerouslySetInnerHTML={{ __html: data?.contentHtml || '' }}
                        />
                      )}
                    </>
                  )}
                </>
              )}
            </div>
            <div className="w-64 shrink-0 hidden lg:block">
              <div className="sticky top-0 space-y-4">
                <AIInsightCard />
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
