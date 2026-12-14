import React, { useState, useRef } from 'react';
import { Upload, File, AlertCircle, CheckCircle2, X, Eye, ArrowRight, FileText } from 'lucide-react';
import { validatePdfDocxFile } from '../../utils/validationSchemas';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { knowledgeHubService } from '@/services/knowledgeHubService';
import { cn } from '@/lib/utils';
import { ExtractionLoader } from '../Shared/ExtractionLoader';
import { MediaRenderer } from '../Shared/MediaRenderers';
import { PdfViewer } from '../PdfViewer/PdfViewer';
import { normalizeImportedHtml, sanitizeHtml } from '../../utils/mediaHandling';
import { BlockRenderer } from '../ContentBlocks/BlockRenderer';
import { ImportReportBanner } from '../ContentBlocks/ImportReportBanner';
import type { ContentImportReport, DocBlock } from '../../types/knowledgeContent';

export interface ImportedPdfSource {
  url: string;
  name: string | null;
  pageCount: number | null;
}

export interface ImportedHeading {
  text: string;
  level: number;
  page: number;
}

interface ContentImportProps {
  articleId: string;
  articleName: string;
  userId: string;
  productId: string;
  onImportSuccess: (
    content: string,
    filename: string,
    file: File,
    media?: any[],
    meta?: any,
    pdfSource?: ImportedPdfSource | null
  ) => void;
  onCancel?: () => void;
  showStandalone?: boolean;
}

interface MediaItem {
  mediaType: 'image' | 'video';
  mediaUrl?: string;
  mediaBase64?: string;
}

interface ExtractionMeta {
  wordCount?: number;
  estimatedReadTime?: string;
  totalMediaCount?: number;
  imageCount?: number;
  videoCount?: number;
  /** RichMedia/Movie annotations: playable in the exact PDF only. */
  videoAnnotations?: number;
  pageCount?: number | null;
  headingCount?: number;
  scannedPdf?: boolean;
}

interface ImportState {
  status: 'idle' | 'validating' | 'uploading' | 'extracting' | 'preparing' | 'success' | 'error';
  file: File | null;
  preview: string;
  /** Phase 7A: structured projection of the same extraction. */
  blocks: DocBlock[];
  importReport: ContentImportReport | null;
  media: MediaItem[];
  meta: ExtractionMeta;
  error: string | null;
  progress: number;
  sourcePdfUrl: string | null;
  sourcePdfName: string | null;
  pageCount: number | null;
  headings: ImportedHeading[];
}

/**
 * ArticleImportUploader - Production-level PDF/DOCX Import
 * Features isolated state management, strict validation, and high-fidelity preview.
 */
export const ContentImport = React.memo(function ContentImport({
  articleId,
  articleName,
  userId,
  productId,
  onImportSuccess,
  onCancel,
}: ContentImportProps) {
  const [state, setState] = useState<ImportState>({
    status: 'idle',
    file: null,
    preview: '',
    blocks: [],
    importReport: null,
    media: [],
    meta: {},
    error: null,
    progress: 0,
    sourcePdfUrl: null,
    sourcePdfName: null,
    pageCount: null,
    headings: [],
  });

  // PDF articles default to the exact original; the extracted text is the
  // editable sidecar shown behind the toggle.
  const [previewMode, setPreviewMode] = useState<'pdf' | 'text'>('pdf');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragOverRef = useRef(false);

  const handleFileSelect = async (file: File) => {
    setState(prev => ({ ...prev, status: 'validating', error: null }));

    // Client-side validation
    const validation = validatePdfDocxFile(file);
    if (!validation.valid) {
      const errorMsg = validation.error || 'Invalid file selected';
      setState((prev) => ({
        ...prev,
        status: 'error',
        error: errorMsg,
        file: null,
      }));
      toast.error(errorMsg);
      return;
    }

    setState((prev) => ({
      ...prev,
      file,
      status: 'uploading',
      progress: 0,
    }));

    try {
      // Step 2: Call POST /knowledge/articles/import-preview
      // We simulate progress for smooth UI
      const simulateProgress = (start: number, end: number, duration: number) => {
        const interval = 50;
        const steps = duration / interval;
        const increment = (end - start) / steps;
        let current = start;
        return setInterval(() => {
          current += increment;
          if (current >= end) return;
          setState(prev => ({ ...prev, progress: Math.round(current) }));
        }, interval);
      };

      const uploadProgress = simulateProgress(0, 40, 1000);
      
      setState(prev => ({ ...prev, status: 'extracting' }));
      const extractionProgress = simulateProgress(40, 80, 2000);

      const res = await knowledgeHubService.importPreview({
        file,
        articleId,
        userId,
        productId,
      });

      clearInterval(uploadProgress);
      clearInterval(extractionProgress);
      
      setState(prev => ({ ...prev, status: 'preparing', progress: 90 }));

      // Handle response structure
      const apiResponse = res?.data || res;
      const extractedData = apiResponse?.data || apiResponse;
      const extractedHtml = normalizeImportedHtml(extractedData?.content || extractedData?.html || '');
      const extractedMedia = extractedData?.media || [];
      const extractedMeta = extractedData?.meta || {};

      // A scanned PDF legitimately has no text: keep it, the exact PDF view is the content.
      const scannedPdf = extractedMeta?.scannedPdf === true;
      if (!extractedHtml || extractedHtml.trim() === '') {
        if (!extractedData?.sourcePdfUrl) {
          throw new Error('Extraction failed: Document content is empty.');
        }
      }

      // Smooth transition to success
      setTimeout(() => {
        setState((prev) => ({
          ...prev,
          status: 'success',
          preview: extractedHtml,
          blocks: Array.isArray(extractedData?.blocks) ? extractedData.blocks : [],
          importReport: extractedData?.importReport ?? null,
          media: extractedMedia,
          // headings ride along inside meta so the editor can persist them for
          // the Reader View table of contents.
          meta: { ...extractedMeta, headings: extractedData?.headings ?? [] },
          progress: 100,
          error: null,
          sourcePdfUrl: extractedData?.sourcePdfUrl ?? null,
          sourcePdfName: extractedData?.sourcePdfName ?? null,
          pageCount: extractedData?.pageCount ?? extractedMeta?.pageCount ?? null,
          headings: extractedData?.headings ?? [],
        }));
        setPreviewMode(extractedData?.sourcePdfUrl ? 'pdf' : 'text');
        toast.success(
          scannedPdf
            ? 'PDF imported (no text layer found - showing the original pages)'
            : 'Content extracted successfully'
        );
      }, 500);

    } catch (error: any) {
      console.error('Import preview error:', error);
      
      let errorMessage = 'Failed to extract content from document';
      if (error.response?.data?.message) {
        errorMessage = error.response.data.message;
      } else if (error.message) {
        errorMessage = error.message;
      }

      setState((prev) => ({
        ...prev,
        status: 'error',
        error: errorMessage,
        progress: 0,
      }));
      toast.error(errorMessage);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragOverRef.current = false;
    const files = e.dataTransfer.files;
    if (files.length > 0) handleFileSelect(files[0]);
  };

  const handleConfirm = () => {
    if (!state.file || (!state.preview && !state.sourcePdfUrl)) return;
    onImportSuccess(state.preview, state.file.name, state.file, state.media, state.meta, {
      url: state.sourcePdfUrl ?? '',
      name: state.sourcePdfName,
      pageCount: state.pageCount,
    });
  };

  const handleReset = () => {
    setState({ status: 'idle', file: null, preview: '', blocks: [], importReport: null, media: [], meta: {}, error: null, progress: 0, sourcePdfUrl: null, sourcePdfName: null, pageCount: null, headings: [] });
    setPreviewMode('pdf');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="w-full max-w-2xl mx-auto bg-[var(--db-surface)] border border-[var(--db-border)] rounded-2xl overflow-hidden shadow-2xl">
      <div className="p-8">
        {state.status === 'idle' || state.status === 'error' ? (
          <div
            onDrop={handleDrop}
            onDragOver={(e) => { e.preventDefault(); dragOverRef.current = true; }}
            onDragLeave={() => dragOverRef.current = false}
            className={cn(
              "border-2 border-dashed rounded-xl p-16 text-center transition-all cursor-pointer group",
              dragOverRef.current ? "border-[var(--db-accent)] bg-[var(--db-accent)]/5" : "border-[var(--db-border)] hover:border-[var(--db-accent)]/50 bg-[var(--db-surface2)]/30"
            )}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx"
              onChange={(e) => e.target.files?.[0] && handleFileSelect(e.target.files[0])}
              className="hidden"
            />
            <div className="w-20 h-20 bg-[var(--db-accent)]/10 rounded-3xl flex items-center justify-center mx-auto mb-6 group-hover:scale-110 transition-transform duration-300">
              <Upload size={40} className="text-[var(--db-accent)]" />
            </div>
            <h3 className="text-2xl font-bold mb-3 text-[var(--db-text)]">Import PDF or DOCX</h3>
            <p className="text-sm text-[var(--db-text3)] mb-8 max-w-xs mx-auto">
              Drag and drop your document here or click to browse. We'll extract headings, tables, and media.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <span className="px-3 py-1.5 bg-[var(--db-surface2)] rounded-lg border border-[var(--db-border)] text-[10px] font-black uppercase tracking-widest text-[var(--db-text3)]">.PDF</span>
              <span className="px-3 py-1.5 bg-[var(--db-surface2)] rounded-lg border border-[var(--db-border)] text-[10px] font-black uppercase tracking-widest text-[var(--db-text3)]">.DOCX</span>
              <span className="px-3 py-1.5 bg-[var(--db-surface2)] rounded-lg border border-[var(--db-border)] text-[10px] font-black uppercase tracking-widest text-[var(--db-text3)]">MAX 25MB</span>
            </div>
          </div>
        ) : state.status === 'success' ? (
          <div className="space-y-8 animate-in fade-in duration-500">
            <div className="flex items-center gap-5 p-5 bg-green-500/10 border border-green-500/20 rounded-2xl">
              <div className="w-12 h-12 bg-green-500/20 rounded-full flex items-center justify-center shrink-0">
                <CheckCircle2 size={24} className="text-green-500" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-green-500">Extraction Complete</p>
                <p className="text-xs text-[var(--db-text3)] truncate">{state.file?.name}</p>
              </div>
              <Button variant="ghost" size="sm" onClick={handleReset} className="text-xs font-bold h-9">Change File</Button>
            </div>

            {/* Metadata Display */}
            {(state.meta.wordCount || state.meta.estimatedReadTime || state.meta.totalMediaCount) && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {state.meta.wordCount && (
                  <div className="bg-[var(--db-surface2)] border border-[var(--db-border)] rounded-xl p-4 text-center">
                    <p className="text-2xl font-bold text-[var(--db-text)]">{state.meta.wordCount}</p>
                    <p className="text-xs text-[var(--db-text3)] uppercase tracking-wider">Words</p>
                  </div>
                )}
                {state.meta.estimatedReadTime && (
                  <div className="bg-[var(--db-surface2)] border border-[var(--db-border)] rounded-xl p-4 text-center">
                    <p className="text-2xl font-bold text-[var(--db-text)]">{state.meta.estimatedReadTime}</p>
                    <p className="text-xs text-[var(--db-text3)] uppercase tracking-wider">Read Time</p>
                  </div>
                )}
                {state.meta.imageCount !== undefined && (
                  <div className="bg-[var(--db-surface2)] border border-[var(--db-border)] rounded-xl p-4 text-center">
                    <p className="text-2xl font-bold text-[var(--db-text)]">{state.meta.imageCount}</p>
                    <p className="text-xs text-[var(--db-text3)] uppercase tracking-wider">Images</p>
                  </div>
                )}
                {(state.meta.videoCount ?? 0) > 0 && (
                  <div className="bg-[var(--db-surface2)] border border-[var(--db-border)] rounded-xl p-4 text-center">
                    <p className="text-2xl font-bold text-[var(--db-text)]">{state.meta.videoCount}</p>
                    <p className="text-xs text-[var(--db-text3)] uppercase tracking-wider">Videos</p>
                  </div>
                )}
              </div>
            )}

            {/* Videos the exact PDF can play but an editable article cannot
                embed (pdf.js exposes no RichMedia/Movie payload). Stated
                plainly instead of showing a player that would not work. */}
            {(state.meta.videoAnnotations ?? 0) > 0 && (
              <p
                data-testid="import-video-annotations"
                className="text-xs text-[var(--db-text3)] bg-[var(--db-surface2)] border border-[var(--db-border)] rounded-lg px-3 py-2"
              >
                {state.meta.videoAnnotations} video annotation
                {state.meta.videoAnnotations === 1 ? '' : 's'} &mdash; open the exact PDF to play
              </p>
            )}

            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <label className="text-xs font-black uppercase tracking-widest text-[var(--db-text3)] flex items-center gap-2">
                  <Eye size={14} className="text-[var(--db-accent)]" />
                  Preview
                </label>
                {state.sourcePdfUrl && (
                  <div className="flex items-center gap-1 bg-[var(--db-surface2)] border border-[var(--db-border)] rounded-lg p-1">
                    <button
                      data-testid="import-mode-pdf"
                      onClick={() => setPreviewMode('pdf')}
                      className={cn(
                        'px-3 py-1 text-[10px] font-bold rounded-md transition-all',
                        previewMode === 'pdf'
                          ? 'bg-[var(--db-accent)] text-[var(--db-bg)]'
                          : 'text-[var(--db-text3)] hover:text-[var(--db-text)]'
                      )}
                    >
                      Exact PDF
                    </button>
                    <button
                      data-testid="import-mode-text"
                      onClick={() => setPreviewMode('text')}
                      className={cn(
                        'px-3 py-1 text-[10px] font-bold rounded-md transition-all',
                        previewMode === 'text'
                          ? 'bg-[var(--db-accent)] text-[var(--db-bg)]'
                          : 'text-[var(--db-text3)] hover:text-[var(--db-text)]'
                      )}
                    >
                      Extracted text
                    </button>
                  </div>
                )}
                <span className="text-[10px] text-[var(--db-text3)] font-medium bg-[var(--db-surface2)] px-2 py-1 rounded">Read-only</span>
              </div>

              {state.meta.scannedPdf && (
                <p data-testid="import-scanned-warning" className="text-xs text-yellow-500 bg-yellow-500/10 border border-yellow-500/20 rounded-lg px-3 py-2">
                  No text layer found (scanned PDF). The exact PDF view will be used &mdash; there is nothing to edit.
                </p>
              )}

              {previewMode === 'pdf' && state.sourcePdfUrl ? (
                <div className="relative">
                  <PdfViewer
                    src={state.sourcePdfUrl}
                    pageCount={state.pageCount ?? undefined}
                    title={state.file?.name}
                    layout="panel"
                  />
                  {state.pageCount ? (
                    <p className="mt-2 text-[10px] text-[var(--db-text3)] text-center">
                      {state.pageCount} pages rendered exactly as the original
                      {state.headings.length ? ` \u00b7 ${state.headings.length} headings detected for the TOC` : ''}
                    </p>
                  ) : null}
                </div>
              ) : (
                <div className="relative group">
                  <div className="absolute -inset-1 bg-gradient-to-b from-[var(--db-accent)]/10 to-transparent rounded-2xl blur-lg opacity-0 group-hover:opacity-100 transition-opacity" />
                  <div className="relative bg-[var(--db-bg)] border border-[var(--db-border)] rounded-2xl shadow-inner custom-scrollbar max-h-[60vh] overflow-y-auto">
                    <div className="p-10">
                      <ImportReportBanner report={state.importReport} className="mx-0 mb-4 mt-0" />
                      {state.blocks.length > 0 ? (
                        <BlockRenderer blocks={state.blocks} />
                      ) : (
                        <div
                          data-testid="import-extracted-text"
                          className="doc-body prose-document"
                          dangerouslySetInnerHTML={{ __html: sanitizeHtml(state.preview || '') }}
                        />
                      )}
                      {state.media.length > 0 && (
                        <MediaRenderer html="" media={state.media} />
                      )}
                    </div>
                  </div>
                  {state.sourcePdfUrl && (
                    <p className="mt-2 text-[10px] text-[var(--db-text3)] text-center">
                      Extracted text, headings, tables, and media are normalized for editing. The original document remains available for exact preview.
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="flex gap-4 pt-2">
              <Button variant="outline" className="flex-1 h-14 font-bold rounded-xl border-[var(--db-border)]" onClick={onCancel}>Cancel</Button>
              <Button className="flex-1 h-14 bg-[var(--db-accent)] text-[var(--db-bg)] font-bold rounded-xl shadow-lg shadow-[var(--db-accent)]/20" onClick={handleConfirm}>
                Import to Editor <ArrowRight size={18} className="ml-2" />
              </Button>
            </div>
          </div>
        ) : (
          <ExtractionLoader 
            status={state.status as any} 
            progress={state.progress} 
          />
        )}

        {state.error && (
          <div className="mt-8 p-6 bg-red-500/10 border border-red-500/20 rounded-2xl flex items-start gap-4 animate-in shake duration-500">
            <div className="w-12 h-12 bg-red-500/20 rounded-full flex items-center justify-center shrink-0">
              <AlertCircle size={24} className="text-red-500" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-bold text-red-500 mb-1">Import Failed</p>
              <p className="text-xs text-[var(--db-text2)] leading-relaxed">{state.error}</p>
            </div>
            <Button 
              variant="outline" 
              size="sm" 
              onClick={handleReset} 
              className="text-xs border-red-500/30 text-red-500 hover:bg-red-500/10 h-10 font-bold"
            >
              Try Again
            </Button>
          </div>
        )}
      </div>

      <style>{`
        .prose-document { 
          color: var(--db-text); 
          line-height: 1.8;
          font-size: 16px;
          font-family: 'Inter', system-ui, -apple-system, sans-serif;
        }
        .prose-document h1 { font-size: 2.5rem; font-weight: 800; margin-bottom: 1.5rem; color: var(--db-text); letter-spacing: -0.02em; }
        .prose-document h2 { font-size: 1.8rem; font-weight: 700; margin-top: 2rem; margin-bottom: 1rem; color: var(--db-text); border-bottom: 1px solid var(--db-border); padding-bottom: 0.5rem; }
        .prose-document p { margin-bottom: 1.25rem; }
        .prose-document img { max-width: 100%; height: auto; border-radius: 8px; margin: 2rem 0; box-shadow: 0 4px 20px rgba(0,0,0,0.1); }
        .prose-document video { max-width: 100%; height: auto; border-radius: 12px; margin: 2rem 0; background: #000; }
        .prose-document table { width: 100%; border-collapse: collapse; margin: 2rem 0; border: 1px solid var(--db-border); }
        .prose-document th, .prose-document td { border: 1px solid var(--db-border); padding: 1rem; text-align: left; }
        .prose-document th { background: var(--db-surface2); font-weight: 700; }
      `}</style>
    </div>
  );
});

ContentImport.displayName = 'ArticleImportUploader';
