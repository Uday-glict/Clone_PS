import {
  FileText, Eye, Edit2, Trash2, Clock, MoreVertical, 
  Check, History, Folder, Filter, Plus, Package, ChevronDown,
  Copy, Share2, Move, Tag, Globe, BarChart3, Star, Heart,
  MessageSquare, Users, Calendar, Archive, RefreshCw, Code,
  Download, Lock, EyeOff, Hash, Bookmark, Sparkles, CheckCircle
} from 'lucide-react';
import type { DocStatus } from '../../types/manage-docs.types';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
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
import { StatusPill } from './StatusPill';
import { useEffect, useState } from 'react';
import { useKnowledgeHubStore } from '../../store/knowledgeHubStore';
import { knowledgeHubService } from '@/services/knowledgeHubService';

export function ArticleGridView({
  items = [],
  onEdit,
  onPreview,
  onDelete,
  onStatusChange,
  onFolderClick,
  onAction,
  title,
  bulkMode = false,
  selectedIds = [],
  onToggleSelect,
  onToggleAll,
  onClearSelection,
  onBulkPublish,
  onBulkDelete,
}: {
  items: any[];
  onEdit: (id: string) => void;
  onPreview: (id: string) => void;
  onDelete: (id: string) => void;
  onStatusChange: (id: string, status: string) => void;
  onFolderClick?: (id: string) => void;
  onAction?: (type: string, id: string) => void;
  /** Empty string means "no category selected" — the header is not rendered. */
  title: string;
  /** Multi-select mode driven by the header's Bulk Actions entry. */
  bulkMode?: boolean;
  selectedIds?: string[];
  onToggleSelect?: (id: string) => void;
  onToggleAll?: () => void;
  onClearSelection?: () => void;
  onBulkPublish?: () => void;
  onBulkDelete?: () => void;
}) {
  const { workspaceId } = useKnowledgeHubStore();
  // Statuses are workspace data; the grid offers exactly what the user defined.
  const [workspaceStatuses, setWorkspaceStatuses] = useState<any[]>([]);
  useEffect(() => {
    let cancelled = false;
    if (!workspaceId) {
      setWorkspaceStatuses([]);
      return;
    }
    knowledgeHubService
      .getArticleStatuses(workspaceId)
      .then((res: any) => {
        if (!cancelled) setWorkspaceStatuses((Array.isArray(res) ? res : res?.data ?? []).filter((s: any) => s.isActive));
      })
      .catch(() => {
        if (!cancelled) setWorkspaceStatuses([]);
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  const folderCount = items.filter(n => n.type === 'category' || n.type === 'folder' || (!n.isArticle && n.categoryName)).length;
  const articleCount = items.length - folderCount;

  return (
    <div className="flex flex-col h-full bg-[var(--db-bg)] animate-in fade-in duration-500">
      {/* HEADER SECTION — only when a real category title is supplied. */}
      {title ? (
      <div className="flex items-center justify-between px-6 py-5 border-b border-[var(--db-border)] bg-[var(--db-bg)] sticky top-0 z-20">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-xl font-bold font-heading text-[var(--db-text)] tracking-tight">{title}</h2>
          <div className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)]">
            {folderCount > 0 && <span className="flex items-center gap-1.5"><Folder size={11} className="text-[var(--db-blue)]" /> {folderCount} {folderCount === 1 ? 'Folder' : 'Folders'}</span>}
            {folderCount > 0 && articleCount > 0 && <span className="w-1 h-1 rounded-full bg-[var(--db-border2)]" />}
            {articleCount > 0 && <span className="flex items-center gap-1.5"><FileText size={11} className="text-[var(--db-accent)]" /> {articleCount} {articleCount === 1 ? 'Article' : 'Articles'}</span>}
          </div>
        </div>
        
        <div className="flex items-center gap-2">
                       <Button variant="outline" size="sm" className="h-8 px-3 rounded-lg border-[var(--db-border)] hover:bg-[var(--db-surface2)] text-xs font-bold gap-1.5">
              <Filter size={13} /> Filter
           </Button>
        </div>
      </div>
      ) : null}

      {/* BULK ACTION BAR — visible only while multi-select is enabled. */}
      {bulkMode ? (
        <div
          data-testid="bulk-bar"
          className="flex items-center gap-3 px-6 py-2.5 border-b border-[var(--db-border)] bg-[var(--db-accent)]/5"
        >
          <span className="text-xs font-bold text-[var(--db-text)]">
            {selectedIds.length} selected
          </span>
          <Button
            size="sm"
            className="h-7 px-2.5 text-xs gap-1.5"
            disabled={!selectedIds.length}
            onClick={onBulkPublish}
          >
            <Check size={13} /> Publish
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2.5 text-xs gap-1.5 border-red-500/40 text-red-500 hover:bg-red-500/10"
            disabled={!selectedIds.length}
            onClick={onBulkDelete}
          >
            <Trash2 size={13} /> Delete
          </Button>
          <button
            type="button"
            onClick={onClearSelection}
            className="ml-auto text-[11px] font-semibold text-[var(--db-text3)] hover:text-[var(--db-text)]"
          >
            Clear selection
          </button>
        </div>
      ) : null}

      {/* TABULAR CONTENT */}
      <div className="flex-1 overflow-auto custom-scrollbar">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-[var(--db-border)] bg-[var(--db-surface2)]/30 sticky top-0 z-10">
              {bulkMode ? (
                                  <th className="w-[44px] px-4 py-3">
                  <input
                    type="checkbox"
                    aria-label="Select all"
                    checked={items.filter((n) => n.type !== 'category' && n.type !== 'folder').length > 0 && selectedIds.length === items.filter((n) => n.type !== 'category' && n.type !== 'folder').length}
                    onChange={onToggleAll}
                    onClick={(e) => e.stopPropagation()}
                    className="h-3.5 w-3.5 accent-[var(--db-accent)] cursor-pointer"
                  />
                </th>
              ) : null}
              <th className="px-6 py-3 text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)] w-[45%]">Name</th>
              <th className="px-3 py-3 text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)] w-[15%]">Status</th>
              <th className="px-3 py-3 text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)] w-[20%]">Last Modified</th>
              <th className="px-6 py-3 text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)] w-[20%] text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--db-border)]">
            {items.map((item) => {
              const isFolder = item.type === 'category' || item.type === 'folder' || (!item.isArticle && item.categoryName);
              const id = item.id || item._id;
              const name = item.name || item.categoryName || item.articleName || 'Untitled';
              const updatedAt = item.updatedAt || new Date().toISOString();
              
              return (
                <tr 
                  key={id} 
                  className="group hover:bg-[var(--db-surface2)]/50 transition-colors cursor-pointer"
                  onClick={() => bulkMode ? (!isFolder && onToggleSelect?.(id)) : isFolder ? onFolderClick?.(id) : onPreview(id)}
                >
                  {bulkMode ? (
                    <td className="w-[44px] px-4 py-3">
                      {!isFolder ? (
                        <input
                          type="checkbox"
                          aria-label={`Select ${name}`}
                          checked={selectedIds.includes(id)}
                          onChange={() => onToggleSelect?.(id)}
                          onClick={(e) => e.stopPropagation()}
                          className="h-3.5 w-3.5 accent-[var(--db-accent)] cursor-pointer"
                        />
                      ) : null}
                    </td>
                  ) : null}
                  <td className="px-6 py-3">
                    <div className="flex items-center gap-3">
                      <div className={cn(
                        "w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-transform group-hover:scale-105",
                        isFolder ? "bg-[var(--db-blue)]/10 text-[var(--db-blue)]" : "bg-[var(--db-accent)]/10 text-[var(--db-accent)]"
                      )}>
                        {isFolder ? <Folder size={16} /> : <FileText size={16} />}
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="font-semibold text-sm text-[var(--db-text)] truncate group-hover:text-[var(--db-accent)] transition-colors flex items-center gap-2">
                          {name}
                          {!isFolder && (item.sourcePdfUrl || (item as any).source_pdf_url) ? (
                            <span
                              data-testid="pdf-badge"
                              title="Rendered from the original PDF (exact fidelity)"
                              className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-red-500/15 text-red-300 border border-red-500/30 shrink-0"
                            >
                              PDF
                            </span>
                          ) : null}
                        </span>
                        <span className="text-[10px] text-[var(--db-text3)] font-medium uppercase tracking-tighter">
                          {isFolder ? 'Folder' : 'Article'}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    {!isFolder ? (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                          <button className="outline-none focus:outline-none"><StatusPill status={item.status || ''} /></button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start" className="bg-[var(--db-surface)] border-[var(--db-border)] z-[1000]">
                          {workspaceStatuses.map((s: any) => (
                            <DropdownMenuItem
                              key={s.statusCode}
                              className="text-xs focus:bg-[var(--db-surface2)] cursor-pointer gap-2"
                              onClick={() => onStatusChange(id, s.statusCode)}
                            >
                              <span className="w-2 h-2 rounded-full bg-current" /> {s.displayName}
                            </DropdownMenuItem>
                          ))}
                          {workspaceStatuses.length === 0 && (
                            <DropdownMenuItem disabled className="text-xs text-[var(--db-text3)]">
                              No statuses — add them in Manage statuses
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ) : (
                      <span className="text-[10px] font-bold text-[var(--db-text3)] opacity-30">—</span>
                    )}
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex items-center gap-2 text-xs text-[var(--db-text2)] font-medium">
                      <Clock size={12} className="text-[var(--db-text3)]" />
                      {new Date(updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                    </div>
                  </td>
                  <td className="px-8 py-4 text-right">
                    <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      {!isFolder ? (
                        <>
<Button
                             variant="ghost" size="icon" data-testid="row-preview-btn"
                             className="h-8 w-8 text-[var(--db-text2)] hover:text-[var(--db-accent)]"
                             onClick={(e) => { e.stopPropagation(); onPreview(id); }}
                           >
                             <Eye size={16} />
                           </Button>
                          <Button 
                            variant="ghost" size="icon" className="h-8 w-8 text-[var(--db-text2)] hover:text-[var(--db-accent)]"
                            onClick={(e) => { e.stopPropagation(); onEdit(id); }}
                          >
                            <Edit2 size={16} />
                          </Button>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-[var(--db-text3)] hover:text-[var(--db-text)]">
                                <MoreVertical size={16} />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-52 bg-[var(--db-surface)] border-[var(--db-border)] z-[1000]">
                              <DropdownMenuSub>
                                <DropdownMenuSubTrigger className="gap-2 text-[13px]"><CheckCircle size={14} /> Status</DropdownMenuSubTrigger>
                                <DropdownMenuSubContent className="bg-[var(--db-surface)] border-[var(--db-border)]">
                                  {workspaceStatuses.map((s: any) => (
                                    <DropdownMenuItem
                                      key={s.statusCode}
                                      onClick={() => onStatusChange(id, s.statusCode)}
                                      className="gap-2"
                                    >
                                      <CheckCircle size={14} /> {s.displayName}
                                    </DropdownMenuItem>
                                  ))}
                                  <DropdownMenuItem onClick={() => onAction?.('schedule', id)} className="gap-2"><Calendar size={14} /> Schedule</DropdownMenuItem>
                                </DropdownMenuSubContent>
                              </DropdownMenuSub>
                              <DropdownMenuSeparator className="bg-[var(--db-border)]" />
                              <DropdownMenuItem onClick={() => onAction?.('clone', id)} className="gap-2 text-[13px]"><Copy size={14} /> Clone</DropdownMenuItem>
                              <DropdownMenuItem onClick={() => onAction?.('move', id)} className="gap-2 text-[13px]"><Move size={14} /> Move</DropdownMenuItem>
                              <DropdownMenuItem onClick={() => onAction?.('share', id)} className="gap-2 text-[13px]"><Share2 size={14} /> Share Link</DropdownMenuItem>
                              <DropdownMenuSeparator className="bg-[var(--db-border)]" />
                              <DropdownMenuItem onClick={() => onAction?.('tags', id)} className="gap-2 text-[13px]"><Tag size={14} /> Tags</DropdownMenuItem>
                              <DropdownMenuItem onClick={() => onAction?.('labels', id)} className="gap-2 text-[13px]"><Hash size={14} /> Labels</DropdownMenuItem>
                              <DropdownMenuItem onClick={() => onAction?.('seo', id)} className="gap-2 text-[13px]"><Globe size={14} /> SEO</DropdownMenuItem>
                              <DropdownMenuItem onClick={() => onAction?.('related', id)} className="gap-2 text-[13px]"><Bookmark size={14} /> Related</DropdownMenuItem>
                              <DropdownMenuItem onClick={() => onAction?.('health', id)} className="gap-2 text-[13px]"><BarChart3 size={14} /> Health Metrics</DropdownMenuItem>
                              <DropdownMenuSeparator className="bg-[var(--db-border)]" />
                              <DropdownMenuItem onClick={() => onAction?.('version-history', id)} className="gap-2 text-[13px]"><History size={14} /> Version History</DropdownMenuItem>
                              <DropdownMenuItem onClick={() => onDelete(id)} className="gap-2 text-red-500 text-[13px]"><Trash2 size={14} /> Delete</DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </>
                      ) : (
                         <Button 
                            variant="ghost" size="icon" className="h-8 w-8 text-[var(--db-text2)] hover:text-[var(--db-blue)]"
                            onClick={(e) => { e.stopPropagation(); onFolderClick?.(id); }}
                          >
                            <ChevronDown size={16} className="-rotate-90" />
                          </Button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}

            {items.length === 0 && (
              <tr>
                <td colSpan={bulkMode ? 5 : 4} className="py-24">
                   <div className="flex flex-col items-center justify-center opacity-60">
                      <div className="w-14 h-14 rounded-2xl bg-[var(--db-surface2)] border border-[var(--db-border)] flex items-center justify-center mb-3 text-[var(--db-text3)]">
                         <Package size={28} />
                      </div>
                      <p className="text-sm font-bold text-[var(--db-text2)] tracking-tight">Empty category</p>
                      <p className="text-[10px] text-[var(--db-text3)] uppercase font-bold tracking-widest mt-1">No articles or sub-folders found</p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

    </div>
  );
}

