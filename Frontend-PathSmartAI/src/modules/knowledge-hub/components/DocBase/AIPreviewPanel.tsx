import React, { useState } from 'react';
import { Folder, FileText, Check, X, Edit2, Save, Sparkles, Hash, Globe, MessageSquare, Tags } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

interface GeneratedCategory {
  name: string;
  subCategories: GeneratedCategory[];
  articles: string[];
}

interface GeneratedArticle {
  title: string;
  summary: string;
  sections: { heading: string; content: string }[];
  faq: { question: string; answer: string }[];
  seo: { title: string; description: string; keywords: string[] };
  tags: string[];
  labels: string[];
}

interface AIPreviewPanelProps {
  mode: 'folder' | 'article';
  generated: GeneratedCategory | GeneratedArticle | null;
  onConfirm: (data: any) => void;
  onEdit: (data: any) => void;
}

export function AIPreviewPanel({ mode, generated, onConfirm, onEdit }: AIPreviewPanelProps) {
  const [editing, setEditing] = useState(false);
  const [editedData, setEditedData] = useState<any>(null);

  if (!generated) return null;

  const data = editedData || generated;

  return (
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-3 duration-500">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-purple-400">
          <Sparkles size={16} />
          <span className="text-sm font-semibold">AI Generated {mode === 'folder' ? 'Structure' : 'Content'}</span>
        </div>
        <div className="flex gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setEditing(!editing)}
            className={cn("h-7 text-xs gap-1", editing ? "text-[var(--db-accent)]" : "text-[var(--db-text2)]")}
          >
            <Edit2 size={11} /> {editing ? 'Preview' : 'Edit'}
          </Button>
        </div>
      </div>

      <div className="max-h-[320px] overflow-y-auto custom-scrollbar space-y-4 pr-1">
        {mode === 'folder' ? (
          <CategoryPreview node={data as GeneratedCategory} editing={editing} onEdit={(d) => setEditedData(d)} />
        ) : (
          <ArticlePreview article={data as GeneratedArticle} editing={editing} onEdit={(d) => setEditedData(d)} />
        )}
      </div>

      <div className="flex gap-2 pt-2 border-t border-[var(--db-border)]">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onEdit(data)}
          className="text-[var(--db-text2)] text-xs"
        >
          Regenerate
        </Button>
        <div className="flex-1" />
        <Button
          size="sm"
          onClick={() => {
            onConfirm(data);
            toast.success(`${mode === 'folder' ? 'Structure' : 'Article'} confirmed`);
          }}
          className="bg-purple-500 hover:bg-purple-600 text-white gap-1 text-xs"
        >
          <Check size={12} /> Confirm & Save
        </Button>
      </div>
    </div>
  );
}

function CategoryPreview({ node, editing, onEdit, depth = 0 }: {
  node: GeneratedCategory;
  editing: boolean;
  onEdit: (d: GeneratedCategory) => void;
  depth?: number;
}) {
  const [localName, setLocalName] = useState(node.name);
  const [localArticles, setLocalArticles] = useState(node.articles);
  const [localSubs, setLocalSubs] = useState(node.subCategories);

  const update = (subs?: GeneratedCategory[], arts?: string[], name?: string) => {
    onEdit({
      ...node,
      name: name ?? localName,
      subCategories: subs ?? localSubs,
      articles: arts ?? localArticles,
    });
  };

  return (
    <div className="space-y-1.5">
      <div className={cn(
        "flex items-center gap-2 px-3 py-2 rounded-lg border",
        depth === 0
          ? "bg-purple-500/5 border-purple-500/20 text-purple-400 font-semibold"
          : "bg-[var(--db-surface2)] border-[var(--db-border)] text-[var(--db-text)]"
      )}>
        <Folder size={depth === 0 ? 16 : 14} className="shrink-0 text-green-500" />
        {editing ? (
          <Input
            value={localName}
            onChange={e => { setLocalName(e.target.value); update(undefined, undefined, e.target.value); }}
            className="h-6 text-xs bg-[var(--db-surface3)] border-[var(--db-border)] px-1"
          />
        ) : (
          <span className="text-sm">{localName}</span>
        )}
      </div>
      {localArticles.length > 0 && (
        <div className="ml-4 space-y-1">
          {localArticles.map((a, i) => (
            <div key={i} className="flex items-center gap-2 px-2 py-1 text-xs text-[var(--db-text2)]">
              <FileText size={11} className="shrink-0 text-blue-500" />
              {editing ? (
                <Input
                  value={a}
                  onChange={e => {
                    const updated = [...localArticles];
                    updated[i] = e.target.value;
                    setLocalArticles(updated);
                    update(undefined, updated);
                  }}
                  className="h-5 text-xs bg-[var(--db-surface3)] border-[var(--db-border)] px-1"
                />
              ) : (
                <span>{a}</span>
              )}
            </div>
          ))}
        </div>
      )}
      {localSubs.map((sub, i) => (
        <div key={i} className="ml-4">
          <CategoryPreview
            node={sub}
            editing={editing}
            onEdit={(d) => {
              const updated = [...localSubs];
              updated[i] = d;
              setLocalSubs(updated);
              update(updated);
            }}
            depth={depth + 1}
          />
        </div>
      ))}
    </div>
  );
}

function ArticlePreview({ article, editing, onEdit }: {
  article: GeneratedArticle;
  editing: boolean;
  onEdit: (d: GeneratedArticle) => void;
}) {
  const [local, setLocal] = useState<GeneratedArticle>(article);

  const update = (patch: Partial<GeneratedArticle>) => {
    const next = { ...local, ...patch };
    setLocal(next);
    onEdit(next);
  };

  return (
    <div className="space-y-4">
      <div className="bg-[var(--db-surface2)] rounded-lg border border-[var(--db-border)] p-4 space-y-3">
        <div className="flex items-center gap-2 text-blue-400 text-xs font-semibold uppercase tracking-wider">
          <FileText size={13} /> Title & Summary
        </div>
        {editing ? (
          <>
            <Input value={local.title} onChange={e => update({ title: e.target.value })}
              className="bg-[var(--db-surface3)] border-[var(--db-border)] text-sm font-bold h-8" />
            <textarea value={local.summary} onChange={e => update({ summary: e.target.value })}
              className="w-full bg-[var(--db-surface3)] border border-[var(--db-border)] rounded-md p-2 text-xs text-[var(--db-text2)] resize-none h-16" />
          </>
        ) : (
          <>
            <h4 className="text-sm font-bold text-[var(--db-text)]">{local.title}</h4>
            <p className="text-xs text-[var(--db-text2)] italic">{local.summary}</p>
          </>
        )}
      </div>

      <div className="bg-[var(--db-surface2)] rounded-lg border border-[var(--db-border)] p-4 space-y-2">
        <div className="flex items-center gap-2 text-purple-400 text-xs font-semibold uppercase tracking-wider">
          <Hash size={13} /> Sections ({local.sections.length})
        </div>
        {local.sections.map((s, i) => (
          <div key={i} className="space-y-1">
            {editing ? (
              <Input value={s.heading} onChange={e => {
                const updated = [...local.sections];
                updated[i] = { ...updated[i], heading: e.target.value };
                update({ sections: updated });
              }}
                className="h-6 text-xs bg-[var(--db-surface3)] border-[var(--db-border)] font-medium" />
            ) : (
              <p className="text-xs font-medium text-[var(--db-text)]">{s.heading}</p>
            )}
            {editing && (
              <textarea value={s.content} onChange={e => {
                const updated = [...local.sections];
                updated[i] = { ...updated[i], content: e.target.value };
                update({ sections: updated });
              }}
                className="w-full bg-[var(--db-surface3)] border border-[var(--db-border)] rounded-md p-1.5 text-xs resize-none h-14" />
            )}
          </div>
        ))}
      </div>

      {local.faq.length > 0 && (
        <div className="bg-[var(--db-surface2)] rounded-lg border border-[var(--db-border)] p-4 space-y-2">
          <div className="flex items-center gap-2 text-yellow-400 text-xs font-semibold uppercase tracking-wider">
            <MessageSquare size={13} /> FAQ ({local.faq.length})
          </div>
          {local.faq.map((f, i) => (
            <div key={i} className="space-y-1">
              {editing ? (
                <>
                  <Input value={f.question} onChange={e => {
                    const updated = [...local.faq];
                    updated[i] = { ...updated[i], question: e.target.value };
                    update({ faq: updated });
                  }}
                    className="h-6 text-xs bg-[var(--db-surface3)] border-[var(--db-border)]" />
                  <textarea value={f.answer} onChange={e => {
                    const updated = [...local.faq];
                    updated[i] = { ...updated[i], answer: e.target.value };
                    update({ faq: updated });
                  }}
                    className="w-full bg-[var(--db-surface3)] border border-[var(--db-border)] rounded-md p-1.5 text-xs resize-none h-12" />
                </>
              ) : (
                <div className="text-xs">
                  <span className="font-medium text-[var(--db-text)]">Q: {f.question}</span>
                  <p className="text-[var(--db-text2)] mt-0.5">A: {f.answer}</p>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        {local.seo && (
          <div className="bg-[var(--db-surface2)] rounded-lg border border-[var(--db-border)] p-3 space-y-1.5">
            <div className="flex items-center gap-1.5 text-green-400 text-[10px] font-semibold uppercase tracking-wider">
              <Globe size={11} /> SEO
            </div>
            {editing ? (
              <>
                <Input value={local.seo.title} onChange={e => update({ seo: { ...local.seo, title: e.target.value } })}
                  className="h-5 text-[10px] bg-[var(--db-surface3)] border-[var(--db-border)]" />
                <Input value={local.seo.description} onChange={e => update({ seo: { ...local.seo, description: e.target.value } })}
                  className="h-5 text-[10px] bg-[var(--db-surface3)] border-[var(--db-border)]" />
              </>
            ) : (
              <>
                <p className="text-[10px] font-medium text-[var(--db-text)] truncate">{local.seo.title}</p>
                <p className="text-[9px] text-[var(--db-text2)] line-clamp-2">{local.seo.description}</p>
              </>
            )}
          </div>
        )}
        <div className="bg-[var(--db-surface2)] rounded-lg border border-[var(--db-border)] p-3 space-y-1.5">
          <div className="flex items-center gap-1.5 text-pink-400 text-[10px] font-semibold uppercase tracking-wider">
            <Tags size={11} /> Tags & Labels
          </div>
          <div className="flex flex-wrap gap-1">
            {local.tags.map((t, i) => (
              editing ? (
                <Input key={i} value={t} onChange={e => {
                  const updated = [...local.tags];
                  updated[i] = e.target.value;
                  update({ tags: updated });
                }}
                  className="h-5 text-[9px] bg-[var(--db-surface3)] border-[var(--db-border)] w-16" />
              ) : (
                <span key={i} className="text-[9px] px-1.5 py-0.5 rounded bg-[var(--db-surface3)] text-[var(--db-text2)]">{t}</span>
              )
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
