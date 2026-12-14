import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FileText, FileCode, FileType, File } from "lucide-react";
import { cn } from "@/lib/utils";

interface DownloadGuideDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDownload: (format: 'pdf' | 'docs365' | 'html' | 'docs360') => void;
  isDownloading?: boolean;
}

export function DownloadGuideDialog({ open, onOpenChange, onDownload, isDownloading }: DownloadGuideDialogProps) {
  const formats = [
    { id: 'pdf', label: 'PDF Document', icon: FileText, color: 'text-red-500 dark:text-red-400', bg: 'bg-red-50 dark:bg-red-950/20' },
    { id: 'docs365', label: 'Docs365', icon: FileType, color: 'text-blue-600 dark:text-blue-400', bg: 'bg-blue-50 dark:bg-blue-950/20' },
    { id: 'html', label: 'HTML File', icon: FileCode, color: 'text-orange-500 dark:text-orange-400', bg: 'bg-orange-50 dark:bg-orange-950/20' },
    { id: 'docs360', label: 'Docs360', icon: File, color: 'text-blue-500 dark:text-blue-400', bg: 'bg-blue-50 dark:bg-blue-950/20' },
  ] as const;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Download Guide</DialogTitle>
          <DialogDescription>
            Choose a format to download your guide.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-4 py-4">
          {formats.map((format) => (
            <Button
              key={format.id}
              variant="outline"
              className={cn("h-auto flex flex-col items-center gap-3 p-6 hover:border-primary/50 hover:bg-muted/50", format.bg)}
              onClick={() => onDownload(format.id)}
              disabled={isDownloading}
            >
              <format.icon className={cn("h-8 w-8", format.color)} />
              <span className="font-medium">{format.label}</span>
            </Button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
