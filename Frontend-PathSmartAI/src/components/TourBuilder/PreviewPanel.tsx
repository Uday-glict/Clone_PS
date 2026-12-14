import { useState, useEffect, memo, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Monitor, Minimize2, Maximize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ConfigPreview } from "@/components/TourSettings/ConfigPreview";
import { startPicker, initPickerListener, PICKER_SCRIPT_CONTENT } from "./picker";

const IFRAME_WIDTH = 1000;
const IFRAME_HEIGHT = 500;
const DEFAULT_W = 50;
const DEFAULT_H = 50;

/* ---------------- AI HIGHLIGHT OVERLAY ---------------- */

const AiHighlightOverlay = memo(
  ({
    coordinates,
    iframeContainerRef,
  }: {
    coordinates: string;
    iframeContainerRef: React.RefObject<HTMLDivElement>;
  }) => {
    if (!coordinates || !iframeContainerRef.current) return null;

    const coords = coordinates.split(",").reduce((acc: any, part: string) => {
      const [key, value] = part.split(":");
      acc[key.trim()] = parseFloat(value.trim());
      return acc;
    }, {} as Record<string, number>);

    const iframeRect = iframeContainerRef.current.getBoundingClientRect();

    const displayWidth = (coords.w / IFRAME_WIDTH) * iframeRect.width;
    const displayHeight = (coords.h / IFRAME_HEIGHT) * iframeRect.height;
    const displayLeftCenter = (coords.x / IFRAME_WIDTH) * iframeRect.width;
    const displayTopCenter = (coords.y / IFRAME_HEIGHT) * iframeRect.height;

    return (
      <div
        style={{
          position: "absolute",
          left: `${displayLeftCenter}px`,
          top: `${displayTopCenter}px`,
          transform: "translate(-50%, -50%)",
          width: `${displayWidth}px`,
          height: `${displayHeight}px`,
          borderRadius: "10px",
          background:
            "linear-gradient(135deg, rgba(249,115,22,0.28), rgba(255,160,64,0.22))",
          boxShadow: "0 10px 30px rgba(249, 115, 22, 0.35)",
          border: "4px solid #f97316",
          zIndex: 16,
          pointerEvents: "none",
          transition: "all 0.2s ease-out",
        }}
      />
    );
  }
);

/* ---------------- AI TOOLTIP OVERLAY ---------------- */

const AiTooltipOverlay = memo(
  ({
    coordinates,
    label,
    iframeContainerRef,
  }: {
    coordinates?: string;
    label?: string;
    iframeContainerRef: React.RefObject<HTMLDivElement>;
  }) => {
    if (!coordinates || !label || !iframeContainerRef.current) return null;

    const parts = coordinates.split(",").reduce((acc: any, part: string) => {
      const [key, value] = part.split(":");
      acc[key.trim()] = parseInt(value.trim(), 10);
      return acc;
    }, {} as Record<string, number>);

    const rect = iframeContainerRef.current.getBoundingClientRect();
    const cx = (parts.x / IFRAME_WIDTH) * rect.width;
    const cy = (parts.y / IFRAME_HEIGHT) * rect.height;

    return (
      <div
        style={{
          position: "absolute",
          left: `${cx}px`,
          top: `${cy - 36}px`,
          transform: "translate(-50%, -100%)",
          padding: "6px 10px",
          borderRadius: 8,
          background:
            "linear-gradient(135deg, rgba(249,115,22,0.85), rgba(255,160,64,0.75))",
          color: "#0B1120",
          fontSize: 12,
          fontWeight: 600,
          boxShadow: "0 8px 24px rgba(249,115,22,0.35)",
          zIndex: 17,
          pointerEvents: "none",
          whiteSpace: "nowrap",
          maxWidth: rect.width - 24,
        }}
      >
        {label}
      </div>
    );
  }
);

/* ---------------- TYPES ---------------- */

interface PreviewPanelProps {
  targetUrl?: string;
  pages?: Array<{ url: string; label: string }>;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  configPreviewMode?: string;
  tourName?: string;
  tourGoal?: string;
  multiPage?: boolean;
  currentStep?: number;
  inline?: boolean;
  pinMode?: boolean;
  onPinClick?: (pt: {
    x: number;
    y: number;
    scaled?: { x: number; y: number; w: number; h: number };
  }) => void;
  highlightPoint?: { x: number; y: number };
  selectorLabel?: string;
  aiCoordinates?: string;
  iframeContainerRef?: React.RefObject<HTMLDivElement>;
  elementLocator?: {
    selector_type: "css" | "xpath";
    primary_selector: string;
    fallback_selectors?: string[];
  };
  onResolvedCoordinates?: (coords: string) => void;
  onElementPicked?: (data: any) => void;
}

/* ---------------- MAIN COMPONENT ---------------- */

export function PreviewPanel({
  targetUrl,
  pages = [],
  isCollapsed,
  onToggleCollapse,
  configPreviewMode,
  tourName,
  tourGoal,
  multiPage,
  currentStep,
  inline,
  pinMode,
  onPinClick,
  highlightPoint,
  selectorLabel,
  aiCoordinates,
  iframeContainerRef,
  elementLocator,
  onResolvedCoordinates,
  onElementPicked,
}: PreviewPanelProps) {
  const [selectedPage, setSelectedPage] = useState(0);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [internalCoords, setInternalCoords] = useState<string | undefined>(undefined);
  const [hasAccess, setHasAccess] = useState(false);
  const [isPickerReady, setIsPickerReady] = useState(false);

  const currentUrl = pages.length ? pages[selectedPage]?.url : targetUrl;

  useEffect(() => {
    const handler = (e: MessageEvent) => {
      if (e.data?.type === "PATHSMART_PICKER_READY") {
        setIsPickerReady(true);
      }
    };
    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, []);

  useEffect(() => {
    let sameOrigin = false;
    try {
      if (currentUrl && iframeLoaded && iframeRef.current) {
        // Attempt to access contentDocument to determine accessibility
        const doc = iframeRef.current.contentDocument;
        if (doc) {
            sameOrigin = true;
            setHasAccess(true);
        } else {
            setHasAccess(false);
        }
      }
    } catch {
      sameOrigin = false;
      setHasAccess(false);
    }
    
    if (elementLocator && iframeRef.current) {
        // Send preview message to script (works for both same-origin and cross-origin with script)
        console.log("PreviewPanel: Sending PATHSMART_PREVIEW_SELECTOR", elementLocator);
        iframeRef.current.contentWindow?.postMessage({
            type: "PATHSMART_PREVIEW_SELECTOR",
            payload: elementLocator
        }, "*");
    }
    
    if (!sameOrigin) return;
    const attemptResolve = () => {
      if (!elementLocator || !iframeRef.current || !iframeContainerRef?.current) return false;
      try {
        const doc = iframeRef.current.contentDocument || iframeRef.current.contentWindow?.document;
        if (!doc) return false;
        const trySelectors = [
          elementLocator.primary_selector,
          ...(elementLocator.fallback_selectors || []),
        ];
        let el: Element | null = null;
        let bestHugeCandidate: Element | null = null;
        const viewportArea = (iframeRef.current.contentWindow?.innerWidth || 1000) * (iframeRef.current.contentWindow?.innerHeight || 1000);

        for (const sel of trySelectors) {
          try {
            let currentBestEl: Element | null = null;
            let currentMinArea = Infinity;
            let found = false;

            // Helper to find smallest element in a set
            const findSmallest = (candidates: Element[]) => {
               let best: Element | null = null;
               let minA = Infinity;
               for (const el of candidates) {
                  const r = el.getBoundingClientRect();
                  const area = r.width * r.height;
                  if (area > 0 && area < minA) {
                      minA = area;
                      best = el;
                  }
               }
               return { best, minA };
            };

            // 1. Try as CSS Selector
            try {
               const all = doc.querySelectorAll(sel);
               if (all.length > 0) {
                  const { best, minA } = findSmallest(Array.from(all));
                  if (best) {
                     currentBestEl = best;
                     currentMinArea = minA;
                     found = true;
                  }
               }
            } catch {
               // Ignore CSS syntax errors (e.g. if it's an XPath)
            }

            // 2. Try as XPath if CSS failed or found nothing
            if (!found) {
               const runXPath = (xpath: string) => {
                  try {
                     const result = doc.evaluate(xpath, doc, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
                     const candidates: Element[] = [];
                     for (let i = 0; i < result.snapshotLength; i++) {
                        candidates.push(result.snapshotItem(i) as Element);
                     }
                     return findSmallest(candidates);
                  } catch {
                     return { best: null, minA: Infinity };
                  }
               };

               // Try exact string
               let res = runXPath(sel);
               
               // If failed and doesn't look like a full path, try prepending "//"
               // This handles "div[contains(...)]" -> "//div[contains(...)]"
               if (!res.best && !sel.startsWith("/") && !sel.startsWith("(") && !sel.startsWith(".")) {
                  res = runXPath("//" + sel);
               }

               if (res.best) {
                  currentBestEl = res.best;
                  currentMinArea = res.minA;
               }
            }

            if (currentBestEl) {
               const ratio = currentMinArea / viewportArea;
               if (ratio < 0.9) {
                  // Found a reasonably sized element
                  el = currentBestEl;
                  break; 
               } else {
                  // Too big, save as candidate but try next selector
                  if (!bestHugeCandidate) {
                      bestHugeCandidate = currentBestEl;
                  }
               }
            }
          } catch {
            // ignore error
          }
        }
        
        if (!el && bestHugeCandidate) {
            el = bestHugeCandidate;
        }

        if (!el) return false;
        const r = (el as HTMLElement).getBoundingClientRect();
        const cr = iframeContainerRef.current.getBoundingClientRect();
        const cx = Math.round(((r.left + r.width / 2) / cr.width) * IFRAME_WIDTH);
        const cy = Math.round(((r.top + r.height / 2) / cr.height) * IFRAME_HEIGHT);
        const cw = Math.round((r.width / cr.width) * IFRAME_WIDTH);
        const ch = Math.round((r.height / cr.height) * IFRAME_HEIGHT);
        const coords = `x:${cx},y:${cy},w:${cw},h:${ch}`;
        
        // Fix scrolling logic to use absolute coordinates
        const win = iframeRef.current.contentWindow;
        if (win) {
             const absoluteTop = win.scrollY + r.top;
             const absoluteLeft = win.scrollX + r.left;
             win.scrollTo({
                left: Math.max(absoluteLeft - 80, 0),
                top: Math.max(absoluteTop - 80, 0),
                behavior: "smooth",
             });
        }

        setInternalCoords(coords);
        onResolvedCoordinates?.(coords);
        return true;
      } catch {
        return false;
      }
    };
    if (!iframeLoaded) return;
    let tries = 0;
    const tick = () => {
      const ok = attemptResolve();
      tries += 1;
      if (!ok && tries < 8) setTimeout(tick, 250);
    };
    tick();
  }, [elementLocator, currentUrl, iframeLoaded]);

  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    const onLoad = () => setIframeLoaded(true);
    iframe.addEventListener("load", onLoad);
    return () => iframe.removeEventListener("load", onLoad);
  }, [currentUrl]);

  useEffect(() => {
    if (aiCoordinates) setInternalCoords(aiCoordinates);
  }, [aiCoordinates]);

  useEffect(() => {
    if (iframeLoaded && hasAccess && iframeRef.current) {
      try {
        const doc = iframeRef.current.contentDocument;
        if (doc && !doc.getElementById('pathsmart-picker-script')) {
          const script = doc.createElement('script');
          script.id = 'pathsmart-picker-script';
          script.textContent = PICKER_SCRIPT_CONTENT;
          doc.body.appendChild(script);
        }
      } catch (e) {
        console.error("Failed to inject picker script", e);
      }
    }
  }, [iframeLoaded, hasAccess]);

  useEffect(() => {
    if (pinMode) {
      // Send start message
      if (iframeRef.current && iframeRef.current.contentWindow) {
         startPicker(iframeRef.current);
      }
      
      // Setup listener
      const cleanup = initPickerListener(currentUrl || "", (data) => {
        onElementPicked?.(data);
      });
      
      return () => {
         cleanup();
         if (iframeRef.current && iframeRef.current.contentWindow) {
            iframeRef.current.contentWindow.postMessage({ type: "PATHSMART_PICKER_STOP" }, "*");
         }
      };
    } else {
       if (iframeRef.current && iframeRef.current.contentWindow) {
          iframeRef.current.contentWindow.postMessage({ type: "PATHSMART_PICKER_STOP" }, "*");
       }
    }
  }, [pinMode, currentUrl, onElementPicked]);

  if (!inline && isCollapsed) {
    return (
      <div className="h-full bg-[#0B1120] flex items-center justify-center">
        <Button onClick={onToggleCollapse} variant="ghost">
          <Maximize2 />
        </Button>
      </div>
    );
  }

  return (
    <div className="relative h-full bg-[#0B1120] border-r border-[#1B2433] flex flex-col">
      <ScrollArea className="flex-1">
        <div className="p-4">
          {currentUrl && (
            <div className="relative bg-background rounded-lg overflow-hidden" ref={iframeContainerRef}>
              {!hasAccess && !isPickerReady && (
                <div className="absolute top-2 left-2 right-2 z-20 flex flex-col gap-2 rounded-md bg-muted/95 px-3 py-3 text-xs shadow-lg border border-border/50">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-foreground">External site detected</span>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-6"
                      onClick={() => window.open(currentUrl!, "_blank")}
                    >
                      Open
                    </Button>
                  </div>
                  <p className="text-muted-foreground">
                    To enable the element picker, please add this script to your site's <code>&lt;head&gt;</code>:
                  </p>
                  <div className="flex gap-2 items-center">
                    <code className="flex-1 bg-background p-2 rounded border font-mono text-[10px] overflow-hidden whitespace-nowrap text-ellipsis">
                      {`<script src="${window.location.origin}/pathsmart-picker.js"></script>`}
                    </code>
                    <Button 
                        size="sm" 
                        variant="secondary" 
                        className="h-7"
                        onClick={() => {
                            navigator.clipboard.writeText(`<script src="${window.location.origin}/pathsmart-picker.js"></script>`);
                        }}
                    >
                      Copy
                    </Button>
                  </div>
                </div>
              )}
              {!hasAccess && isPickerReady && (
                 <div className="absolute top-2 left-2 right-2 z-20 flex items-center justify-center rounded-md bg-green-500/10 border border-green-500/20 px-3 py-1 text-xs backdrop-blur-sm">
                    <span className="text-green-500 font-medium flex items-center gap-2">
                        <span className="relative flex h-2 w-2">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
                        </span>
                        Connected to external site
                    </span>
                 </div>
              )}
              <iframe
                ref={iframeRef}
                src={currentUrl}
                title="Preview"
                className="w-full h-[480px]"
                sandbox="allow-scripts allow-forms allow-same-origin"
              />
              {pinMode && !hasAccess && !isPickerReady && (
                <div
                  className="absolute inset-0 cursor-crosshair"
                  onClick={(e) => {
                    const rect = (e.target as HTMLElement).getBoundingClientRect();
                    const x = e.clientX - rect.left;
                    const y = e.clientY - rect.top;
                    onPinClick?.({
                      x,
                      y,
                      scaled: {
                        x: Math.round((x / rect.width) * IFRAME_WIDTH),
                        y: Math.round((y / rect.height) * IFRAME_HEIGHT),
                        w: DEFAULT_W,
                        h: DEFAULT_H,
                      },
                    });
                  }}
                />
              )}
              {highlightPoint && (
                <div
                  style={{
                    position: "absolute",
                    top: highlightPoint.y - 10,
                    left: highlightPoint.x - 10,
                    width: 20,
                    height: 20,
                    backgroundColor: "red",
                    borderRadius: "50%",
                    border: "2px solid white",
                    zIndex: 15,
                    pointerEvents: "none",
                  }}
                />
              )}
              {internalCoords && (
                <AiHighlightOverlay coordinates={internalCoords} iframeContainerRef={iframeContainerRef!} />
              )}
              {internalCoords && selectorLabel && (
                <AiTooltipOverlay
                  coordinates={internalCoords}
                  label={selectorLabel}
                  iframeContainerRef={iframeContainerRef!}
                />
              )}
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
