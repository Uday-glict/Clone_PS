import {
  Layout, Variable, Code, BookText, FileJson, Puzzle, Star, Clock, History,
  FileText, Eye, Calendar, Home, EyeOff, Pin, ListChecks, Zap, Trash2
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useKnowledgeHubStore } from '../../store/knowledgeHubStore';
import type { WorkspacePaneKey } from '../../store/knowledgeHubStore';

type ShortcutItem = {
  icon: typeof Star;
  label: string;
  desc: string;
  run: () => void;
};

export function ShortcutsDropdown() {
  const [, setSearchParams] = useSearchParams();
  const {
    setActiveView,
    setSelectedArticleId,
    setSelectedCategoryId,
    setPreviewArticleId,
  } = useKnowledgeHubStore();

  const openModule = (tab: string, type?: string) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('tab', tab);
        if (type) next.set('type', type);
        else next.delete('type');
        next.delete('create');
        return next;
      },
      { replace: true },
    );
  };

  // Views live in the workspace pane, so clear any category/article selection
  // (and the URL params that mirror them) before switching to one.
  const openView = (view: WorkspacePaneKey) => {
    setActiveView(view);
    setSelectedArticleId(null);
    setSelectedCategoryId(null);
    setPreviewArticleId(null);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('art');
        next.delete('cat');
        next.set('tab', 'manage-docs');
        return next;
      },
      { replace: true },
    );
  };

  const sharedItem = (icon: typeof Star, label: string, desc: string, type: string): ShortcutItem => ({
    icon,
    label,
    desc,
    run: () => openModule('shared', type),
  });

  const viewItem = (icon: typeof Star, label: string, desc: string, view: WorkspacePaneKey): ShortcutItem => ({
    icon,
    label,
    desc,
    run: () => openView(view),
  });

  const sections: Array<{ label: string; items: ShortcutItem[] }> = [
    {
      label: 'Shared Content',
      items: [
        sharedItem(Layout, 'Templates', 'Reusable document templates', 'template'),
        sharedItem(Code, 'Snippets', 'Code and content snippets', 'snippet'),
        sharedItem(Variable, 'Variables', 'Reusable variables', 'variable'),
        sharedItem(BookText, 'Glossary', 'Term definitions', 'glossary'),
        sharedItem(FileJson, 'Custom Pages', 'Custom layouts', 'custom-page'),
        sharedItem(Puzzle, 'Reusable Blocks', 'Embeddable components', 'custom-component'),
      ],
    },
    {
      label: 'Workspace Views',
      items: [
        viewItem(Star, 'Favorites', 'Starred articles', 'favorites'),
        viewItem(Clock, 'Recently Opened', 'Last read', 'recently-opened'),
        viewItem(History, 'Recently Edited', 'Last saved edits', 'recently-edited'),
        viewItem(ListChecks, 'Draft Queue', 'Unpublished drafts', 'drafts'),
        viewItem(Eye, 'Review Queue', 'Awaiting review', 'review'),
        viewItem(Calendar, 'Scheduled', 'Upcoming publish dates', 'scheduled'),
        viewItem(Pin, 'Featured', 'Pinned articles', 'pinned'),
        viewItem(EyeOff, 'Hidden', 'Hidden from Reader View', 'hidden'),
        viewItem(Trash2, 'Recycle Bin', 'Deleted items, restorable', 'recycle'),
      ],
    },
    {
      label: 'Workspace',
      items: [
        { icon: FileText, label: 'All Articles', desc: 'Every article in this workspace', run: () => openView('all') },
        { icon: Home, label: 'Dashboard', desc: 'Knowledge Hub overview', run: () => openModule('dashboard') },
      ],
    },
  ];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="h-9 w-9 text-[var(--db-text3)] hover:text-[var(--db-text)]" title="Shortcuts">
          <Zap size={16} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="bg-[var(--db-surface)] border-[var(--db-border)] w-64 z-[1000] max-h-[70vh] overflow-y-auto">
        {sections.map((section, sIdx) => (
          <div key={section.label}>
            {sIdx > 0 && <DropdownMenuSeparator className="bg-[var(--db-border)]" />}
            <div className="px-3 py-2 text-[10px] font-bold text-[var(--db-text3)] uppercase tracking-widest">{section.label}</div>
            {section.items.map((item) => (
              <DropdownMenuItem
                key={item.label}
                onClick={item.run}
                data-testid={`shortcut-${item.label.toLowerCase().replace(/\s+/g, '-')}`}
                className="gap-3 py-2"
              >
                <item.icon size={15} className="shrink-0 text-[var(--db-text2)]" />
                <div className="flex flex-col">
                  <span className="text-[13px] font-medium">{item.label}</span>
                  <span className="text-[10px] text-[var(--db-text3)]">{item.desc}</span>
                </div>
              </DropdownMenuItem>
            ))}
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
