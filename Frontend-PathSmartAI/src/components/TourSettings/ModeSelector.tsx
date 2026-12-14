import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sparkles, MousePointerClick, Code, FileText, Mic, CheckCircle2, X } from "lucide-react";

interface ModeSelectorProps {
  selectedMode: string;
  onSelectMode: (mode: string) => void;
  configuredModes?: string[];
  onRemoveMode?: (mode: string) => void;
}

const modes = [
  {
    id: "ai",
    icon: Sparkles,
    title: "AI Describe",
    description: "Describe elements in natural language and let AI find them"
  },
  {
    id: "click",
    icon: MousePointerClick,
    title: "Learn by Clicking",
    description: "Click elements on your page to record the tour flow"
  },
  {
    id: "manual",
    icon: Code,
    title: "Manual Selector",
    description: "Use CSS selectors or XPath for precise element targeting"
  },
  {
    id: "content",
    icon: FileText,
    title: "Build from Content",
    description: "Upload help docs and let AI create a guided tour"
  },
  {
    id: "speech",
    icon: Mic,
    title: "Build from Speech",
    description: "Describe your tour verbally with an AI assistant"
  }
];

export const ModeSelector = ({ selectedMode, onSelectMode, configuredModes = [], onRemoveMode }: ModeSelectorProps) => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {modes.map((mode) => {
        const Icon = mode.icon;
        const isSelected = selectedMode === mode.id;
        const isConfigured = configuredModes.includes(mode.id);
        
        return (
          <Card
            key={mode.id}
            className={`p-6 cursor-pointer transition-all hover:border-primary/50 relative ${
              isSelected ? "border-primary bg-primary/5" : ""
            } ${isConfigured ? "border-primary/30" : ""}`}
            onClick={() => onSelectMode(mode.id)}
          >
            {isConfigured && (
              <Badge className="absolute -top-2 -right-2 bg-primary text-primary-foreground pr-1">
                <CheckCircle2 className="h-3 w-3 mr-1" />
                Configured
              </Badge>
            )}
            <div className="space-y-3">
              <div className={`h-12 w-12 rounded-lg flex items-center justify-center ${
                isSelected ? "bg-primary text-primary-foreground" : "bg-muted"
              }`}>
                <Icon className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-semibold text-foreground">{mode.title}</h3>
                <p className="text-sm text-muted-foreground mt-1">{mode.description}</p>
              </div>
              {isSelected && (
                <div className="flex items-center gap-2 text-xs text-primary font-medium">
                  <div className="h-2 w-2 rounded-full bg-primary" />
                  Selected
                </div>
              )}
              {isConfigured && onRemoveMode && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full justify-start text-destructive hover:text-destructive hover:bg-destructive/10 border border-destructive/20 hover:border-destructive/40"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveMode(mode.id);
                  }}
                >
                  <X className="h-4 w-4 mr-2" />
                  CLEAR
                </Button>
              )}
            </div>
          </Card>
        );
      })}
    </div>
  );
};
