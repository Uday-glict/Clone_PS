import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PreviewPanel } from "@/components/TourBuilder/PreviewPanel";
import { GripVertical, Crosshair } from "lucide-react";
import { DndContext, DragEndEvent } from "@dnd-kit/core";
import { SortableContext, rectSortingStrategy, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import React, { useState } from "react";
import { analyzeGuide } from "@/lib/api";
import { toast } from "@/hooks/use-toast";

type StepItem = {
  id: number;
  title: string;
  description: string;
  selector?: string;
  targetUrl?: string;
  displayType?: string;
  method?: string;
  cfg?: { selector_type: string; primary_selector: string; fallback_selectors: string[]; confidence?: number };
};

export function StepPreviewGrid({
  steps,
  targetUrlFallback,
  tourName,
  tourGoal,
  configMode,
  configuredModes,
  onReorder,
  onUpdateStep,
  onEditStep,
}: {
  steps: StepItem[];
  targetUrlFallback?: string;
  tourName?: string;
  tourGoal?: string;
  configMode?: string;
  configuredModes?: string[];
  onReorder: (reordered: StepItem[]) => void;
  onUpdateStep: (id: number, partial: Partial<StepItem>) => void;
  onEditStep?: (id: number) => void;
}) {
  const [pinModeById, setPinModeById] = useState<Record<number, boolean>>({});
  const SortableCard = ({ s }: { s: StepItem }) => {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: s.id });
    const style = { transform: CSS.Transform.toString(transform), transition } as React.CSSProperties;
    const label = s.selector || s.cfg?.primary_selector || "";
    const locator = s.cfg ? { selector_type: s.cfg.selector_type, primary_selector: s.cfg.primary_selector, fallback_selectors: s.cfg.fallback_selectors } : undefined;
    const pinMode = !!pinModeById[s.id];
    return (
      <div ref={setNodeRef} style={style} className={`rounded-lg border bg-background ${isDragging ? "ring-2 ring-primary" : ""}`}>
        <div className="flex items-center justify-between p-3 border-b">
          <div className="flex items-center gap-2">
            <button {...attributes} {...listeners} className="cursor-grab">
              <GripVertical className="h-4 w-4 text-muted-foreground" />
            </button>
            <Badge>Step {s.id}</Badge>
            {label && <Badge variant="outline" className="text-xs">{label}</Badge>}
            <span className="text-sm font-medium">{s.title}</span>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="text-xs">{s.displayType || "tooltip"}</Badge>
            <Badge variant="outline" className="text-xs">{s.method || "ai_describe"}</Badge>
            <Button
              variant={pinMode ? "default" : "outline"}
              size="sm"
              className="rounded-full"
              onClick={() => setPinModeById({ ...pinModeById, [s.id]: !pinMode })}
            >
              <Crosshair className="h-4 w-4 mr-2" />
              {pinMode ? "Locating…" : "Locate"}
            </Button>
            {onEditStep && (
              <Button
                variant="outline"
                size="sm"
                className="rounded-full"
                onClick={() => onEditStep(s.id)}
              >
                Edit
              </Button>
            )}
          </div>
        </div>
        <div className="p-3">
          <PreviewPanel
            targetUrl={s.targetUrl || targetUrlFallback}
            isCollapsed={false}
            onToggleCollapse={() => {}}
            configPreviewMode={configMode || (configuredModes?.length ? configuredModes[0] : undefined)}
            tourName={tourName}
            tourGoal={tourGoal}
            multiPage={false}
            currentStep={3}
            inline
            pinMode={pinMode}
            highlightPoint={undefined}
            selectorLabel={label}
            aiCoordinates={undefined}
            elementLocator={locator}
            onResolvedCoordinates={() => {}}
            onPinClick={async (pt) => {
              try {
                const url = s.targetUrl || targetUrlFallback || "";
                const snapshot = JSON.stringify({ x: pt.x, y: pt.y });
                const res = await analyzeGuide({ target_page_url: url, selection_dom_snapshot: snapshot });
                const payload = res.data as any;
                const loc = payload?.element_locator || payload?.data?.element_locator;
                const selector = loc?.primary_selector || payload?.selector || "";
                if (selector) {
                  onUpdateStep(s.id, {
                    selector,
                    cfg: {
                      selector_type: loc?.selector_type || "css",
                      primary_selector: selector,
                      fallback_selectors: Array.isArray(loc?.fallback_selectors) ? loc.fallback_selectors : [],
                      confidence: loc?.confidence,
                    },
                  });
                }
                toast({ title: payload?.message || "Element located", description: selector });
              } catch (err: any) {
                toast({ title: "Analyze failed", description: err?.response?.data?.message || err?.message || "Error", variant: "destructive" as any });
              }
            }}
          />
        </div>
      </div>
    );
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = steps.findIndex(s => s.id === active.id);
    const newIndex = steps.findIndex(s => s.id === over.id);
    const reordered = [...steps];
    const [moved] = reordered.splice(oldIndex, 1);
    reordered.splice(newIndex, 0, moved);
    onReorder(reordered.map((s, i) => ({ ...s, id: i + 1 })));
  };

  return (
    <div className="mt-6 space-y-3">
      <DndContext onDragEnd={handleDragEnd}>
        <SortableContext items={steps.map(s => s.id)} strategy={rectSortingStrategy}>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {steps.map((s) => (
              <SortableCard key={s.id} s={s} />
            ))}
          </div>
        </SortableContext>
      </DndContext>
    </div>
  );
}
