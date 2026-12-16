import React from 'react';
import { X, ExternalLink, Copy, Clock, BarChart3, Check } from 'lucide-react';
import DOMPurify from 'dompurify';
import { useSharedComponents } from '../store/sharedComponentsStore';
import { COMPONENT_TYPE_CONFIG } from '../types/shared-components.types';
import { PreviewTabs, PreviewFrame, ComponentPreviewContent } from './PreviewTabs';
import { useState, useEffect } from 'react';
import { cn } from '@/lib/utils';
import { PdfViewer } from '../../components/PdfViewer/PdfViewer';

const FALLBACK_TYPE_CONFIG = { label: 'Component', icon: '🧩', color: '#14b8a6', description: '' };

function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function ComponentPreviewPanel() {
  const { state, selectComponent, setPreviewComponent, setVersionDrawer, setUsageDrawer, previewComponent } = useSharedComponents();
  const { previewDevice } = state;
  const [copied, setCopied] = useState(false);
  // PDF-backed templates default to the exact original pages.
  const [previewMode, setPreviewMode] = useState<'pdf' | 'text'>('pdf');
  const previewId = previewComponent?.id ?? null;
  useEffect(() => {
    setPreviewMode('pdf');
  }, [previewId]);

  if (!previewComponent) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center p-6">
        <div className="w-16 h-16 rounded-2xl bg-[var(--db-surface2)] flex items-center justify-center text-3xl mb-4">
          👁️
        </div>
        <h3 className="font-bold text-sm mb-1">No Component Selected</h3>
        <p className="text-xs text-[var(--db-text2)] max-w-[200px]">
          Select a component from the library to see its preview here.
        </p>
      </div>
    );
  }

  const typeConfig = COMPONENT_TYPE_CONFIG[previewComponent.type] ?? FALLBACK_TYPE_CONFIG;
  const meta = previewComponent.metadata ?? {};

  const typeBodyHtml = (() => {
    if (previewComponent.type === 'variable') {
      if (meta.file_url) {
        return `<div style="text-align:center"><img src="${escapeHtml(meta.file_url)}" alt="${escapeHtml(previewComponent.name)}" style="max-width:100%;border-radius:8px;" /></div>`;
      }
      return `<p style="font-size:15px"><code>${escapeHtml(meta.value_text ?? '')}</code></p>`;
    }
    if (previewComponent.type === 'glossary') {
      return `<div><h4 style="margin:0 0 6px;">${escapeHtml(meta.term || previewComponent.name)}</h4><p style="margin:0;">${escapeHtml(meta.definition || '')}</p></div>`;
    }
    if (previewComponent.type === 'custom-page') {
      let refs: { type?: string; slug?: string }[] = [];
      try {
        const parsed: unknown = JSON.parse(meta.refs ?? '[]');
        if (Array.isArray(parsed)) refs = parsed as { type?: string; slug?: string }[];
      } catch {
        refs = [];
      }
      const refList = refs.length > 0
        ? `<ul>${refs.map((r) => `<li><code>[[${escapeHtml(String(r.type ?? ''))}:${escapeHtml(String(r.slug ?? ''))}]]</code></li>`).join('')}</ul>`
        : '<p style="color:#888;">No referenced components.</p>';
      return `<div><p style="margin:0 0 8px;"><strong>Composed of ${refs.length} reference(s):</strong></p>${refList}</div>`;
    }
    return null;
  })();

  const handleCopyContent = async () => {
    await navigator.clipboard.writeText(previewComponent.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="h-full flex flex-col">
      <div className="p-4 border-b border-[var(--db-border)]">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-3">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center text-base"
              style={{ backgroundColor: `${typeConfig.color}18` }}
            >
              {typeConfig.icon}
            </div>
            <div>
              <h3 className="font-bold text-sm">{previewComponent.name}</h3>
              <span className="text-[10px] px-1.5 py-0.5 rounded font-mono uppercase border border-[var(--db-border2)] text-[var(--db-text2)]">
                {typeConfig.label}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={handleCopyContent}
              className="p-1.5 rounded-md hover:bg-[var(--db-surface2)] text-[var(--db-text2)] hover:text-[var(--db-text)] transition-all"
              title="Copy content"
            >
              {copied ? <Check size={14} style={{ color: 'var(--db-green)' }} /> : <Copy size={14} />}
            </button>
            <button
              onClick={() => { selectComponent(previewComponent.id); setUsageDrawer(true); }}
              className="p-1.5 rounded-md hover:bg-[var(--db-surface2)] text-[var(--db-text2)] hover:text-[var(--db-text)] transition-all"
              title="Usage tracking"
            >
              <BarChart3 size={14} />
            </button>
            <button
              onClick={() => { selectComponent(previewComponent.id); setVersionDrawer(true); }}
              className="p-1.5 rounded-md hover:bg-[var(--db-surface2)] text-[var(--db-text2)] hover:text-[var(--db-text)] transition-all"
              title="Version history"
            >
              <Clock size={14} />
            </button>
            <button
              onClick={() => setPreviewComponent(null)}
              className="p-1.5 rounded-md hover:bg-[var(--db-surface2)] text-[var(--db-text2)] hover:text-[var(--db-text)] transition-all ml-1"
            >
              <X size={14} />
            </button>
          </div>
        </div>
        <PreviewTabs />
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {/* Imported PDF templates render the original pages pixel-exactly. */}
        {previewComponent.metadata?.source_pdf_url ? (
          <div className="space-y-3">
            <div className="flex items-center gap-1 bg-[var(--db-surface2)] border border-[var(--db-border)] rounded-lg p-1 w-fit">
              <button
                data-testid="component-preview-mode-pdf"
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
                data-testid="component-preview-mode-text"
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
            {previewMode === 'pdf' ? (
              <PdfViewer
                src={String(previewComponent.metadata.source_pdf_url)}
                pageCount={Number(previewComponent.metadata.page_count ?? 0) || undefined}
                title={previewComponent.name}
              />
            ) : (
              <StyledPreview
                content={previewComponent.content}
                device={previewDevice}
              />
            )}
          </div>
        ) : typeBodyHtml !== null ? (
          <div className="flex justify-center w-full">
            <div className="bg-white text-black rounded-xl p-6 shadow-lg border border-gray-200 w-full">
              <div dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(typeBodyHtml) }} />
            </div>
          </div>
        ) : (
          <StyledPreview content={previewComponent.content} device={previewDevice} />
        )}

        <div className="mt-4 space-y-3">
          <div className="flex items-center justify-between text-xs text-[var(--db-text2)] p-3 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)]">
            <span>Version</span>
            <span className="font-bold text-[var(--db-text)]">{previewComponent.version}</span>
          </div>
          <div className="flex items-center justify-between text-xs text-[var(--db-text2)] p-3 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)]">
            <span>Used in articles</span>
            <span className="font-bold text-[var(--db-text)]">{previewComponent.usageCount}</span>
          </div>
          <div className="flex items-center justify-between text-xs text-[var(--db-text2)] p-3 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)]">
            <span>Visibility</span>
            <span className="font-bold text-[var(--db-text)] capitalize">{previewComponent.visibility}</span>
          </div>
          {previewComponent.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {previewComponent.tags.map(tag => (
                <span key={tag} className="text-[10px] px-2 py-0.5 rounded-full border border-[var(--db-border2)] text-[var(--db-text2)]">
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StyledPreview({ content, device }: { content: string; device: 'desktop' | 'tablet' | 'mobile' }) {
  const widths = { desktop: '100%', tablet: 'min(768px, 100%)', mobile: 'min(375px, 100%)' };

  return (
    <div className="flex justify-center w-full">
      <div className="transition-all duration-300" style={{ width: widths[device], maxWidth: '100%' }}>
        <div className="bg-white text-black rounded-xl p-6 shadow-lg border border-gray-200">
          <ComponentPreviewContent content={content} />
        </div>
      </div>
    </div>
  );
}
