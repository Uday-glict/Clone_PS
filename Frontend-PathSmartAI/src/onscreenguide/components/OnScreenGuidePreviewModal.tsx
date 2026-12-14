import React, { useEffect, useState, useRef } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { getOnScreenSession } from "@/lib/api";
import { FullPageLoader, Spinner } from "@/components/common/Loader";

interface Props {
  sessionId: string;
  onClose: () => void;
}

export const OnScreenGuidePreviewModal: React.FC<Props> = ({ sessionId, onClose }) => {
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [iframeLoaded, setIframeLoaded] = useState(false);

  const [iframeError, setIframeError] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["onscreen-session", sessionId],
    queryFn: async () => {
      const res = await getOnScreenSession(sessionId);
      return res.data.data;
    },
    enabled: !!sessionId,
  });

  const session = data?.session;
  const steps = data?.steps || [];
  const currentStep = steps[currentStepIndex];

  // Reset index when session changes
  useEffect(() => {
    setCurrentStepIndex(0);
    setIframeLoaded(false);
    setIframeError(false);
  }, [sessionId]);

  // Map session steps to runner format
  const runnerSteps = steps.map((s: any) => {
    // Parse JSON fields if needed
    const cfg = typeof s.cfg === 'string' ? JSON.parse(s.cfg) : s.cfg || {};
    const fallback = typeof s.fallback_selectors === 'string' 
        ? JSON.parse(s.fallback_selectors) 
        : s.fallback_selectors || [];
        
    return {
          title: s.ai_title || "Step",
          description: s.ai_description || "",
          target_url: s.step_url || session?.start_url,
          cfg: {
              primary_selector: s.primary_selector || cfg.primary_selector,
              fallback_selectors: fallback,
              placement: cfg.placement || "bottom"
          }
      };
    });

  const handleIframeLoad = async () => {
    setIframeLoaded(true);
    setIframeError(false);
    if (!iframeRef.current) return;
    const iframe = iframeRef.current;

    // 1. Send run command immediately (for Cross-Origin if SDK exists)
    try {
        iframe.contentWindow?.postMessage({
            type: "PATHSMART_RUN_GUIDE",
            payload: { steps: runnerSteps }
        }, "*");
        
        // Ensure correct step
        setTimeout(() => {
            iframe.contentWindow?.postMessage({
                type: 'PATHSMART_GOTO_STEP',
                payload: currentStepIndex
            }, '*');
        }, 500);
    } catch (e) { console.error(e); }

    // 2. Try to inject runner if Same-Origin
    try {
        const win = iframe.contentWindow;
        const doc = iframe.contentDocument;
        if (!win || !doc) return;

        if ((win as any).PathSmartGuideRunner) {
             win.postMessage({
                type: "PATHSMART_RUN_GUIDE",
                payload: { steps: runnerSteps }
            }, "*");
             return;
        }

        // Fetch and inject
        try {
            const response = await fetch(`${import.meta.env.BASE_URL}pathsmart-guide-runner.js`);
            const scriptContent = await response.text();
            const script = doc.createElement('script');
            script.textContent = scriptContent;
            doc.head.appendChild(script);
            
            setTimeout(() => {
                win.postMessage({
                    type: "PATHSMART_RUN_GUIDE",
                    payload: { steps: runnerSteps }
                }, "*");
                // Sync step
                 win.postMessage({
                    type: 'PATHSMART_GOTO_STEP',
                    payload: currentStepIndex
                }, '*');
            }, 200);
        } catch(e) { console.error("Failed to inject runner", e); }

    } catch (e) { 
        // Cross-origin expected error
    }
  };

  // Sync step index changes
  useEffect(() => {
    if (iframeLoaded && iframeRef.current) {
        iframeRef.current.contentWindow?.postMessage({
            type: 'PATHSMART_GOTO_STEP',
            payload: currentStepIndex
        }, '*');
    }
  }, [currentStepIndex, iframeLoaded]);

  // Listen for runner events
  useEffect(() => {
      const handler = (e: MessageEvent) => {
          if (!e.data) return;
          if (e.data.type === 'PATHSMART_RUNNER_READY') {
              if (iframeRef.current) {
                  iframeRef.current.contentWindow?.postMessage({
                    type: "PATHSMART_RUN_GUIDE",
                    payload: { steps: runnerSteps }
                  }, "*");
              }
          }
          // Bi-directional sync if needed (e.g. user clicks Next in runner)
          if (e.data.type === 'PATHSMART_NEXT_STEP' || e.data.type === 'PATHSMART_STEP_CHANGED') {
             // Optional: sync local state
             const idx = e.data.payload?.index;
             if (typeof idx === 'number') setCurrentStepIndex(idx);
          }
      };
      window.addEventListener('message', handler);
      return () => window.removeEventListener('message', handler);
  }, [runnerSteps]);

  // Handle URL changes - if step URL changes, we might need to reload iframe
  // The current logic in render sets src={currentStep.step_url}. 
  // If src changes, onLoad fires, handleIframeLoad runs. logic holds.

  const handleNext = () => {
    if (currentStepIndex < steps.length - 1) {
      setCurrentStepIndex(prev => prev + 1);
    }
  };

  const handlePrev = () => {
    if (currentStepIndex > 0) {
      setCurrentStepIndex(prev => prev - 1);
    }
  };

  return (
    <Dialog open={!!sessionId} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-[95vw] h-[95vh] flex flex-col p-0 gap-0 overflow-hidden bg-background">
        <DialogHeader className="sr-only">
          <DialogTitle>On-Screen Guide Preview</DialogTitle>
          <DialogDescription>Preview the on-screen guide steps and highlighted targets.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-1 h-full overflow-hidden">
          {/* Main Content */}
          <div className="flex-1 flex flex-col relative bg-muted/20">
             {/* Toolbar - Minimal */}
             <div className="h-14 border-b bg-background flex items-center justify-between px-4 flex-shrink-0 z-20">
                 <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <span className="font-semibold text-foreground text-lg">{session?.main_title}</span>
                 </div>
                 
                 <div className="flex items-center gap-2">
                    <Button
                        variant="ghost"
                        size="icon"
                        onClick={onClose}
                        className="ml-2 hover:bg-muted"
                    >
                        <X className="h-5 w-5" />
                    </Button>
                 </div>
             </div>

             {/* Iframe */}
             <div className="flex-1 relative w-full h-full">
                {isLoading && (
                  <div className="absolute inset-0 flex items-center justify-center bg-white z-10">
                    <Spinner size="lg" variant="primary" />
                  </div>
                )}
                {!iframeLoaded && !iframeError && (
                   <div className="absolute inset-0 flex items-center justify-center bg-white z-10">
                     <Spinner size="lg" variant="primary" />
                   </div>
                )}

                {iframeError && (
                    <div className="absolute inset-0 flex items-center justify-center bg-muted/20 z-10">
                      <div className="text-center p-6 bg-background rounded-lg shadow-lg max-w-md border">
                        <h3 className="text-lg font-semibold mb-2">Unable to load preview</h3>
                        <p className="text-muted-foreground mb-4">
                          The target website might prevent embedding in an iframe.
                        </p>
                        {currentStep?.step_url && (
                            <Button onClick={() => window.open(currentStep.step_url, '_blank')}>
                              Open in New Tab
                            </Button>
                        )}
                      </div>
                    </div>
                )}

                {currentStep?.step_url || currentStep?.target_url || currentStep?.targetUrl || session?.start_url ? (
                    <iframe
                        ref={iframeRef}
                        src={currentStep?.step_url || currentStep?.target_url || currentStep?.targetUrl || session?.start_url}
                        className="w-full h-full border-0 bg-white"
                        onLoad={handleIframeLoad}
                        onError={() => setIframeError(true)}
                        allow="clipboard-write; clipboard-read;"
                        sandbox="allow-same-origin allow-scripts allow-forms allow-popups allow-modals"
                    />
                ) : (
                    <div className="flex items-center justify-center h-full text-muted-foreground">
                        <p>No URL configured for this step.</p>
                    </div>
                )}

                {!isLoading && steps.length > 0 ? (
                  <div className="absolute bottom-6 right-6 z-30 flex items-center gap-2">
                    <Button
                      size="icon"
                      variant="secondary"
                      className="h-10 w-10 rounded-full shadow-lg bg-white hover:bg-gray-100 border border-gray-200"
                      onClick={handlePrev}
                      disabled={currentStepIndex === 0}
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </Button>
                    <Button
                      size="icon"
                      variant="secondary"
                      className="h-10 w-10 rounded-full shadow-lg bg-white hover:bg-gray-100 border border-gray-200"
                      onClick={handleNext}
                      disabled={currentStepIndex === steps.length - 1}
                    >
                      <ChevronRight className="h-5 w-5" />
                    </Button>
                  </div>
                ) : null}
             </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
