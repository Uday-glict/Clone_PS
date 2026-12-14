import { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ContentImportReport } from '../../types/knowledgeContent';

/**
 * Phase 7A - extraction report banner.
 *
 * Shows what the importer could not reproduce instead of silently dropping it.
 * Dismissal is per article/session only; the report stays persisted in
 * `import_report` so reopening the article can show it again.
 */
export function ImportReportBanner({
  report,
  className,
  onDismiss,
}: {
  report?: ContentImportReport | null;
  className?: string;
  onDismiss?: () => void;
}) {
  const [dismissed, setDismissed] = useState(false);
  if (!report || dismissed) return null;

  const warnings = (report.warnings ?? []).filter((warning) => warning.trim().length > 0);
  if (warnings.length === 0) return null;

  const close = () => {
    setDismissed(true);
    onDismiss?.();
  };

  return (
    <div
      role="status"
      data-testid="import-report-banner"
      className={cn(
        'mx-4 mt-3 rounded-lg border border-yellow-500/30 bg-yellow-500/10 px-4 py-3 text-xs text-yellow-300',
        className
      )}
    >
      <div className="flex items-start gap-2">
        <AlertTriangle size={14} className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="font-semibold">
            {warnings.length} part{warnings.length === 1 ? '' : 's'} of this document could not be reproduced
          </p>
          <ul className="space-y-0.5 opacity-90">
            {warnings.slice(0, 5).map((warning, index) => (
              <li key={index} className="break-words">
                {warning}
              </li>
            ))}
          </ul>
          <p className="opacity-70">
            {report.headings} headings · {report.paragraphs} paragraphs · {report.tables} tables ·{' '}
            {report.images} images added. The original document stays available in the exact view.
          </p>
        </div>
        <button
          type="button"
          onClick={close}
          aria-label="Dismiss extraction warnings"
          data-testid="import-report-dismiss"
          className="rounded p-1 opacity-70 transition-opacity hover:opacity-100"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}

export default ImportReportBanner;
