import React, { useState, useEffect, useMemo } from 'react';
import { X, Save, Send, FileText, Upload, Eye, Code, BookTemplate, FileDown, FileUp } from 'lucide-react';
import DOMPurify from 'dompurify';
import { SharedEditor } from './SharedEditor';
import { useSharedComponents } from '../store/sharedComponentsStore';
import { sharedComponentsService, getSharedContextIds, mapApiToComponent } from '../services/sharedComponentsService';
import type { LibraryCategory } from '../types/shared-components.types';

const TEMPLATE_CATEGORIES = ['API Docs', 'User Guide', 'Integration', 'Reference', 'Troubleshooting', 'Release Notes', 'Custom'] as const;

/** Escape user-controlled strings before embedding them in preview HTML. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const LANGUAGES = ['JavaScript', 'Python', 'TypeScript', 'Java', 'Go', 'Ruby', 'C#', 'PHP', 'Swift', 'Kotlin', 'Rust', 'Shell/Bash', 'SQL', 'YAML/JSON', 'Markdown', 'Plain Text', 'Other'] as const;

type ContentSource = 'manual' | 'upload';
type EditorMode = 'basic' | 'advanced';

interface PredefinedTemplate {
  id: string;
  name: string;
  icon: string;
  description: string;
  content: string;
}

const PREDEFINED_TEMPLATES: PredefinedTemplate[] = [
  {
    id: 'api-reference',
    name: 'API Reference Template',
    icon: '🔌',
    description: 'Endpoints, parameters, and responses sections',
    content: `# API Reference\n\n## Endpoints\n### GET /{resource}\nDescription of the endpoint.\n\n### POST /{resource}\nDescription of the endpoint.\n\n## Parameters\n| Parameter | Type | Required | Description |\n|-----------|------|----------|-------------|\n| {param1} | string | Yes | Description |\n| {param2} | number | No | Description |\n\n## Responses\n| Status Code | Description |\n|-------------|-------------|\n| 200 | Successful response |\n| 400 | Bad request |\n| 401 | Unauthorized |\n| 500 | Server error |\n\n## Example Request\n\`\`\`\ncurl -X GET https://api.example.com/v1/{resource}\n\`\`\``,
  },
  {
    id: 'quick-start',
    name: 'Quick Start Guide',
    icon: '🚀',
    description: 'Prerequisites, installation, and usage sections',
    content: `# Quick Start Guide\n\n## Prerequisites\n- {prerequisite_1}\n- {prerequisite_2}\n- {prerequisite_3}\n\n## Installation\nStep-by-step installation instructions:\n1. {step_1}\n2. {step_2}\n3. {step_3}\n\n## Usage\nBasic usage example:\n\`\`\`\n{code_example}\n\`\`\`\n\n## Next Steps\n- {next_step_1}\n- {next_step_2}`,
  },
  {
    id: 'troubleshooting',
    name: 'Troubleshooting Guide',
    icon: '🔧',
    description: 'Symptoms, causes, and solutions sections',
    content: `# Troubleshooting Guide\n\n## Common Symptoms\n- {symptom_1}\n- {symptom_2}\n- {symptom_3}\n\n## Root Causes\n- {cause_1}\n- {cause_2}\n\n## Solutions\n### Issue: {issue_name}\n**Cause:** {cause_description}\n**Solution:**\n1. {step_1}\n2. {step_2}\n3. {step_3}\n\n### Issue: {issue_name_2}\n**Cause:** {cause_description_2}\n**Solution:**\n1. {step_1}\n2. {step_2}\n\n## Prevention\n- {prevention_tip_1}\n- {prevention_tip_2}`,
  },
  {
    id: 'integration',
    name: 'Integration Guide',
    icon: '🔗',
    description: 'Overview, setup, and configuration sections',
    content: `# Integration Guide\n\n## Overview\n{integration_overview}\n\n## Prerequisites\n- {prerequisite_1}\n- {prerequisite_2}\n\n## Setup\n### Step 1: {step_1_title}\n{step_1_description}\n\n### Step 2: {step_2_title}\n{step_2_description}\n\n## Configuration\n\`\`\`\n{config_example}\n\`\`\`\n\n| Setting | Value | Description |\n|---------|-------|-------------|\n| {setting_1} | {value_1} | {desc_1} |\n| {setting_2} | {value_2} | {desc_2} |\n\n## Testing the Integration\n{testing_instructions}`,
  },
  {
    id: 'release-notes',
    name: 'Release Notes Template',
    icon: '📋',
    description: 'Version, features, fixes, and known issues sections',
    content: `# Release Notes\n\n## Version {version_number}\n**Release Date:** {release_date}\n\n## New Features\n- {feature_1}\n- {feature_2}\n- {feature_3}\n\n## Improvements\n- {improvement_1}\n- {improvement_2}\n\n## Bug Fixes\n- {fix_1}\n- {fix_2}\n- {fix_3}\n\n## Breaking Changes\n- {breaking_change_1}\n\n## Known Issues\n- {known_issue_1}\n- {known_issue_2}\n\n## Deprecations\n- {deprecation_1}`,
  },
  {
    id: 'custom',
    name: 'Custom Template',
    icon: '✨',
    description: 'Start with a blank template',
    content: '',
  },
];

export function TemplateBuilder({ onClose, editId }: { onClose?: () => void; editId?: string | null } = {}) {
  const { state, dispatch, closeBuilder, addComponent, updateComponent, resetBuilder, updateBuilderState } = useSharedComponents();
  const handleClose = onClose ?? closeBuilder;

  // Edit mode (T2): when the T5 row Edit action passes an existing component
  // id, the builder prefills from service.get(editId) and saves via
  // service.update. This copies VariableBuilder's createdId update channel
  // (update, then re-fetch get() because update returns no row).

  const [templateName, setTemplateName] = useState('');
  const [templateCategory, setTemplateCategory] = useState<string>('Custom');
  const [language, setLanguage] = useState<string>('Plain Text');
  const [editorMode, setEditorMode] = useState<EditorMode>('basic');
  const [contentSource, setContentSource] = useState<ContentSource>('manual');
  const [content, setContent] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  // Edit-mode state (create path untouched — tags/fileUrl below are edit-only).
  const editingId = editId ?? null;
  const isEditMode = editingId !== null && editingId !== '';
  const [tags, setTags] = useState<string[]>([]);
  const [tagsInput, setTagsInput] = useState('');
  const [uploadedFileUrl, setUploadedFileUrl] = useState<string | null>(null);
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editSlug, setEditSlug] = useState<string | null>(null);
  const [editVersion, setEditVersion] = useState<number | null>(null);
  const [editStatus, setEditStatus] = useState<string | null>(null);
  // R4: edit-mode content revision — bumped on select/upload in basic mode so
  // the Tiptap key below remounts (same T7-fix key-remount + setContent
  // mechanism; Monaco advanced path is controlled-value and needs no bump).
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
        // Name/category/language are create-time-only (update schema rejects
        // them) — prefilled here and rendered read-only below.
        setTemplateName(String(row.name ?? ''));
        setTemplateCategory(String(row.category ?? 'Custom'));
        setLanguage(String(row.language ?? 'Plain Text'));
        setContent(String(row.content_html ?? row.content_text ?? ''));
        const rowTags = Array.isArray(row.tags) ? (row.tags as unknown[]).map(String) : [];
        setTags(rowTags);
        setTagsInput(rowTags.join(', '));
        setEditorMode(row.editor_mode === 'advanced' ? 'advanced' : 'basic');
        setEditSlug(typeof row.slug === 'string' ? row.slug : null);
        setEditVersion(typeof row.version === 'number' ? row.version : null);
        setEditStatus(typeof row.status === 'string' ? row.status : null);
        setEditLoading(false);
      },
      (e) => {
        if (cancelled) return;
        setEditError(e instanceof Error ? e.message : 'Failed to load template');
        setEditLoading(false);
      }
    );
    return () => { cancelled = true; };
    // Prefill once per edit target.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingId]);

  const handleSelectTemplate = (template: PredefinedTemplate) => {
    setSelectedTemplateId(template.id);
    setContent(template.content);
    // R4: Tiptap ignores content-prop changes after mount, so remount via the
    // key below (same T7-fix mechanism). Advanced/Monaco is controlled-value — skip.
    if (isEditMode && editorMode === 'basic') setContentRev((r) => r + 1);
    // Category is create-time-only — never overwrite it in edit mode.
    if (isEditMode) return;
    if (template.id === 'api-reference') setTemplateCategory('API Docs');
    else if (template.id === 'quick-start') setTemplateCategory('User Guide');
    else if (template.id === 'troubleshooting') setTemplateCategory('Troubleshooting');
    else if (template.id === 'integration') setTemplateCategory('Integration');
    else if (template.id === 'release-notes') setTemplateCategory('Release Notes');
    else if (template.id === 'custom') setTemplateCategory('Custom');
  };

  const canSave = templateName.trim().length > 0 && !saving && !editLoading && !editError;

  const buildCreatePayload = () => {
    const { productId, userId } = getSharedContextIds();
    return {
      productId,
      userId,
      createdBy: userId,
      name: templateName.trim().slice(0, 50),
      category: templateCategory,
      language,
      editorMode,
      contentHtml: content || '<p>Empty template content</p>',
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
      handleClose();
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
      await sharedComponentsService.publish(createdId, userId);
      const full = await sharedComponentsService.get(createdId);
      addComponent(mapApiToComponent(full));
      resetBuilder();
      handleClose();
    } catch (e) {
      setApiError(e instanceof Error ? e.message : 'Failed to publish template');
    } finally {
      setSaving(false);
    }
  };

  const buildUpdatePayload = () => {
    const { userId } = getSharedContextIds();
    return {
      contentHtml: content || '<p>Empty template content</p>',
      tags,
      ...(uploadedFileUrl ? { fileUrl: uploadedFileUrl } : {}),
      userId,
    };
  };

  const applyRefetchedRow = (full: Record<string, any>) => {
    const raw = full as unknown as Record<string, unknown>;
    const row = (typeof raw.component_id === 'string'
      ? raw
      : (raw.data as Record<string, unknown> | undefined)) ?? {};
    updateComponent(mapApiToComponent(row as Record<string, any>));
    if (typeof row.version === 'number') setEditVersion(row.version);
    if (typeof row.status === 'string') setEditStatus(row.status);
  };

  const handleSaveEdit = async () => {
    if (!isEditMode || !editingId || !canSave) return;
    setSaving(true);
    setApiError(null);
    try {
      // Update returns no row — re-fetch get() for the fresh row (established pattern).
      await sharedComponentsService.update(editingId, buildUpdatePayload());
      const full = await sharedComponentsService.get(editingId);
      applyRefetchedRow(full);
      resetBuilder();
      handleClose();
    } catch (e) {
      setApiError(e instanceof Error ? e.message : 'Failed to save template');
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
      // Backend publish returns {success:true}, NOT a row — re-fetch for the row.
      await sharedComponentsService.publish(editingId, userId);
      const full = await sharedComponentsService.get(editingId);
      applyRefetchedRow(full);
      resetBuilder();
      handleClose();
    } catch (e) {
      setApiError(e instanceof Error ? e.message : 'Failed to publish template');
    } finally {
      setSaving(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setApiError(null);
    try {
      const { productId } = getSharedContextIds();
      const result = await sharedComponentsService.upload(productId, file);
      // Edit-only: remembered for buildUpdatePayload (create payload unchanged).
      setUploadedFileUrl(result.fileUrl ?? null);
      if (result.extractedText) {
        setContent(result.extractedText);
      } else if (result.fileUrl) {
        setContent((prev) => `${prev}<p><img src="${escapeHtml(result.fileUrl)}" alt="${escapeHtml(file.name)}"/></p>`);
      }
      // R4: same T7-fix remount push as select — basic/Tiptap only (Monaco controlled).
      if (isEditMode && editorMode === 'basic') setContentRev((r) => r + 1);
      setContentSource('manual');
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const previewContent = useMemo(() => {
    if (!content) return '<div style="color:#888;padding:20px;text-align:center;">No content to preview. Select a template or write your own.</div>';
    return DOMPurify.sanitize(content);
  }, [content]);

  const selectedTemplate = PREDEFINED_TEMPLATES.find(t => t.id === selectedTemplateId);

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
            <div className="flex items-center gap-3">
              <h2 className="font-bold text-lg" style={{ fontFamily: 'Sora' }}>{isEditMode ? 'Edit Template' : 'Create Template'}</h2>
              <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-[var(--db-accent)]/10 text-[var(--db-accent)] border border-[var(--db-accent)]/20">
                custom-template
              </span>
              {isEditMode && editSlug && (
                <span className="px-2 py-0.5 text-[10px] font-mono rounded-full bg-[var(--db-surface2)] text-[var(--db-text2)] border border-[var(--db-border)]" title="Slug is immutable after creation">
                  {editSlug}{editVersion !== null ? ` · v${editVersion}` : ''}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowPreview(!showPreview)}
              className="flex items-center gap-2 px-3 py-2 rounded-lg border border-[var(--db-border)] text-sm text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)] transition-all"
            >
              <Eye size={14} />
              {showPreview ? 'Edit' : 'Preview'}
            </button>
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

        <div className="flex-1 overflow-y-auto">
          {apiError && contentSource === 'manual' && (
            <div className="max-w-5xl mx-auto pt-4 px-6">
              <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{apiError}</p>
            </div>
          )}
          {isEditMode && editLoading && (
            <div className="max-w-5xl mx-auto pt-4 px-6">
              <p className="text-xs text-[var(--db-text2)] bg-[var(--db-surface2)] border border-[var(--db-border)] rounded-lg px-3 py-2">Loading template…</p>
            </div>
          )}
          {isEditMode && editError && (
            <div className="max-w-5xl mx-auto pt-4 px-6">
              <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{editError}</p>
            </div>
          )}
          {!showPreview ? (
            <div className="p-6">
              <div className="max-w-5xl mx-auto space-y-8">

                <div>
                  <h3 className="font-bold text-lg mb-1" style={{ fontFamily: 'Sora' }}>Template Details</h3>
                  <p className="text-sm text-[var(--db-text2)]">Define the basic properties of your template.</p>
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                      Template Name *
                    </label>
                    <input
                      type="text"
                      value={templateName}
                      onChange={(e) => setTemplateName(e.target.value)}
                      placeholder="e.g., API Quick Reference"
                      disabled={isEditMode}
                      title={isEditMode ? `Slug "${editSlug ?? ''}" is immutable after creation` : undefined}
                      className="w-full px-4 py-2.5 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)] disabled:opacity-60 disabled:cursor-not-allowed"
                    />
                    {isEditMode && editSlug && (
                      <p className="text-[11px] text-[var(--db-text3)] mt-1">
                        Slug: <code className="font-mono text-[var(--db-accent)]">{editSlug}</code> (locked — name/slug immutable)
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                      Template Category
                    </label>
                    <select
                      value={templateCategory}
                      onChange={(e) => setTemplateCategory(e.target.value)}
                      disabled={isEditMode}
                      title={isEditMode ? 'Category is create-time-only — immutable after creation' : undefined}
                      className="w-full px-4 py-2.5 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {TEMPLATE_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                      Language
                    </label>
                    <select
                      value={language}
                      onChange={(e) => setLanguage(e.target.value)}
                      disabled={isEditMode}
                      title={isEditMode ? 'Language is create-time-only — immutable after creation' : undefined}
                      className="w-full px-4 py-2.5 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {LANGUAGES.map((lang) => (
                        <option key={lang} value={lang}>{lang}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {isEditMode && (
                  <div>
                    <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                      Tags (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={tagsInput}
                      onChange={(e) => {
                        setTagsInput(e.target.value);
                        setTags(e.target.value.split(',').map((t) => t.trim()).filter(Boolean));
                      }}
                      placeholder="e.g., api, quickstart"
                      className="w-full px-4 py-2.5 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)]"
                    />
                  </div>
                )}

                <SharedEditor
                  value={content}
                  onChange={(html) => {
                    setContent(html);
                    if (selectedTemplateId) setSelectedTemplateId(null);
                  }}
                  editorMode={editorMode}
                  onEditorModeChange={setEditorMode}
                  contentSource={contentSource}
                  onContentSourceChange={setContentSource}
                  productId={getSharedContextIds().productId}
                  editorKey={isEditMode ? `template-edit-${editingId}-v${editVersion ?? 'pending'}-r${contentRev}` : 'create'}
                />

              </div>
            </div>
          ) : (
            <div className="p-6">
              <div className="max-w-5xl mx-auto">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="font-bold text-lg" style={{ fontFamily: 'Sora' }}>Template Preview</h3>
                    <p className="text-sm text-[var(--db-text2)]">Review how your template will look when rendered.</p>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-[var(--db-text2)]">
                    <span>Language: <span className="font-semibold text-[var(--db-text)]">{language}</span></span>
                    <span className="w-px h-4 bg-[var(--db-border)]" />
                    <span>Category: <span className="font-semibold text-[var(--db-text)]">{templateCategory}</span></span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-6">
                  <div className="rounded-xl border border-[var(--db-border)] overflow-hidden bg-[var(--db-surface)]">
                    <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--db-border)] bg-[var(--db-surface2)]">
                      <div className="flex items-center gap-2">
                        <BookTemplate size={14} className="text-[var(--db-text2)]" />
                        <span className="text-xs font-medium text-[var(--db-text2)]">Preview</span>
                      </div>
                      {templateName && (
                        <span className="text-xs font-semibold text-[var(--db-accent)]">{templateName}</span>
                      )}
                    </div>
                    <div className="bg-white rounded-b-xl min-h-[400px] max-h-[600px] overflow-y-auto">
                      <div className="p-8" dangerouslySetInnerHTML={{ __html: previewContent }} />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-4">
                    <div className="p-3 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-center">
                      <div className="text-xs text-[var(--db-text2)]">Status</div>
                      <div className="text-sm font-bold text-[var(--db-yellow)]">{isEditMode && editStatus ? `${editStatus}${editVersion !== null ? ` · v${editVersion}` : ''}` : 'Draft'}</div>
                    </div>
                    <div className="p-3 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-center">
                      <div className="text-xs text-[var(--db-text2)]">Category</div>
                      <div className="text-sm font-bold">{templateCategory}</div>
                    </div>
                    <div className="p-3 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-center">
                      <div className="text-xs text-[var(--db-text2)]">Language</div>
                      <div className="text-sm font-bold">{language}</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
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
