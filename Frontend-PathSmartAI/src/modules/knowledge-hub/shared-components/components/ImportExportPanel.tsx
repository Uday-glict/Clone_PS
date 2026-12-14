import React, { useState, useRef, useCallback } from 'react';
import {
  X, Upload, Download, FileJson, FileText,
  CheckSquare, Square, AlertCircle,
} from 'lucide-react';
import { useSharedComponents } from '../store/sharedComponentsStore';
import { sharedComponentsService, getSharedContextIds } from '../services/sharedComponentsService';

type ImportTab = 'import' | 'export';
type ExportFormat = 'json' | 'csv';

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMPORT_EXTS = ['html', 'md', 'txt'] as const;
// Imported documents (PDF/DOCX) travel a different route: they are extracted
// server-side and PDFs are stored for pixel-exact preview.
const MAX_DOCUMENT_BYTES = 25 * 1024 * 1024;
const DOCUMENT_EXTS = ['pdf', 'docx'] as const;
const isDocumentFile = (name: string) =>
  (DOCUMENT_EXTS as readonly string[]).includes(
    (name.split('.').pop() || '').toLowerCase()
  );

/** Strip the extension, remove chars outside /^[A-Za-z0-9-_ ]+$/, cap at 50. Never submit the raw filename. */
function sanitizeTemplateName(filename: string): string {
  const dot = filename.lastIndexOf('.');
  const base = dot > 0 ? filename.slice(0, dot) : filename;
  const cleaned = base.replace(/[^A-Za-z0-9-_ ]/g, '').trim().slice(0, 50).trim();
  return cleaned || 'Imported template';
}

function importFileExtension(filename: string): string {
  return (filename.split('.').pop() ?? '').toLowerCase();
}

function languageForExtension(filename: string): string {
  const ext = importFileExtension(filename);
  if (ext === 'md') return 'markdown';
  if (ext === 'txt') return 'text';
  return 'html';
}

/** Escape user-controlled strings before embedding them in stored HTML. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(value: string): string {
  return escapeHtml(value);
}

/**
 * Build draft contentHtml from the upload result. .html travels as-is
 * (backend sanitize-html); .md/.txt are escaped into paragraphs so no
 * unsanitized markup is stored. No extractedText (shouldn't happen for
 * .html/.md/.txt) falls back to an <img> pointing at the stored file.
 */
function buildImportContentHtml(
  extractedText: string | undefined,
  filename: string,
  fileUrl: string
): string {
  if (extractedText == null || extractedText === '') {
    return `<p><img src="${escapeAttr(fileUrl)}" alt="${escapeAttr(filename)}"/></p>`;
  }
  if (importFileExtension(filename) === 'html') return extractedText;
  const paragraphs = extractedText
    .split(/\r?\n\r?\n/)
    .map(block => `<p>${escapeHtml(block).replace(/\r?\n/g, '<br/>')}</p>`)
    .join('');
  return paragraphs || `<p>${escapeHtml(extractedText)}</p>`;
}

function getErrorMessage(err: unknown): string {
  if (typeof err === 'object' && err !== null) {
    const response = (err as { response?: { data?: { message?: unknown; error?: unknown } } }).response;
    if (response?.data && typeof response.data.message === 'string' && response.data.message) {
      return response.data.message;
    }
    if (response?.data && typeof response.data.error === 'string' && response.data.error) {
      return response.data.error;
    }
    const message = (err as { message?: unknown }).message;
    if (typeof message === 'string' && message) return message;
  }
  return 'Import failed. Please try again.';
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ImportExportPanel({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { state, refreshComponents } = useSharedComponents();
  const [activeTab, setActiveTab] = useState<ImportTab>('import');
  const [dragOver, setDragOver] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [exportFormat, setExportFormat] = useState<ExportFormat>('json');
  const [selectedExportIds, setSelectedExportIds] = useState<Set<string>>(new Set(state.components.map(c => c.id)));
  const [includeMetadata, setIncludeMetadata] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const allSelected = selectedExportIds.size === state.components.length && state.components.length > 0;

  const handleSelectAll = () => {
    if (allSelected) {
      setSelectedExportIds(new Set());
    } else {
      setSelectedExportIds(new Set(state.components.map(c => c.id)));
    }
  };

  const handleToggleComponent = (id: string) => {
    const next = new Set(selectedExportIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedExportIds(next);
  };

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  }, []);

  const handleDragLeave = useCallback(() => {
    setDragOver(false);
  }, []);

  // Single-file template import: keep the first valid .html/.md/.txt file
  // (5 MB max). Parsing + storage go through service.upload; the draft is
  // created with service.create on Import press.
  const selectImportFiles = useCallback((files: File[]) => {
    const [file] = files;
    if (!file) return;
    setImportSuccess(null);
    const ext = importFileExtension(file.name);

    if (isDocumentFile(file.name)) {
      // PDF / DOCX: server-side extraction (25 MB).
      if (file.size > MAX_DOCUMENT_BYTES) {
        setSelectedFile(null);
        setImportError('File too large. Max 25 MB for PDF/DOCX.');
        return;
      }
      setImportError(null);
      setSelectedFile(file);
      return;
    }

    if (!(ALLOWED_IMPORT_EXTS as readonly string[]).includes(ext)) {
      setSelectedFile(null);
      setImportError('Unsupported file type. Use .html, .md, .txt, .pdf or .docx.');
      return;
    }
    if (file.size > MAX_IMPORT_BYTES) {
      setSelectedFile(null);
      setImportError('File too large. Max 5 MB.');
      return;
    }
    setImportError(null);
    setSelectedFile(file);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) selectImportFiles(files);
  }, [selectImportFiles]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) selectImportFiles(files);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

const handleImport = async () => {
    if (!selectedFile || importing) return;
    const file = selectedFile;
    setImporting(true);
    setImportError(null);
    setImportSuccess(null);
    try {
      const { productId, userId } = getSharedContextIds();
      const name = sanitizeTemplateName(file.name);

      // PDF / DOCX: extract server-side (same pipeline as articles).
      if (isDocumentFile(file.name)) {
        const imported = await sharedComponentsService.importDocument({
          file,
          productId,
          userId,
        });
        const created = await sharedComponentsService.create({
          productId,
          userId,
          createdBy: userId,
          type: 'template',
          name,
          category: 'Custom',
          language: 'html',
          editorMode: 'advanced',
          contentHtml: imported.content,
          sourcePdfUrl: imported.sourcePdfUrl ?? undefined,
          pageCount: imported.pageCount ?? undefined,
          pdfHeadings: JSON.stringify(imported.headings ?? []),
        });
        const createdName = String((created as Record<string, unknown>)?.name ?? name);
        setSelectedFile(null);
        setImportSuccess(
          `Created template "${createdName}" as draft${
            imported.sourcePdfUrl
              ? ` — exact PDF preview enabled (${imported.pageCount ?? '?'} pages, ${
                  Number(imported.meta?.imageCount ?? 0)
                } images)`
              : ''
          }.`
        );
        await refreshComponents();
        return;
      }

      const upload = await sharedComponentsService.upload(productId, file);
      // Strip a leading UTF-8 BOM so it never leaks into the draft content.
      const text = (upload.extractedText ?? '').replace(/^﻿/, '');
      const contentHtml = buildImportContentHtml(text, file.name, upload.fileUrl);
      const created = await sharedComponentsService.create({
        productId,
        userId,
        createdBy: userId,
        type: 'template',
        name,
        category: 'Custom',
        language: languageForExtension(file.name),
        editorMode: 'basic',
        contentHtml,
      });
      const createdName = String(
        (created as Record<string, unknown>)?.name ?? name
      );
      setSelectedFile(null);
      setImportSuccess(`Created template "${createdName}" as draft.`);
      await refreshComponents();
    } catch (err) {
      setImportError(getErrorMessage(err));
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleExport = () => {
    const selected = state.components.filter(c => selectedExportIds.has(c.id));
    const data = includeMetadata
      ? { exportedAt: new Date().toISOString(), total: selected.length, format: exportFormat, components: selected }
      : selected;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shared-components-export.${exportFormat === 'json' ? 'json' : 'csv'}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!isOpen) return null;

  const tabClass = (tab: ImportTab) =>
    `flex-1 py-2.5 text-sm font-medium text-center cursor-pointer transition-colors ${
      activeTab === tab
        ? 'text-[var(--db-accent)] border-b-2 border-[var(--db-accent)]'
        : 'text-[var(--db-text2)] hover:text-[var(--db-text)] border-b-2 border-transparent'
    }`;

  return (
    <div className="fixed inset-0 z-50 flex">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />

      <div className="relative ml-auto w-[420px] h-full bg-[var(--db-surface)] border-l border-[var(--db-border)] shadow-2xl flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--db-border)]">
          <h3 className="font-bold text-sm">Import / Export</h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-md hover:bg-[var(--db-surface2)] text-[var(--db-text2)] hover:text-[var(--db-text)]"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex border-b border-[var(--db-border)] px-5">
          <button className={tabClass('import')} onClick={() => setActiveTab('import')}>
            <span className="flex items-center justify-center gap-2">
              <Upload size={14} />
              Import
            </span>
          </button>
          <button className={tabClass('export')} onClick={() => setActiveTab('export')}>
            <span className="flex items-center justify-center gap-2">
              <Download size={14} />
              Export
            </span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {activeTab === 'import' && (
            <div className="space-y-5">
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors ${
                  dragOver
                    ? 'border-[var(--db-accent)] bg-[var(--db-accent)]/5'
                    : 'border-[var(--db-border)] hover:border-[var(--db-border2)]'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".html,.md,.txt,.pdf,.docx"
                  className="hidden"
                  onChange={handleFileSelect}
                />
                <Upload size={28} className="mx-auto mb-3 text-[var(--db-text2)]" />
                <p className="text-sm font-medium text-[var(--db-text)] mb-1">
                  Drop a file here or click to browse
                </p>
                <p className="text-xs text-[var(--db-text2)] mb-4">
                  Single file &middot; HTML/MD/TXT max 5 MB &middot; PDF/DOCX max 25 MB &middot; creates a draft template
                </p>
                <div className="flex items-center justify-center gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded bg-[var(--db-surface2)] text-[var(--db-text)] border border-[var(--db-border)]">
                    <FileText size={12} /> HTML
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded bg-[var(--db-surface2)] text-[var(--db-text)] border border-[var(--db-border)]">
                    <FileText size={12} /> MD
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded bg-[var(--db-surface2)] text-[var(--db-text)] border border-[var(--db-border)]">
                    <FileText size={12} /> TXT
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded bg-[var(--db-surface2)] text-[var(--db-text)] border border-[var(--db-border)]">
                    <FileText size={12} /> PDF
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded bg-[var(--db-surface2)] text-[var(--db-text)] border border-[var(--db-border)]">
                    <FileText size={12} /> DOCX
                  </span>
                </div>
              </div>

              {selectedFile && (
                <div className="flex items-center gap-3 p-3 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)]">
                  <FileText size={14} className="text-[var(--db-text2)] shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-[var(--db-text)] truncate">{selectedFile.name}</p>
                    <p className="text-xs text-[var(--db-text2)]">
                      {formatFileSize(selectedFile.size)} &middot; imports as &ldquo;{sanitizeTemplateName(selectedFile.name)}&rdquo;
                    </p>
                  </div>
                  <button
                    onClick={() => setSelectedFile(null)}
                    disabled={importing}
                    className="text-xs text-[var(--db-text2)] hover:text-[var(--db-text)] disabled:opacity-40"
                  >
                    Clear
                  </button>
                </div>
              )}

              {importError && (
                <div className="flex items-start gap-2.5 p-3 rounded-lg bg-red-500/10 border border-red-500/30">
                  <AlertCircle size={14} className="text-red-500 shrink-0 mt-0.5" />
                  <p className="text-xs text-[var(--db-text)]">{importError}</p>
                </div>
              )}

              {importSuccess && (
                <div className="flex items-start gap-2.5 p-3 rounded-lg bg-green-500/10 border border-green-500/30">
                  <CheckSquare size={14} className="text-green-500 shrink-0 mt-0.5" />
                  <p className="text-xs text-[var(--db-text)]">{importSuccess}</p>
                </div>
              )}

              <button
                onClick={handleImport}
                disabled={!selectedFile || importing}
                className="w-full py-2.5 px-4 rounded-lg bg-[var(--db-accent)] text-white text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                <Upload size={14} />
                {importing ? 'Importing...' : 'Import as draft template'}
              </button>
            </div>
          )}

          {activeTab === 'export' && (
            <div className="space-y-5">
              <div className="space-y-2.5">
                <h4 className="text-sm font-bold text-[var(--db-text)]">Export Format</h4>
                <div className="flex gap-2">
                  {(['json', 'csv'] as ExportFormat[]).map(fmt => (
                    <button
                      key={fmt}
                      onClick={() => setExportFormat(fmt)}
                      className={`flex items-center gap-2 flex-1 py-2.5 px-4 rounded-lg border text-sm font-medium transition-colors ${
                        exportFormat === fmt
                          ? 'border-[var(--db-accent)] bg-[var(--db-accent)]/10 text-[var(--db-accent)]'
                          : 'border-[var(--db-border)] text-[var(--db-text2)] hover:border-[var(--db-border2)] hover:text-[var(--db-text)]'
                      }`}
                    >
                      {fmt === 'json' ? <FileJson size={14} /> : <FileText size={14} />}
                      {fmt.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-[var(--db-text)]">Select Components</h4>
                  <button
                    onClick={handleSelectAll}
                    className="text-xs text-[var(--db-accent)] hover:underline flex items-center gap-1"
                  >
                    {allSelected ? <Square size={12} /> : <CheckSquare size={12} />}
                    {allSelected ? 'Deselect All' : 'Select All'}
                  </button>
                </div>
                <div className="max-h-[280px] overflow-y-auto space-y-1">
                  {state.components.length === 0 && (
                    <p className="text-sm text-[var(--db-text2)] text-center py-8">No components available</p>
                  )}
                  {state.components.map(comp => (
                    <label
                      key={comp.id}
                      className="flex items-center gap-2.5 p-2.5 rounded-lg hover:bg-[var(--db-surface2)] cursor-pointer transition-colors"
                    >
                      <input
                        type="checkbox"
                        checked={selectedExportIds.has(comp.id)}
                        onChange={() => handleToggleComponent(comp.id)}
                        className="accent-[var(--db-accent)]"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-[var(--db-text)] truncate">{comp.name}</p>
                        <p className="text-xs text-[var(--db-text2)]">{comp.type}</p>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between p-3 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)]">
                <span className="text-sm text-[var(--db-text2)]">
                  Exporting <span className="font-bold text-[var(--db-text)]">{selectedExportIds.size}</span> of{' '}
                  <span className="font-bold text-[var(--db-text)]">{state.components.length}</span> components
                </span>
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-lg border border-[var(--db-border)] cursor-pointer hover:border-[var(--db-border2)] transition-colors">
                <input
                  type="checkbox"
                  checked={includeMetadata}
                  onChange={() => setIncludeMetadata(!includeMetadata)}
                  className="accent-[var(--db-accent)]"
                />
                <div>
                  <p className="text-sm font-medium text-[var(--db-text)]">Include metadata</p>
                  <p className="text-xs text-[var(--db-text2)]">Add export timestamp and summary to the file</p>
                </div>
              </label>

              <button
                onClick={handleExport}
                disabled={selectedExportIds.size === 0}
                className="w-full py-2.5 px-4 rounded-lg bg-[var(--db-accent)] text-white text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                <Download size={14} />
                Export{exportFormat === 'json' ? ' JSON' : ' CSV'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
