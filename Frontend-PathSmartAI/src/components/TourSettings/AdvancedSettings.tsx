import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface AdvancedSettingsProps {
  onSave?: () => void;
  onCancel?: () => void;
  onEnablePin?: () => void;
  onValidateSelector?: (selector: string) => void;
}

export const AdvancedSettings = ({ onSave, onCancel, onEnablePin, onValidateSelector }: AdvancedSettingsProps) => {
  const [selector, setSelector] = useState("");
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Label className="text-base font-medium">CSS Selector or XPath</Label>
        <Input 
          placeholder="e.g., .header-button[data-action='create']" 
          className="h-11"
          value={selector}
          onChange={(e) => setSelector(e.target.value)}
        />
        <p className="text-xs text-muted-foreground">
          Enter a CSS selector or XPath to precisely target elements in your tour
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Button variant="outline" className="w-full border-primary/30 text-primary hover:bg-primary/10" onClick={() => onValidateSelector?.(selector)}>
          Validate Selector
        </Button>
        <Button className="w-full bg-primary hover:bg-primary/90" onClick={onEnablePin}>Pin Creator</Button>
      </div>

      <div className="space-y-3">
        <h5 className="text-sm font-medium text-foreground">Selector Tips:</h5>
        <ul className="space-y-2 text-sm text-muted-foreground">
          <li className="flex gap-2">
            <span className="text-primary">•</span>
            <span>Use specific selectors to avoid ambiguity</span>
          </li>
          <li className="flex gap-2">
            <span className="text-primary">•</span>
            <span>Test selectors with browser dev tools first</span>
          </li>
          <li className="flex gap-2">
            <span className="text-primary">•</span>
            <span>Prefer data attributes over class names when possible</span>
          </li>
        </ul>
      </div>
    </div>
  );
};
