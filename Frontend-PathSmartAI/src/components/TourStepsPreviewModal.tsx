import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { getTourStepsPreview } from "@/lib/api";
import { Spinner } from "@/components/common/Loader";

interface TourStepsPreviewModalProps {
  tourId: string | null;
  onClose: () => void;
}

export function TourStepsPreviewModal({ tourId, onClose }: TourStepsPreviewModalProps) {
  const [currentPreviewStep, setCurrentPreviewStep] = useState(0);
  const [iframeError, setIframeError] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const { data: previewSteps, isLoading } = useQuery({
    queryKey: ["tour-steps", tourId],
    queryFn: async () => {
      if (!tourId) return [];
      try {
        const userId = localStorage.getItem("auth_user_id") || "";
        const res = await getTourStepsPreview(tourId, userId);
        const payload = res.data as any;
        const list = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : [];
        return list.map((s: any, idx: number) => {
          const rawCfg = s?.display_css ?? s?.cfg ?? s?.selector_cfg;
          let cfg = rawCfg || {};
          if (typeof cfg === "string") {
            try {
              cfg = JSON.parse(cfg);
            } catch {
              cfg = {};
            }
          }

          let fallbackSelectors = s?.fallback_selectors ?? s?.fallbackSelectors ?? cfg?.fallback_selectors ?? [];
          if (typeof fallbackSelectors === "string") {
            try {
              fallbackSelectors = JSON.parse(fallbackSelectors);
            } catch {
              fallbackSelectors = [];
            }
          }

          const primarySelector =
            cfg?.primary_selector ||
            s?.primary_selector ||
            s?.primarySelector ||
            s?.selector ||
            s?.css_selector ||
            "";

          const targetUrl = s?.target_url || s?.targetUrl || s?.step_url || s?.url || s?.target || "";

          return {
            ...s,
            title: s?.ai_title || s?.title || `Step ${idx + 1}`,
            description: s?.ai_description || s?.description || "",
            target_url: targetUrl,
            cfg: {
              ...(cfg || {}),
              primary_selector: primarySelector,
              fallback_selectors: Array.isArray(fallbackSelectors) ? fallbackSelectors : [],
              placement: cfg?.placement || s?.placement || "bottom",
            },
          };
        });
      } catch (err) {
        console.error("Error fetching tour steps:", err);
        return [];
      }
    },
    enabled: !!tourId
  });

  useEffect(() => {
    setCurrentPreviewStep(0);
    setIframeError(false);
  }, [tourId]);

  useEffect(() => {
    setIframeError(false);
  }, [currentPreviewStep]);

  // Send step navigation command to iframe
  useEffect(() => {
    if (!iframeRef.current || !previewSteps || previewSteps.length === 0) return;
    
    try {
      iframeRef.current.contentWindow?.postMessage({
        type: 'PATHSMART_GOTO_STEP',
        payload: currentPreviewStep
      }, '*');
    } catch (e) {
      console.error("Failed to post message to iframe", e);
    }
  }, [currentPreviewStep, previewSteps]);

  const handleIframeLoad = async () => {
    if (!iframeRef.current) return;
    
    const iframe = iframeRef.current;
    
    // BLIND ATTEMPT: Send run command immediately for cross-origin scenarios where SDK is already present
    // This is crucial because we cannot access contentWindow properties if cross-origin.
    try {
      iframe.contentWindow?.postMessage({ 
        type: "PATHSMART_RUN_GUIDE", 
        payload: { steps: previewSteps || [] } 
      }, "*");
      
      // Also ensure we are on the correct step
      setTimeout(() => {
          iframe.contentWindow?.postMessage({
            type: 'PATHSMART_GOTO_STEP',
            payload: currentPreviewStep
          }, '*');
      }, 500);

    } catch (e) {
      console.error("Failed to post initial message", e);
    }

    try {
      const win = iframe.contentWindow;
      // Note: accessing contentDocument will throw if Cross-Origin
      const doc = iframe.contentDocument; 
      if (!win || !doc) return;

      // Check if runner is already there (Same-Origin check)
      if ((win as any).PathSmartGuideRunner) {
        // Runner exists, just start it
        win.postMessage({ 
          type: "PATHSMART_RUN_GUIDE", 
          payload: { steps: previewSteps || [] } 
        }, "*");
        return;
      }

      // Fetch the actual runner code from public folder
      try {
        const response = await fetch(`${import.meta.env.BASE_URL}pathsmart-guide-runner.js`);
        const scriptContent = await response.text();
        
        const script = doc.createElement('script');
        script.textContent = scriptContent;
        doc.head.appendChild(script);

        // Give it a moment to initialize
        setTimeout(() => {
          win.postMessage({ 
            type: "PATHSMART_RUN_GUIDE", 
            payload: { steps: previewSteps || [] } 
          }, "*");
        }, 100);

      } catch (e) {
        console.error("Failed to inject runner:", e);
      }

    } catch (err) {
      // Expected for Cross-Origin frames
      // console.warn("PathSmart Preview: Cannot access iframe content (Cross-Origin). Relying on installed SDK.", err);
    }
  };

  useEffect(() => {
    const handler = (e: MessageEvent) => {
      if (!e.data) return;
      
      if (e.data.type === 'PATHSMART_STEP_CHANGED') {
        // Update local state without triggering loop if possible
        // But since we use GOTO_STEP in useEffect which depends on currentPreviewStep,
        // we should check if index is different
        const newIndex = e.data.payload.index;
        setCurrentPreviewStep(prev => (prev !== newIndex ? newIndex : prev));
      }

      if (e.data.type === 'PATHSMART_GUIDE_STOPPED') {
        onClose();
      }

      // If the runner says it's ready (e.g. on load)
      if (e.data.type === 'PATHSMART_RUNNER_READY') {
         if (iframeRef.current && previewSteps) {
            iframeRef.current.contentWindow?.postMessage({ 
              type: "PATHSMART_RUN_GUIDE", 
              payload: { steps: previewSteps || [] } 
            }, "*");
         }
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [previewSteps, onClose]);

  const handleNext = () => {
    if (currentPreviewStep < (previewSteps?.length || 0) - 1) {
      setCurrentPreviewStep((prev) => prev + 1);
    } else {
      // If last step, maybe close?
      onClose();
    }
  };

  const handlePrev = () => {
    if (currentPreviewStep > 0) {
       setCurrentPreviewStep((prev) => prev - 1);
    }
  };

  const containerRef = useRef<HTMLDivElement>(null);
  const currentUrl = previewSteps?.[currentPreviewStep]?.target_url || "";

  return (
    <Dialog open={!!tourId} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-[90vw] h-[90vh] flex flex-col p-0 gap-0" aria-describedby="tour-preview-desc">
        <DialogHeader className="sr-only">
          <DialogTitle>Tour Preview</DialogTitle>
        </DialogHeader>
        <DialogDescription id="tour-preview-desc" className="sr-only">
          Preview steps inside iframe with element overlay
        </DialogDescription>
        <div ref={containerRef} className="flex-1 relative bg-white overflow-hidden">
          {isLoading ? (
            <div className="absolute inset-0 flex items-center justify-center bg-white">
              <Spinner size="lg" variant="primary" />
            </div>
          ) : !previewSteps || previewSteps.length === 0 ? (
            <div className="flex items-center justify-center h-full text-muted-foreground">
              No steps found for this tour.
            </div>
          ) : (
            <>
              {iframeError && (
                <div className="absolute inset-0 z-40 bg-background/80 flex items-center justify-center">
                  <div className="text-center p-6">
                    <Button variant="outline" onClick={() => window.open(currentUrl, "_blank")}>
                      Open in New Tab
                    </Button>
                  </div>
                </div>
              )}

              <iframe
                ref={iframeRef}
                src={currentUrl}
                className="w-full h-full border-0"
                sandbox="allow-scripts allow-same-origin allow-forms"
                onLoad={handleIframeLoad}
                onError={() => setIframeError(true)}
              />

              {/* External Controls Overlay */}
              <div className="absolute bottom-6 right-6 z-50 flex items-center gap-2">
                 <Button
                   size="icon"
                   variant="secondary"
                   className="h-10 w-10 rounded-full shadow-lg bg-white hover:bg-gray-100 border border-gray-200"
                   onClick={handlePrev}
                   disabled={currentPreviewStep === 0}
                 >
                   <ChevronLeft className="h-5 w-5" />
                 </Button>
                 <Button
                   size="icon"
                   variant="secondary"
                   className="h-10 w-10 rounded-full shadow-lg bg-white hover:bg-gray-100 border border-gray-200"
                   onClick={handleNext}
                   disabled={currentPreviewStep === (previewSteps?.length || 0) - 1}
                 >
                   <ChevronRight className="h-5 w-5" />
                 </Button>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
