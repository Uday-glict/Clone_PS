import React from 'react';
import { Loader2, FileText, CheckCircle2 } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';

interface ExtractionLoaderProps {
  status: 'validating' | 'uploading' | 'extracting' | 'preparing' | 'success';
  progress: number;
  className?: string;
}

export const ExtractionLoader: React.FC<ExtractionLoaderProps> = ({ status, progress, className }) => {
  const getStatusText = () => {
    switch (status) {
      case 'validating': return 'Validating file...';
      case 'uploading': return 'Uploading file...';
      case 'extracting': return 'Extracting content and media...';
      case 'preparing': return 'Preparing high-fidelity preview...';
      case 'success': return 'Extraction successful!';
      default: return 'Processing...';
    }
  };

  return (
    <div className={cn("py-12 text-center space-y-8 animate-in zoom-in-95 duration-300", className)}>
      <div className="relative w-28 h-28 mx-auto">
        {status === 'success' ? (
          <div className="absolute inset-0 bg-green-500/10 rounded-full flex items-center justify-center animate-in scale-110 duration-500">
            <CheckCircle2 size={48} className="text-green-500" />
          </div>
        ) : (
          <>
            <div className="absolute inset-0 border-4 border-[var(--db-accent)]/10 rounded-full" />
            <div 
              className="absolute inset-0 border-4 border-[var(--db-accent)] rounded-full border-t-transparent animate-spin" 
              style={{ animationDuration: '1.2s' }}
            />
            <div className="absolute inset-0 flex items-center justify-center">
              <FileText size={36} className="text-[var(--db-accent)]" />
            </div>
          </>
        )}
      </div>

      <div className="space-y-2">
        <h4 className="text-xl font-bold text-[var(--db-text)]">{getStatusText()}</h4>
        <p className="text-sm text-[var(--db-text3)]">This may take a moment for larger documents with media.</p>
      </div>

      <div className="max-w-xs mx-auto space-y-3">
        <Progress value={progress} className="h-2" />
        <div className="flex justify-between text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)]">
          <span>{status}</span>
          <span>{progress}%</span>
        </div>
      </div>
    </div>
  );
};
