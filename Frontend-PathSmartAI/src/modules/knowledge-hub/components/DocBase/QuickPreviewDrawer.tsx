import React from 'react';
import { X, FileText, Folder, Clock, Eye, Calendar, User, Tag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface PreviewItem {
  id: string;
  name: string;
  type: 'folder' | 'article';
  status?: string;
  summary?: string;
  lastModified?: string;
  author?: string;
  articleCount?: number;
}

interface QuickPreviewDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  item: PreviewItem | null;
  onOpen?: (id: string) => void;
}

export function QuickPreviewDrawer({ isOpen, onClose, item, onOpen }: QuickPreviewDrawerProps) {
  if (!isOpen || !item) return null;

  return (
    <>
      <div className="fixed inset-0 bg-black/20 z-40 animate-in fade-in duration-200" onClick={onClose} />
      <div className={cn(
        "fixed right-0 top-0 bottom-0 w-96 bg-[var(--db-surface)] border-l border-[var(--db-border)] z-50 shadow-2xl animate-in slide-in-from-right duration-300",
        "flex flex-col"
      )}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--db-border)] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className={cn(
              "w-8 h-8 rounded-lg flex items-center justify-center",
              item.type === 'folder' ? "bg-green-500/10" : "bg-blue-500/10"
            )}>
              {item.type === 'folder'
                ? <Folder size={15} className="text-green-500" />
                : <FileText size={15} className="text-blue-500" />
              }
            </div>
            <div>
              <h3 className="text-sm font-bold text-[var(--db-text)] leading-tight">{item.name}</h3>
              <span className="text-[10px] text-[var(--db-text3)] capitalize">{item.type}</span>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} className="h-7 w-7 text-[var(--db-text3)]">
            <X size={14} />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-5">
          {item.status && (
            <div className="flex items-center gap-2 text-xs">
              <div className={cn(
                "w-2 h-2 rounded-full",
                item.status === 'published' ? 'bg-green-500' : 'bg-yellow-500'
              )} />
              <span className="font-medium capitalize text-[var(--db-text2)]">{item.status}</span>
            </div>
          )}

          {item.summary && (
            <div className="bg-[var(--db-surface2)] rounded-xl border border-[var(--db-border)] p-4">
              <p className="text-xs text-[var(--db-text2)] leading-relaxed">{item.summary}</p>
            </div>
          )}

          <div className="space-y-2">
            <h4 className="text-[10px] font-bold uppercase tracking-wider text-[var(--db-text3)]">Details</h4>
            <div className="bg-[var(--db-surface2)] rounded-xl border border-[var(--db-border)] divide-y divide-[var(--db-border)]">
              {item.lastModified && (
                <div className="flex items-center gap-3 px-4 py-2.5">
                  <Clock size={13} className="text-[var(--db-text3)] shrink-0" />
                  <span className="text-xs text-[var(--db-text2)]">
                    Modified {item.lastModified}
                  </span>
                </div>
              )}
              {item.author && (
                <div className="flex items-center gap-3 px-4 py-2.5">
                  <User size={13} className="text-[var(--db-text3)] shrink-0" />
                  <span className="text-xs text-[var(--db-text2)]">{item.author}</span>
                </div>
              )}
              {item.type === 'folder' && item.articleCount !== undefined && (
                <div className="flex items-center gap-3 px-4 py-2.5">
                  <FileText size={13} className="text-[var(--db-text3)] shrink-0" />
                  <span className="text-xs text-[var(--db-text2)]">{item.articleCount} articles</span>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-[var(--db-border)] bg-[var(--db-surface2)] shrink-0 flex gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            className="flex-1 text-[var(--db-text2)] text-xs"
          >
            Close
          </Button>
          {onOpen && (
            <Button
              size="sm"
              onClick={() => onOpen(item.id)}
              className="flex-1 bg-[var(--db-accent)] text-[var(--db-bg)] font-bold text-xs gap-1"
            >
              <Eye size={12} /> Open {item.type === 'folder' ? 'Category' : 'Article'}
            </Button>
          )}
        </div>
      </div>
    </>
  );
}
