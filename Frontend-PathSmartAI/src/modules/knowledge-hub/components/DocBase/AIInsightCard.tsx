import { Sparkles, BarChart3, FileText, Tag, Globe, Bookmark, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';

interface AIInsightCardProps {
  seoScore?: number;
  contentScore?: number;
  readabilityScore?: number;
  missingTags?: number;
  missingMetadata?: boolean;
  missingFAQ?: boolean;
  relatedSuggestions?: number;
}

function ScoreBar({ label, score, color }: { label: string; score: number; color: string }) {
  const pct = Math.min(100, Math.max(0, score));
  return (
    <div className="flex items-center gap-2">
      <span className="text-[11px] text-[var(--db-text2)] w-24 shrink-0">{label}</span>
      <div className="flex-1 h-1.5 rounded-full bg-[var(--db-surface2)] overflow-hidden">
        <div className={cn("h-full rounded-full transition-all", color)} style={{ width: `${pct}%` }} />
      </div>
      <span className={cn("text-[11px] font-bold w-8 text-right", score >= 80 ? "text-green-400" : score >= 50 ? "text-yellow-400" : "text-red-400")}>{score}</span>
    </div>
  );
}

export function AIInsightCard({ seoScore = 72, contentScore = 85, readabilityScore = 78, missingTags = 2, missingMetadata = true, missingFAQ = false, relatedSuggestions = 3 }: AIInsightCardProps) {
  return (
    <div className="rounded-lg border border-purple-500/15 bg-purple-500/5 p-4 space-y-3">
      <div className="flex items-center gap-2">
        <div className="w-6 h-6 rounded-full bg-purple-500/10 flex items-center justify-center">
          <Sparkles size={13} className="text-purple-400" />
        </div>
        <span className="text-[12px] font-bold text-purple-400 uppercase tracking-wider">AI Insights</span>
      </div>

      <div className="space-y-2">
        <ScoreBar label="Content Score" score={contentScore} color="bg-purple-500" />
        <ScoreBar label="SEO Score" score={seoScore} color="bg-blue-500" />
        <ScoreBar label="Readability" score={readabilityScore} color="bg-cyan-500" />
      </div>

      <div className="h-px bg-[var(--db-border)]" />

      <div className="space-y-1.5">
        {missingTags > 0 && (
          <div className="flex items-center gap-2 text-[11px] text-[var(--db-text2)]">
            <Tag size={12} className="text-yellow-500 shrink-0" />
            <span>{missingTags} missing tag{missingTags > 1 ? 's' : ''}</span>
          </div>
        )}
        {missingMetadata && (
          <div className="flex items-center gap-2 text-[11px] text-[var(--db-text2)]">
            <Globe size={12} className="text-yellow-500 shrink-0" />
            <span>Missing meta description</span>
          </div>
        )}
        {missingFAQ && (
          <div className="flex items-center gap-2 text-[11px] text-[var(--db-text2)]">
            <AlertTriangle size={12} className="text-yellow-500 shrink-0" />
            <span>No FAQ section</span>
          </div>
        )}
        {relatedSuggestions > 0 && (
          <div className="flex items-center gap-2 text-[11px] text-[var(--db-text2)]">
            <Bookmark size={12} className="text-purple-400 shrink-0" />
            <span>{relatedSuggestions} related content suggestion{relatedSuggestions > 1 ? 's' : ''}</span>
          </div>
        )}
        {missingTags === 0 && !missingMetadata && !missingFAQ && relatedSuggestions === 0 && (
          <div className="flex items-center gap-2 text-[11px] text-green-400">
            <BarChart3 size={12} className="shrink-0" />
            <span>Content looks good</span>
          </div>
        )}
      </div>
    </div>
  );
}
