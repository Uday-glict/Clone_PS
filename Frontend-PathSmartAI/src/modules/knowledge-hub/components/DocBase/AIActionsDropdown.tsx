import { Sparkles, FileText, ListChecks, Tags, Globe, BookText, MessageSquare, RefreshCw, BarChart3, Hash, FileDown } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

interface AIActionsDropdownProps {
  isArticle?: boolean;
  onAction?: (action: string) => void;
  trigger?: React.ReactNode;
}

const articleActions = [
  { id: 'ai-improve', label: 'Improve Content', icon: RefreshCw },
  { id: 'ai-rewrite', label: 'Rewrite Content', icon: FileText },
  { id: 'ai-summarize', label: 'Generate Summary', icon: ListChecks },
  { id: 'ai-faq', label: 'Generate FAQ', icon: MessageSquare },
  { id: 'ai-seo', label: 'Generate SEO', icon: Globe },
  { id: 'ai-tags', label: 'Generate Tags', icon: Tags },
  { id: 'ai-labels', label: 'Generate Labels', icon: Hash },
  { id: 'ai-related', label: 'Suggest Related Articles', icon: BookText },
  { id: 'ai-readability', label: 'Improve Readability', icon: BarChart3 },
  { id: 'ai-release-notes', label: 'Generate Release Notes', icon: FileDown },
  { id: 'ai-shared', label: 'Suggest Shared Components', icon: PuzzleIcon },
];

function PuzzleIcon({ size }: { size?: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19.5 3h-15A1.5 1.5 0 0 0 3 4.5v15A1.5 1.5 0 0 0 4.5 21h15a1.5 1.5 0 0 0 1.5-1.5v-15A1.5 1.5 0 0 0 19.5 3z"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18"/></svg>; }

export function AIActionsDropdown({ isArticle = true, onAction, trigger }: AIActionsDropdownProps) {
  const handleAction = (id: string) => {
    if (onAction) { onAction(id); return; }
    const labels: Record<string, string> = {
      'ai-improve': 'Improve Content', 'ai-rewrite': 'Rewrite Content',
      'ai-summarize': 'Generate Summary', 'ai-faq': 'Generate FAQ',
      'ai-seo': 'Generate SEO', 'ai-tags': 'Generate Tags',
      'ai-labels': 'Generate Labels', 'ai-related': 'Suggest Related Articles',
      'ai-readability': 'Improve Readability', 'ai-release-notes': 'Generate Release Notes',
      'ai-shared': 'Suggest Shared Components',
    };
    toast.info(`${labels[id] || id} coming soon`);
  };

  const actions = isArticle ? articleActions : [];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {trigger || (
          <Button variant="ghost" size="sm" className="gap-1.5 text-purple-400 text-xs h-7 px-2">
            <Sparkles size={13} /> AI
          </Button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="bg-[var(--db-surface)] border-[var(--db-border)] w-56 z-[1000]">
        <div className="px-3 py-2 text-[10px] font-bold text-purple-400 uppercase tracking-widest">AI Actions</div>
        {actions.map(a => (
          <DropdownMenuItem key={a.id} onClick={() => handleAction(a.id)} className="gap-2 text-[13px]">
            <a.icon size={14} className="text-purple-400" /> {a.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
