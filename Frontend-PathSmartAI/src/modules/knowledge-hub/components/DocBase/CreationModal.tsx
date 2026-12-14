import React, { useState } from 'react';
import { 
  X, Folder, FileText, Check, Plus
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { 
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription 
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

interface CreationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (name: string, type: 'folder' | 'article' | 'sub-article', parentId: string | null) => void;
  categories: any[];
  initialParentId?: string | null;
  initialParentName?: string;
  initialType?: 'folder' | 'article' | 'sub-article';
}

export function CreationModal({ 
  isOpen, onClose, onConfirm, categories = [], initialParentId, initialParentName, initialType 
}: CreationModalProps) {
  const [name, setName] = useState('');
  const [type, setType] = useState<'folder' | 'article' | 'sub-article'>(initialType || 'folder');
  const [parentId, setParentId] = useState<string | null>(initialParentId || null);

  React.useEffect(() => {
    if (isOpen) {
      setParentId(initialParentId || null);
      if (initialType) setType(initialType);
    }
  }, [isOpen, initialParentId, initialType]);

  const handleConfirm = () => {
    if (!name.trim()) return;
    onConfirm(name, type, parentId);
    setName('');
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[480px] bg-[var(--db-surface)] border-[var(--db-border)] text-[var(--db-text)] p-0 overflow-hidden">
        <div className="p-6">
          <DialogHeader className="mb-6">
            <DialogTitle className="text-2xl font-bold font-heading">Create New Item</DialogTitle>
            <DialogDescription className="text-[var(--db-text2)]">
              Organize your documentation by creating folders or articles.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6">
            <div className="flex items-center gap-3 px-4 py-3 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)]">
              <div className="w-8 h-8 rounded-full bg-[var(--db-accent)]/10 flex items-center justify-center text-[var(--db-accent)]">
                 <Folder size={16} />
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] text-[var(--db-text3)] font-bold uppercase tracking-wider leading-none mb-1">Location</span>
                <span className="text-sm font-bold text-[var(--db-text)]">
                  {initialParentId ? (
                    initialParentName || categories.find(c => c.id === initialParentId)?.name || "Target Item"
                  ) : "Root Level"}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-[var(--db-text3)]">Name</label>
              <Input 
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={type === 'folder' ? "e.g. Getting Started" : "e.g. Authentication Overview"}
                className="bg-[var(--db-surface2)] border-[var(--db-border)] text-[var(--db-text)] focus-visible:ring-[var(--db-accent)]"
                onKeyDown={(e) => e.key === 'Enter' && handleConfirm()}
              />
            </div>

            <div className="space-y-3">
              <label className="text-xs font-bold uppercase tracking-wider text-[var(--db-text3)]">Select Type</label>
              <div className="grid grid-cols-3 gap-4">
                {(['folder', 'article', 'sub-article'] as const).map(t => {
                  const isActive = type === t;
                  const colors = t === 'folder'
                    ? { border: 'var(--db-accent)', bg: 'var(--db-accent)', text: 'var(--db-accent)', icon: Folder }
                    : t === 'article'
                    ? { border: 'var(--db-blue)', bg: 'var(--db-blue)', text: 'var(--db-blue)', icon: FileText }
                    : { border: 'purple-500', bg: 'purple-500', text: 'purple-500', icon: Plus };
                  const Icon = colors.icon;
                  return (
                    <button
                      key={t}
                      onClick={() => setType(t)}
                      className={cn(
                        "flex flex-col items-center justify-center p-4 rounded-xl border-2 transition-all gap-3 group relative",
                        isActive
                          ? `border-[${colors.border}] bg-[${colors.border}]/5 text-[${colors.text}]`
                          : "border-[var(--db-border)] bg-[var(--db-surface2)] text-[var(--db-text2)] hover:border-[var(--db-text3)]"
                      )}
                    >
                      <div className={cn(
                        "w-10 h-10 rounded-full flex items-center justify-center transition-transform group-hover:scale-110",
                        isActive ? `bg-[${colors.bg}] text-[var(--db-bg)]` : "bg-[var(--db-surface3)] text-[var(--db-text3)]"
                      )}>
                        <Icon size={20} />
                      </div>
                      <div className="text-center">
                        <span className="font-bold block text-sm capitalize">{t === 'sub-article' ? 'Sub-Article' : t}</span>
                        <span className="text-[10px] opacity-60">
                          {t === 'folder' ? 'Organize' : t === 'article' ? 'Base Doc' : 'Nested Doc'}
                        </span>
                      </div>
                      {isActive && <Check size={14} className="absolute top-2 right-2" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <DialogFooter className="bg-[var(--db-surface2)] px-6 py-4 border-t border-[var(--db-border)] gap-3 sm:justify-end">
          <Button variant="ghost" onClick={onClose} className="text-[var(--db-text2)] hover:bg-[var(--db-surface3)]">
            Cancel
          </Button>
          <Button 
            disabled={!name.trim()}
            onClick={handleConfirm}
            className={cn(
              "font-bold transition-all shadow-lg",
              type === 'folder' 
                ? "bg-[var(--db-accent)] text-[var(--db-bg)] hover:bg-[var(--db-accent2)] shadow-[var(--db-accent)]/20" 
                : type === 'article'
                ? "bg-[var(--db-blue)] text-white hover:bg-blue-600 shadow-blue-500/20"
                : "bg-purple-500 text-white hover:bg-purple-600 shadow-purple-500/20"
            )}
          >
            Create {type === 'folder' ? 'Folder' : type === 'article' ? 'Article' : 'Sub-Article'}
          </Button>
        </DialogFooter>
      </DialogContent>

      <style>{`
        .font-heading { font-family: 'Sora', sans-serif; }
      `}</style>
    </Dialog>
  );
}
