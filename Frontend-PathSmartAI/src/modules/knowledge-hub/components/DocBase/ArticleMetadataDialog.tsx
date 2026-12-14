import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { knowledgeHubService } from '@/services/knowledgeHubService';
import { toast } from 'sonner';
import { Loader2, Plus, RefreshCw, Save, Search, Tag, Tags, X } from 'lucide-react';

export type MetadataFocus = 'tags' | 'labels' | 'seo';

interface ArticleSeo {
  title: string;
  description: string;
  keywords: string[];
  canonicalUrl: string | null;
  ogImageUrl: string | null;
  noIndex: boolean;
}

interface ArticleMetadata {
  summary: string;
  tags: string[];
  labels: string[];
  seo: ArticleSeo;
}

interface Facet {
  value: string;
  count: number;
}

interface ArticleMetadataDialogProps {
  open: boolean;
  onClose: () => void;
  articleId: string | null;
  articleName?: string;
  focus?: MetadataFocus;
  userId?: string;
  productId?: string;
  workspaceId?: string;
}

const EMPTY_METADATA: ArticleMetadata = {
  summary: '',
  tags: [],
  labels: [],
  seo: {
    title: '',
    description: '',
    keywords: [],
    canonicalUrl: null,
    ogImageUrl: null,
    noIndex: false,
  },
};

const TABS: { id: MetadataFocus; label: string }[] = [
  { id: 'tags', label: 'Tags' },
  { id: 'labels', label: 'Labels' },
  { id: 'seo', label: 'SEO' },
];

/** Trim/lowercase a chip the same way the server normalizes it. */
function normalizeEntry(value: string) {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

function ChipInput({
  entries,
  onChange,
  placeholder,
  testId,
  disabled,
}: {
  entries: string[];
  onChange: (next: string[]) => void;
  placeholder: string;
  testId: string;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState('');

  const add = () => {
    const value = normalizeEntry(draft);
    if (!value) return;
    if (value.length > 40) {
      toast.error('Entries must be 40 characters or fewer');
      return;
    }
    if (entries.includes(value)) {
      setDraft('');
      return;
    }
    if (entries.length >= 20) {
      toast.error('At most 20 entries are allowed');
      return;
    }
    onChange([...entries, value]);
    setDraft('');
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <input
          value={draft}
          data-testid={testId}
          placeholder={placeholder}
          disabled={disabled}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
          className="min-w-0 flex-1 rounded-md border border-[var(--db-border)] bg-[var(--db-bg)] px-2.5 py-1.5 text-xs text-[var(--db-text)] outline-none focus:border-[var(--db-accent)] disabled:opacity-60"
        />
        <button
          type="button"
          onClick={add}
          disabled={disabled || !draft.trim()}
          className="inline-flex items-center gap-1 rounded-md border border-[var(--db-border)] px-2.5 py-1.5 text-[11px] text-[var(--db-text2)] hover:bg-[var(--db-surface2)] disabled:opacity-50"
        >
          <Plus size={12} />
          Add
        </button>
      </div>

      {entries.length === 0 ? (
        <p className="text-[11px] text-[var(--db-text3)]">None yet.</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {entries.map((entry) => (
            <span
              key={entry}
              data-testid="metadata-chip"
              className="inline-flex items-center gap-1 rounded-full border border-[var(--db-border)] bg-[var(--db-surface2)] px-2 py-0.5 text-[11px] text-[var(--db-text)]"
            >
              {entry}
              <button
                type="button"
                aria-label={`Remove ${entry}`}
                disabled={disabled}
                onClick={() => onChange(entries.filter((e) => e !== entry))}
                className="text-[var(--db-text3)] hover:text-red-400"
              >
                <X size={10} />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function FacetSuggestions({
  facets,
  selected,
  onPick,
  disabled,
}: {
  facets: Facet[];
  selected: string[];
  onPick: (value: string) => void;
  disabled?: boolean;
}) {
  const available = useMemo(
    () => facets.filter((f) => !selected.includes(f.value)).slice(0, 12),
    [facets, selected]
  );
  if (available.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5 border-t border-[var(--db-border)] pt-2">
      <span className="text-[10px] uppercase tracking-wide text-[var(--db-text3)]">
        Used in this workspace
      </span>
      {available.map((facet) => (
        <button
          key={facet.value}
          type="button"
          disabled={disabled}
          onClick={() => onPick(facet.value)}
          className="rounded-full border border-dashed border-[var(--db-border)] px-2 py-0.5 text-[11px] text-[var(--db-text2)] hover:border-[var(--db-accent)] hover:text-[var(--db-text)] disabled:opacity-50"
        >
          {facet.value}
          <span className="ml-1 text-[var(--db-text3)]">{facet.count}</span>
        </button>
      ))}
    </div>
  );
}

export function ArticleMetadataDialog({
  open,
  onClose,
  articleId,
  articleName,
  focus = 'tags',
  userId,
  productId,
  workspaceId,
}: ArticleMetadataDialogProps) {
  const [tab, setTab] = useState<MetadataFocus>(focus);
  const [metadata, setMetadata] = useState<ArticleMetadata>(EMPTY_METADATA);
  const [resolvedName, setResolvedName] = useState<string | undefined>(articleName);
  const [facets, setFacets] = useState<{ tags: Facet[]; labels: Facet[] }>({
    tags: [],
    labels: [],
  });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const load = useCallback(async () => {
    if (!articleId) return;
    const requestId = ++requestRef.current;
    setLoading(true);
    setError(null);
    try {
      const res: any = await knowledgeHubService.getArticleMetadata(articleId, {
        productId,
        workspaceId,
      });
      if (requestRef.current !== requestId) return;
      const payload = res?.metadata ? res : res?.data ?? res;
      setMetadata({ ...EMPTY_METADATA, ...(payload?.metadata ?? {}) });
      setResolvedName(payload?.articleName ?? articleName);
    } catch (err: any) {
      if (requestRef.current !== requestId) return;
      setError(err?.message || 'Could not load this article’s metadata.');
    } finally {
      if (requestRef.current === requestId) setLoading(false);
    }
  }, [articleId, productId, workspaceId, articleName]);

  useEffect(() => {
    if (!productId || !workspaceId) return;
    let cancelled = false;
    void (async () => {
      try {
        const res: any = await knowledgeHubService.getMetadataFacets(productId, workspaceId);
        if (cancelled) return;
        const payload = res?.tags ? res : res?.data ?? res;
        setFacets({
          tags: Array.isArray(payload?.tags) ? payload.tags : [],
          labels: Array.isArray(payload?.labels) ? payload.labels : [],
        });
      } catch {
        // Facets only power suggestions; failing to load them must not block editing.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [productId, workspaceId]);

  useEffect(() => {
    if (!open || !articleId) return;
    setTab(focus);
    setMetadata(EMPTY_METADATA);
    void load();
  }, [open, articleId, focus, load]);

  const updateSeo = (patch: Partial<ArticleSeo>) =>
    setMetadata((prev) => ({ ...prev, seo: { ...prev.seo, ...patch } }));

  const handleSave = async () => {
    if (!articleId) return;
    setSaving(true);
    try {
      const res: any = await knowledgeHubService.saveArticleMetadata(articleId, {
        summary: metadata.summary,
        tags: metadata.tags,
        labels: metadata.labels,
        seo: metadata.seo,
        userId,
        productId,
        workspaceId,
      });
      const payload = res?.metadata ? res : res?.data ?? res;
      if (payload?.metadata) {
        setMetadata({ ...EMPTY_METADATA, ...payload.metadata });
      }
      toast.success('Metadata saved');
      onClose();
    } catch (err: any) {
      toast.error(err?.message || 'Could not save metadata');
    } finally {
      setSaving(false);
    }
  };

  const title = tab === 'seo' ? 'SEO' : tab === 'labels' ? 'Labels' : 'Tags';
  const seoTitleLength = metadata.seo.title.length;
  const seoDescriptionLength = metadata.seo.description.length;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !saving) onClose();
      }}
    >
      <DialogContent
        className="max-w-xl bg-[var(--db-surface)] border-[var(--db-border)] text-[var(--db-text)]"
        data-testid="metadata-dialog"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Tags size={16} className="text-[var(--db-accent)]" />
            {title}
            {resolvedName && (
              <span className="max-w-[16rem] truncate text-xs font-normal text-[var(--db-text3)]">
                · {resolvedName}
              </span>
            )}
          </DialogTitle>
        </DialogHeader>

        <div className="flex items-center gap-1 border-b border-[var(--db-border)] pb-2">
          {TABS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              data-testid={`metadata-tab-${entry.id}`}
              onClick={() => setTab(entry.id)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${
                tab === entry.id
                  ? 'bg-[var(--db-accent)]/15 text-[var(--db-accent)]'
                  : 'text-[var(--db-text3)] hover:bg-[var(--db-surface2)]'
              }`}
            >
              {entry.label}
            </button>
          ))}
        </div>

        {loading && (
          <div className="flex items-center justify-center gap-2 py-10 text-xs text-[var(--db-text3)]">
            <Loader2 size={14} className="animate-spin" />
            Loading metadata…
          </div>
        )}

        {!loading && error && (
          <div className="py-8 text-center">
            <p className="text-xs text-red-400">{error}</p>
            <button
              type="button"
              onClick={() => void load()}
              className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-[var(--db-border)] px-2.5 py-1 text-[11px] text-[var(--db-text2)] hover:bg-[var(--db-surface2)]"
            >
              <RefreshCw size={12} />
              Try again
            </button>
          </div>
        )}

        {!loading && !error && (
          <div className="space-y-3">
            {tab === 'tags' && (
              <>
                <ChipInput
                  entries={metadata.tags}
                  onChange={(tags) => setMetadata((prev) => ({ ...prev, tags }))}
                  placeholder="Add a tag and press Enter"
                  testId="metadata-tag-input"
                  disabled={saving}
                />
                <FacetSuggestions
                  facets={facets.tags}
                  selected={metadata.tags}
                  onPick={(value) =>
                    setMetadata((prev) => ({ ...prev, tags: [...prev.tags, value] }))
                  }
                  disabled={saving}
                />
              </>
            )}

            {tab === 'labels' && (
              <>
                <ChipInput
                  entries={metadata.labels}
                  onChange={(labels) => setMetadata((prev) => ({ ...prev, labels }))}
                  placeholder="Add a label and press Enter"
                  testId="metadata-label-input"
                  disabled={saving}
                />
                <FacetSuggestions
                  facets={facets.labels}
                  selected={metadata.labels}
                  onPick={(value) =>
                    setMetadata((prev) => ({ ...prev, labels: [...prev.labels, value] }))
                  }
                  disabled={saving}
                />
              </>
            )}

            {tab === 'seo' && (
              <div className="max-h-[52vh] space-y-3 overflow-y-auto pr-1">
                <label className="block space-y-1">
                  <span className="flex items-center justify-between text-[11px] text-[var(--db-text2)]">
                    Search title
                    <span
                      className={
                        seoTitleLength > 60 ? 'text-rose-400' : 'text-[var(--db-text3)]'
                      }
                    >
                      {seoTitleLength}/60
                    </span>
                  </span>
                  <input
                    data-testid="metadata-seo-title"
                    value={metadata.seo.title}
                    placeholder={resolvedName || 'Article title'}
                    onChange={(e) => updateSeo({ title: e.target.value })}
                    className="w-full rounded-md border border-[var(--db-border)] bg-[var(--db-bg)] px-2.5 py-1.5 text-xs text-[var(--db-text)] outline-none focus:border-[var(--db-accent)]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="flex items-center justify-between text-[11px] text-[var(--db-text2)]">
                    Meta description
                    <span
                      className={
                        seoDescriptionLength > 160 ? 'text-rose-400' : 'text-[var(--db-text3)]'
                      }
                    >
                      {seoDescriptionLength}/160
                    </span>
                  </span>
                  <textarea
                    data-testid="metadata-seo-description"
                    value={metadata.seo.description}
                    rows={3}
                    onChange={(e) => updateSeo({ description: e.target.value })}
                    className="w-full resize-none rounded-md border border-[var(--db-border)] bg-[var(--db-bg)] px-2.5 py-1.5 text-xs text-[var(--db-text)] outline-none focus:border-[var(--db-accent)]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] text-[var(--db-text2)]">Summary</span>
                  <textarea
                    data-testid="metadata-summary"
                    value={metadata.summary}
                    rows={2}
                    onChange={(e) => setMetadata((prev) => ({ ...prev, summary: e.target.value }))}
                    className="w-full resize-none rounded-md border border-[var(--db-border)] bg-[var(--db-bg)] px-2.5 py-1.5 text-xs text-[var(--db-text)] outline-none focus:border-[var(--db-accent)]"
                  />
                </label>

                <div className="space-y-1">
                  <span className="text-[11px] text-[var(--db-text2)]">Keywords</span>
                  <ChipInput
                    entries={metadata.seo.keywords}
                    onChange={(keywords) => updateSeo({ keywords })}
                    placeholder="Add a keyword"
                    testId="metadata-seo-keyword"
                    disabled={saving}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block space-y-1">
                    <span className="text-[11px] text-[var(--db-text2)]">Canonical URL</span>
                    <input
                      value={metadata.seo.canonicalUrl ?? ''}
                      onChange={(e) => updateSeo({ canonicalUrl: e.target.value || null })}
                      className="w-full rounded-md border border-[var(--db-border)] bg-[var(--db-bg)] px-2.5 py-1.5 text-xs text-[var(--db-text)] outline-none focus:border-[var(--db-accent)]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] text-[var(--db-text2)]">Social image URL</span>
                    <input
                      value={metadata.seo.ogImageUrl ?? ''}
                      onChange={(e) => updateSeo({ ogImageUrl: e.target.value || null })}
                      className="w-full rounded-md border border-[var(--db-border)] bg-[var(--db-bg)] px-2.5 py-1.5 text-xs text-[var(--db-text)] outline-none focus:border-[var(--db-accent)]"
                    />
                  </label>
                </div>

                <label className="flex items-center gap-2 text-[11px] text-[var(--db-text2)]">
                  <input
                    type="checkbox"
                    checked={metadata.seo.noIndex}
                    onChange={(e) => updateSeo({ noIndex: e.target.checked })}
                  />
                  Ask search engines not to index this article
                </label>

                <div className="rounded-lg border border-[var(--db-border)] bg-[var(--db-bg)] p-2.5">
                  <p className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-[var(--db-text3)]">
                    <Search size={10} /> Search preview
                  </p>
                  <p className="mt-1 truncate text-sm text-[#8ab4f8]">
                    {metadata.seo.title || resolvedName || 'Article title'}
                  </p>
                  <p className="text-[11px] text-emerald-500">
                    pathsmart.example/guide/{articleId?.slice(0, 8) ?? 'article'}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--db-text2)]">
                    {metadata.seo.description ||
                      'Add a meta description to control the snippet shown in search results.'}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 border-t border-[var(--db-border)] pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-md border border-[var(--db-border)] px-2.5 py-1 text-[11px] text-[var(--db-text2)] hover:bg-[var(--db-surface2)] disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="metadata-save"
            onClick={() => void handleSave()}
            disabled={saving || loading || !!error}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--db-accent)] px-3 py-1 text-[11px] font-medium text-white disabled:opacity-60"
          >
            {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default ArticleMetadataDialog;
