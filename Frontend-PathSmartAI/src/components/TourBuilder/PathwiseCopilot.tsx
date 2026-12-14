import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles, Lightbulb, Edit3, Info, X, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";

interface CopilotProps {
  context?: {
    step?: number;
    mode?: string;
    fieldFocus?: string;
  };
}

export function PathwiseCopilot({ context }: CopilotProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [activeTab, setActiveTab] = useState("suggestions");

  useEffect(() => {
    // Listen for keyboard shortcut
    const handleKeyboard = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "i") {
        e.preventDefault();
        setIsOpen(!isOpen);
      }
      if (e.key === "Escape" && isOpen) {
        setIsOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyboard);
    return () => window.removeEventListener("keydown", handleKeyboard);
  }, [isOpen]);

  const suggestions = [
    {
      title: "Add welcome message",
      description: "Create an engaging first step for new users",
      action: "Apply suggestion"
    },
    {
      title: "Highlight key features",
      description: "Automatically identify and explain important UI elements",
      action: "Generate steps"
    },
    {
      title: "Create completion goal",
      description: "Define success criteria for tour completion",
      action: "Set goal"
    }
  ];

  return (
    <>
      {/* Floating Button */}
      <motion.div
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.5, type: "spring", stiffness: 200 }}
        className="fixed bottom-6 right-6 z-50"
      >
        <Button
          onClick={() => setIsOpen(!isOpen)}
          className="relative h-14 w-14 rounded-full bg-gradient-to-br from-primary to-accent shadow-lg hover:shadow-xl hover:scale-110 transition-all duration-300 group"
          aria-label="Pathwise Copilot assistant"
        >
          <motion.div
            animate={isThinking ? { rotate: 360 } : {}}
            transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
          >
            <Sparkles className="w-6 h-6 text-primary-foreground" />
          </motion.div>
          
          {/* Glow effect */}
          <div className="absolute inset-0 rounded-full bg-primary/40 blur-xl group-hover:bg-primary/60 transition-all -z-10" />
          
          {/* Pulse ring */}
          {!isOpen && (
            <motion.div
              className="absolute inset-0 rounded-full border-2 border-primary"
              initial={{ scale: 1, opacity: 0.5 }}
              animate={{ scale: 1.5, opacity: 0 }}
              transition={{ duration: 2, repeat: Infinity }}
            />
          )}
        </Button>

        {/* Keyboard shortcut hint */}
        {!isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 1 }}
            className="absolute -top-12 right-0 bg-popover border border-border rounded-lg px-3 py-1.5 text-xs text-muted-foreground whitespace-nowrap shadow-lg"
          >
            Press <kbd className="px-1.5 py-0.5 bg-muted rounded text-foreground font-mono">⌘I</kbd> or <kbd className="px-1.5 py-0.5 bg-muted rounded text-foreground font-mono">Ctrl+I</kbd>
          </motion.div>
        )}
      </motion.div>

      {/* Copilot Popover Panel */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            transition={{ type: "spring", damping: 25, stiffness: 300 }}
            className="fixed bottom-24 right-6 w-[380px] bg-card/95 backdrop-blur-xl border border-border rounded-2xl shadow-2xl z-50 overflow-hidden"
          >
            {/* Header */}
            <div className="relative px-5 py-4 bg-gradient-to-br from-primary/20 to-accent/20 border-b border-border/50">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-8 rounded-full bg-gradient-to-br from-primary to-accent flex items-center justify-center shadow-lg">
                    <Sparkles className="w-4 h-4 text-primary-foreground" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">Pathwise Copilot</h3>
                    <p className="text-xs text-muted-foreground">Your AI tour assistant</p>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setIsOpen(false)}
                  className="h-8 w-8 hover:bg-muted"
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
              
              {/* Thinking indicator */}
              {isThinking && (
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  className="absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-primary to-accent origin-left"
                />
              )}
            </div>

            {/* Tabs */}
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
              <TabsList className="w-full grid grid-cols-3 bg-muted p-1 m-2 rounded-lg">
                <TabsTrigger value="suggestions" className="text-xs gap-1.5 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                  <Lightbulb className="w-3.5 h-3.5" />
                  Suggestions
                </TabsTrigger>
                <TabsTrigger value="generate" className="text-xs gap-1.5 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                  <Edit3 className="w-3.5 h-3.5" />
                  Generate
                </TabsTrigger>
                <TabsTrigger value="explain" className="text-xs gap-1.5 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                  <Info className="w-3.5 h-3.5" />
                  Explain
                </TabsTrigger>
              </TabsList>

              <ScrollArea className="h-[320px]">
                <div className="p-4 space-y-3">
                  <TabsContent value="suggestions" className="mt-0 space-y-3">
                    {suggestions.map((suggestion, idx) => (
                      <motion.div
                        key={idx}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: idx * 0.1 }}
                        className="p-3 rounded-lg bg-background/80 border border-border hover:border-primary hover:bg-background transition-all group cursor-pointer"
                      >
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <h4 className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
                            {suggestion.title}
                          </h4>
                          <Wand2 className="w-3.5 h-3.5 text-primary flex-shrink-0" />
                        </div>
                        <p className="text-xs text-muted-foreground mb-2">
                          {suggestion.description}
                        </p>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs border-primary/50 text-primary hover:bg-primary hover:text-primary-foreground"
                        >
                          {suggestion.action}
                        </Button>
                      </motion.div>
                    ))}
                  </TabsContent>

                  <TabsContent value="generate" className="mt-0">
                    <div className="space-y-3">
                      <div className="text-center py-8 space-y-3">
                        <div className="w-12 h-12 rounded-full bg-gradient-to-br from-primary/20 to-accent/20 flex items-center justify-center mx-auto">
                          <Edit3 className="w-6 h-6 text-primary" />
                        </div>
                        <p className="text-sm text-muted-foreground px-4">
                          Select a text field in the tour builder to generate content suggestions
                        </p>
                      </div>
                    </div>
                  </TabsContent>

                  <TabsContent value="explain" className="mt-0">
                    <div className="space-y-3">
                      <div className="text-center py-8 space-y-3">
                        <div className="w-12 h-12 rounded-full bg-gradient-to-br from-primary/20 to-accent/20 flex items-center justify-center mx-auto">
                          <Info className="w-6 h-6 text-primary" />
                        </div>
                        <p className="text-sm text-muted-foreground px-4">
                          Hover over any field or setting to get contextual explanations
                        </p>
                      </div>
                    </div>
                  </TabsContent>
                </div>
              </ScrollArea>
            </Tabs>

            {/* Footer tip */}
            <div className="px-4 py-3 bg-muted/50 border-t border-border">
              <p className="text-xs text-foreground/80 text-center">
                💡 Tip: Press <kbd className="px-1.5 py-0.5 bg-primary/10 border border-primary/30 rounded text-[10px] font-mono text-primary">Esc</kbd> to close
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

// Inline AI Suggestion Button Component
export function AISuggestButton({ 
  onSuggest, 
  label = "Suggest with AI"
}: { 
  onSuggest: () => void; 
  label?: string;
}) {
  const [isHovering, setIsHovering] = useState(false);

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={onSuggest}
      onMouseEnter={() => setIsHovering(true)}
      onMouseLeave={() => setIsHovering(false)}
      className="h-7 text-xs text-primary hover:bg-primary/10 gap-1.5"
    >
      <motion.div
        animate={isHovering ? { rotate: [0, -10, 10, -10, 0] } : {}}
        transition={{ duration: 0.5 }}
      >
        <Sparkles className="w-3.5 h-3.5" />
      </motion.div>
      {label}
    </Button>
  );
}
