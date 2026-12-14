import React, { useEffect, useState, useRef, useCallback } from 'react';
import { Search, Plus, Sparkles, LayoutGrid, List, Table, Inbox, Package, Filter, ArrowUpDown, X, BarChart3, Star, Upload, Download, Activity, Edit2, Trash2, Copy, Eye, MoreHorizontal, ChevronDown, Archive } from 'lucide-react';
import { SharedComponentsProvider, useSharedComponents } from '../store/sharedComponentsStore';
import { sharedComponentsService, getSharedContextIds, mapApiToComponent } from '../services/sharedComponentsService';
import { SharedComponentsSidebar } from '../components/SharedComponentsSidebar';
import { ComponentBuilder } from '../components/ComponentBuilder';
import { ComponentPreviewPanel } from '../components/ComponentPreviewPanel';
import { SharedRowMenu } from '../components/SharedRowMenu';
import { displayOwnerName } from '../components/ComponentCard';
import { VersionHistoryDrawer } from '../components/VersionHistoryDrawer';
import { UsageTrackingDrawer } from '../components/UsageTrackingDrawer';
import { ImportExportPanel } from '../components/ImportExportPanel';
import { ActivityTimeline } from '../components/ActivityTimeline';
import { AiWizard } from '../components/AiWizard';
import { TemplateBuilder } from '../components/TemplateBuilder';
import { SnippetBuilder } from '../components/SnippetBuilder';
import { VariableBuilder } from '../components/VariableBuilder';
import { GlossaryBuilder } from '../components/GlossaryBuilder';
import { CustomPageBuilder } from '../components/CustomPageBuilder';
import { COMPONENT_TYPE_CONFIG } from '../types/shared-components.types';
import { useKnowledgeHubStore } from '../../store/knowledgeHubStore';
import { useSearchParams } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { ViewMode, SharedComponent } from '../types/shared-components.types';

function ComponentActions({ component, onClose }: { component: SharedComponent; onClose?: () => void }) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  return (
    <div className="relative" ref={wrapperRef} onClick={(e) => e.stopPropagation()}>
      <button
        ref={btnRef}
        onClick={() => setOpen(!open)}
        className="p-1.5 rounded-md hover:bg-[var(--db-surface2)] text-[var(--db-text3)] hover:text-[var(--db-text)] transition-all"
      >
        <MoreHorizontal size={14} />
      </button>
      {open && <SharedRowMenu component={component} onClose={() => { setOpen(false); onClose?.(); }} triggerRef={btnRef} />}
    </div>
  );
}

function SharedComponentsContent() {
  const { state, dispatch, filteredComponents, setViewMode, setFilters, resetFilters, setPreviewComponent, previewComponent, toggleFavorite, openBuilder, setCategory, setNavSection, setAiWizardOpen, setAiWizardStep, closeTemplateEditor, closeBuilderEdit } =
useSharedComponents();
  const { aiMode } = useKnowledgeHubStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const searchRef = useRef<HTMLInputElement>(null);
  const [importExportOpen, setImportExportOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [templateBuilderOpen, setTemplateBuilderOpen] = useState(false);
  const [snippetBuilderOpen, setSnippetBuilderOpen] = useState(false);
  const [variableBuilderOpen, setVariableBuilderOpen] = useState(false);
  const [glossaryBuilderOpen, setGlossaryBuilderOpen] = useState(false);
  const [customPageBuilderOpen, setCustomPageBuilderOpen] = useState(false);
  const [createDropdownOpen, setCreateDropdownOpen] = useState(false);

  const [loadError, setLoadError] = useState<string | null>(null);
  const fetchedRef = useRef(false);

  useEffect(() => {
    if (fetchedRef.current || state.components.length > 0) return;
    fetchedRef.current = true;
    dispatch({ type: 'SET_LOADING', payload: true });
    (async () => {
      try {
        const { productId } = getSharedContextIds();
        const data = await sharedComponentsService.list({ productId, status: 'all', page: 1, limit: 100 });
        dispatch({ type: 'SET_COMPONENTS', payload: (data.items ?? []).map(mapApiToComponent) });
        setLoadError(null);
      } catch (e) {
        setLoadError(e instanceof Error ? e.message : 'Failed to load shared components');
        dispatch({ type: 'SET_LOADING', payload: false });
      }
    })();
  }, [dispatch, state.components.length]);

  const totalCount = state.components.length;
  const hasFilters = state.filters.search || state.filters.types.length > 0 || state.filters.status.length > 0;

  const debounceTimer = useRef<ReturnType<typeof setTimeout>>();
  const handleSearch = useCallback((value: string) => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => setFilters({ search: value }), 250);
  }, [setFilters]);

  useEffect(() => () => { if (debounceTimer.current) clearTimeout(debounceTimer.current); }, []);

  const openAiWizard = () => {
    setAiWizardStep('type-select');
    setAiWizardOpen(true);
  };

  const handleCreateType = useCallback((key: string) => {
    setCreateDropdownOpen(false);
    switch (key) {
      case 'template': setTemplateBuilderOpen(true); break;
      case 'snippet': setSnippetBuilderOpen(true); break;
      case 'variable': setVariableBuilderOpen(true); break;
      case 'glossary': setGlossaryBuilderOpen(true); break;
      case 'custom-page': setCustomPageBuilderOpen(true); break;
      case 'custom-component': openBuilder(); break;
    }
  }, [openBuilder]);

  // "Create" entries in Manage Docs deep-link here as ?create=<type>; consume
  // the intent once so the matching builder opens and the URL stays clean.
  useEffect(() => {
    const create = searchParams.get('create');
    const type = searchParams.get('type');
    if (!create && !type) return;

    if (create) handleCreateType(create);
    // Shortcuts deep-link here as ?type=<type> to browse one component type.
    if (type) setFilters({ types: [type as any] });

    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('create');
        next.delete('type');
        return next;
      },
      { replace: true },
    );
  }, [searchParams, setSearchParams, handleCreateType, setFilters]);

  const createItems = [
    { label: 'Template', icon: '📋', desc: 'Create a reusable template', key: 'template' },
    { label: 'Snippet', icon: '✂️', desc: 'Create a content snippet', key: 'snippet' },
    { label: 'Variable', icon: '🔤', desc: 'Create a variable placeholder', key: 'variable' },
    { label: 'Glossary', icon: '📖', desc: 'Create a glossary term', key: 'glossary' },
    { label: 'Custom Page', icon: '📄', desc: 'Create a custom page', key: 'custom-page' },
  ];

  const statusColors: Record<string, string> = { draft: 'var(--db-yellow)', published: 'var(--db-green)', archived: 'var(--db-red)' };

  return (
    <div className="w-full h-full flex flex-col bg-[var(--db-bg)]">
      {state.builderOpen && <ComponentBuilder />}
      {state.versionDrawerOpen && <VersionHistoryDrawer />}
      {state.usageDrawerOpen && <UsageTrackingDrawer />}
      {state.aiWizardOpen && <AiWizard />}
      {templateBuilderOpen && <TemplateBuilder onClose={() => setTemplateBuilderOpen(false)} />}
      {/* T5 row Edit: T2 TemplateBuilder edit mode for the selected template. */}
      {state.templateEditId && <TemplateBuilder editId={state.templateEditId} onClose={closeTemplateEditor} />}
      {snippetBuilderOpen && <SnippetBuilder onClose={() => setSnippetBuilderOpen(false)} />}
      {state.builderEdit?.builder === 'snippet' && <SnippetBuilder editId={state.builderEdit.id} onClose={closeBuilderEdit} />}
      {state.builderEdit?.builder === 'variable' && <VariableBuilder editId={state.builderEdit.id} onClose={closeBuilderEdit} />}
      {state.builderEdit?.builder === 'glossary' && <GlossaryBuilder editId={state.builderEdit.id} onClose={closeBuilderEdit} />}
      {state.builderEdit?.builder === 'custom-page' && <CustomPageBuilder editId={state.builderEdit.id} onClose={closeBuilderEdit} />}
      {state.builderEdit?.builder === 'custom-component' && <ComponentBuilder editId={state.builderEdit.id} />}
      {variableBuilderOpen && <VariableBuilder onClose={() => setVariableBuilderOpen(false)} />}
      {glossaryBuilderOpen && <GlossaryBuilder onClose={() => setGlossaryBuilderOpen(false)} />}
      {customPageBuilderOpen && <CustomPageBuilder onClose={() => setCustomPageBuilderOpen(false)} />}
      {importExportOpen && <ImportExportPanel isOpen={importExportOpen} onClose={() => setImportExportOpen(false)} />}
      {activityOpen && <ActivityTimeline isOpen={activityOpen} onClose={() => setActivityOpen(false)} componentName={state.selectedComponentId ? state.components.find(c => c.id === state.selectedComponentId)?.name : undefined} />}

      <div className="h-14 border-b border-[var(--db-border)] bg-[var(--db-surface)] flex items-center px-4 shrink-0 gap-3">
        <div className="flex items-center gap-2.5 mr-2">
          <Package size={18} className="text-[var(--db-accent)]" />
          <span className="font-bold text-sm" style={{ fontFamily: 'Sora' }}>Shared Components</span>
        </div>

        <div className="relative flex-1 max-w-md">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--db-text3)]" />
          <input ref={searchRef} type="text" defaultValue={state.filters.search} onChange={(e) => handleSearch(e.target.value)} placeholder="Search name, type, tags..." className="w-full h-9 pl-9 pr-3 bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] rounded-lg focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)]" />
          {state.filters.search && (
            <button onClick={() => { setFilters({ search: '' }); if (searchRef.current) searchRef.current.value = ''; }} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--db-text3)] hover:text-[var(--db-text)]"><X size={13} /></button>
          )}
        </div>

        <div className="relative group">
          <button className={cn("flex items-center gap-2 px-3 h-9 rounded-lg text-sm border transition-all", hasFilters ? 'bg-[var(--db-accent)]/10 border-[var(--db-accent)]/30 text-[var(--db-accent)]' : 'bg-[var(--db-surface2)] border-[var(--db-border)] text-[var(--db-text2)] hover:text-[var(--db-text)]')}>
            <Filter size={13} /> Sort
            {hasFilters && <span className="w-4 h-4 rounded-full bg-[var(--db-accent)] text-[var(--db-bg)] text-[9px] font-bold flex items-center justify-center">{state.filters.types.length + state.filters.status.length}</span>}
          </button>
          <div className="absolute top-full mt-1.5 right-0 w-56 bg-[var(--db-surface)] border border-[var(--db-border)] rounded-xl shadow-2xl z-[1000] p-3 hidden group-hover:block" style={{ pointerEvents: 'auto' }}>
            <div className="space-y-3">
              <select value={state.filters.sortBy} onChange={(e) => setFilters({ sortBy: e.target.value as any })} className="w-full bg-[var(--db-surface2)] border border-[var(--db-border)] rounded-md px-2 py-1.5 text-xs text-[var(--db-text)] focus:outline-none">
                <option value="updated">Last Updated</option>
                <option value="created">Date Created</option>
                <option value="name">Name</option>
                <option value="usage">Usage Count</option>
              </select>
              <div className="flex gap-2">
                <button onClick={() => setFilters({ sortOrder: state.filters.sortOrder === 'asc' ? 'desc' : 'asc' })} className="flex-1 p-1.5 rounded-md bg-[var(--db-surface2)] border border-[var(--db-border)] text-xs text-[var(--db-text2)] hover:text-[var(--db-text)]">
                  <ArrowUpDown size={12} className="inline mr-1" />{state.filters.sortOrder === 'asc' ? 'Ascending' : 'Descending'}
                </button>
                {hasFilters && <button onClick={resetFilters} className="px-2 py-1.5 text-xs text-[var(--db-accent)] hover:underline">Clear</button>}
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-0.5 bg-[var(--db-surface2)] rounded-lg p-0.5 border border-[var(--db-border)]">
          {(['grid', 'list', 'table'] as ViewMode[]).map((mode) => (
            <button key={mode} onClick={() => setViewMode(mode)} className={cn("p-1.5 rounded-md transition-all", state.viewMode === mode ? 'bg-[var(--db-accent)] text-[var(--db-bg)]' : 'text-[var(--db-text2)] hover:text-[var(--db-text)]')}>
              {mode === 'grid' ? <LayoutGrid size={13} /> : mode === 'list' ? <List size={13} /> : <Table size={13} />}
            </button>
          ))}
        </div>

        <div className="relative">
          <button onClick={() => setCreateDropdownOpen(!createDropdownOpen)} className="flex items-center gap-2 px-4 h-9 rounded-lg text-sm font-bold transition-all bg-[var(--db-accent)] text-[var(--db-bg)] hover:opacity-90">
            <Plus size={14} /> Create <ChevronDown size={10} />
          </button>
          {createDropdownOpen && (
            <div className="absolute top-full mt-1.5 right-0 w-52 bg-[var(--db-surface)] border border-[var(--db-border)] rounded-xl shadow-2xl z-[1000] p-1.5">
              {createItems.map((item) => (
                <button key={item.key} onClick={() => handleCreateType(item.key)} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-[var(--db-text)] hover:bg-[var(--db-surface2)] transition-all">
                  <span className="text-base">{item.icon}</span>
                  <div className="text-left">
                    <div className="font-medium text-xs">{item.label}</div>
                    <div className="text-[10px] text-[var(--db-text3)]">{item.desc}</div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {aiMode && (
          <div className="flex items-center gap-1.5">
            <button onClick={openAiWizard} className="flex items-center gap-2 px-3 h-9 rounded-lg text-sm font-medium transition-all bg-purple-600/10 text-purple-400 hover:bg-purple-600/20 border border-purple-500/20">
              <Sparkles size={13} /> AI Create
            </button>
          </div>
        )}

        <span className="h-5 w-px bg-[var(--db-border)]" />
        <button onClick={() => setImportExportOpen(true)} className="p-1.5 rounded-lg hover:bg-[var(--db-surface2)] text-[var(--db-text3)] hover:text-[var(--db-text)] transition-all" title="Import/Export"><Upload size={14} /></button>
        <button onClick={() => setActivityOpen(true)} className="p-1.5 rounded-lg hover:bg-[var(--db-surface2)] text-[var(--db-text3)] hover:text-[var(--db-text)] transition-all" title="Activity Timeline"><Activity size={14} /></button>
      </div>

      <div className="flex-1 flex overflow-hidden">
        <SharedComponentsSidebar />

        <div className={cn("flex-1 flex flex-col min-w-0 transition-all duration-300", previewComponent ? 'w-1/2' : 'w-full')}>
          <div className="px-4 py-2 border-b border-[var(--db-border)] bg-[var(--db-surface)] flex items-center justify-between shrink-0">
            <div className="text-xs text-[var(--db-text2)]">
              {loadError ? (
                <span className="text-red-400">Failed to load: {loadError}</span>
              ) : hasFilters || state.navSection !== 'all' || state.libraryCategory !== 'all'
                ? <>{filteredComponents.length} of {totalCount} components</>
                : <>{totalCount} components</>}
            </div>
            <div className="flex items-center gap-2">
              {state.navSection !== 'all' && <button onClick={() => setNavSection('all')} className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--db-surface2)] border border-[var(--db-border)] text-[var(--db-text2)] hover:text-[var(--db-text)] flex items-center gap-1"><X size={10} /> Clear section</button>}
              {state.libraryCategory !== 'all' && <button onClick={() => setCategory('all')} className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--db-surface2)] border border-[var(--db-border)] text-[var(--db-text2)] hover:text-[var(--db-text)] flex items-center gap-1"><X size={10} /> Clear filter</button>}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
            {state.isLoading ? (
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="rounded-xl bg-[var(--db-surface)] border border-[var(--db-border)] p-5 animate-pulse">
                    <div className="w-10 h-10 rounded-xl bg-[var(--db-surface3)] mb-3" />
                    <div className="h-4 w-3/4 bg-[var(--db-surface3)] rounded mb-2" />
                    <div className="h-3 w-full bg-[var(--db-surface3)] rounded mb-1" />
                    <div className="h-3 w-2/3 bg-[var(--db-surface3)] rounded" />
                  </div>
                ))}
              </div>
            ) : filteredComponents.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-center">
                <div className="w-20 h-20 rounded-2xl bg-[var(--db-surface2)] flex items-center justify-center mb-4"><Inbox size={40} className="text-[var(--db-border2)]" /></div>
                <h3 className="font-bold text-lg mb-1">No Components Found</h3>
                <p className="text-sm text-[var(--db-text2)] max-w-sm mb-6">{hasFilters ? 'Try adjusting your search or filters.' : 'Create your first reusable component.'}</p>
                {!hasFilters && <button onClick={() => setCreateDropdownOpen(true)} className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold bg-[var(--db-accent)] text-[var(--db-bg)]"><Plus size={15} /> Create Component</button>}
              </div>
            ) : state.viewMode === 'grid' ? (
              <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {filteredComponents.map((c) => {
                  const config = COMPONENT_TYPE_CONFIG[c.type];
                  return (
                    <div key={c.id} className="rounded-xl bg-[var(--db-surface)] border border-[var(--db-border)] hover:border-[var(--db-border2)] transition-all duration-200 group relative overflow-hidden">
                      <div className="h-1 w-full absolute top-0 left-0" style={{ backgroundColor: config?.color || 'var(--db-accent)' }} />
                      <div className="p-5 pt-6">
                        <div className="flex items-start justify-between mb-3">
                          <div onClick={() => setPreviewComponent(c.id)} className="w-10 h-10 rounded-xl flex items-center justify-center text-lg shrink-0 cursor-pointer" style={{ backgroundColor: `${config?.color}18` }}>{config?.icon || '🧩'}</div>
                          <div className="flex items-center gap-1">
                            <button onClick={(e) => { e.stopPropagation(); toggleFavorite(c.id); }} className="p-1 rounded-md hover:bg-[var(--db-surface3)]"><Star size={14} className={c.isFavorite ? 'fill-[var(--db-yellow)] text-[var(--db-yellow)]' : 'text-[var(--db-border2)]'} /></button>
                            <ComponentActions component={c} />
                          </div>
                        </div>
                        <div onClick={() => setPreviewComponent(c.id)} className="cursor-pointer">
                          <h3 className="font-bold text-sm truncate mb-1">{c.name}</h3>
                          <p className="text-xs text-[var(--db-text2)] line-clamp-2 mb-3">{c.description}</p>
                          <div className="flex items-center gap-2 flex-wrap mb-3">
                            <span className="text-[9px] px-2 py-0.5 rounded font-mono uppercase tracking-widest border border-[var(--db-border2)] text-[var(--db-text2)]">{config?.label || c.type}</span>
                            <span className="text-[9px] px-2 py-0.5 rounded font-mono uppercase" style={{ backgroundColor: `${statusColors[c.status] || 'var(--db-text2)'}18`, color: statusColors[c.status] || 'var(--db-text2)' }}>{c.status}</span>
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-[var(--db-text2)]">
                            <span className="flex items-center gap-1"><BarChart3 size={10} /> {c.usageCount}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : state.viewMode === 'list' ? (
              <div className="rounded-xl bg-[var(--db-surface)] border border-[var(--db-border)] overflow-hidden">
                {filteredComponents.map((c) => {
                  const config = COMPONENT_TYPE_CONFIG[c.type];
                  return (
                    <div key={c.id} className="flex items-center gap-4 px-5 py-3 hover:bg-[var(--db-surface2)] border-b border-[var(--db-border)] last:border-b-0 transition-colors group">
                      <div onClick={() => setPreviewComponent(c.id)} className="w-8 h-8 rounded-lg flex items-center justify-center text-sm shrink-0 cursor-pointer" style={{ backgroundColor: `${config?.color}22` }}>{config?.icon || '🧩'}</div>
                      <div onClick={() => setPreviewComponent(c.id)} className="flex-1 min-w-0 cursor-pointer">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-sm truncate">{c.name}</span>
                          <span className="text-[9px] px-1.5 py-0.5 rounded font-mono uppercase" style={{ backgroundColor: `${statusColors[c.status]}22`, color: statusColors[c.status] }}>{c.status}</span>
                        </div>
                        <div className="text-[11px] text-[var(--db-text2)]">{config?.label} &middot; Used {c.usageCount}x</div>
                      </div>
                      <div className="hidden md:flex items-center gap-4 text-[11px] text-[var(--db-text2)]">
                        <span>{c.updatedAt.split('T')[0]}</span>
                        <span>{displayOwnerName(c.createdBy)}</span>
                      </div>
                      <button onClick={(e) => { e.stopPropagation(); toggleFavorite(c.id); }} className="p-1.5 rounded-md hover:bg-[var(--db-surface3)]"><Star size={13} className={c.isFavorite ? 'fill-[var(--db-yellow)] text-[var(--db-yellow)]' : 'text-[var(--db-text3)]'} /></button>
                      <ComponentActions component={c} />
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl bg-[var(--db-surface)] border border-[var(--db-border)] overflow-hidden">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-[var(--db-border)] bg-[var(--db-surface2)]">
                      <th className="text-left px-4 py-3 text-[10px] font-semibold text-[var(--db-text3)] uppercase tracking-wider">Name</th>
                      <th className="text-left px-4 py-3 text-[10px] font-semibold text-[var(--db-text3)] uppercase tracking-wider">Type</th>
                      <th className="text-left px-4 py-3 text-[10px] font-semibold text-[var(--db-text3)] uppercase tracking-wider">Status</th>
                      <th className="text-left px-4 py-3 text-[10px] font-semibold text-[var(--db-text3)] uppercase tracking-wider hidden lg:table-cell">Updated</th>
                      <th className="text-left px-4 py-3 text-[10px] font-semibold text-[var(--db-text3)] uppercase tracking-wider hidden lg:table-cell">Owner</th>
                      <th className="text-right px-4 py-3 text-[10px] font-semibold text-[var(--db-text3)] uppercase tracking-wider">Usage</th>
                      <th className="text-right px-4 py-3 text-[10px] font-semibold text-[var(--db-text3)] uppercase tracking-wider">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredComponents.map((c) => {
                      const config = COMPONENT_TYPE_CONFIG[c.type];
                      return (
                        <tr key={c.id} onClick={() => setPreviewComponent(c.id)} className="border-b border-[var(--db-border)] last:border-b-0 hover:bg-[var(--db-surface2)] cursor-pointer transition-colors">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-lg flex items-center justify-center text-sm shrink-0" style={{ backgroundColor: `${config?.color}18` }}>{config?.icon || '🧩'}</div>
                              <div className="min-w-0">
                                <div className="text-sm font-medium truncate max-w-[200px]">{c.name}</div>
                                <div className="text-[10px] text-[var(--db-text2)]">{c.description.substring(0, 60)}{c.description.length > 60 ? '...' : ''}</div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3"><span className="text-[10px] px-2 py-0.5 rounded font-mono uppercase tracking-widest border border-[var(--db-border2)] text-[var(--db-text2)]">{config?.label || c.type}</span></td>
                          <td className="px-4 py-3"><span className="text-[10px] px-2 py-0.5 rounded font-mono uppercase" style={{ backgroundColor: `${statusColors[c.status]}18`, color: statusColors[c.status] }}>{c.status}</span></td>
                          <td className="px-4 py-3 text-sm text-[var(--db-text2)] hidden lg:table-cell">{c.updatedAt.split('T')[0]}</td>
                          <td className="px-4 py-3 text-sm text-[var(--db-text2)] hidden lg:table-cell">{displayOwnerName(c.createdBy)}</td>
                          <td className="px-4 py-3 text-right text-sm font-medium">{c.usageCount}</td>
                          <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                            <ComponentActions component={c} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {previewComponent && (
          <div className="w-[420px] shrink-0 border-l border-[var(--db-border)] bg-[var(--db-surface)] flex flex-col overflow-hidden">
            <ComponentPreviewPanel />
          </div>
        )}
      </div>
    </div>
  );
}

export function SharedComponentsPage() {
  return (
    <SharedComponentsProvider>
      <SharedComponentsContent />
    </SharedComponentsProvider>
  );
}

export default SharedComponentsPage;
