import { Card } from "@/components/ui/card";
import { Sparkles, MousePointerClick, Code2, FileText, Mic } from "lucide-react";

interface ConfigPreviewProps {
  mode: string;
}

export const ConfigPreview = ({ mode }: ConfigPreviewProps) => {
  const getPreviewContent = () => {
    switch (mode) {
      case "ai":
        return {
          icon: <Sparkles className="h-8 w-8 text-primary" />,
          title: "AI Description Mode",
          description: "AI will locate elements based on your natural language descriptions",
          example: "Example: 'The blue submit button at the bottom of the form'"
        };
      case "click":
        return {
          icon: <MousePointerClick className="h-8 w-8 text-primary" />,
          title: "Learn by Clicking",
          description: "Click elements in sequence to record the tour path automatically",
          example: "Simply click through your app in the order you want users to follow"
        };
      case "manual":
        return {
          icon: <Code2 className="h-8 w-8 text-primary" />,
          title: "Manual Selectors",
          description: "Use CSS selectors or XPath for precise element targeting",
          example: "Example: button[data-action='submit']"
        };
      case "content":
        return {
          icon: <FileText className="h-8 w-8 text-primary" />,
          title: "Build from Content",
          description: "Generate tour from documentation or help articles automatically",
          example: "Paste your help docs or URL and AI will create the tour"
        };
      case "speech":
        return {
          icon: <Mic className="h-8 w-8 text-primary" />,
          title: "Build from Speech",
          description: "Talk to AI to create your tour through natural conversation",
          example: "Just describe your tour flow verbally and AI builds it"
        };
      default:
        return null;
    }
  };

  const preview = getPreviewContent();

  if (!preview) return null;

  return (
    <Card className="p-6 space-y-4 bg-card border-border">
      <div className="flex items-start gap-4">
        <div className="p-3 rounded-lg bg-primary/10">
          {preview.icon}
        </div>
        <div className="flex-1">
          <h3 className="font-semibold text-foreground mb-1">{preview.title}</h3>
          <p className="text-sm text-muted-foreground">{preview.description}</p>
        </div>
      </div>
      
      <div className="p-4 rounded-lg bg-muted/50 border border-border">
        <p className="text-xs font-medium text-muted-foreground mb-1">Example:</p>
        <p className="text-sm text-foreground">{preview.example}</p>
      </div>

      <div className="pt-4 border-t border-border">
        <h4 className="text-sm font-medium text-foreground mb-2">How it works:</h4>
        <ol className="space-y-2 text-sm text-muted-foreground">
          {mode === "ai" && (
            <>
              <li>1. Describe the element you want to highlight</li>
              <li>2. AI analyzes your page to find matching elements</li>
              <li>3. Review and confirm the selected element</li>
            </>
          )}
          {mode === "click" && (
            <>
              <li>1. Enter learning mode on your live page</li>
              <li>2. Click elements in the desired sequence</li>
              <li>3. Exit learning mode to review captured steps</li>
            </>
          )}
          {mode === "manual" && (
            <>
              <li>1. Write CSS selector or XPath for each element</li>
              <li>2. Validate selector against your page</li>
              <li>3. Confirm and proceed to next step</li>
            </>
          )}
          {mode === "content" && (
            <>
              <li>1. Provide documentation URL or paste text</li>
              <li>2. AI analyzes content and identifies key steps</li>
              <li>3. Review generated tour structure</li>
            </>
          )}
          {mode === "speech" && (
            <>
              <li>1. Start voice recording and describe your tour</li>
              <li>2. AI converts speech to structured tour steps</li>
              <li>3. Review and refine AI-generated content</li>
            </>
          )}
        </ol>
      </div>
    </Card>
  );
};
