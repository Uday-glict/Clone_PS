import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import { HelpCircle, Sparkles, FileText } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

export const AIFromGuideMode = () => {
  const analysisProgress = 0; // 0-100, mock progress

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <Label htmlFor="product-url">Product Page URL</Label>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger>
                <HelpCircle className="h-4 w-4 text-muted-foreground hover:text-accent transition-colors" />
              </TooltipTrigger>
              <TooltipContent>
                <p>URL of the product page to create the tour for</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
        <Input 
          id="product-url" 
          placeholder="https://yourapp.com/dashboard" 
          className="glass-panel focus-visible:ring-accent"
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <Label htmlFor="guide-url">User Guide URL</Label>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger>
                <HelpCircle className="h-4 w-4 text-muted-foreground hover:text-accent transition-colors" />
              </TooltipTrigger>
              <TooltipContent>
                <p>URL of the documentation or guide to analyze</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
        <Input 
          id="guide-url" 
          placeholder="https://docs.yourapp.com/getting-started" 
          className="glass-panel focus-visible:ring-accent"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="guide-language">Guide Language</Label>
        <Select defaultValue="english">
          <SelectTrigger id="guide-language" className="glass-panel focus:ring-accent">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="glass-panel">
            <SelectItem value="english">English</SelectItem>
            <SelectItem value="spanish">Spanish</SelectItem>
            <SelectItem value="french">French</SelectItem>
            <SelectItem value="german">German</SelectItem>
            <SelectItem value="japanese">Japanese</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between glass-panel p-4 rounded-lg">
          <div className="flex items-center gap-2">
            <Label htmlFor="auto-text" className="cursor-pointer">Generate Step Text Automatically</Label>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger>
                  <HelpCircle className="h-4 w-4 text-muted-foreground hover:text-accent transition-colors" />
                </TooltipTrigger>
                <TooltipContent>
                  <p>AI will create descriptive text for each tour step</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
          <Switch id="auto-text" defaultChecked />
        </div>

        <div className="flex items-center justify-between glass-panel p-4 rounded-lg">
          <div className="flex items-center gap-2">
            <Label htmlFor="validate-matching" className="cursor-pointer">Validate Using Element Matching</Label>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger>
                  <HelpCircle className="h-4 w-4 text-muted-foreground hover:text-accent transition-colors" />
                </TooltipTrigger>
                <TooltipContent>
                  <p>Verify that referenced elements exist on the page</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
          <Switch id="validate-matching" defaultChecked />
        </div>
      </div>

      {analysisProgress > 0 && (
        <div className="glass-panel p-4 rounded-lg space-y-3 animate-slide-in">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-accent" />
              <span className="font-medium">AI Analysis Progress</span>
            </div>
            <span className="text-sm text-muted-foreground">{analysisProgress}%</span>
          </div>
          <Progress value={analysisProgress} className="h-2" />
        </div>
      )}

      <Button className="w-full bg-gradient-to-r from-accent to-accent/80 hover:from-accent/90 hover:to-accent/70 text-white">
        <Sparkles className="mr-2 h-4 w-4" />
        Generate Full Tour
      </Button>
    </div>
  );
};
