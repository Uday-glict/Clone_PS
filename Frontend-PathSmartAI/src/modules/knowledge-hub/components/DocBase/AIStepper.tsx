import React from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Step {
  id: string;
  label: string;
}

interface AIStepperProps {
  steps: Step[];
  currentStep: number;
}

export function AIStepper({ steps, currentStep }: AIStepperProps) {
  return (
    <div className="flex items-center gap-2">
      {steps.map((step, idx) => {
        const isActive = idx === currentStep;
        const isCompleted = idx < currentStep;
        const isLast = idx === steps.length - 1;

        return (
          <React.Fragment key={step.id}>
            <div className="flex items-center gap-2">
              <div className={cn(
                "w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold transition-all shrink-0",
                isCompleted && "bg-green-500 text-white",
                isActive && "bg-purple-500 text-white ring-2 ring-purple-500/30",
                !isActive && !isCompleted && "bg-[var(--db-surface3)] text-[var(--db-text3)]"
              )}>
                {isCompleted ? <Check size={12} /> : idx + 1}
              </div>
              <span className={cn(
                "text-[11px] font-medium hidden sm:block transition-colors",
                isActive && "text-purple-400",
                isCompleted && "text-green-400",
                !isActive && !isCompleted && "text-[var(--db-text3)]"
              )}>
                {step.label}
              </span>
            </div>
            {!isLast && (
              <div className={cn(
                "flex-1 h-[2px] rounded-full min-w-[24px]",
                idx < currentStep ? "bg-green-500" : "bg-[var(--db-border)]"
              )} />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}
