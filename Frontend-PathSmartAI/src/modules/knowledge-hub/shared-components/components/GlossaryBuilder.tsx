import React, { useState, useEffect } from 'react';
import { X, Save, Send, Plus, X as XIcon, BookOpen, Search } from 'lucide-react';
import { useSharedComponents } from '../store/sharedComponentsStore';
import { sharedComponentsService, getSharedContextIds, mapApiToComponent } from '../services/sharedComponentsService';

const GLOSSARY_CATEGORIES = ['Authentication', 'API', 'Security', 'Integration', 'Product', 'Technical', 'Compliance', 'Custom'] as const;

const SYSTEM_GLOSSARY: { term: string; definition: string; category: string }[] = [
  { term: 'OAuth 2.0', definition: 'An open standard for access delegation, commonly used for token-based authentication and authorization.', category: 'Authentication' },
  { term: 'REST API', definition: 'A set of architectural principles for designing networked applications, using HTTP requests to perform CRUD operations.', category: 'API' },
  { term: 'SDK', definition: 'A collection of software tools and libraries that developers use to build applications for specific platforms.', category: 'Technical' },
  { term: 'Webhook', definition: 'An HTTP callback that sends real-time data from one application to another when a specific event occurs.', category: 'Integration' },
  { term: 'JWT', definition: 'A compact, URL-safe token format for representing claims between two parties, often used for authentication.', category: 'Security' },
  { term: 'API Key', definition: 'A unique identifier used to authenticate a user or application when making API requests.', category: 'Security' },
  { term: 'Rate Limiting', definition: 'A technique for controlling the amount of incoming/outgoing traffic to/from a network or API to prevent abuse.', category: 'API' },
];

interface GlossaryBuilderProps {
  editId?: string | null;
  onClose: () => void;
}

export function GlossaryBuilder({ editId, onClose }: GlossaryBuilderProps) {
  const { addComponent, updateComponent, resetBuilder, closeBuilderEdit } = useSharedComponents();
  const editingId = editId ?? null;
  const isEditMode = editingId !== null && editingId !== '';
  const handleClose = () => {
    if (isEditMode) closeBuilderEdit();
    resetBuilder();
    onClose();
  };

  const [term, setTerm] = useState('');
  const [definition, setDefinition] = useState('');
  const [category, setCategory] = useState<string>('Authentication');
  const [relatedTerms, setRelatedTerms] = useState<string[]>([]);
  const [relatedInput, setRelatedInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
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
        setTerm(String(row.term ?? row.name ?? ''));
        setDefinition(String(row.definition ?? ''));
        if (typeof row.category === 'string' && row.category) setCategory(row.category);
        const rowTags = Array.isArray(row.tags) ? (row.tags as unknown[]).map(String) : [];
        const catTag = String(row.category ?? '').toLowerCase();
        setRelatedTerms(rowTags.filter((t) => t !== catTag).map((t) => t.replace(/-/g, ' ')));
        setEditLoading(false);
      },
      (e) => {
        if (cancelled) return;
        setEditError(e instanceof Error ? e.message : 'Failed to load glossary entry');
        setEditLoading(false);
      }
    );
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingId]);

  const filteredSystemTerms = SYSTEM_GLOSSARY.filter(s =>
    s.term.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleAddRelated = () => {
    const trimmed = relatedInput.trim();
    if (trimmed && !relatedTerms.includes(trimmed)) {
      setRelatedTerms([...relatedTerms, trimmed]);
      setRelatedInput('');
    }
  };

  const handleRemoveRelated = (t: string) => {
    setRelatedTerms(relatedTerms.filter(r => r !== t));
  };

  const handleLoadTemplate = (entry: typeof SYSTEM_GLOSSARY[number]) => {
    setTerm(entry.term);
    setDefinition(entry.definition);
    setCategory(entry.category);
  };

  const buildCreatePayload = () => {
    const { productId, userId } = getSharedContextIds();
    // NOTE: term/definition/category/relatedTerms go to their own columns via
    // the service payload (type 'glossary'). Tags persist the category +
    // related terms queryably. User strings travel raw in JSON (no
    // interpolation) — sanitized by the backend, escaped by React in previews.
    return {
      userId,
      productId,
      type: 'glossary' as const,
      name: (term.trim() || 'Untitled Glossary Term').slice(0, 50),
      category,
      language: 'text',
      editorMode: 'basic' as const,
      term: term.trim(),
      definition: definition.trim(),
      tags: [category.toLowerCase(), ...relatedTerms.map(t => t.toLowerCase().replace(/\s+/g, '-'))],
      createdBy: userId,
    };
  };

  const handleSaveDraft = async () => {
    if (!canPublish || saving) return;
    setSaving(true);
    setApiError(null);
    try {
      const row = await sharedComponentsService.create(buildCreatePayload());
      addComponent(mapApiToComponent(row));
      resetBuilder();
      onClose();
    } catch (e) {
      setApiError(e instanceof Error ? e.message : 'Failed to save draft');
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!canPublish || saving) return;
    setSaving(true);
    setApiError(null);
    try {
      const { userId } = getSharedContextIds();
      const row = await sharedComponentsService.create(buildCreatePayload());
      const createdId = String(row.component_id ?? row.id);
      // Backend publish returns {success:true}, NOT a row — re-fetch for the row.
      await sharedComponentsService.publish(createdId, userId);
      const full = await sharedComponentsService.get(createdId);
      addComponent(mapApiToComponent(full as Record<string, unknown>));
      resetBuilder();
      onClose();
    } catch (e) {
      setApiError(e instanceof Error ? e.message : 'Failed to publish glossary entry');
    } finally {
      setSaving(false);
    }
  };

  const buildUpdatePayload = () => {
    const { userId } = getSharedContextIds();
    return {
      definition: definition.trim(),
      tags: [category.toLowerCase(), ...relatedTerms.map(t => t.toLowerCase().replace(/\s+/g, '-'))],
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
    if (!isEditMode || !editingId || !canPublish) return;
    setSaving(true);
    setApiError(null);
    try {
      await sharedComponentsService.update(editingId, buildUpdatePayload());
      const full = await sharedComponentsService.get(editingId);
      applyRefetchedRow(full);
      resetBuilder();
      handleClose();
    } catch (e) {
      setApiError(e instanceof Error ? e.message : 'Failed to save glossary entry');
    } finally {
      setSaving(false);
    }
  };

  const handlePublishEdit = async () => {
    if (!isEditMode || !editingId || !canPublish) return;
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
      setApiError(e instanceof Error ? e.message : 'Failed to publish glossary entry');
    } finally {
      setSaving(false);
    }
  };

  const canPublish = term.trim().length > 0 && definition.trim().length > 0 && !saving && !editLoading && !editError;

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
            <h2 className="font-bold text-lg" style={{ fontFamily: 'Sora' }}>{isEditMode ? 'Edit Glossary Entry' : 'Create Glossary Entry'}</h2>
          </div>

          <div className="flex items-center gap-3">
            <button onClick={isEditMode ? handleSaveEdit : handleSaveDraft} disabled={!canPublish} className="flex items-center gap-2 px-4 py-2 rounded-lg border border-[var(--db-border)] text-sm text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)] transition-all disabled:opacity-40 disabled:cursor-not-allowed">
              <Save size={14} />
              {saving ? 'Saving…' : isEditMode ? 'Save Changes' : 'Save as Draft'}
            </button>
            <button
              onClick={isEditMode ? handlePublishEdit : handlePublish}
              disabled={!canPublish}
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
          <div className="max-w-5xl mx-auto grid grid-cols-2 gap-8">
            <div className="space-y-6">
              <div>
                <h3 className="font-bold text-lg mb-1" style={{ fontFamily: 'Sora' }}>Glossary Details</h3>
                <p className="text-sm text-[var(--db-text2)]">Define a glossary term for your knowledge base.</p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                  Term *
                </label>
                <input
                  type="text"
                  value={term}
                  onChange={e => setTerm(e.target.value)}
                  placeholder="e.g., OAuth 2.0"
                  disabled={isEditMode}
                  title={isEditMode ? 'Term is immutable after creation' : undefined}
                  className="w-full px-4 py-2.5 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)] disabled:opacity-60 disabled:cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                  Definition *
                </label>
                <textarea
                  value={definition}
                  onChange={e => setDefinition(e.target.value)}
                  placeholder="Provide a clear and concise definition for this term..."
                  rows={5}
                  className="w-full px-4 py-2.5 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)] resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                  Category
                </label>
                <select
                  value={category}
                  onChange={e => setCategory(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50"
                >
                  {GLOSSARY_CATEGORIES.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                  Related Terms
                </label>
                <div className="flex items-center gap-2 mb-2">
                  <input
                    type="text"
                    value={relatedInput}
                    onChange={e => setRelatedInput(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddRelated(); } }}
                    placeholder="Type a related term and press Enter..."
                    className="flex-1 px-4 py-2 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)]"
                  />
                  <button
                    onClick={handleAddRelated}
                    className="p-2 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-[var(--db-text2)] hover:text-[var(--db-text)] transition-colors"
                  >
                    <Plus size={16} />
                  </button>
                </div>
                {relatedTerms.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {relatedTerms.map(t => (
                      <span
                        key={t}
                        className="flex items-center gap-1 text-[11px] px-2 py-1 rounded-full border border-[var(--db-border2)] text-[var(--db-text2)]"
                      >
                        {t}
                        <button onClick={() => handleRemoveRelated(t)} className="hover:text-[var(--db-text)]">
                          <XIcon size={10} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-6">
              <div>
                <h3 className="font-bold text-lg mb-1" style={{ fontFamily: 'Sora' }}>System Glossary</h3>
                <p className="text-sm text-[var(--db-text2)] mb-3">Browse predefined terms to use as a template.</p>
                <div className="relative mb-3">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--db-text3)]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="Search system glossary..."
                    className="w-full pl-9 pr-4 py-2 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)]"
                  />
                </div>
                <div className="space-y-2 max-h-[320px] overflow-y-auto">
                  {filteredSystemTerms.map(entry => (
                    <button
                      key={entry.term}
                      onClick={() => handleLoadTemplate(entry)}
                      className="w-full text-left p-3 rounded-xl bg-[var(--db-surface2)] border border-[var(--db-border)] hover:border-[var(--db-accent)]/30 transition-all group"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <BookOpen size={14} className="text-[var(--db-accent)]" />
                          <span className="text-sm font-semibold">{entry.term}</span>
                        </div>
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[var(--db-surface3)] text-[var(--db-text2)]">{entry.category}</span>
                      </div>
                      <p className="text-xs text-[var(--db-text2)] mt-1 line-clamp-2">{entry.definition}</p>
                    </button>
                  ))}
                  {filteredSystemTerms.length === 0 && (
                    <p className="text-sm text-[var(--db-text3)] text-center py-4">No matching terms found.</p>
                  )}
                </div>
              </div>

              <div>
                <h3 className="font-bold text-lg mb-3" style={{ fontFamily: 'Sora' }}>Preview</h3>
                <div className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] overflow-hidden">
                  <div className="p-5">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: 'var(--db-accent)/0.12' }}>
                        <BookOpen size={18} style={{ color: 'var(--db-accent)' }} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="font-bold text-base" style={{ fontFamily: 'Sora' }}>
                            {term || 'Glossary Term'}
                          </h4>
                          {category && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full font-medium" style={{ backgroundColor: 'var(--db-accent)/0.1', color: 'var(--db-accent)' }}>
                              {category}
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-[var(--db-text2)] mt-2 leading-relaxed">
                          {definition || 'The definition of the glossary term will appear here...'}
                        </p>
                        {relatedTerms.length > 0 && (
                          <div className="mt-3 pt-3 border-t border-[var(--db-border)]">
                            <span className="text-[10px] font-semibold text-[var(--db-text3)] uppercase tracking-wider">Related Terms</span>
                            <div className="flex flex-wrap gap-1.5 mt-1.5">
                              {relatedTerms.map(t => (
                                <span key={t} className="text-[11px] px-2 py-0.5 rounded-full border border-[var(--db-border2)] text-[var(--db-text2)]">
                                  {t}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 px-5 py-3 bg-[var(--db-surface2)] border-t border-[var(--db-border)]">
                    <div className="flex items-center gap-1.5 text-[11px] text-[var(--db-text3)]">
                      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: term && definition ? 'var(--db-green)' : 'var(--db-yellow)' }} />
                      {term && definition ? 'Ready to publish' : 'Incomplete'}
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
              onClick={isEditMode ? handleSaveEdit : handleSaveDraft}
              disabled={!canPublish}
              className="flex items-center gap-2 px-4 py-2 rounded-lg border border-[var(--db-border)] text-sm text-[var(--db-text2)] hover:text-[var(--db-text)] transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Save size={14} />
              {saving ? 'Saving…' : isEditMode ? 'Save Changes' : 'Save as Draft'}
            </button>
            <button
              onClick={isEditMode ? handlePublishEdit : handlePublish}
              disabled={!canPublish}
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
