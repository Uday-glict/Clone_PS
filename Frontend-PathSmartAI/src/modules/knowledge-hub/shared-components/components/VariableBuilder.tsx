import React, { useState, useEffect, useRef, useMemo
} from 'react';
import { X, Save, Send, Copy, Upload, File as FileIcon, Image, FileText, Trash2, Eye, Edit2 } from 'lucide-react';
import DOMPurify from 'dompurify';
import { useSharedComponents } from '../store/sharedComponentsStore';
import { sharedComponentsService, getSharedContextIds, mapApiToComponent } from '../services/sharedComponentsService';

const VARIABLE_CATEGORIES = ['Product', 'API', 'Company', 'Technical', 'Environment', 'Custom'] as const;
const VARIABLE_VALUE_MAX = 100;

const SYSTEM_VARIABLES = [
  { name: '{{product_name}}', description: 'Product name' },
  { name: '{{api_version}}', description: 'API version' },
  { name: '{{base_url}}', description: 'Base URL' },
  { name: '{{company_name}}', description: 'Company name' },
  { name: '{{current_year}}', description: 'Current year' },
];

interface UploadedFile {
  id: string;
  name: string;
  type: string;
  size: number;
  /** Server-side URL returned by service.upload (never a dataUrl). */
  fileUrl: string;
  storagePath?: string;
  mimeType?: string;
}

/** Escape user-controlled strings before embedding them in preview HTML. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function VariableBuilder({ editId, onClose }: { editId?: string | null; onClose?: () => void }) {
  const { addComponent, updateComponent, resetBuilder, closeBuilderEdit } = useSharedComponents();
  const editingId = editId ?? null;
  const isEditMode = editingId !== null && editingId !== '';
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  useEffect(() => {
    if (!isEditMode || !editingId) return;
    let cancelled = false;
    setEditLoading(true);
    setEditError(null);
    sharedComponentsService.get(editingId).then(
      (res) => {
        if (cancelled) return;
        const raw = res as unknown as Record<string, unknown>;
        const row = (typeof raw.component_id === 'string'
          ? raw
          : (raw.data as Record<string, unknown> | undefined)) ?? {};
        setVariableName(String(row.name ?? ''));
        setVariableValue(String(row.value_text ?? ''));
        setDescription(typeof row.description === 'string' ? row.description : '');
        if (typeof row.category === 'string' && row.category) setCategory(row.category);
        if (typeof row.file_url === 'string' && row.file_url) {
          setUploadedFiles([{
            id: `file-${Date.now()}`,
            name: String(row.name ?? 'file'),
            type: String(row.mime_type ?? 'image/png'),
            size: 0,
            fileUrl: row.file_url,
            storagePath: typeof row.storage_path === 'string' ? row.storage_path : undefined,
            mimeType: typeof row.mime_type === 'string' ? row.mime_type : undefined,
          }]);
        }
        setCreatedId(editingId);
        setCreatedSlug(typeof row.slug === 'string' ? row.slug : null);
        setEditLoading(false);
      },
      (e) => {
        if (cancelled) return;
        setEditError(e instanceof Error ? e.message : 'Failed to load variable');
        setEditLoading(false);
      }
    );
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingId]);

  const [variableName, setVariableName] = useState('');
  const [variableValue, setVariableValue] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string>('Product');
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [activeTab, setActiveTab] = useState<'manual' | 'upload' | 'preview'>('manual');
  // Slug is generated server-side on FIRST create and the name input locks after
  // (name/slug immutability rule — backend never changes them on update).
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [createdSlug, setCreatedSlug] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [draftSaved, setDraftSaved] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploading(true);
    setApiError(null);
    try {
      const { productId } = getSharedContextIds();
      // Server-side upload (Task 6 pattern) — stores fileUrl, never a dataUrl.
      const results = await Promise.all(
        Array.from(files).map(async (file) => {
          const result = await sharedComponentsService.upload(productId, file);
          return {
            id: `file-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: file.name,
            type: file.type,
            size: file.size,
            fileUrl: result.fileUrl,
            storagePath: result.storagePath,
            mimeType: result.mimeType,
          } as UploadedFile;
        })
      );
      setUploadedFiles((prev) => [...prev, ...results]);
      setDraftSaved(false);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const removeFile = (id: string) => {
    setUploadedFiles((prev) => prev.filter((f) => f.id !== id));
    setDraftSaved(false);
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const isImage = (type: string) => type.startsWith('image/');

  const cleanName = variableName.replace(/[{}]/g, '').trim();
  const hasValue = variableValue.trim().length > 0 || uploadedFiles.length > 0;
  const isValid = cleanName.length > 0 && hasValue && !saving && !uploading && !editLoading && !editError;

  const buildCreatePayload = () => {
    const { productId, userId } = getSharedContextIds();
    // NOTE: payload uses the valueText/fileUrl columns — never stitched content
    // HTML. User strings travel raw in JSON (no interpolation) and are sanitized
    // by the backend (sanitize-html) + escaped + DOMPurify-sanitized in previews.
    return {
      userId,
      productId,
      type: 'variable' as const,
      name: cleanName.slice(0, 50),
      category,
      language: 'text',
      editorMode: 'basic' as const,
      valueText: variableValue ? variableValue.slice(0, VARIABLE_VALUE_MAX) : undefined,
      fileUrl: uploadedFiles[0]?.fileUrl,
      ...(uploadedFiles[0]?.storagePath ? { storagePath: uploadedFiles[0].storagePath } : {}),
      ...(uploadedFiles[0]?.mimeType ? { mimeType: uploadedFiles[0].mimeType } : {}),
      tags: [category.toLowerCase()],
      createdBy: userId,
    };
  };

  const buildUpdatePayload = () => {
    const { userId } = getSharedContextIds();
    const first = uploadedFiles[0];
    return {
      valueText: variableValue ? variableValue.slice(0, VARIABLE_VALUE_MAX) : undefined,
      // Backend now persists fileUrl/storagePath/mimeType on update (f1f5253).
      ...(first?.fileUrl ? { fileUrl: first.fileUrl } : {}),
      ...(first?.storagePath ? { storagePath: first.storagePath } : {}),
      ...(first?.mimeType ? { mimeType: first.mimeType } : {}),
      tags: [category.toLowerCase()],
      userId,
    };
  };

  const persistDraft = async (): Promise<string> => {
    if (createdId) {
      await sharedComponentsService.update(createdId, buildUpdatePayload());
      const full = await sharedComponentsService.get(createdId);
      updateComponent(mapApiToComponent(full));
      return createdId;
    }
    const row = await sharedComponentsService.create(buildCreatePayload());
    const id = String(row.component_id ?? row.id);
    const slug = String(row.slug ?? '');
    setCreatedId(id);
    setCreatedSlug(slug);
    addComponent(mapApiToComponent(row));
    return id;
  };

  const handleSaveDraft = async () => {
    if (!isValid) return;
    setSaving(true);
    setApiError(null);
    try {
      await persistDraft();
      setDraftSaved(true);
    } catch (e) {
      setApiError(e instanceof Error ? e.message : 'Failed to save draft');
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!isValid) return;
    setSaving(true);
    setApiError(null);
    try {
      const { userId } = getSharedContextIds();
      const id = await persistDraft();
      // Backend publish returns {success:true}, NOT a row — re-fetch for the row.
      await sharedComponentsService.publish(id, userId);
      const full = await sharedComponentsService.get(id);
      updateComponent(mapApiToComponent(full as Record<string, unknown>));
      resetBuilder();
      onClose?.();
    } catch (e) {
      setApiError(e instanceof Error ? e.message : 'Failed to publish variable');
    } finally {
      setSaving(false);
    }
  };

  const previewHtml = useMemo(() => {
    const filesHtml =
      uploadedFiles.length > 0
        ? uploadedFiles
            .map(
              (f) =>
                `<div class="uploaded-file"><span class="file-name">${escapeHtml(f.name)}</span>` +
                (isImage(f.type)
                  ? `<img src="${escapeHtml(f.fileUrl)}" alt="${escapeHtml(f.name)}" style="max-width:200px;display:block" />`
                  : '') +
                `</div>`
            )
            .join('\n')
        : '';
    const valueHtml = variableValue
      ? `<p><strong>${escapeHtml(cleanName)}</strong>: ${escapeHtml(variableValue)}</p>\n${filesHtml}`
      : filesHtml;
    if (!valueHtml) return '';
    // Belt-and-braces: strings are escaped above; sanitize before injecting.
    return DOMPurify.sanitize(valueHtml);
  }, [variableValue, uploadedFiles, cleanName]);

  const handleClose = () => {
    if (isEditMode) closeBuilderEdit();
    resetBuilder();
    onClose?.();
  };

  return (
    <div className="fixed inset-0 z-50 flex">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={handleClose} />

      <div className="relative w-full h-full bg-[var(--db-bg)] db-fade-in flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--db-border)] bg-[var(--db-surface)]">
          <div className="flex items-center gap-4">
            <button onClick={handleClose} className="p-1.5 rounded-md hover:bg-[var(--db-surface2)] text-[var(--db-text2)]">
              <X size={18} />
            </button>
            <div className="h-6 w-px bg-[var(--db-border)]" />
            <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ backgroundColor: '#60a5fa18' }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#60a5fa" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8 21s-4-3-4-9 4-9 4-9"/><path d="M16 3s4 3 4 9-4 9-4 9"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
            </div>
            <h2 className="font-bold text-lg" style={{ fontFamily: 'Sora' }}>{isEditMode ? 'Edit Variable' : 'Create Variable'}</h2>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleSaveDraft}
              disabled={!isValid}
              className="flex items-center gap-2 px-4 py-2 rounded-lg border border-[var(--db-border)] text-sm text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)] transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Save size={14} />
              {saving ? 'Saving…' : 'Save Draft'}
            </button>
            <button
              onClick={handlePublish}
              disabled={!isValid}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              style={{ backgroundColor: 'var(--db-accent)', color: 'var(--db-bg)' }}
            >
              <Send size={14} />
              Publish
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          <div className="max-w-5xl mx-auto">
            {apiError && (
              <div className="mb-4">
                <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{apiError}</p>
              </div>
            )}
            {draftSaved && createdSlug && (
              <div className="mb-4">
                <p className="text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-3 py-2">
                  Draft saved · slug <code className="font-mono">{createdSlug}</code> (name is now locked — slugs are immutable).
                </p>
              </div>
            )}
            <div className="grid grid-cols-5 gap-8">
              <div className="col-span-3 space-y-6">
                <div>
                  <h3 className="font-bold text-lg mb-1" style={{ fontFamily: 'Sora' }}>Variable Details</h3>
                  <p className="text-sm text-[var(--db-text2)]">Define a reusable variable for your documentation.</p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                    Variable Name *
                  </label>
                  <input
                    type="text"
                    value={variableName}
                    onChange={(e) => setVariableName(e.target.value)}
                    placeholder="e.g., {{product_name}}"
                    disabled={createdId !== null}
                    title={createdId !== null ? `Slug "${createdSlug}" is immutable after creation` : undefined}
                    className="w-full px-4 py-2.5 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm font-mono text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)] disabled:opacity-60 disabled:cursor-not-allowed"
                  />
                  {createdSlug && (
                    <p className="text-[11px] text-[var(--db-text3)] mt-1">
                      Slug: <code className="font-mono text-[var(--db-accent)]">{createdSlug}</code> (locked)
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                    Description
                  </label>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="What is this variable used for?"
                    rows={3}
                    className="w-full px-4 py-2.5 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)] resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50"
                  >
                    {VARIABLE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center gap-3 mb-3">
                    <button
                      onClick={() => setActiveTab('manual')}
                      className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
                        activeTab === 'manual' ? 'bg-[var(--db-accent)]/10 text-[var(--db-accent)] border border-[var(--db-accent)]/30' : 'bg-[var(--db-surface2)] text-[var(--db-text2)] border border-[var(--db-border)] hover:text-[var(--db-text)]'
                      }`}
                    >
                      <Edit2 size={12} className="inline mr-1.5" />Manual Entry
                    </button>
                    <button
                      onClick={() => setActiveTab('upload')}
                      className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
                        activeTab === 'upload' ? 'bg-[var(--db-accent)]/10 text-[var(--db-accent)] border border-[var(--db-accent)]/30' : 'bg-[var(--db-surface2)] text-[var(--db-text2)] border border-[var(--db-border)] hover:text-[var(--db-text)]'
                      }`}
                    >
                      <Upload size={12} className="inline mr-1.5" />Upload File
                    </button>
                    <button
                      onClick={() => setActiveTab('preview')}
                      className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
                        activeTab === 'preview' ? 'bg-[var(--db-accent)]/10 text-[var(--db-accent)] border border-[var(--db-accent)]/30' : 'bg-[var(--db-surface2)] text-[var(--db-text2)] border border-[var(--db-border)] hover:text-[var(--db-text)]'
                      }`}
                    >
                      <Eye size={12} className="inline mr-1.5" />Preview
                    </button>
                  </div>

                  {activeTab === 'manual' && (
                    <div>
                      <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                        Default Value
                      </label>
                      <textarea
                        value={variableValue}
                        onChange={(e) => setVariableValue(e.target.value)}
                        placeholder="e.g., PathSmart AI"
                        rows={4}
                        maxLength={VARIABLE_VALUE_MAX}
                        className="w-full px-4 py-2.5 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)] resize-none"
                      />
                      <p className="text-[11px] text-[var(--db-text3)] mt-1 text-right">
                        {variableValue.length}/{VARIABLE_VALUE_MAX}
                      </p>
                    </div>
                  )}

                  {activeTab === 'upload' && (
                    <div>
                      <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                        Upload Files (logos, images, documents)
                      </label>
                      <div
                        onClick={() => (uploading ? undefined : fileInputRef.current?.click())}
                        className="border-2 border-dashed border-[var(--db-border)] rounded-xl p-8 text-center cursor-pointer hover:border-[var(--db-accent)]/50 hover:bg-[var(--db-surface2)]/50 transition-all"
                      >
                        <Upload size={28} className="mx-auto mb-2 text-[var(--db-text3)]" />
                        <p className="text-sm text-[var(--db-text2)] font-medium">
                          {uploading ? 'Uploading to server…' : 'Click to upload files'}
                        </p>
                        <p className="text-[11px] text-[var(--db-text3)] mt-1">PNG, JPG, SVG, PDF, DOC (max 5MB each)</p>
                      </div>
                      <input
                        ref={fileInputRef}
                        type="file"
                        multiple
                        accept="image/*,.pdf,.doc,.docx,.txt"
                        onChange={handleFileUpload}
                        className="hidden"
                      />

                      {uploadedFiles.length > 0 && (
                        <div className="mt-3 space-y-2">
                          {uploadedFiles.map((f) => (
                            <div key={f.id} className="flex items-center gap-3 px-3 py-2 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)]">
                              <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-[var(--db-surface3)] shrink-0">
                                {isImage(f.type) ? <Image size={14} className="text-[var(--db-accent)]" /> : <FileIcon size={14} className="text-[var(--db-text2)]" />}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="text-xs font-medium truncate">{f.name}</div>
                                <div className="text-[10px] text-[var(--db-text3)]">{formatSize(f.size)} · stored on server</div>
                              </div>
                              <button onClick={() => removeFile(f.id)} className="p-1 rounded hover:bg-[var(--db-surface3)] text-[var(--db-text3)] hover:text-red-400 transition-all">
                                <Trash2 size={12} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {activeTab === 'preview' && (
                    <div className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] overflow-hidden">
                      <div className="px-4 py-3 border-b border-[var(--db-border)] bg-[var(--db-surface2)]">
                        <h4 className="font-semibold text-sm" style={{ fontFamily: 'Sora' }}>Complete Preview</h4>
                      </div>
                      <div className="p-4 space-y-3">
                        {variableName && (
                          <div className="flex items-center gap-2">
                            <code className="text-sm font-mono text-[var(--db-accent)] bg-[var(--db-surface2)] px-2 py-0.5 rounded">{variableName}</code>
                            {variableValue && <span className="text-sm text-[var(--db-text)]">→ {variableValue}</span>}
                          </div>
                        )}
                        {previewHtml ? (
                          <div dangerouslySetInnerHTML={{ __html: previewHtml }} />
                        ) : null}
                        {uploadedFiles.map((f) => (
                          <div key={f.id} className="rounded-lg border border-[var(--db-border)] p-3">
                            <div className="text-xs font-medium mb-2 text-[var(--db-text2)]">{f.name}</div>
                            {isImage(f.type) ? (
                              <img src={f.fileUrl} alt={f.name} className="max-w-full max-h-48 rounded object-contain bg-white" />
                            ) : (
                              <div className="flex items-center gap-2 text-xs text-[var(--db-text2)]">
                                <FileText size={14} />
                                <span>{formatSize(f.size)}</span>
                              </div>
                            )}
                          </div>
                        ))}
                        {!variableName && uploadedFiles.length === 0 && (
                          <p className="text-sm text-[var(--db-text3)] text-center py-6">Nothing to preview yet. Add content or upload files.</p>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                    System Variables
                  </label>
                  <p className="text-xs text-[var(--db-text3)] mb-2">Click a system variable to use it as a template.</p>
                  <div className="space-y-1">
                    {SYSTEM_VARIABLES.map((sv) => (
                      <button
                        key={sv.name}
                        onClick={() => { if (createdId === null) { setVariableName(sv.name); setDescription(sv.description); } }}
                        disabled={createdId !== null}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] hover:border-[var(--db-accent)]/30 transition-all text-left group disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        <div className="flex items-center gap-3">
                          <code className="text-sm font-mono text-[var(--db-accent)]">{sv.name}</code>
                          <span className="text-xs text-[var(--db-text3)]">{sv.description}</span>
                        </div>
                        <Copy size={13} className="text-[var(--db-text3)] opacity-0 group-hover:opacity-100 transition-opacity" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="col-span-2">
                <div className="sticky top-0">
                  <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                    Variable Summary
                  </label>
                  <div className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] overflow-hidden">
                    <div className="px-4 py-3 border-b border-[var(--db-border)] bg-[var(--db-surface2)]">
                      <h4 className="font-semibold text-sm" style={{ fontFamily: 'Sora' }}>Summary</h4>
                    </div>
                    <div className="p-4">
                      {variableName.trim() ? (
                        <table className="w-full text-sm">
                          <tbody>
                            <tr className="border-b border-[var(--db-border)]">
                              <td className="py-2 pr-4 text-xs text-[var(--db-text2)] font-medium w-24">Name</td>
                              <td className="py-2">
                                <code className="text-sm font-mono text-[var(--db-accent)] bg-[var(--db-surface2)] px-2 py-0.5 rounded">{variableName}</code>
                              </td>
                            </tr>
                            <tr className="border-b border-[var(--db-border)]">
                              <td className="py-2 pr-4 text-xs text-[var(--db-text2)] font-medium">Value</td>
                              <td className="py-2 text-[var(--db-text)]">
                                {variableValue || <span className="text-[var(--db-text3)] italic">No default</span>}
                              </td>
                            </tr>
                            <tr className="border-b border-[var(--db-border)]">
                              <td className="py-2 pr-4 text-xs text-[var(--db-text2)] font-medium">Description</td>
                              <td className="py-2 text-[var(--db-text)]">
                                {description || <span className="text-[var(--db-text3)] italic">No description</span>}
                              </td>
                            </tr>
                            <tr className="border-b border-[var(--db-border)]">
                              <td className="py-2 pr-4 text-xs text-[var(--db-text2)] font-medium">Category</td>
                              <td className="py-2">
                                <span className="text-[10px] px-2 py-0.5 rounded-full border border-[var(--db-border2)] text-[var(--db-text2)]">{category}</span>
                              </td>
                            </tr>
                            <tr>
                              <td className="py-2 pr-4 text-xs text-[var(--db-text2)] font-medium">Files</td>
                              <td className="py-2 text-[var(--db-text)]">
                                {uploadedFiles.length > 0 ? (
                                  <span className="text-xs text-[var(--db-accent)]">{uploadedFiles.length} file(s) attached</span>
                                ) : (
                                  <span className="text-[var(--db-text3)] italic">None</span>
                                )}
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      ) : (
                        <p className="text-sm text-[var(--db-text3)] text-center py-6">Fill in the variable details to see a summary.</p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between px-6 py-4 border-t border-[var(--db-border)] bg-[var(--db-surface)]">
          <button
            onClick={handleClose}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)] transition-all"
          >
            Cancel
          </button>

          <div className="flex items-center gap-3">
            <button
              onClick={handleSaveDraft}
              disabled={!isValid}
              className="flex items-center gap-2 px-4 py-2 rounded-lg border border-[var(--db-border)] text-sm text-[var(--db-text2)] hover:text-[var(--db-text)] transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Save size={14} />
              Save as Draft
            </button>
            <button
              onClick={handlePublish}
              disabled={!isValid}
              className="flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              style={{ backgroundColor: 'var(--db-accent)', color: 'var(--db-bg)' }}
            >
              <Send size={14} />
              Publish
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
