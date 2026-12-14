import React, { useState, useEffect, useRef } from 'react';
import { 
  Search, Plus, ChevronDown, Package, FolderPlus, 
  FilePlus, X, Check, ChevronRight, Edit3,
  Folder, FileText, GitFork, Puzzle, Code, Variable,
  BookText, Layout, Image, Upload, FileDown, FileJson,
  Globe, Hash, Sparkles, MoreHorizontal, RefreshCw,
  ArrowUpDown, Download, Layers
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
} from "@/components/ui/dropdown-menu";
import { useKnowledgeHubStore } from '../../store/knowledgeHubStore';
import { cn } from '@/lib/utils';
import { debounce } from '../../utils/debounce';
import { useKnowledgeHub } from '@/hooks/useKnowledgeHub.tsx';
import { toast } from 'sonner';
import { ShortcutsDropdown } from './ShortcutsDropdown';
import { ModeSwitcher } from './ModeSwitcher';
import { WorkspaceSwitcher } from './WorkspaceSwitcher';
import { ProjectSwitcher } from './ProjectSwitcher';
import { knowledgeHubService } from '@/services/knowledgeHubService';
import { AICategoryWizard } from './AICategoryWizard';
import { AIArticleWizard } from './AIArticleWizard';
import { downloadWorkspaceExport } from '../../utils/exportActions';
import { ArticleStatusManagerDialog, STATUS_TONE } from './ArticleStatusManagerDialog';

export function ManageDocsHeader({ 
  onSearch,
  onCreateCategory,
  onCreateArticle,
  onImport,
  onNavigateModule,
  submitCategory,
  createArticle,
  refreshTree,
  selectedCategoryId,
}: { 
  onSearch: (query: string) => void;
  onCreateCategory: () => void;
  onCreateArticle: () => void;
  onImport?: () => void;
  /** Switch to another Knowledge Hub module, optionally opening a builder. */
  onNavigateModule?: (tab: string, create?: string) => void;
  submitCategory?: (data: { categoryName: string; parentId: string | null; categoryType: string }) => Promise<any>;
  createArticle?: (data: { articleName: string; categoryId: string; parentId?: string | null }) => Promise<any>;
  refreshTree?: () => void;
  selectedCategoryId?: string | null;
}) {
  const { productId, projectId, workspaceId, setProductId, setWorkspaceId, status, setStatus, aiMode, setAiMode, docSort, setDocSort, bulkMode, setBulkMode } = useKnowledgeHubStore();
  const [searchQuery, setSearchQuery] = useState("");
  const { selectedArticleId, setArticleSetupMode } = useKnowledgeHubStore();
  const [aiCategoryOpen, setAiCategoryOpen] = useState(false);
  const [aiArticleOpen, setAiArticleOpen] = useState(false);
  const [createSearch, setCreateSearch] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const renderItem = (label: string, Icon: any, iconColor: string, onClick: (() => void) | undefined, filterKey?: string) => {
    if (createSearch && label.toLowerCase().indexOf(createSearch.toLowerCase()) === -1) return null;
    return (
      <DropdownMenuItem onClick={onClick} className="flex items-center gap-3 px-2.5 py-2 rounded-lg text-sm font-medium text-[var(--db-text)] hover:bg-[var(--db-surface2)] hover:text-[var(--db-text)] focus:bg-[var(--db-surface2)] focus:text-[var(--db-text)] cursor-pointer transition-all data-[highlighted]:bg-[var(--db-surface2)] data-[highlighted]:text-[var(--db-text)] [&[data-highlighted]]:bg-[var(--db-surface2)]">
        <Icon size={14} className={`shrink-0 ${iconColor}`} />
        <span>{label}</span>
      </DropdownMenuItem>
    );
  };

  const { products, loading, selectedProduct, setSelectedProduct, workspaces, fetchWorkspaces } = useKnowledgeHub();

  useEffect(() => {
    if (selectedProduct) {
      setProductId(selectedProduct.id || selectedProduct.product_id);
      fetchWorkspaces(selectedProduct.id || selectedProduct.product_id);
    }
  }, [selectedProduct, setProductId, fetchWorkspaces]);

  // Workspace scope is derived from the selected project. Editorial status is
  // shown separately below from the selected workspace's article vocabulary.
  const activeWorkspace =
    (workspaces || []).find((w: any) => (w.id || w.workspaceId) === workspaceId) || null;

  // Article status vocabulary: the filter and every article badge come from the
  // managed table, so added statuses (review, blocked, ...) appear immediately.
  const [articleStatuses, setArticleStatuses] = useState<any[]>([]);
  const [statusManagerOpen, setStatusManagerOpen] = useState(false);
  const loadArticleStatuses = React.useCallback(async () => {
    if (!workspaceId) {
      setArticleStatuses([]);
      return;
    }
    try {
      const res: any = await knowledgeHubService.getArticleStatuses(workspaceId);
      const list = Array.isArray(res) ? res : res?.data ?? [];
      setArticleStatuses(list);
      // Statuses belong to the selected workspace and none is a default, so a
      // filter that does not exist here falls back to All Items.
      setStatus((current) =>
        current === 'all' || list.some((s: any) => s.statusCode === current)
          ? current
          : 'all'
      );
    } catch {
      // The filter still works with the raw code when the vocabulary is unreachable.
      setArticleStatuses([]);
    }
  }, [setStatus, workspaceId]);
  useEffect(() => {
    void loadArticleStatuses();
  }, [loadArticleStatuses]);
  const activeArticleStatuses = articleStatuses.filter((s: any) => s.isActive);
  const currentArticleStatus = articleStatuses.find((s: any) => s.statusCode === status);

  const [exportingAll, setExportingAll] = useState(false);
  const handleExportAll = async (format: 'pdf' | 'docx') => {
    if (!productId || !workspaceId || exportingAll) return;
    setExportingAll(true);
    const toastId = toast.loading(`Preparing ${format.toUpperCase()} export…`);
    try {
      const workspaceName = workspaces.find((w: any) => (w.id || w.workspaceId) === workspaceId)?.name || 'workspace';
      await downloadWorkspaceExport(productId, workspaceId, workspaceName, format, status);
      toast.success(`${format.toUpperCase()} export downloaded`, { id: toastId });
    } catch (err: any) {
      toast.error(err?.message || 'Export failed', { id: toastId });
    } finally {
      setExportingAll(false);
    }
  };

  const sortOptions: Array<{ value: 'manual' | 'name' | 'modified' | 'status'; label: string }> = [
    { value: 'manual', label: 'Manual order' },
    { value: 'name', label: 'Name (A–Z)' },
    { value: 'modified', label: 'Last modified' },
    { value: 'status', label: 'Status' },
  ];

  const debouncedSearch = useRef(
    debounce((q: string) => onSearch(q), 300)
  ).current;

  useEffect(() => {
    debouncedSearch(searchQuery);
  }, [searchQuery, debouncedSearch]);

  return (
    <>
      <div className="h-16 border-b border-[var(--db-border)] bg-[var(--db-surface)] flex items-center px-5 shrink-0 z-40 shadow-sm">
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          {/* PROJECT SCOPE: the project decides the workspace, its status and its content */}
          <ProjectSwitcher />

          {/* WORKSPACE SCOPE + STATUS, derived from the project above */}
          <WorkspaceSwitcher
            workspaces={workspaces}
            selectedWorkspaceId={workspaceId}
            onSelect={setWorkspaceId}
            onChanged={(selectId) => {
              void fetchWorkspaces(productId).then(() => {
                if (selectId) setWorkspaceId(selectId);
                refreshTree?.();
              });
            }}
          >
            <div className="flex items-center gap-2 px-2.5 py-2 rounded-xl border border-[var(--db-border)] bg-[var(--db-surface2)] hover:bg-[var(--db-surface3)] transition-all cursor-pointer group shadow-sm shrink-0">
              <Layers size={15} className="text-[var(--db-green)] shrink-0" />
              <div className="flex flex-col text-left leading-tight min-w-0">
                <span className="text-[9px] text-[var(--db-accent)] font-bold uppercase tracking-[0.3em]">WORKSPACE</span>
                <span className="text-sm font-semibold text-[var(--db-text)] leading-tight truncate max-w-[120px]">
                  {activeWorkspace?.name || 'No workspace'}
                </span>
              </div>
              <ChevronDown size={14} className="text-[var(--db-text3)] mt-0.5 shrink-0" />
            </div>
          </WorkspaceSwitcher>

           {/* STATUS FILTER — driven by the dynamic article-status vocabulary */}
           <DropdownMenu>
              <DropdownMenuTrigger asChild>
                 <div className="flex items-center gap-2 px-2.5 py-2 rounded-xl border border-[var(--db-border)] bg-[var(--db-surface2)] hover:bg-[var(--db-surface3)] transition-all cursor-pointer group shadow-sm shrink-0">
                    <div className="flex items-center gap-2">
                      <div className={cn("w-2 h-2 rounded-full", status === 'all' ? "bg-blue-500" : "bg-current", currentArticleStatus ? STATUS_TONE[currentArticleStatus.badgeColor]?.split(' ').find((c) => c.startsWith('text-')) : "text-yellow-500")} />
                      <span className="text-sm font-semibold text-[var(--db-text)] capitalize leading-tight">
                        {status === 'all' ? 'All Items' : currentArticleStatus?.displayName || status}
                      </span>
                    </div>
                    <ChevronDown size={14} className="text-[var(--db-text3)] mt-0.5" />
                 </div>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="bg-[var(--db-surface)] border-[var(--db-border)] w-52 shadow-2xl z-[1000] p-1">
                 {activeArticleStatuses.map((s: any) => (
                    <DropdownMenuItem
                       key={s.statusCode}
                       className={cn(
                          "flex items-center gap-3 p-2.5 cursor-pointer rounded-lg transition-all",
                          status === s.statusCode && "bg-[var(--db-accent)]/10 text-[var(--db-accent)]"
                       )}
                       onClick={() => setStatus(s.statusCode)}
                    >
                       <span
                         className={cn(
                           "w-2 h-2 rounded-full border",
                           STATUS_TONE[s.badgeColor] || "border-[var(--db-border)] bg-[var(--db-text3)]"
                         )}
                       />
                       <span className="text-sm font-semibold">{s.displayName}</span>
                       {status === s.statusCode && <Check size={14} className="ml-auto" />}
                    </DropdownMenuItem>
                 ))}
                 <DropdownMenuSeparator className="bg-[var(--db-border)]" />
                 <DropdownMenuItem
                    className={cn(
                       "flex items-center gap-3 p-2.5 cursor-pointer rounded-lg transition-all",
                       status === 'all' && "bg-[var(--db-accent)]/10 text-[var(--db-accent)]"
                    )}
                    onClick={() => setStatus('all')}
                 >
                    <div className="w-2 h-2 rounded-full bg-blue-500" />
                    <span className="text-sm font-semibold">All Items</span>
                    {status === 'all' && <Check size={14} className="ml-auto" />}
                 </DropdownMenuItem>
                 <DropdownMenuSeparator className="bg-[var(--db-border)]" />
                 <DropdownMenuItem
                    className="flex items-center gap-3 p-2.5 cursor-pointer rounded-lg text-[var(--db-text2)] hover:bg-[var(--db-surface2)]"
                    onClick={() => setStatusManagerOpen(true)}
                 >
                    <Plus size={13} />
                    <span className="text-xs font-semibold">Manage statuses…</span>
                 </DropdownMenuItem>
              </DropdownMenuContent>
           </DropdownMenu>


            {/* COMPREHENSIVE CREATE DROPDOWN */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button className={cn(
                  "font-bold gap-2 h-9 px-4 rounded-xl shadow-sm transition-all",
                  aiMode
                    ? "bg-purple-600 text-white hover:bg-purple-700 shadow-purple-500/15"
                    : "bg-[var(--db-accent)] text-[var(--db-bg)] hover:opacity-90 shadow-[var(--db-accent)]/10"
                )}>
                  <Sparkles size={15} className={cn("transition-all", !aiMode && "hidden")} />
                  <Plus size={aiMode ? 0 : 16} className={cn("transition-all", aiMode && "hidden")} />
                  <span className="text-sm">{aiMode ? "Create with AI" : "Create"}</span>
                  <ChevronDown size={12} />
                </Button>
              </DropdownMenuTrigger>
             <DropdownMenuContent align="start" className="bg-[var(--db-surface)] border border-[var(--db-border2)] w-[320px] z-[1000] p-0 shadow-2xl" style={{ maxHeight: '420px', display: 'flex', flexDirection: 'column' }}>
                {/* SEARCH */}
                <div className="p-2 border-b border-[var(--db-border)] shrink-0">
                  <div className="relative">
                    <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--db-text3)]" />
                    <input
                      autoFocus
                      value={createSearch}
                      onChange={e => setCreateSearch(e.target.value)}
                      placeholder="Search create options..."
                      className="w-full h-8 pl-8 pr-3 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-xs text-[var(--db-text)] placeholder:text-[var(--db-text3)] outline-none focus:border-[var(--db-accent)]/50 transition-colors"
                    />
                    {createSearch && (
                      <button onClick={() => setCreateSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--db-text3)] hover:text-[var(--db-text)]">
                        <X size={12} />
                      </button>
                    )}
                  </div>
                </div>

                {/* SCROLLABLE ITEMS - Only Category and Article for root level */}
                <div className="overflow-y-auto custom-scrollbar p-1.5" style={{ maxHeight: '340px' }}>
                  {/* CONTENT */}
                  <div className="mb-2">
                    <div className="px-2.5 py-1.5 text-[9px] font-bold text-[var(--db-accent)] uppercase tracking-[0.12em]">Content</div>
                    {renderItem('Category', Folder, 'text-green-500', onCreateCategory)}
                    {renderItem('Article', FileText, 'text-blue-500', onCreateArticle)}
                    {renderItem('Import PDF / DOCX', Upload, 'text-orange-500', onImport, 'import')}
                  </div>

                  {/* SHARED CONTENT - each opens its real builder in the module */}
                  <div className="mb-2">
                    <div className="px-2.5 py-1.5 text-[9px] font-bold text-[var(--db-text3)] uppercase tracking-[0.12em]">Shared Content</div>
                    {renderItem('Template', Layout, 'text-cyan-500', () => onNavigateModule?.('shared', 'template'))}
                    {renderItem('Snippet', Code, 'text-cyan-500', () => onNavigateModule?.('shared', 'snippet'))}
                    {renderItem('Variable', Variable, 'text-violet-500', () => onNavigateModule?.('shared', 'variable'))}
                    {renderItem('Glossary', BookText, 'text-amber-500', () => onNavigateModule?.('shared', 'glossary'))}
                    {renderItem('Custom Page', FileJson, 'text-rose-500', () => onNavigateModule?.('shared', 'custom-page'))}
                    {renderItem('Reusable Block', Puzzle, 'text-emerald-500', () => onNavigateModule?.('shared', 'custom-component'))}
                  </div>

                  {/* MODULES */}
                  <div>
                    <div className="px-2.5 py-1.5 text-[9px] font-bold text-[var(--db-text3)] uppercase tracking-[0.12em]">Browse</div>
                    {renderItem('Asset Library', Image, 'text-sky-500', () => onNavigateModule?.('assets'))}
                  </div>
                </div>

                {/* AI ASSISTED (shown separately at bottom when aiMode) */}
                {aiMode && (
                  <div className="border-t border-[var(--db-border)] p-1.5 shrink-0 bg-purple-600/5">
                    <div className="px-2.5 py-1 text-[9px] font-bold text-purple-400 uppercase tracking-[0.12em]">AI Assisted</div>
                    <button onClick={() => setAiCategoryOpen(true)} className="flex items-center gap-2.5 w-full px-2.5 py-2 rounded-lg text-sm text-purple-400 hover:bg-purple-500/10 transition-all font-medium">
                      <Sparkles size={14} /> Create Category with AI
                    </button>
                    <button onClick={() => setAiArticleOpen(true)} className="flex items-center gap-2.5 w-full px-2.5 py-2 rounded-lg text-sm text-purple-400 hover:bg-purple-500/10 transition-all font-medium">
                      <Sparkles size={14} /> Create Article with AI
                    </button>
                  </div>
                )}
              </DropdownMenuContent>
           </DropdownMenu>
         </div>

         <div className="flex items-center gap-2 flex-1 justify-end max-w-xl min-w-0">
           {/* GLOBAL SEARCH */}
           <div className="relative flex-1 min-w-[150px] group">
             <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--db-text3)] group-focus-within:text-[var(--db-accent)] transition-colors" />
             <Input 
               ref={inputRef}
               placeholder="Search hierarchy & content (Ctrl+/)..." 
               className="h-9 pl-9 pr-9 bg-[var(--db-surface2)] border-[var(--db-border)] text-sm focus-visible:ring-1 focus-visible:ring-[var(--db-accent)]/50 transition-all border-transparent focus:border-[var(--db-border)] rounded-xl"
               value={searchQuery}
               onChange={(e) => setSearchQuery(e.target.value)}
             />
             {searchQuery && (
               <button className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--db-text3)] hover:text-[var(--db-text)]" onClick={() => setSearchQuery("")}>
                 <X size={12} />
               </button>
             )}
           </div>

            {/* SHORTCUTS DROPDOWN */}
            <ShortcutsDropdown />

            {/* MODE SWITCHER */}
            <ModeSwitcher aiMode={aiMode} onToggle={() => setAiMode(!aiMode)} />

            {/* MORE ACTIONS */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-xl text-[var(--db-text3)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)]">
                  <MoreHorizontal size={15} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="bg-[var(--db-surface)] border-[var(--db-border)] w-52 z-[1000] p-1">
                <DropdownMenuItem
                  onClick={() => {
                    refreshTree?.();
                    toast.success('Workspace refreshed');
                  }}
                  className="gap-2"
                >
                  <RefreshCw size={13} /> Refresh
                </DropdownMenuItem>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger className="gap-2">
                    <ArrowUpDown size={13} /> Sort Options
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="bg-[var(--db-surface)] border-[var(--db-border)]">
                    {sortOptions.map((option) => (
                      <DropdownMenuItem
                        key={option.value}
                        onClick={() => setDocSort(option.value)}
                        className="gap-2"
                      >
                        <span className={`w-3 ${docSort === option.value ? 'opacity-100' : 'opacity-0'}`}>
                          <Check size={12} />
                        </span>
                        {option.label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuSeparator className="bg-[var(--db-border)]" />
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger className="gap-2">
                    <Download size={13} /> Export All
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="bg-[var(--db-surface)] border-[var(--db-border)]">
                    <DropdownMenuItem onClick={() => void handleExportAll('pdf')} className="gap-2" disabled={exportingAll}>
                      Export as PDF
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => void handleExportAll('docx')} className="gap-2" disabled={exportingAll}>
                      Export as DOCX
                    </DropdownMenuItem>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuItem onClick={() => setBulkMode(!bulkMode)} className="gap-2">
                  <Package size={13} /> {bulkMode ? 'Exit Bulk Selection' : 'Bulk Actions'}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
         </div>
      </div>

      {aiMode && (
        <div className="flex items-center gap-4 px-5 py-2 bg-gradient-to-r from-purple-600/8 to-purple-600/3 border-b border-purple-500/10">
          <div className="flex items-center gap-2.5">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-purple-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-purple-500" />
            </span>
            <span className="text-[11px] font-semibold text-purple-400 tracking-wide">AI Assist Mode</span>
          </div>
          <div className="h-3 w-px bg-purple-500/20" />
          <span className="text-[11px] text-[var(--db-text2)]">
            Click <span className="font-semibold text-purple-400 bg-purple-500/10 px-1.5 py-0.5 rounded text-[10px]">Create with AI</span> to generate content with AI assistance
          </span>
          <div className="ml-auto flex items-center gap-2">
            <button
              onClick={() => setAiArticleOpen(true)}
              className="text-[10px] font-medium text-purple-400 hover:text-purple-300 hover:bg-purple-500/10 px-2.5 py-1 rounded-lg transition-all"
            >
              + New Article
            </button>
            <div className="h-3 w-px bg-purple-500/20" />
            <button
              onClick={() => setAiCategoryOpen(true)}
              className="text-[10px] font-medium text-purple-400 hover:text-purple-300 hover:bg-purple-500/10 px-2.5 py-1 rounded-lg transition-all"
            >
              + New Category
            </button>
          </div>
        </div>
      )}

      <AICategoryWizard
        isOpen={aiCategoryOpen}
        onClose={() => setAiCategoryOpen(false)}
        onSave={(structure) => {
          console.log('AI Category structure created:', structure);
        }}
        submitCategory={submitCategory}
        createArticle={createArticle}
        refreshTree={refreshTree}
      />
      <AIArticleWizard
        isOpen={aiArticleOpen}
        onClose={() => setAiArticleOpen(false)}
        onSave={(article, asDraft) => {
          console.log('AI Article created:', article.title, 'draft:', asDraft);
        }}
        createArticle={createArticle}
        selectedCategoryId={selectedCategoryId}
        refreshTree={refreshTree}
      />
      <ArticleStatusManagerDialog
        open={statusManagerOpen}
        workspaceId={workspaceId}
        workspaceName={activeWorkspace?.name}
        onClose={() => setStatusManagerOpen(false)}
        onChanged={() => {
          void loadArticleStatuses();
          refreshTree?.();
        }}
      />
    </>
  );
}
