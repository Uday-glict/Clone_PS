import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, ChevronDown, FolderKanban, Layers, Search, Settings2, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { useKnowledgeHubStore } from '../../store/knowledgeHubStore';
import { useKnowledgeHub } from '@/hooks/useKnowledgeHub.tsx';
import { cn } from '@/lib/utils';

const STATUS_DOT: Record<string, string> = {
  active: 'bg-green-500',
  draft: 'bg-yellow-500',
  archived: 'bg-zinc-500',
};

/**
 * Documentation project switcher.
 *
 * A project is the publishing container above workspaces: it owns the workspace
 * list, the language set and the Reader Site configuration. Selecting a project
 * also moves the content scope to that project's product.
 */
export function ProjectSwitcher() {
  const { projectId, setProjectId } = useKnowledgeHubStore();
  const { projects, selectProject } = useKnowledgeHub();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [searchParams, setSearchParams] = useSearchParams();

  const active = (projects || []).find((p: any) => p.id === projectId) || null;
  const filtered = (projects || []).filter((p: any) =>
    String(p.projectName || '').toLowerCase().includes(search.toLowerCase())
  );

  const openManagement = () => {
    setOpen(false);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('tab', 'projects');
        return next;
      },
      { replace: true }
    );
  };

  return (
    <div className="relative">
      <div
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 px-2.5 py-2 rounded-xl border border-[var(--db-border)] bg-[var(--db-surface2)] hover:bg-[var(--db-surface3)] transition-all cursor-pointer group shadow-sm shrink-0"
        role="button"
        aria-label="Switch documentation project"
      >
        <FolderKanban size={15} className="text-[var(--db-purple)] shrink-0" />
        <div className="flex flex-col text-left leading-tight min-w-0">
          <span className="text-[9px] text-[var(--db-accent)] font-bold uppercase tracking-[0.3em]">
            PROJECT
          </span>
          <span className="text-sm font-semibold text-[var(--db-text)] leading-tight truncate max-w-[120px]">
            {active?.projectName || 'No project'}
          </span>
        </div>
        <ChevronDown size={14} className="text-[var(--db-text3)] mt-0.5 shrink-0" />
      </div>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute top-full left-0 mt-2 w-[320px] bg-[var(--db-surface)] border border-[var(--db-border)] rounded-xl shadow-2xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
            <div className="p-3 border-b border-[var(--db-border)]">
              <div className="relative">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--db-text3)]"
                />
                <Input
                  autoFocus
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search projects..."
                  className="h-8 pl-9 pr-8 text-xs bg-[var(--db-surface2)] border-[var(--db-border)]"
                />
                {search && (
                  <button
                    onClick={() => setSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--db-text3)]"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            </div>

            <div className="max-h-72 overflow-y-auto custom-scrollbar p-1">
              {filtered.length === 0 && (
                <div className="p-6 text-center text-xs text-[var(--db-text3)]">
                  No projects found
                </div>
              )}
              {filtered.map((project: any) => (
                <button
                  key={project.id}
                  onClick={() => {
                    selectProject(project.id);
                    setOpen(false);
                  }}
                  className={cn(
                    'flex items-center gap-3 w-full px-3 py-2.5 rounded-lg hover:bg-[var(--db-surface2)] transition-all text-left',
                    project.id === projectId && 'bg-[var(--db-surface2)]'
                  )}
                >
                  <Layers size={15} className="text-[var(--db-purple)] shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--db-text)] truncate">
                        {project.projectName}
                      </span>
                      <span
                        className={cn(
                          'w-1.5 h-1.5 rounded-full shrink-0',
                          STATUS_DOT[project.projectStatus] || 'bg-zinc-500'
                        )}
                        title={project.projectStatus}
                      />
                    </div>
                    <div className="text-[10px] text-[var(--db-text3)] truncate">
                      {project.workspaceCount ?? 0} workspace
                      {(project.workspaceCount ?? 0) === 1 ? '' : 's'} ·{' '}
                      {project.defaultLanguageCode || 'en'} · {project.projectStatus}
                    </div>
                  </div>
                  {project.id === projectId && (
                    <Check size={14} className="text-[var(--db-accent)] shrink-0" />
                  )}
                </button>
              ))}
            </div>

            <div className="p-2 border-t border-[var(--db-border)] flex items-center justify-between">
              <button
                onClick={openManagement}
                className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-[var(--db-blue)] hover:bg-[var(--db-surface2)] transition-all font-medium"
              >
                <Settings2 size={14} /> Manage projects
              </button>
              {projectId && (
                <button
                  onClick={() => {
                    setProjectId('');
                    setOpen(false);
                  }}
                  className="px-2 py-1 text-[10px] text-[var(--db-text3)] hover:text-[var(--db-text)]"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
