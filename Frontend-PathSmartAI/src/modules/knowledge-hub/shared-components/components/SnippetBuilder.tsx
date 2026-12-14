import React, { useState, useEffect, useMemo } from 'react';
import { X, Save, Send, Plus, X as XIcon, Search } from 'lucide-react';
import DOMPurify from 'dompurify';
import { SharedEditor } from './SharedEditor';
import { useSharedComponents } from '../store/sharedComponentsStore';
import { sharedComponentsService, getSharedContextIds, mapApiToComponent } from '../services/sharedComponentsService';
import type { ComponentType } from '../types/shared-components.types';

const SNIPPET_TYPES: { type: ComponentType; label: string; icon: string; color: string }[] = [
  { type: 'warning', label: 'Warning', icon: '⚠️', color: '#f87171' },
  { type: 'info', label: 'Info', icon: 'ℹ️', color: '#60a5fa' },
  { type: 'tip', label: 'Tip', icon: '💡', color: '#34d399' },
  { type: 'note', label: 'Note', icon: '📝', color: '#fbbf24' },
  { type: 'code-block', label: 'Code Block', icon: '💻', color: '#a78bfa' },
  { type: 'snippet', label: 'Reusable Content', icon: '🧩', color: '#14b8a6' },
];

const PREDEFINED_SNIPPETS: { name: string; type: ComponentType; content: string; description: string }[] = [
  {
    name: 'Deprecation Warning',
    type: 'warning',
    description: 'Warning about upcoming deprecations',
    content: '<div class="warning-callout" style="background:#fef2f2;border:1px solid #fecaca;border-left:4px solid #f87171;border-radius:8px;padding:16px;"><strong style="color:#b91c1c;">⚠️ Deprecation Warning</strong><p style="color:#991b1b;margin-top:8px;">This feature is deprecated and will be removed in a future version. Please migrate to the new implementation as soon as possible.</p></div>',
  },
  {
    name: 'Pro Tip: Keyboard',
    type: 'tip',
    description: 'Keyboard shortcut tip',
    content: '<div style="background:#f0fdf4;border:1px solid #bbf7d0;border-left:4px solid #34d399;border-radius:8px;padding:16px;"><strong style="color:#15803d;">💡 Pro Tip</strong><p style="color:#166534;margin-top:8px;">Use <kbd style="background:#e2e8f0;padding:2px 8px;border-radius:4px;font-size:12px;border:1px solid #cbd5e1;">Ctrl</kbd> + <kbd style="background:#e2e8f0;padding:2px 8px;border-radius:4px;font-size:12px;border:1px solid #cbd5e1;">K</kbd> to quickly open the command palette and access any feature in seconds.</p></div>',
  },
  {
    name: 'Security Note',
    type: 'note',
    description: 'Security best practices note',
    content: '<div style="background:#fefce8;border:1px solid #fef08a;border-left:4px solid #fbbf24;border-radius:8px;padding:16px;"><strong style="color:#854d0e;">📝 Security Note</strong><p style="color:#713f12;margin-top:8px;">Always validate user input on the server side. Never trust client-side validation alone as it can be bypassed. Use parameterized queries to prevent SQL injection.</p></div>',
  },
  {
    name: 'Code Example',
    type: 'code-block',
    description: 'Reusable code pattern',
    content: '<pre style="background:#1e1e2e;color:#cdd6f4;border-radius:8px;padding:16px;overflow-x:auto;font-size:13px;line-height:1.5;"><code><span style="color:#cba6f7;">import</span> <span style="color:#cdd6f4;">{ </span><span style="color:#89b4fa;">useState</span><span style="color:#cdd6f4;"> } </span><span style="color:#cba6f7;">from</span><span style="color:#cdd6f4;"> </span><span style="color:#a6e3a1;">\'react\'</span><span style="color:#cdd6f4;">;\n\n</span><span style="color:#cba6f7;">function</span><span style="color:#cdd6f4;"> </span><span style="color:#89b4fa;">Example</span><span style="color:#cdd6f4;">() {\n  </span><span style="color:#cba6f7;">const</span><span style="color:#cdd6f4;"> [</span><span style="color:#89b4fa;">count</span><span style="color:#cdd6f4;">, </span><span style="color:#89b4fa;">setCount</span><span style="color:#cdd6f4;">] = </span><span style="color:#89b4fa;">useState</span><span style="color:#cdd6f4;">(</span><span style="color:#fab387;">0</span><span style="color:#cdd6f4;">);\n  </span><span style="color:#cba7f6;">return</span><span style="color:#cdd6f4;"> </span><span style="color:#89b4fa;">count</span><span style="color:#cdd6f4;">;\n}</span></code></pre>',
  },
  {
    name: 'Beta Feature',
    type: 'info',
    description: 'Beta feature callout',
    content: '<div style="background:#eff6ff;border:1px solid #bfdbfe;border-left:4px solid #60a5fa;border-radius:8px;padding:16px;"><strong style="color:#1e40af;">ℹ️ Beta Feature</strong><p style="color:#1e3a8a;margin-top:8px;">This feature is currently in beta. Some functionality may change. We welcome your feedback at <a href="mailto:feedback@company.com" style="color:#2563eb;text-decoration:underline;">feedback@company.com</a>.</p></div>',
  },
  {
    name: 'Custom',
    type: 'snippet',
    description: 'Start from scratch',
    content: '',
  },
];

function SnippetPreview({ name, type, content, typeConfig }: {
  name: string;
  type: ComponentType;
  content: string;
  typeConfig: typeof SNIPPET_TYPES[number];
}) {
  if (!content && !name) {
    return (
      <div className="flex items-center justify-center h-full min-h-[200px]">
        <p className="text-sm text-[var(--db-text3)]">Fill in the details to see a preview...</p>
      </div>
    );
  }

  const sanitizedContent = useMemo(
    () => DOMPurify.sanitize(content || `<p style="color:#94a3b8;font-style:italic;">No content yet...</p>`),
    [content]
  );

  return (
    <div className="space-y-4">
      {name && (
        <div className="flex items-center gap-2">
          <span className="text-lg">{typeConfig.icon}</span>
          <h3 className="font-bold text-sm">{name}</h3>
        </div>
      )}
      <div
        className="bg-white text-black rounded-lg p-4 shadow-sm border prose prose-sm max-w-none"
        dangerouslySetInnerHTML={{
          __html: sanitizedContent,
        }}
      />
    </div>
  );
}

export function SnippetBuilder({ editId, onClose }: { editId?: string | null; onClose?: () => void } = {}) {
  const { state, closeBuilder, resetBuilder, addComponent, updateComponent, updateBuilderState, closeBuilderEdit } = useSharedComponents();
  const handleClose = () => {
    if (isEditMode) closeBuilderEdit();
    if (onClose) onClose();
    else closeBuilder();
  };
  const editingId = editId ?? null;
  const isEditMode = editingId !== null && editingId !== '';
  const [name, setName] = useState('');
  const [selectedType, setSelectedType] = useState<ComponentType>('snippet');
  const [content, setContent] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [selectedPredefined, setSelectedPredefined] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [contentRev, setContentRev] = useState(0);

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
        setName(String(row.name ?? ''));
        const rowTags = Array.isArray(row.tags) ? (row.tags as unknown[]).map(String) : [];
        const typeTag = rowTags.find((t) => SNIPPET_TYPES.some((st) => st.type === t));
        setSelectedType((typeTag as ComponentType) ?? 'snippet');
        setTags(rowTags.filter((t) => t !== typeTag));
        setContent(String(row.content_html ?? row.content_text ?? ''));
        setContentRev((r) => r + 1);
        setEditLoading(false);
      },
      (e) => {
        if (cancelled) return;
        setEditError(e instanceof Error ? e.message : 'Failed to load snippet');
        setEditLoading(false);
      }
    );
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingId]);
  const [editorMode, setEditorMode] = useState<'basic' | 'advanced'>('advanced');
  const [contentSource, setContentSource] = useState<'manual' | 'upload'>('manual');

  const typeConfig = SNIPPET_TYPES.find(t => t.type === selectedType) || SNIPPET_TYPES[5];

  const handleAddTag = () => {
    const tag = tagInput.trim().toLowerCase();
    if (tag && !tags.includes(tag)) {
      setTags([...tags, tag]);
      setTagInput('');
    }
  };

  const handleRemoveTag = (tag: string) => {
    setTags(tags.filter(t => t !== tag));
  };

  const handleSelectPredefined = (snippet: typeof PREDEFINED_SNIPPETS[number]) => {
    setSelectedPredefined(snippet.name);
    setName(snippet.name);
    setSelectedType(snippet.type);
    setContent(snippet.content);
  };

  const canSave = name.trim().length > 0 && !saving && !editLoading && !editError;

  const buildUpdatePayload = () => {
    const { userId } = getSharedContextIds();
    return {
      contentHtml: content || '<p>Empty snippet</p>',
      tags: [...tags, selectedType],
      userId,
    };
  };

  const applyRefetchedRow = (full: Record<string, any>) => {
    const raw = full as unknown as Record<string, unknown>;
    const row = (typeof raw.component_id === 'string'
      ? raw
      : (raw.data as Record<string, unknown> | undefined)) ?? {};
    updateComponent(mapApiToComponent(row as Record<string, any>));
  };

  const handleSaveEdit = async () => {
    if (!isEditMode || !editingId || !canSave) return;
    setSaving(true);
    setApiError(null);
    try {
      await sharedComponentsService.update(editingId, buildUpdatePayload());
      const full = await sharedComponentsService.get(editingId);
      applyRefetchedRow(full);
      resetBuilder();
      handleClose();
    } catch (e) {
      setApiError(e instanceof Error ? e.message : 'Failed to save snippet');
    } finally {
      setSaving(false);
    }
  };

  const handlePublishEdit = async () => {
    if (!isEditMode || !editingId || !canSave) return;
    setSaving(true);
    setApiError(null);
    try {
      const { userId } = getSharedContextIds();
      await sharedComponentsService.update(editingId, buildUpdatePayload());
      await sharedComponentsService.publish(editingId, userId);
      const full = await sharedComponentsService.get(editingId);
      applyRefetchedRow(full);
      resetBuilder();
      handleClose();
    } catch (e) {
      setApiError(e instanceof Error ? e.message : 'Failed to publish snippet');
    } finally {
      setSaving(false);
    }
  };

  const buildCreatePayload = () => {
    const { productId, userId } = getSharedContextIds();
    // NOTE (Task 6 review carry-over): no user-controlled strings are interpolated
    // into contentHtml here — content is sent as-is and sanitized by the backend
    // (sanitize-html) + preview-sanitized with DOMPurify above. DB type stays
    // "snippet" (the backend enum has no warning/info/tip variants); the UI
    // subtype (selectedType) + user tags are persisted queryably in tags.
    return {
      productId,
      userId,
      createdBy: userId,
      type: 'snippet' as const,
      name: (name.trim() || 'Untitled Snippet').slice(0, 50),
      category: 'custom',
      language: 'html',
      editorMode,
      contentHtml: content || '<p>Empty snippet</p>',
      tags: [...tags, selectedType],
    };
  };

  const handleSaveDraft = async () => {
    if (!canSave) return;
    setSaving(true);
    setApiError(null);
    try {
      const row = await sharedComponentsService.create(buildCreatePayload());
      addComponent(mapApiToComponent(row));
      resetBuilder();
      closeBuilder();
    } catch (e) {
      setApiError(e instanceof Error ? e.message : 'Failed to save draft');
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!canSave) return;
    setSaving(true);
    setApiError(null);
    try {
      const { userId } = getSharedContextIds();
      const row = await sharedComponentsService.create(buildCreatePayload());
      const createdId = String((row as Record<string, unknown>).component_id ?? (row as Record<string, unknown>).id);
      // Backend publish returns {success:true}, NOT a row — re-fetch for the row.
      await sharedComponentsService.publish(createdId, userId);
      const full = await sharedComponentsService.get(createdId);
      addComponent(mapApiToComponent(full));
      resetBuilder();
      closeBuilder();
    } catch (e) {
      setApiError(e instanceof Error ? e.message : 'Failed to publish snippet');
    } finally {
      setSaving(false);
    }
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
            <h2 className="font-bold text-lg" style={{ fontFamily: 'Sora' }}>{isEditMode ? 'Edit Snippet' : 'Create Snippet'}</h2>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={isEditMode ? handleSaveEdit : handleSaveDraft}
              disabled={!canSave}
              className="flex items-center gap-2 px-4 py-2 rounded-lg border border-[var(--db-border)] text-sm text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)] transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Save size={14} />
              {saving ? 'Saving…' : isEditMode ? 'Save Changes' : 'Save Draft'}
            </button>
            <button
              onClick={isEditMode ? handlePublishEdit : handlePublish}
              disabled={!canSave}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              style={{ backgroundColor: 'var(--db-accent)', color: 'var(--db-bg)' }}
            >
              <Send size={14} />
              Publish
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {apiError && (
            <div className="max-w-5xl mx-auto mb-4">
              <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{apiError}</p>
            </div>
          )}
          <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-5 gap-6">
            <div className="lg:col-span-3 space-y-6">
              <div>
                <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                  Snippet Name *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., API Key Rotation Warning"
                  disabled={isEditMode}
                  title={isEditMode ? 'Name/slug is immutable after creation' : undefined}
                  className="w-full px-4 py-2.5 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)] disabled:opacity-60 disabled:cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-3">
                  Snippet Type
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {SNIPPET_TYPES.map((st) => {
                    const isSelected = selectedType === st.type;
                    return (
                      <button
                        key={st.type}
                        disabled={isEditMode}
                        title={isEditMode ? 'Type is immutable after creation' : undefined}
                        onClick={() => setSelectedType(st.type)}
                        className={`flex flex-col items-center gap-2 p-3 rounded-xl border transition-all ${
                          isSelected
                            ? 'border-[var(--db-accent)] bg-[var(--db-accent)]/8 shadow-sm'
                            : 'border-[var(--db-border)] bg-[var(--db-surface2)] hover:border-[var(--db-border2)] hover:bg-[var(--db-surface3)]'
                        }`}
                      >
                        <div
                          className="w-9 h-9 rounded-lg flex items-center justify-center text-base"
                          style={{ backgroundColor: `${st.color}18` }}
                        >
                          {st.icon}
                        </div>
                        <span className="text-[11px] font-semibold text-center leading-tight">{st.label}</span>
                        {isSelected && (
                          <div className="w-full h-0.5 rounded-full" style={{ backgroundColor: 'var(--db-accent)' }} />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <SharedEditor
                value={content}
                onChange={setContent}
                editorMode={editorMode}
                onEditorModeChange={setEditorMode}
                contentSource={contentSource}
                onContentSourceChange={setContentSource}
                productId={getSharedContextIds().productId}
                height="280px"
                editorKey={isEditMode ? `snippet-edit-${editingId}-r${contentRev}` : 'create'}
              />
              {isEditMode && editLoading && (
                <p className="text-xs text-[var(--db-text2)] mt-2">Loading snippet…</p>
              )}
              {isEditMode && editError && (
                <p className="text-xs text-red-400 mt-2">{editError}</p>
              )}

              <div>
                <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                  Tags
                </label>
                <div className="flex items-center gap-2 mb-2">
                  <input
                    type="text"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddTag(); } }}
                    placeholder="Add a tag and press Enter..."
                    className="flex-1 px-4 py-2 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)]"
                  />
                  <button
                    onClick={handleAddTag}
                    className="p-2 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-[var(--db-text2)] hover:text-[var(--db-text)] transition-colors"
                  >
                    <Plus size={16} />
                  </button>
                </div>
                {tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {tags.map((tag) => (
                      <span
                        key={tag}
                        className="flex items-center gap-1 text-[11px] px-2 py-1 rounded-full border border-[var(--db-border2)] text-[var(--db-text2)]"
                      >
                        #{tag}
                        <button onClick={() => handleRemoveTag(tag)} className="hover:text-[var(--db-text)]">
                          <XIcon size={10} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-2 space-y-6">
              <div>
                <h3 className="text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-3 flex items-center gap-2">
                  <Search size={12} />
                  Predefined Snippets
                </h3>
                <div className="space-y-2">
                  {PREDEFINED_SNIPPETS.map((snippet) => {
                    const st = SNIPPET_TYPES.find(t => t.type === snippet.type);
                    const isSelected = selectedPredefined === snippet.name;
                    return (
                      <button
                        key={snippet.name}
                        onClick={() => handleSelectPredefined(snippet)}
                        className={`w-full flex items-center gap-3 p-3 rounded-xl border transition-all text-left ${
                          isSelected
                            ? 'border-[var(--db-accent)] bg-[var(--db-accent)]/8'
                            : 'border-[var(--db-border)] bg-[var(--db-surface2)] hover:border-[var(--db-border2)] hover:bg-[var(--db-surface3)]'
                        }`}
                      >
                        <div
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-sm shrink-0"
                          style={{ backgroundColor: `${st?.color || '#14b8a6'}18` }}
                        >
                          {st?.icon || '🧩'}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold">{snippet.name}</div>
                          <div className="text-[10px] text-[var(--db-text2)] truncate">{snippet.description}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface2)] p-4">
                <h3 className="text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-3">
                  Preview
                </h3>
                <div className="rounded-lg border border-[var(--db-border)] bg-white/5 overflow-hidden min-h-[200px]">
                  <SnippetPreview
                    name={name}
                    type={selectedType}
                    content={content}
                    typeConfig={typeConfig}
                  />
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
              onClick={isEditMode ? handleSaveEdit : handleSaveDraft}
              disabled={!canSave}
              className="flex items-center gap-2 px-4 py-2 rounded-lg border border-[var(--db-border)] text-sm text-[var(--db-text2)] hover:text-[var(--db-text)] transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Save size={14} />
              {saving ? 'Saving…' : isEditMode ? 'Save Changes' : 'Save as Draft'}
            </button>
            <button
              onClick={isEditMode ? handlePublishEdit : handlePublish}
              disabled={!canSave}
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
