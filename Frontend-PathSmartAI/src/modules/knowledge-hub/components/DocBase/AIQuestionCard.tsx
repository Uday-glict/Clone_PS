import React from 'react';
import { HelpCircle, Check } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

interface Question {
  id: string;
  label: string;
  type: 'input' | 'toggle' | 'select' | 'textarea';
  options?: { value: string; label: string }[];
}

interface AIQuestionCardProps {
  question: Question;
  value: string;
  onChange: (value: string) => void;
  number: number;
  total: number;
}

export function AIQuestionCard({ question, value, onChange, number, total }: AIQuestionCardProps) {
  return (
    <div className="bg-[var(--db-surface2)] rounded-xl border border-[var(--db-border)] p-5 space-y-4 animate-in fade-in slide-in-from-bottom-3 duration-300">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded-full bg-purple-500/10 flex items-center justify-center shrink-0 mt-0.5">
            <HelpCircle size={15} className="text-purple-400" />
          </div>
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--db-text3)]">
                Question {number} of {total}
              </span>
            </div>
            <h4 className="text-sm font-semibold text-[var(--db-text)]">{question.label}</h4>
          </div>
        </div>
        {value && (
          <div className="w-5 h-5 rounded-full bg-green-500/10 flex items-center justify-center shrink-0">
            <Check size={10} className="text-green-400" />
          </div>
        )}
      </div>

      <div className="pl-11">
        {question.type === 'input' && (
          <Input
            autoFocus
            value={value}
            onChange={e => onChange(e.target.value)}
            placeholder={`Enter ${question.label.toLowerCase()}...`}
            className="bg-[var(--db-surface3)] border-[var(--db-border)] text-[var(--db-text)] focus-visible:ring-purple-500/50"
            onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()}
          />
        )}
        {question.type === 'textarea' && (
          <textarea
            autoFocus
            value={value}
            onChange={e => onChange(e.target.value)}
            placeholder={`Enter ${question.label.toLowerCase()}...`}
            rows={3}
            className="w-full bg-[var(--db-surface3)] border border-[var(--db-border)] rounded-md px-3 py-2 text-sm text-[var(--db-text)] focus-visible:ring-1 focus-visible:ring-purple-500/50 outline-none resize-none"
          />
        )}
        {question.type === 'toggle' && (
          <div className="flex items-center gap-3">
            <button
              onClick={() => onChange(value === 'yes' ? '' : 'yes')}
              className={cn(
                "px-5 py-2 rounded-lg text-sm font-medium border transition-all",
                value === 'yes'
                  ? "bg-purple-500/10 border-purple-500/30 text-purple-400"
                  : "bg-[var(--db-surface3)] border-[var(--db-border)] text-[var(--db-text2)] hover:border-[var(--db-text3)]"
              )}
            >
              Yes, include this section
            </button>
            <span className="text-xs text-[var(--db-text3)]">or</span>
            <button
              onClick={() => onChange('no')}
              className={cn(
                "px-5 py-2 rounded-lg text-sm font-medium border transition-all",
                value === 'no'
                  ? "bg-[var(--db-surface3)] border-[var(--db-border)] text-[var(--db-text2)]"
                  : "bg-[var(--db-surface3)] border-[var(--db-border)] text-[var(--db-text3)] hover:text-[var(--db-text2)]"
              )}
            >
              Skip
            </button>
          </div>
        )}
        {question.type === 'select' && (
          <div className="grid grid-cols-2 gap-2">
            {question.options?.map(opt => (
              <button
                key={opt.value}
                onClick={() => onChange(opt.value)}
                className={cn(
                  "px-4 py-2.5 rounded-lg text-sm font-medium border transition-all text-left",
                  value === opt.value
                    ? "bg-purple-500/10 border-purple-500/30 text-purple-400"
                    : "bg-[var(--db-surface3)] border-[var(--db-border)] text-[var(--db-text2)] hover:border-[var(--db-text3)]"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
