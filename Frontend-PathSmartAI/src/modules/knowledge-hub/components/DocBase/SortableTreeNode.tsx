import React from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { 
  ChevronDown, ChevronRight, FileText, Folder, 
  GripVertical, MoreHorizontal, Edit2, Trash2, 
  Copy, Lock, EyeOff, Eye, Plus, FilePlus, FolderPlus,
  Share2, Move, History, Clock, Globe, Tag, Bookmark, BarChart3,
  Star, Heart, MessageSquare, Calendar, Archive, RefreshCw,
  Download, Upload, Hash, Users, CheckCircle, Sparkles, Code,
  Pin, Printer, FileDown, ExternalLink, Activity, ArrowUp, ArrowDown
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
} from "@/components/ui/dropdown-menu";

export interface TreeItemData {
  id: string;
  name: string;
  isArticle: boolean;
  parentId: string | null;
  categoryId?: string | null;
  orderIndex?: number;
  hasChildren?: boolean;
  childrenLoaded?: boolean;
  status?: string;
  isLocked?: boolean;
  isVisible?: boolean;
  isPinned?: boolean;
  children?: TreeItemData[];
}

export const SortableTreeNode = React.memo(function SortableTreeNode({
  node,
  depth,
  selectedId,
  isExpanded,
  onToggle,
  onSelect,
  onAction,
}: {
  node: TreeItemData;
  depth: number;
  selectedId: string | null;
  isExpanded: boolean;
  onToggle: (id: string) => void;
  onSelect: (id: string) => void;
  onAction: (type: any, id: string) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: node.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    paddingLeft: `${depth * 1.25}rem`,
  };

  const isSelected = selectedId === node.id;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "group relative select-none",
        isDragging && "opacity-50 z-50",
      )}
    >
      {/* TREE LINES (Vertical) */}
      {depth > 0 && (
        <div 
          className="absolute left-[-1.15rem] top-0 bottom-0 w-[1px] bg-[var(--db-border2)] opacity-30 group-last:h-4" 
          style={{ left: `calc(${depth * 1.25}rem - 0.75rem)` }}
        />
      )}
      
      {/* TREE LINES (Horizontal) */}
      {depth > 0 && (
        <div 
          className="absolute top-4 w-3 h-[1px] bg-[var(--db-border2)] opacity-30"
          style={{ left: `calc(${depth * 1.25}rem - 0.75rem)` }}
        />
      )}

      <div
        className={cn(
          "flex items-center gap-1.5 py-1.5 px-2 rounded-md transition-all cursor-pointer border-l-2",
          isSelected 
            ? "bg-[#6366f115] text-[#6366f1] border-[#6366f1] font-semibold" 
            : "hover:bg-[var(--db-surface2)] text-[var(--db-text2)] hover:text-[var(--db-text)] border-transparent"
        )}
        onClick={() => onSelect(node.id)}
      >
        <button
          type="button"
          {...attributes}
          {...listeners}
          onClick={(e) => e.stopPropagation()}
          className="p-0.5 rounded opacity-40 hover:opacity-100 cursor-grab active:cursor-grabbing shrink-0"
          aria-label={`Drag ${node.isArticle ? 'article' : 'category'}`}
        >
          <GripVertical size={14} />
        </button>

        {/* EXPAND/COLLAPSE */}
        <button
          onClick={(e) => { e.stopPropagation(); onToggle(node.id); }}
          className={cn(
            "p-0.5 rounded hover:bg-[var(--db-surface3)] transition-transform shrink-0",
            isExpanded ? "rotate-0" : "-rotate-90",
            (node.childrenLoaded && (!node.children || node.children.length === 0) && !node.hasChildren) && "opacity-20 pointer-events-none"
          )}
          aria-label={isExpanded ? "Collapse" : "Expand"}
        >
          <ChevronDown size={14} />
        </button>

        {/* ICON WITH LOCK OVERLAY */}
        <div className="relative shrink-0">
          {node.isArticle ? (
            <FileText size={16} className={cn(isSelected ? "text-yellow-500" : "text-yellow-500/80")} />
          ) : (
            <Folder size={16} className={cn(isSelected ? "text-green-500" : "text-green-500/80")} />
          )}
          {node.isLocked && (
            <div className="absolute -right-1 -bottom-1 bg-[var(--db-bg)] rounded-full p-0.5 shadow-sm">
              <Lock size={8} className="text-red-500 fill-red-500" />
            </div>
          )}
        </div>

        {/* NAME */}
        <span className="truncate text-[13px] flex-1 tracking-tight">{node.name}</span>

        {/* STATUS / VISIBILITY / PIN BADGES */}
        {node.status && node.status !== 'published' && (
          <span className={cn(
            "text-[8px] px-1 rounded-sm uppercase tracking-tighter opacity-70 border shrink-0 font-bold",
            node.status === 'draft' ? "text-yellow-500 border-yellow-500/30" : "text-blue-400 border-blue-400/30"
          )}>
            {node.status}
          </span>
        )}
        {node.isVisible === false && (
          <span
            className="text-[8px] px-1 rounded-sm uppercase tracking-tighter border shrink-0 font-bold text-[var(--db-text3)] border-[var(--db-border2)]"
            data-testid="tree-hidden-badge"
          >
            Hidden
          </span>
        )}
        {node.isPinned && (
          <Pin size={10} className="text-[var(--db-accent)] fill-[var(--db-accent)] shrink-0" data-testid="tree-pin-indicator" />
        )}

        {/* ACTIONS / CONTEXT MENU */}
        <div className="flex items-center opacity-0 group-hover:opacity-100 transition-opacity">
          <DropdownMenu>
            <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
              <Button variant="ghost" className="h-6 w-6 p-0 hover:bg-[var(--db-surface3)]">
                <MoreHorizontal size={14} />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52 bg-[var(--db-surface)] border-[var(--db-border)] z-[1000]">
              {/* === CATEGORY: SIBLING + CREATE CHILD (top-level) === */}
              {!node.isArticle && (
                <>
                  <DropdownMenuItem onClick={() => onAction('add-sibling', node.id)} className="gap-2">
                    <FolderPlus size={14} className="text-green-500" /> Add Sibling Category
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onAction('add-category', node.id)} className="gap-2">
                    <Folder size={14} className="text-green-500" /> New Sub-category
                  </DropdownMenuItem>
                </>
              )}

              {/* === ARTICLE: EDIT & PREVIEW (top-level) === */}
              {node.isArticle && (
                <>
                  <DropdownMenuItem onClick={() => onAction('edit', node.id)} className="gap-2 text-[var(--db-accent)]">
                    <Edit2 size={14} /> Edit
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onAction('preview', node.id)} className="gap-2">
                    <Eye size={14} /> Preview
                  </DropdownMenuItem>
                </>
              )}

              <DropdownMenuSeparator className="bg-[var(--db-border)]" />

              {/* === CATEGORY: CREATE === */}
              {!node.isArticle && (
                <DropdownMenuItem onClick={() => onAction('add-sub-article', node.id)} className="gap-2">
                  <FilePlus size={14} className="text-purple-500" /> New Sub-article
                </DropdownMenuItem>
              )}

              {/* === ARTICLE: CREATE === */}
              {node.isArticle && (
                <>
                  <DropdownMenuItem onClick={() => onAction('add-sibling', node.id)} className="gap-2">
                    <FilePlus size={14} className="text-purple-500" /> Add Sibling Article
                  </DropdownMenuItem>
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger className="gap-2"><Plus size={14} /> Create</DropdownMenuSubTrigger>
                    <DropdownMenuSubContent className="bg-[var(--db-surface)] border-[var(--db-border)]">
                      <DropdownMenuItem onClick={() => onAction('add-sub-article', node.id)} className="gap-2"><FilePlus size={14} /> Sub-article</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => onAction('create-reusable', node.id)} className="gap-2"><Copy size={14} /> Reusable Article</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => onAction('create-snippet', node.id)} className="gap-2"><Code size={14} /> Snippet Article</DropdownMenuItem>
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                </>
              )}

              {/* === STATUS === */}
              <DropdownMenuSub>
                <DropdownMenuSubTrigger className="gap-2"><CheckCircle size={14} /> Status</DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="bg-[var(--db-surface)] border-[var(--db-border)] w-44">
                  {node.isArticle && (
                    <DropdownMenuItem onClick={() => onAction('status-draft', node.id)} className="gap-2"><Clock size={14} /> Draft</DropdownMenuItem>
                  )}
                  {node.isArticle && (
                    <DropdownMenuItem onClick={() => onAction('status-review', node.id)} className="gap-2"><MessageSquare size={14} /> Review</DropdownMenuItem>
                  )}
                  <DropdownMenuItem onClick={() => onAction('publish', node.id)} className="gap-2 text-green-500"><Eye size={14} /> Publish</DropdownMenuItem>
                  {node.isArticle && (
                    <DropdownMenuItem onClick={() => onAction('schedule', node.id)} className="gap-2"><Calendar size={14} /> Schedule</DropdownMenuItem>
                  )}
                  <DropdownMenuItem onClick={() => onAction('archive', node.id)} className="gap-2"><Archive size={14} /> Archive</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onAction('restore', node.id)} className="gap-2"><RefreshCw size={14} /> Restore</DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuSub>

              {/* === MANAGE === */}
              <DropdownMenuSub>
                <DropdownMenuSubTrigger className="gap-2"><Edit2 size={14} /> Manage</DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="bg-[var(--db-surface)] border-[var(--db-border)] w-48">
                  <DropdownMenuItem onClick={() => onAction('rename', node.id)} className="gap-2"><Edit2 size={14} /> Rename</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onAction('clone', node.id)} className="gap-2"><Copy size={14} /> Clone</DropdownMenuItem>
                  <DropdownMenuSeparator className="bg-[var(--db-border)]" />
                  <DropdownMenuItem onClick={() => onAction('move-up', node.id)} className="gap-2"><ArrowUp size={14} /> Move Up</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onAction('move-down', node.id)} className="gap-2"><ArrowDown size={14} /> Move Down</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onAction('move', node.id)} className="gap-2"><Move size={14} /> Move to Parent</DropdownMenuItem>
                  <DropdownMenuSeparator className="bg-[var(--db-border)]" />
                  <DropdownMenuItem onClick={() => onAction('pin', node.id)} className="gap-2"><Pin size={14} /> Pin</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onAction('favorite', node.id)} className="gap-2"><Star size={14} /> Favorite</DropdownMenuItem>
                  <DropdownMenuSeparator className="bg-[var(--db-border)]" />
                  <DropdownMenuItem onClick={() => onAction('share', node.id)} className="gap-2"><Share2 size={14} /> Share</DropdownMenuItem>
                  {node.isArticle && (
                    <DropdownMenuItem onClick={() => onAction('copy-link', node.id)} className="gap-2"><ExternalLink size={14} /> Copy Link</DropdownMenuItem>
                  )}
                  {!node.isArticle && (
                    <DropdownMenuItem onClick={() => onAction('reorder', node.id)} className="gap-2"><Move size={14} /> Reorder Children</DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator className="bg-[var(--db-border)]" />
                  <DropdownMenuItem onClick={() => onAction('view-activity', node.id)} className="gap-2"><Activity size={14} /> View Activity</DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuSub>

              {/* === DISPLAY === */}
              <DropdownMenuSub>
                <DropdownMenuSubTrigger className="gap-2"><Eye size={14} /> Display</DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="bg-[var(--db-surface)] border-[var(--db-border)] w-44">
                  <DropdownMenuItem onClick={() => onAction('quick-preview', node.id)} className="gap-2"><Eye size={14} /> Quick Preview</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onAction('toggle-visibility', node.id)} className="gap-2">
                    {node.isVisible ? <EyeOff size={14} /> : <Eye size={14} />}
                    {node.isVisible ? 'Hide' : 'Show'}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator className="bg-[var(--db-border)]" />
                  {node.isArticle && (
                    <DropdownMenuItem onClick={() => onAction('lock', node.id)} className="gap-2">
                      <Lock size={14} /> {node.isLocked ? 'Unlock' : 'Lock'}
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem onClick={() => onAction('favorite', node.id)} className="gap-2"><Star size={14} /> Favorite</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onAction('pin', node.id)} className="gap-2" data-testid="menu-pin">
                    <Pin size={14} /> {node.isPinned ? 'Unpin' : 'Pin'}
                  </DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuSub>

              {/* === EXPORT (category) / EXPORT (article) === */}
              {!node.isArticle ? (
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger className="gap-2"><Download size={14} /> Export</DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="bg-[var(--db-surface)] border-[var(--db-border)] w-44">
                    <DropdownMenuItem onClick={() => onAction('export-pdf', node.id)} className="gap-2"><FileDown size={14} /> Export PDF</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onAction('export-docx', node.id)} className="gap-2"><FileText size={14} /> Export DOCX</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onAction('print', node.id)} className="gap-2"><Printer size={14} /> Print</DropdownMenuItem>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              ) : (
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger className="gap-2"><Download size={14} /> Export</DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="bg-[var(--db-surface)] border-[var(--db-border)] w-44">
                    <DropdownMenuItem onClick={() => onAction('export-pdf', node.id)} className="gap-2"><FileDown size={14} /> PDF</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onAction('export-docx', node.id)} className="gap-2"><FileText size={14} /> DOCX</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onAction('print', node.id)} className="gap-2"><Printer size={14} /> Print</DropdownMenuItem>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              )}

              {/* === METADATA === */}
              <DropdownMenuSub>
                <DropdownMenuSubTrigger className="gap-2"><Tag size={14} /> Metadata</DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="bg-[var(--db-surface)] border-[var(--db-border)] w-44">
                  <DropdownMenuItem onClick={() => onAction('seo', node.id)} className="gap-2"><Globe size={14} /> SEO</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onAction('tags', node.id)} className="gap-2"><Tag size={14} /> Tags</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onAction('labels', node.id)} className="gap-2"><Hash size={14} /> Labels</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onAction('related', node.id)} className="gap-2"><Bookmark size={14} /> {node.isArticle ? 'Related Articles' : 'Related Categories'}</DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuSub>

              {/* === METRICS (articles only) === */}
              {node.isArticle && (
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger className="gap-2"><BarChart3 size={14} /> Metrics</DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="bg-[var(--db-surface)] border-[var(--db-border)] w-44">
                    <DropdownMenuItem onClick={() => onAction('health', node.id)} className="gap-2"><BarChart3 size={14} /> Health</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onAction('reading-time', node.id)} className="gap-2"><Clock size={14} /> Reading Time</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onAction('feedback', node.id)} className="gap-2"><MessageSquare size={14} /> Feedback</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onAction('rating', node.id)} className="gap-2"><Star size={14} /> Rating</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onAction('follow', node.id)} className="gap-2"><Users size={14} /> Follow</DropdownMenuItem>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              )}

              {/* === HISTORY === */}
              <DropdownMenuSub>
                <DropdownMenuSubTrigger className="gap-2"><History size={14} /> History</DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="bg-[var(--db-surface)] border-[var(--db-border)] w-48">
                  <DropdownMenuItem onClick={() => onAction('version-history', node.id)} className="gap-2"><History size={14} /> Version History</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onAction('revision-history', node.id)} className="gap-2"><Clock size={14} /> Revision History</DropdownMenuItem>
                  {node.isArticle && (
                    <>
                      <DropdownMenuItem onClick={() => onAction('compare-versions', node.id)} className="gap-2"><Copy size={14} /> Compare Versions</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => onAction('activity-timeline', node.id)} className="gap-2"><Activity size={14} /> Activity Timeline</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => onAction('audit-history', node.id)} className="gap-2"><History size={14} /> Audit History</DropdownMenuItem>
                    </>
                  )}
                  {!node.isArticle && (
                    <DropdownMenuItem onClick={() => onAction('activity-history', node.id)} className="gap-2"><Activity size={14} /> Activity History</DropdownMenuItem>
                  )}
                </DropdownMenuSubContent>
              </DropdownMenuSub>

              {/* === AI ASSIST === */}
              <DropdownMenuSub>
                <DropdownMenuSubTrigger className="gap-2"><Sparkles size={14} className="text-purple-400" /> AI Assist</DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="bg-[var(--db-surface)] border-[var(--db-border)] w-52">
                  {!node.isArticle ? (
                    <>
                      <DropdownMenuItem onClick={() => onAction('ai-suggest-structure', node.id)} className="gap-2 text-purple-400"><Sparkles size={14} /> Suggest Structure</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => onAction('ai-related-categories', node.id)} className="gap-2 text-purple-400"><Sparkles size={14} /> Suggest Related Categories</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => onAction('ai-child-categories', node.id)} className="gap-2 text-purple-400"><Sparkles size={14} /> Suggest Child Categories</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => onAction('ai-generate-hierarchy', node.id)} className="gap-2 text-purple-400"><Sparkles size={14} /> Generate Documentation Hierarchy</DropdownMenuItem>
                      <DropdownMenuSeparator className="bg-[var(--db-border)]" />
                      <DropdownMenuItem onClick={() => onAction('ai-suggest-articles', node.id)} className="gap-2 text-purple-400"><Sparkles size={14} /> Suggest Articles</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => onAction('ai-optimize', node.id)} className="gap-2 text-purple-400"><Sparkles size={14} /> Optimize Structure</DropdownMenuItem>
                    </>
                  ) : (
                    <>
                      <DropdownMenuItem onClick={() => onAction('ai-improve', node.id)} className="gap-2 text-purple-400"><Sparkles size={14} /> Improve Content</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => onAction('ai-rewrite', node.id)} className="gap-2 text-purple-400"><Sparkles size={14} /> Rewrite Content</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => onAction('ai-summarize', node.id)} className="gap-2 text-purple-400"><Sparkles size={14} /> Generate Summary</DropdownMenuItem>
                      <DropdownMenuSeparator className="bg-[var(--db-border)]" />
                      <DropdownMenuItem onClick={() => onAction('ai-tags', node.id)} className="gap-2 text-purple-400"><Sparkles size={14} /> Suggest Tags</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => onAction('ai-labels', node.id)} className="gap-2 text-purple-400"><Sparkles size={14} /> Generate Labels</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => onAction('ai-seo', node.id)} className="gap-2 text-purple-400"><Sparkles size={14} /> Generate SEO</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => onAction('ai-faq', node.id)} className="gap-2 text-purple-400"><Sparkles size={14} /> Generate FAQ</DropdownMenuItem>
                      <DropdownMenuSeparator className="bg-[var(--db-border)]" />
                      <DropdownMenuItem onClick={() => onAction('ai-related', node.id)} className="gap-2 text-purple-400"><Sparkles size={14} /> Suggest Related Articles</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => onAction('ai-categories', node.id)} className="gap-2 text-purple-400"><Sparkles size={14} /> Suggest Category</DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuSubContent>
              </DropdownMenuSub>

              <DropdownMenuSeparator className="bg-[var(--db-border)]" />

              {/* === DESTRUCTIVE === */}
              <DropdownMenuItem onClick={() => onAction('delete', node.id)} className="gap-2 text-red-500 focus:text-red-500 focus:bg-red-500/10">
                <Trash2 size={14} /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </div>
  );
});
