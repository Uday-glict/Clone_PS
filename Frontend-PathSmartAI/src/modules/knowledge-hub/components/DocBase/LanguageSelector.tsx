import React, { useState } from 'react';
import { Check, ChevronDown, Globe, Info } from 'lucide-react';
import { useKnowledgeHubStore } from '../../store/knowledgeHubStore';
import { useKnowledgeHub } from '@/hooks/useKnowledgeHub.tsx';
import { cn } from '@/lib/utils';

/**
 * Language selector.
 *
 * Language is a dimension on categories and articles, not a tree level: each
 * language has its own rows, so switching language never duplicates or
 * overwrites content. Creating new content while a non-default language is
 * active adds it to the project default language (the server owns that rule),
 * which the footer note states plainly.
 */
export function LanguageSelector() {
  const { languageCode, setLanguageCode } = useKnowledgeHubStore();
  const { languages, projects, projectId } = useKnowledgeHub();
  const [open, setOpen] = useState(false);

  const rows = (languages || []).filter((l: any) => l.status !== 'inactive');
  const active = (languages || []).find((l: any) => l.languageCode === languageCode) || null;
  const project = (projects || []).find((p: any) => p.id === projectId) || null;
  const isDefault = !active || !!active.isDefault;

  if (rows.length === 0) return null;

  return (
    <div className="relative">
      <div
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 px-2.5 py-2 rounded-xl border border-[var(--db-border)] bg-[var(--db-surface2)] hover:bg-[var(--db-surface3)] transition-all cursor-pointer group shadow-sm shrink-0"
        role="button"
        aria-label="Switch content language"
      >
        <Globe size={15} className="text-[var(--db-blue)] shrink-0" />
        <span className="text-sm font-semibold text-[var(--db-text)] leading-tight">
          {active ? active.languageCode.toUpperCase() : 'Default'}
        </span>
        <ChevronDown size={14} className="text-[var(--db-text3)] mt-0.5 shrink-0" />
      </div>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute top-full left-0 mt-2 w-[280px] bg-[var(--db-surface)] border border-[var(--db-border)] rounded-xl shadow-2xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
            <div className="max-h-64 overflow-y-auto custom-scrollbar p-1">
              {rows.map((language: any) => (
                <button
                  key={language.languageCode}
                  onClick={() => {
                    setLanguageCode(language.languageCode);
                    setOpen(false);
                  }}
                  className={cn(
                    'flex items-center gap-3 w-full px-3 py-2.5 rounded-lg hover:bg-[var(--db-surface2)] transition-all text-left',
                    language.languageCode === languageCode && 'bg-[var(--db-surface2)]'
                  )}
                >
                  <span className="text-[11px] font-bold text-[var(--db-blue)] w-8 shrink-0">
                    {language.languageCode.toUpperCase()}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-[var(--db-text)] truncate">
                      {language.languageName}
                    </div>
                    <div className="text-[10px] text-[var(--db-text3)]">
                      {language.articleCount ?? 0} articles
                      {language.isDefault ? ' · default' : ''}
                    </div>
                  </div>
                  {language.languageCode === languageCode && (
                    <Check size={14} className="text-[var(--db-accent)] shrink-0" />
                  )}
                </button>
              ))}
            </div>
            {!isDefault && (
              <div className="flex items-start gap-2 border-t border-[var(--db-border)] px-3 py-2.5 text-[10px] leading-relaxed text-[var(--db-text3)]">
                <Info size={12} className="mt-0.5 shrink-0" />
                <span>
                  New articles and categories are added to the default language
                  {project?.defaultLanguageCode ? ` (${project.defaultLanguageCode})` : ''}.
                </span>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
