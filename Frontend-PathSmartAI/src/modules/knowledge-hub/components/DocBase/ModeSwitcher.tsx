import { Sparkles, Terminal } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ModeSwitcherProps {
  aiMode: boolean;
  onToggle: () => void;
  compact?: boolean;
}

export function ModeSwitcher({ aiMode, onToggle, compact }: ModeSwitcherProps) {
  return (
    <div
      className={cn(
        "flex items-center rounded-lg p-0.5 cursor-pointer select-none shrink-0 transition-all duration-300",
        aiMode
          ? "bg-gradient-to-r from-purple-600/15 to-purple-600/5 border border-purple-500/25 shadow-sm shadow-purple-500/5"
          : "bg-[var(--db-surface2)] border border-[var(--db-border)]",
        compact ? "h-7" : "h-8"
      )}
      onClick={onToggle}
      role="switch"
      aria-checked={aiMode}
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggle(); } }}
    >
      <div
        className={cn(
          "flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all duration-200",
          !aiMode
            ? "bg-[var(--db-surface)] text-[var(--db-text)] shadow-sm border border-[var(--db-border)]"
            : "text-[var(--db-text3)] hover:text-[var(--db-text2)]"
        )}
      >
        <Terminal size={13} />
        {!compact && <span>Manual</span>}
      </div>
      <div
        className={cn(
          "flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all duration-200",
          aiMode
            ? "bg-purple-600 text-white shadow-sm shadow-purple-500/20"
            : "text-[var(--db-text3)] hover:text-[var(--db-text2)]"
        )}
      >
        <Sparkles size={13} className={aiMode ? "text-white" : ""} />
        {!compact && <span>AI</span>}
      </div>
    </div>
  );
}
