import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Check, Copy, Download, ExternalLink } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

interface DownloadSuccessDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  url: string;
  format: string;
  fileName?: string;
}

export function DownloadSuccessDialog({ open, onOpenChange, url, format, fileName }: DownloadSuccessDialogProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Link copied to clipboard");
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      toast.error("Failed to copy link");
    }
  };

  const handleDownload = () => {
    window.open(url, '_blank');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Download Ready</DialogTitle>
          <DialogDescription>
            Your {format.toUpperCase()} guide has been generated successfully.
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-4 py-4">
          <div className="flex items-center gap-2">
            <Input 
              readOnly 
              value={url} 
              className="font-mono text-sm bg-muted"
            />
            <Button
              size="icon"
              variant="outline"
              onClick={handleCopy}
              className="shrink-0"
              title="Copy Link"
            >
              {copied ? <Check className="h-4 w-4 text-green-500" /> : <Copy className="h-4 w-4" />}
            </Button>
          </div>
        </div>

        <DialogFooter className="sm:justify-between gap-2">
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
                Close
            </Button>
            <Button onClick={handleDownload} className="gap-2">
                <Download className="h-4 w-4" />
                Download / Open
            </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
