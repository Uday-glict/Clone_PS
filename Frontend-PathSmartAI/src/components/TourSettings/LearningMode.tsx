import { Button } from "@/components/ui/button";
import { MousePointerClick, Sparkles } from "lucide-react";

interface LearningModeProps {
  onSave?: () => void;
  onCancel?: () => void;
}

export const LearningMode = ({ onSave, onCancel }: LearningModeProps) => {
  return (
    <div className="space-y-6">
      {/* AI Copilot Hint */}
      <div className="flex items-start gap-2 p-3 rounded-lg bg-primary/5 border border-primary/20">
        <Sparkles className="h-4 w-4 text-primary mt-0.5 flex-shrink-0" />
        <p className="text-xs text-muted-foreground">
          Need help configuring anchors? Ask Copilot for assistance.
        </p>
      </div>

      {/* Main Content */}
      <div className="p-8 border-2 border-dashed border-primary/40 rounded-xl text-center bg-primary/5 hover:bg-primary/10 hover:border-primary/60 transition-all duration-200">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/10 mb-4">
          <MousePointerClick className="h-8 w-8 text-primary" />
        </div>
        <h4 className="text-base font-semibold text-foreground mb-2">
          Record Click Sequence
        </h4>
        <p className="text-sm text-muted-foreground mb-6 max-w-md mx-auto">
          Enter learning mode to record element clicks in sequence. Click on elements in the order you want users to interact with them.
        </p>
        <Button 
          size="lg"
          className="bg-primary hover:bg-primary/90 min-w-[200px]"
        >
          <MousePointerClick className="mr-2 h-4 w-4" />
          Enter Learning Mode
        </Button>
      </div>

      {/* Instructions */}
      <div className="space-y-3">
        <h5 className="text-sm font-medium text-foreground">How it works:</h5>
        <ol className="space-y-2 text-sm text-muted-foreground">
          <li className="flex gap-3">
            <span className="flex-shrink-0 flex items-center justify-center w-5 h-5 rounded-full bg-primary/10 text-primary text-xs font-medium">1</span>
            <span>Click "Enter Learning Mode" to activate recording</span>
          </li>
          <li className="flex gap-3">
            <span className="flex-shrink-0 flex items-center justify-center w-5 h-5 rounded-full bg-primary/10 text-primary text-xs font-medium">2</span>
            <span>Click elements in your desired sequence</span>
          </li>
          <li className="flex gap-3">
            <span className="flex-shrink-0 flex items-center justify-center w-5 h-5 rounded-full bg-primary/10 text-primary text-xs font-medium">3</span>
            <span>Save your configuration when complete</span>
          </li>
        </ol>
      </div>
    </div>
  );
};
