import { cn } from '@/lib/utils';

export function StatusPill({ status }: { status: string }) {
  const s = (status || 'draft').toLowerCase();

  const styles: Record<string, string> = {
    published: "text-green-500 bg-green-500/10 border-green-500/20",
    draft: "text-yellow-500 bg-yellow-500/10 border-yellow-500/20",
    review: "text-blue-500 bg-blue-500/10 border-blue-500/20",
    archived: "text-gray-500 bg-gray-500/10 border-gray-500/20"
  };

  const currentStyle = styles[s] || styles.draft;

  return (
    <div className={cn("text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full border transition-all", currentStyle)}>
      <span className="flex items-center gap-1.5">
        <span className={cn("w-1.5 h-1.5 rounded-full bg-current", s === 'published' && "animate-pulse")} />
        {s}
      </span>
    </div>
  );
}
