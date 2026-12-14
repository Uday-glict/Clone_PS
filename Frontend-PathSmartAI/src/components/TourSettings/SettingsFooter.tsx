import { Button } from "@/components/ui/button";
import { Check } from "lucide-react";

interface SettingsFooterProps {
  onSave: () => void;
  onCancel: () => void;
}

export const SettingsFooter = ({ onSave, onCancel }: SettingsFooterProps) => {
  return (
    <div className="sticky bottom-0 mt-6 pt-4 border-t border-border bg-background">
      <div className="flex gap-3">
        <Button 
          variant="outline" 
          onClick={onCancel}
          className="flex-1"
        >
          Cancel
        </Button>
        <Button 
          onClick={onSave}
          className="flex-1 bg-primary hover:bg-primary/90"
        >
          <Check className="mr-2 h-4 w-4" />
          Save & Continue
        </Button>
      </div>
    </div>
  );
};
