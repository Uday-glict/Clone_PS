import React, { useState, useEffect, useMemo } from 'react';
import { X, Save, Send, Eye, Code } from 'lucide-react';
import DOMPurify from 'dompurify';
import { useSharedComponents } from '../store/sharedComponentsStore';
import { sharedComponentsService, getSharedContextIds, mapApiToComponent } from '../services/sharedComponentsService';
import { COMPONENT_TYPE_CONFIG } from '../types/shared-components.types';
import type { ComponentType } from '../types/shared-components.types';

const SIMPLE_TYPES: { value: ComponentType; label: string }[] = [
  { value: 'info', label: 'Info' },
  { value: 'warning', label: 'Warning' },
  { value: 'custom', label: 'Other' },
];

/** Escape user-controlled prop values before interpolating into the skeleton. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Interpolate {title}/{tone}/{body} props into the skeleton, then sanitize. */
function renderWithProps(skeleton: string, props: { title: string; tone: string; body: string }): string {
  const interpolated = skeleton
    .split('{title}').join(escapeHtml(props.title))
    .split('{tone}').join(escapeHtml(props.tone))
    .split('{body}').join(escapeHtml(props.body));
  return DOMPurify.sanitize(interpolated);
}

export function ComponentBuilder({ editId }: { editId?: string | null } = {}) {
  const { state, closeBuilder, addComponent, updateComponent, resetBuilder, closeBuilderEdit } = useSharedComponents();
  const { builderState } = state;
  const editingId = editId ?? null;
  const isEditMode = editingId !== null && editingId !== '';
  const handleClose = () => {
    if (isEditMode) closeBuilderEdit();
    else closeBuilder();
  };
  const [name, setName] = useState(builderState.name || '');
  const [type, setType] = useState<ComponentType>(builderState.selectedType || 'info');
  const [content, setContent] = useState(
    builderState.content ||
      '<div class="custom-component"><h3>{title}</h3><p class="tone">{tone}</p><div class="body">{body}</div></div>'
  );
  const [propTitle, setPropTitle] = useState('');
  const [propTone, setPropTone] = useState('');
  const [propBody, setPropBody] = useState('');
  const [showPreview, setShowPreview] = useState(true);
  const [saving, setSaving] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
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
        setName(String(row.name ?? ''));
        setContent(String(row.content_html ?? row.content_text ?? ''));
        const schema = (row.props_schema ?? {}) as Record<string, unknown>;
        if (typeof schema.title === 'string') setPropTitle(schema.title);
        if (typeof schema.tone === 'string') setPropTone(schema.tone);
        if (typeof schema.body === 'string') setPropBody(schema.body);
        setEditLoading(false);
      },
      (e) => {
        if (cancelled) return;
        setEditError(e instanceof Error ? e.message : 'Failed to load component');
        setEditLoading(false);
      }
    );
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingId]);

  const typeConfig = COMPONENT_TYPE_CONFIG[type];

  const canSave = name.trim().length > 0 && !saving && !editLoading && !editError;

  const interpolatedPreview = useMemo(
    () => renderWithProps(content || '<p style="color:#999;">Start typing HTML to see preview...</p>', { title: propTitle, tone: propTone, body: propBody }),
    [content, propTitle, propTone, propBody]
  );

  const buildCreatePayload = () => {
    const { productId, userId } = getSharedContextIds();
    // NOTE: the skeleton travels as-is in contentHtml (backend sanitize-html);
    // prop values travel raw in propsSchema JSON (no interpolation) and are
    // escaped + DOMPurify-sanitized at preview above.
    return {
      productId,
      userId,
      createdBy: userId,
      type: 'custom-component' as const,
      name: (name.trim() || 'Untitled Component').slice(0, 50),
      category: 'custom',
      language: 'html',
      editorMode: 'basic' as const,
      contentHtml: content || '<p>Empty content</p>',
      propsSchema: { title: propTitle, tone: propTone, body: propBody },
      tags: [type],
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
    } catch (e) {
      setApiError(e instanceof Error ? e.message : 'Failed to publish component');
    } finally {
      setSaving(false);
    }
  };

  const buildUpdatePayload = () => {
    const { userId } = getSharedContextIds();
    return {
      contentHtml: content || '<p>Empty content</p>',
      propsSchema: { title: propTitle, tone: propTone, body: propBody },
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
      setApiError(e instanceof Error ? e.message : 'Failed to save component');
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
      setApiError(e instanceof Error ? e.message : 'Failed to publish component');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={handleClose} />

      <div className="relative w-full h-full bg-[var(--db-bg)] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--db-border)] bg-[var(--db-surface)] shrink-0">
          <div className="flex items-center gap-4">
            <button onClick={handleClose} className="p-1.5 rounded-md hover:bg-[var(--db-surface2)] text-[var(--db-text2)]">
              <X size={18} />
            </button>
            <div className="h-6 w-px bg-[var(--db-border)]" />
            <h2 className="font-bold text-lg" style={{ fontFamily: 'Sora' }}>{isEditMode ? 'Edit Custom Component' : 'Create Custom Component'}</h2>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={isEditMode ? handleSaveEdit : handleSaveDraft}
              disabled={!canSave}
              className="flex items-center gap-2 px-4 py-2 rounded-lg border border-[var(--db-border)] text-sm text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)] transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Save size={14} />
              {saving ? 'Saving…' : isEditMode ? 'Save Changes' : 'Save as Draft'}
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
          <div className="max-w-5xl mx-auto space-y-6">
            {apiError && (
              <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{apiError}</p>
            )}
            <div className="grid grid-cols-2 gap-6">
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                    Component Name *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Authentication Warning"
                    disabled={isEditMode}
                    title={isEditMode ? 'Name/slug is immutable after creation' : undefined}
                    className="w-full px-4 py-2.5 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)] disabled:opacity-60 disabled:cursor-not-allowed"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                    Type
                  </label>
                  <div className="flex gap-2">
                    {SIMPLE_TYPES.map((t) => (
                      <button
                        key={t.value}
                        disabled={isEditMode}
                        title={isEditMode ? 'Type is immutable after creation' : undefined}
                        onClick={() => setType(t.value)}
                        className={`flex-1 px-4 py-2.5 rounded-lg text-sm font-medium border transition-all ${
                          type === t.value
                            ? 'bg-[var(--db-accent)]/10 border-[var(--db-accent)]/30 text-[var(--db-accent)]'
                            : 'bg-[var(--db-surface2)] border-[var(--db-border)] text-[var(--db-text2)] hover:text-[var(--db-text)]'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  {typeConfig && (
                    <div className="mt-2 flex items-center gap-2 text-xs text-[var(--db-text2)]">
                      <span>{typeConfig.icon}</span>
                      <span>{typeConfig.description}</span>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                    Props (persisted to props_schema)
                  </label>
                  <p className="text-[11px] text-[var(--db-text3)] mb-2">
                    Use {'{title}'}, {'{tone}'} and {'{body}'} placeholders in the skeleton below — the preview interpolates these values.
                  </p>
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={propTitle}
                      onChange={(e) => setPropTitle(e.target.value)}
                      placeholder="title, e.g. Maintenance Tonight"
                      className="w-full px-4 py-2 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)]"
                    />
                    <input
                      type="text"
                      value={propTone}
                      onChange={(e) => setPropTone(e.target.value)}
                      placeholder="tone, e.g. warning"
                      className="w-full px-4 py-2 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)]"
                    />
                    <textarea
                      value={propBody}
                      onChange={(e) => setPropBody(e.target.value)}
                      placeholder="body, e.g. The API will be unavailable from 2–3 AM UTC."
                      rows={3}
                      className="w-full px-4 py-2 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)] resize-none"
                    />
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider">
                    Preview
                  </label>
                  <button
                    onClick={() => setShowPreview(!showPreview)}
                    className="flex items-center gap-1 text-xs text-[var(--db-accent)] hover:underline"
                  >
                    {showPreview ? <Code size={12} /> : <Eye size={12} />}
                    {showPreview ? 'Show Editor' : 'Show Preview'}
                  </button>
                </div>
                {showPreview ? (
                  <div className="rounded-lg border border-[var(--db-border)] overflow-hidden min-h-[300px] bg-white p-6">
                    <div dangerouslySetInnerHTML={{ __html: interpolatedPreview }} />
                  </div>
                ) : (
                  <textarea
                    readOnly
                    value={content}
                    rows={12}
                    className="w-full px-4 py-3 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm font-mono text-[var(--db-text)] resize-none leading-relaxed"
                  />
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                HTML Content
              </label>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <textarea
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    rows={16}
                    className="w-full px-4 py-3 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm font-mono text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 resize-none leading-relaxed"
                    spellCheck={false}
                    placeholder="<div>Your HTML content here...</div>"
                  />
                </div>
                <div className="rounded-lg border border-[var(--db-border)] overflow-hidden bg-white p-6 min-h-[400px]">
                  <div dangerouslySetInnerHTML={{ __html: interpolatedPreview }} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
