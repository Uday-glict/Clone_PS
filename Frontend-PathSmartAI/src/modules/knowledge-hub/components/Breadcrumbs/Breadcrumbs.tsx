import React from 'react';
import { ChevronRight, Home } from 'lucide-react';
import { cn } from '@/lib/utils';

export type BreadcrumbItem = {
  id: string;
  name: string;
};

export function Breadcrumbs({ 
  items, 
  onNavigate 
}: { 
  items: BreadcrumbItem[]; 
  onNavigate?: (id: string) => void;
}) {
  return (
    <nav className="flex items-center gap-1.5 text-xs text-[var(--db-text3)] py-2 px-1">
      <button 
        onClick={() => onNavigate?.('root')}
        className="hover:text-[var(--db-accent)] transition-colors p-0.5 rounded"
      >
        <Home size={14} />
      </button>
      
      {items.map((item, index) => (
        <React.Fragment key={item.id}>
          <ChevronRight size={12} className="opacity-40" />
          <button
            onClick={() => onNavigate?.(item.id)}
            className={cn(
              "hover:text-[var(--db-accent)] transition-colors px-1 rounded truncate max-w-[150px]",
              index === items.length - 1 && "text-[var(--db-text2)] font-medium"
            )}
          >
            {item.name}
          </button>
        </React.Fragment>
      ))}
    </nav>
  );
}
