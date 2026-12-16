import React, { useState } from 'react';
import Editor from '@monaco-editor/react';
import './monacoSetup';
import { Code, FileText, FileUp, FileDown, Upload } from 'lucide-react';
import { TiptapEditor } from '../../components/ArticleEditor/TiptapEditor';
import { getSharedContextIds, sharedComponentsService } from '../services/sharedComponentsService';

export type SharedEditorMode = 'basic' | 'advanced';
export type SharedContentSource = 'manual' | 'upload';

function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface SharedEditorProps {
  value: string;
  onChange: (next: string) => void;
  editorMode: SharedEditorMode;
  onEditorModeChange: (mode: SharedEditorMode) => void;
  contentSource: SharedContentSource;
  onContentSourceChange: (source: SharedContentSource) => void;
  productId: string;
  language?: string;
  height?: string;
  uploadHint?: string;
  editorKey?: string;
}

export function SharedEditor({
  value,
  onChange,
  editorMode,
  onEditorModeChange,
  contentSource,
  onContentSourceChange,
  productId,
  language = 'html',
  height = '480px',
  uploadHint = 'HTML, Markdown, TXT, PNG, JPG, WEBP, GIF · 5 MB max | PDF, DOCX · 25 MB max',
  editorKey,
}: SharedEditorProps) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      if (!file.size) throw new Error('The selected file is empty.');
      if (!productId) throw new Error('Select a product first.');
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      const docs: Record<string, string> = {
        pdf: 'application/pdf',
        docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      };
      const documentType = Object.prototype.hasOwnProperty.call(docs, ext) ? docs[ext] : undefined;
      const max = documentType ? 25 : 5;
      if (file.size > max * 1024 * 1024) throw new Error('File exceeds ' + max + ' MB.');
      if (documentType) {
        const { userId } = getSharedContextIds();
        const result = await sharedComponentsService.importDocument({
          productId, userId, file: new File([file], file.name, { type: documentType }),
        });
        const content = result.content?.trim() || escapeHtml(result.text || '');
        if (!content.trim()) throw new Error('No editable content was found in this document.');
        onChange(content);
        onContentSourceChange('manual');
        return;
      }
      const result = await sharedComponentsService.upload(productId, file);
      if (result.extractedText) {
        onChange(result.extractedText);
      } else if (result.fileUrl) {
        onChange(
          `${value}<p><img src="${escapeHtml(result.fileUrl)}" alt="${escapeHtml(file.name)}"/></p>`,
        );
      }
      onContentSourceChange('manual');
    } catch (err) {
      const response = (err as { response?: { data?: { message?: string } } }).response;
      setError(response?.data?.message || (err instanceof Error ? err.message : 'Upload failed'));
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  return (
    <div>
      <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-2">
        Editor Mode
      </label>
      <div className="flex items-center gap-2 bg-[var(--db-surface2)] rounded-lg p-1 border border-[var(--db-border)] w-fit">
        <button
          onClick={() => onEditorModeChange('basic')}
          className={`flex items-center gap-2 px-4 py-2 rounded-md text-xs font-medium transition-all ${
            editorMode === 'basic'
              ? 'bg-[var(--db-accent)] text-[var(--db-bg)] shadow-sm'
              : 'text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface3)]'
          }`}
        >
          <Code size={14} />
          Basic Editor
        </button>
        <button
          onClick={() => onEditorModeChange('advanced')}
          className={`flex items-center gap-2 px-4 py-2 rounded-md text-xs font-medium transition-all ${
            editorMode === 'advanced'
              ? 'bg-[var(--db-accent)] text-[var(--db-bg)] shadow-sm'
              : 'text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface3)]'
          }`}
        >
          <FileText size={14} />
          Advanced Editor
        </button>
      </div>

      <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-2 mt-6">
        Content Source
      </label>
      <div className="flex items-center gap-2 mb-3">
        <button
          onClick={() => onContentSourceChange('manual')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-all border ${
            contentSource === 'manual'
              ? 'border-[var(--db-accent)]/50 bg-[var(--db-accent)]/10 text-[var(--db-accent)]'
              : 'border-[var(--db-border)] text-[var(--db-text2)] hover:text-[var(--db-text)]'
          }`}
        >
          <FileUp size={14} />
          Manual Content
        </button>
        <button
          onClick={() => onContentSourceChange('upload')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-all border ${
            contentSource === 'upload'
              ? 'border-[var(--db-accent)]/50 bg-[var(--db-accent)]/10 text-[var(--db-accent)]'
              : 'border-[var(--db-border)] text-[var(--db-text2)] hover:text-[var(--db-text)]'
          }`}
        >
          <FileDown size={14} />
          Upload Content
        </button>
      </div>

      {contentSource === 'manual' ? (
        editorMode === 'basic' ? (
          <TiptapEditor
            key={editorKey ?? 'shared-basic'}
            content={value}
            onChange={onChange}
            complexity="basic"
          />
        ) : (
          <div className="rounded-lg overflow-hidden border border-[var(--db-border)]">
            <Editor
              height={height}
              language={language}
              theme="vs-dark"
              value={value}
              onChange={(v) => onChange(v ?? '')}
              options={{ minimap: { enabled: false }, fontSize: 13, wordWrap: 'on' }}
            />
          </div>
        )
      ) : (
        <div className="flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-[var(--db-border)] bg-[var(--db-surface2)] p-12">
          <Upload size={36} className="text-[var(--db-text3)] mb-3" />
          <p className="text-sm font-medium text-[var(--db-text2)] mb-1">Upload File</p>
          <p className="text-xs text-[var(--db-text3)] mb-4">
            {uploadHint}
            {uploading ? ' · uploading…' : ''}
          </p>
          {error && <p className="text-xs text-red-400 mb-3">{error}</p>}
          <label
            className="cursor-pointer flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium transition-all"
            style={{ backgroundColor: 'var(--db-accent)', color: 'var(--db-bg)' }}
          >
            <Upload size={14} />
            {uploading ? 'Uploading…' : 'Choose File'}
            <input
              type="file"
              className="hidden"
              accept=".html,.htm,.md,.markdown,.txt,.png,.jpg,.jpeg,.webp,.gif,.pdf,.docx"
              onChange={handleFileUpload}
              disabled={uploading}
            />
          </label>
        </div>
      )}
    </div>
  );
}
