import React, { useState } from 'react';
import { Sparkles, ArrowRight, Check, RefreshCw, FileText, Folder, HelpCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

type Question = {
  id: string;
  label: string;
  type: 'input' | 'toggle' | 'select';
  options?: { value: string; label: string }[];
};

interface AIQuestionFlowProps {
  mode: 'folder' | 'article';
  onComplete: (answers: Record<string, string>) => void;
  onBack: () => void;
}

const CATEGORY_QUESTIONS: Question[] = [
  { id: 'product-name', label: 'Product Name', type: 'input' },
  { id: 'doc-type', label: 'Documentation Type', type: 'input' },
  { id: 'need-api', label: 'Need API Section?', type: 'toggle' },
  { id: 'need-faq', label: 'Need FAQ Section?', type: 'toggle' },
  { id: 'need-troubleshooting', label: 'Need Troubleshooting Section?', type: 'toggle' },
  { id: 'need-release-notes', label: 'Need Release Notes Section?', type: 'toggle' },
];

const ARTICLE_QUESTIONS: Question[] = [
  { id: 'target-audience', label: 'Target Audience', type: 'input' },
  { id: 'doc-type', label: 'Document Type', type: 'select', options: [
    { value: 'guide', label: 'Guide' },
    { value: 'tutorial', label: 'Tutorial' },
    { value: 'reference', label: 'Reference' },
    { value: 'overview', label: 'Overview' },
  ]},
  { id: 'need-faq', label: 'Need FAQ?', type: 'toggle' },
  { id: 'need-seo', label: 'Need SEO?', type: 'toggle' },
  { id: 'need-summary', label: 'Need Summary?', type: 'toggle' },
  { id: 'need-checklist', label: 'Need Checklist?', type: 'toggle' },
];

export function AIQuestionFlow({ mode, onComplete, onBack }: AIQuestionFlowProps) {
  const questions = mode === 'folder' ? CATEGORY_QUESTIONS : ARTICLE_QUESTIONS;
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [prompt, setPrompt] = useState('');
  const [generating, setGenerating] = useState(false);

  const isPromptPhase = step === 0;
  const isQuestionPhase = step > 0 && step <= questions.length;
  const isComplete = step > questions.length;

  const handlePromptSubmit = () => {
    if (!prompt.trim()) return;
    setStep(1);
  };

  const handleAnswer = (id: string, value: string) => {
    setAnswers(prev => ({ ...prev, [id]: value }));
  };

  const handleNext = () => {
    if (isQuestionPhase) {
      const q = questions[step - 1];
      if (q.type === 'input' && !answers[q.id]?.trim()) return;
      setStep(step + 1);
    }
  };

  const handleGenerate = () => {
    setGenerating(true);
    setTimeout(() => {
      setGenerating(false);
      onComplete({ ...answers, prompt });
    }, 1500);
  };

  const isCurrentAnswerValid = () => {
    if (!isQuestionPhase) return true;
    const q = questions[step - 1];
    if (q.type === 'input') return answers[q.id]?.trim().length > 0;
    return true;
  };

  return (
    <div className="space-y-5">
      {isPromptPhase && (
        <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
          <div className="flex items-center gap-2 text-purple-400">
            <Sparkles size={16} />
            <span className="text-sm font-semibold">
              Describe what you want to create
            </span>
          </div>
          <div className="relative">
            <Input
              autoFocus
              value={prompt}
              onChange={e => setPrompt(e.target.value)}
              placeholder={mode === 'folder'
                ? "e.g. Create CRM documentation structure"
                : "e.g. Create employee onboarding guide"
              }
              className="bg-[var(--db-surface2)] border-[var(--db-border)] text-[var(--db-text)] focus-visible:ring-purple-500/50 pr-20"
              onKeyDown={e => e.key === 'Enter' && handlePromptSubmit()}
            />
            <Button
              size="sm"
              disabled={!prompt.trim()}
              onClick={handlePromptSubmit}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 h-7 text-xs gap-1 bg-purple-500 hover:bg-purple-600 text-white"
            >
              Next <ArrowRight size={12} />
            </Button>
          </div>
          <p className="text-[11px] text-[var(--db-text2)]">
            Be specific about what you need — AI will ask follow-up questions to refine the result.
          </p>
        </div>
      )}

      {isQuestionPhase && (
        <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-purple-400">
              <HelpCircle size={14} />
              <span className="text-sm font-semibold">Follow-up Questions</span>
            </div>
            <span className="text-[10px] text-[var(--db-text2)]">
              Step {step} of {questions.length}
            </span>
          </div>

          <div className="w-full bg-[var(--db-surface2)] rounded-full h-1.5 overflow-hidden">
            <div
              className="h-full bg-purple-500 rounded-full transition-all duration-500"
              style={{ width: `${(step / questions.length) * 100}%` }}
            />
          </div>

          {questions.map((q, idx) => (
            <div
              key={q.id}
              className={cn(
                "space-y-2 transition-all duration-300",
                idx === step - 1 ? "block" : "hidden"
              )}
            >
              <label className="text-sm font-medium text-[var(--db-text)]">{q.label}</label>
              {q.type === 'input' && (
                <Input
                  autoFocus
                  value={answers[q.id] || ''}
                  onChange={e => handleAnswer(q.id, e.target.value)}
                  placeholder={`Enter ${q.label.toLowerCase()}...`}
                  className="bg-[var(--db-surface2)] border-[var(--db-border)] text-[var(--db-text)] focus-visible:ring-purple-500/50"
                  onKeyDown={e => e.key === 'Enter' && handleNext()}
                />
              )}
              {q.type === 'toggle' && (
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => handleAnswer(q.id, answers[q.id] === 'yes' ? 'no' : 'yes')}
                    className={cn(
                      "px-4 py-2 rounded-lg text-sm font-medium border transition-all",
                      answers[q.id] === 'yes'
                        ? "bg-purple-500/10 border-purple-500/30 text-purple-400"
                        : "bg-[var(--db-surface2)] border-[var(--db-border)] text-[var(--db-text2)]"
                    )}
                  >
                    {answers[q.id] === 'yes' ? 'Yes' : 'No'}
                  </button>
                </div>
              )}
              {q.type === 'select' && (
                <div className="grid grid-cols-2 gap-2">
                  {q.options?.map(opt => (
                    <button
                      key={opt.value}
                      onClick={() => handleAnswer(q.id, opt.value)}
                      className={cn(
                        "px-3 py-2 rounded-lg text-sm font-medium border transition-all text-left",
                        answers[q.id] === opt.value
                          ? "bg-purple-500/10 border-purple-500/30 text-purple-400"
                          : "bg-[var(--db-surface2)] border-[var(--db-border)] text-[var(--db-text2)] hover:border-[var(--db-text3)]"
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}

          <div className="flex gap-2 pt-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                if (step > 1) setStep(step - 1);
                else onBack();
              }}
              className="text-[var(--db-text2)]"
            >
              Back
            </Button>
            {step < questions.length ? (
              <Button
                size="sm"
                disabled={!isCurrentAnswerValid()}
                onClick={handleNext}
                className="bg-purple-500 hover:bg-purple-600 text-white gap-1"
              >
                Next <ArrowRight size={12} />
              </Button>
            ) : (
              <Button
                size="sm"
                onClick={handleGenerate}
                disabled={generating}
                className="bg-purple-500 hover:bg-purple-600 text-white gap-2"
              >
                {generating ? (
                  <><RefreshCw size={12} className="animate-spin" /> Generating...</>
                ) : (
                  <><Sparkles size={12} /> Generate</>
                )}
              </Button>
            )}
          </div>
        </div>
      )}

      {isComplete && (
        <div className="flex items-center justify-center py-4 animate-in fade-in duration-300">
          <div className="flex items-center gap-2 text-green-400">
            <Check size={16} />
            <span className="text-sm font-semibold">Generation complete! Preview your structure below.</span>
          </div>
        </div>
      )}
    </div>
  );
}
