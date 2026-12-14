import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { FileText, Sparkles } from "lucide-react";
import { analyzeContentForTour } from "@/services/geminiService";
import { useToast } from "@/hooks/use-toast";

interface BuildFromContentModeProps {
  onSave?: () => void;
  onCancel?: () => void;
}

export const BuildFromContentMode = ({ onSave, onCancel }: BuildFromContentModeProps) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [content, setContent] = useState("");
  const [generatedSteps, setGeneratedSteps] = useState<any[]>([]);
  const { toast } = useToast();

  const handleGenerate = async () => {
    if (!content.trim()) {
      toast({ title: "Error", description: "Please enter some content to analyze.", variant: "destructive" });
      return;
    }

    setIsProcessing(true);
    setProgress(0);
    setGeneratedSteps([]);

    try {
      const steps = await analyzeContentForTour(content);
      setGeneratedSteps(steps);
      toast({ title: "Success", description: "Tour steps generated successfully!" });
    } catch (error) {
      toast({ title: "Error", description: "Failed to generate tour steps. Please check your Gemini API key.", variant: "destructive" });
    } finally {
      setIsProcessing(false);
      setProgress(100);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Label htmlFor="content-url" className="text-base font-medium">Help Documentation URL</Label>
        <Input 
          id="content-url" 
          placeholder="https://docs.yourapp.com/getting-started"
          className="font-mono text-sm h-11"
        />
        <p className="text-xs text-muted-foreground">
          Provide a link to your user guide, help article, or documentation
        </p>
      </div>

      <div className="space-y-3">
        <Label htmlFor="content-text" className="text-base font-medium">Or Paste Content Directly</Label>
        <Textarea
          id="content-text"
          placeholder="Paste your help documentation, user guide, or instructions here...

Example:
1. Click on the Dashboard menu
2. Navigate to the Settings section
3. Enable notifications
4. Save your changes"
          className="min-h-[240px] font-sans"
          value={content}
          onChange={(e) => setContent(e.target.value)}
        />
      </div>

      {generatedSteps.length > 0 && (
        <div className="space-y-3 p-4 rounded-xl bg-green-50 border border-green-200">
          <Label className="text-base font-medium text-green-800">Generated Tour Steps</Label>
          <div className="space-y-2">
            {generatedSteps.map((step, index) => (
              <div key={index} className="p-3 bg-white rounded-lg border">
                <h4 className="font-medium">{step.title}</h4>
                <p className="text-sm text-muted-foreground">{step.description}</p>
                <p className="text-xs text-blue-600">Target: {step.target}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {isProcessing && (
        <div className="space-y-3 p-6 rounded-xl bg-primary/5 border border-primary/20">
          <div className="flex items-center gap-2 text-sm font-medium">
            <Sparkles className="h-4 w-4 text-primary animate-pulse" />
            Analyzing content with Gemini AI...
          </div>
          <Progress value={progress} className="h-2" />
          <p className="text-xs text-muted-foreground">
            {progress < 30 && "Reading documentation..."}
            {progress >= 30 && progress < 60 && "Identifying key steps..."}
            {progress >= 60 && progress < 90 && "Mapping to UI elements..."}
            {progress >= 90 && "Finalizing tour structure..."}
          </p>
        </div>
      )}

      <Button 
        onClick={handleGenerate}
        disabled={isProcessing}
        className="w-full bg-primary hover:bg-primary/90 h-11"
      >
        <Sparkles className="mr-2 h-4 w-4" />
        Generate Tour with Gemini AI
      </Button>
    </div>
  );
};
