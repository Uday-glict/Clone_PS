import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { SessionHeader } from "../components/SessionHeader";
import { StepCard, ReviewStep } from "../components/StepCard";
import { createOnScreenStep } from "@/lib/api";
import { v4 as uuidv4 } from 'uuid';
import { API_BASE_URL } from "@/config/env";

const API_BASE =
  (window as any).__ONSCREEN_API_BASE__ || API_BASE_URL;

const DEFAULT_SESSION_ID = "2750a082-cd22-4695-86d4-37a8d96b1d68";

// Sortable Wrapper
const SortableStepCard = ({ step, idx, ...props }: any) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ id: step.stepId });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: transform ? 999 : 'auto', // Ensure dragged item is on top
    position: 'relative' as const,
  };

  return (
    <div ref={setNodeRef} style={style}>
      <StepCard 
         step={step} 
         index={idx} 
         {...props} 
         dragHandleProps={{...attributes, ...listeners}} 
      />
    </div>
  );
};

export const SessionReview: React.FC = () => {
  const { sessionId } = useParams<{ sessionId: string }>();
  const [sessionUrl, setSessionUrl] = useState("");
  const [status, setStatus] = useState("Completed");
  const [title, setTitle] = useState("New Guide");
  const [description, setDescription] = useState("");
  const [steps, setSteps] = useState<ReviewStep[]>([]);
  const [loading, setLoading] = useState(true);

  // Editor State
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingStep, setEditingStep] = useState<ReviewStep | null>(null);
  const [editorUrl, setEditorUrl] = useState("");

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (active.id !== over?.id) {
      setSteps((items) => {
        const oldIndex = items.findIndex((item) => item.stepId === active.id);
        const newIndex = items.findIndex((item) => item.stepId === over?.id);
        const newSteps = arrayMove(items, oldIndex, newIndex);
        // Update stepOrder
        newSteps.forEach((s, i) => {
            s.stepOrder = i + 1;
        });
        return newSteps;
      });
    }
  };

  const applyDemoData = () => {
    setSessionUrl("https://demo.pathsmart.app");
    setStatus("Demo");
    // Generate a placeholder screenshot with the new orange highlight style
    // SVG simulating the highlight
    const demoScreenshot =
      'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450"><rect width="800" height="450" fill="%23f3f4f6"/><rect x="100" y="100" width="200" height="50" stroke="%23f97316" stroke-width="4" fill="rgba(249,115,22,0.1)"/><text x="400" y="225" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-size="24" fill="%239ca3af">Demo Screenshot with Highlight</text></svg>';
    
    const demoSteps: ReviewStep[] = [
      {
        stepId: "demo-1",
        sessionId: DEFAULT_SESSION_ID,
        stepOrder: 1,
        primarySelector: "#demo-start",
        fallbackSelectors: ["#demo-start", "button.demo-start"],
        geometry: {
          relativeX: 80,
          relativeY: 40,
          elementX: 80,
          elementY: 40,
          elementWidth: 120,
          elementHeight: 40,
          viewportWidth: 1440,
          viewportHeight: 900,
          scrollY: 0,
        },
        elementMeta: {
          tag: "button",
          id: "demo-start",
          classList: ["btn", "btn-primary"],
          text: "Start demo",
          ariaLabel: "",
        },
        screenshot: demoScreenshot,
        aiTitle: "Start the demo flow",
        aiDescription: "User clicks the primary button to start the guided demo.",
      },
      {
        stepId: "demo-2",
        sessionId: DEFAULT_SESSION_ID,
        stepOrder: 2,
        primarySelector: ".demo-card",
        fallbackSelectors: [".demo-card", "div.demo-card"],
        geometry: {
          relativeX: 120,
          relativeY: 60,
          elementX: 120,
          elementY: 60,
          elementWidth: 260,
          elementHeight: 120,
          viewportWidth: 1440,
          viewportHeight: 900,
          scrollY: 120,
        },
        elementMeta: {
          tag: "div",
          id: "",
          classList: ["demo-card"],
          text: "Feature Card",
          ariaLabel: "",
        },
        screenshot: demoScreenshot,
        aiTitle: "Highlight a key feature",
        aiDescription:
          "Explain the main value of this screen and what the user can do here.",
      },
    ];
    setSteps(demoSteps);
  };

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const effectiveId = sessionId || DEFAULT_SESSION_ID;
      try {
        const res = await fetch(
          `${API_BASE}/on-screen/session/${effectiveId}/review`
        );
        const json = (await res.json()) as any;
        if (
          !json ||
          !json.data ||
          !json.data.steps ||
          json.data.steps.length === 0
        ) {
          applyDemoData();
        } else {
          const session = json.data.session || {};
          const rawSteps = Array.isArray(json.data.steps)
            ? json.data.steps
            : [];

          setSessionUrl(session.start_url || session.startUrl || "");
          setStatus(session.status || "Completed");
          setTitle(session.main_title || "New Guide");
          setDescription(session.main_description || "");

          const mappedSteps: ReviewStep[] = rawSteps.map((s: any) => ({
            stepId: s.id,
            sessionId: s.session_id,
            stepOrder: s.step_order,
            primarySelector: s.primary_selector,
            fallbackSelectors: s.fallback_selectors || [],
            geometry: s.geometry,
            elementMeta: {
              tag: s.element_meta?.tag || "",
              id: s.element_meta?.id || "",
              classList: s.element_meta?.classList || [],
              text: s.element_meta?.text || "",
              ariaLabel: s.element_meta?.ariaLabel || "",
            },
            screenshot: s.screenshot,
            aiTitle: s.ai_title ?? null,
            aiDescription: s.ai_description ?? null,
            cfg: s.cfg ? (typeof s.cfg === 'string' ? JSON.parse(s.cfg) : s.cfg) : null,
            step_url: s.step_url || s.url || "",
          }));

          const sorted = [...mappedSteps].sort(
            (a, b) => a.stepOrder - b.stepOrder
          );
          setSteps(sorted);
        }
      } catch (e) {
        applyDemoData();
      }
      setLoading(false);
    };
    load();
  }, [sessionId]);

  // PostMessage Handler for Editor
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      // Allow messages from any origin for demo purposes, or filter if needed
      if (!event.data || !event.data.type) return;

      const { type, payload } = event.data;

      if (type === 'PS_EDITOR_UPDATE') {
        console.log("Received update from editor:", payload);
        if (editingStep) {
          // Merge cfg and other fields correctly
          handleUpdateStep(editingStep.stepId, {
              ...payload,
              cfg: payload.cfg || editingStep.cfg, // Ensure cfg is updated
              primarySelector: payload.primarySelector,
              geometry: payload.geometry,
              screenshot: payload.screenshot,
              elementMeta: payload.elementMeta
          });
          // Close editor after update
          setEditorOpen(false);
        }
      } else if (type === 'PS_EDITOR_NEW_STEP') {
        console.log("Received new step from editor:", payload);
        
        const stepPayload = {
            session_id: sessionId || DEFAULT_SESSION_ID,
            step_order: steps.length + 1,
            primary_selector: payload.primarySelector,
            fallback_selectors: JSON.stringify(payload.fallbackSelectors || []),
            geometry_json: JSON.stringify(payload.geometry),
            element_meta: JSON.stringify(payload.elementMeta),
            screenshot_url: payload.screenshot,
            ai_title: payload.aiTitle || "New Step",
            ai_description: payload.aiDescription || "",
            cfg: JSON.stringify(payload.cfg),
            step_url: editorUrl
        };

        createOnScreenStep(stepPayload)
          .then((res: any) => {
             // Assuming API returns { success: true, data: createdStep }
             // If data is not returned, we might need to refetch or use payload
             const serverStep = res.data?.data; 
             
             if (serverStep) {
                 const newStep: ReviewStep = {
                      stepId: serverStep.id,
                      sessionId: serverStep.session_id,
                      stepOrder: serverStep.step_order,
                      primarySelector: serverStep.primary_selector,
                      fallbackSelectors: serverStep.fallback_selectors ? JSON.parse(serverStep.fallback_selectors) : [],
                      geometry: serverStep.geometry_json ? JSON.parse(serverStep.geometry_json) : null,
                      elementMeta: serverStep.element_meta ? JSON.parse(serverStep.element_meta) : null,
                      screenshot: serverStep.screenshot_url || "",
                      aiTitle: serverStep.ai_title || "New Step",
                      aiDescription: serverStep.ai_description || "",
                      cfg: serverStep.cfg ? JSON.parse(serverStep.cfg) : null,
                      step_url: serverStep.step_url || editorUrl
                 };
                 setSteps(prev => [...prev, newStep]);
             } else {
                 // Fallback if no data returned
                 const newStep: ReviewStep = {
                  ...payload,
                  stepId: uuidv4(),
                  sessionId: sessionId || DEFAULT_SESSION_ID,
                  stepOrder: steps.length + 1,
                  step_url: editorUrl
                };
                setSteps(prev => [...prev, newStep]);
             }
             setEditorOpen(false);
          })
          .catch((err: any) => {
              console.error("Failed to create step:", err);
              alert("Failed to create step. Please try again.");
          });
      } else if (type === 'PS_EDITOR_CLOSE') {
          setEditorOpen(false);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [editingStep, steps.length, sessionId, editorUrl]);

  const handleUpdateStep = (stepId: string, data: Partial<ReviewStep>) => {
    setSteps((prev) =>
      prev.map((s) => (s.stepId === stepId ? { ...s, ...data } : s))
    );
  };

  const handleDeleteStep = (stepId: string) => {
    if (confirm("Are you sure you want to delete this step?")) {
      setSteps((prev) => prev.filter((s) => s.stepId !== stepId));
    }
  };

  const handleAddStep = () => {
    const newStep: ReviewStep = {
      stepId: uuidv4(),
      sessionId: sessionId || DEFAULT_SESSION_ID,
      stepOrder: steps.length + 1,
      primarySelector: "",
      fallbackSelectors: [],
      geometry: {
        relativeX: 0,
        relativeY: 0,
        elementX: 0,
        elementY: 0,
        elementWidth: 0,
        elementHeight: 0,
        viewportWidth: 0,
        viewportHeight: 0,
        scrollY: 0,
      },
      elementMeta: {
        tag: "div",
        id: "",
        classList: [],
        text: "New Step",
        ariaLabel: "",
      },
      screenshot: "",
      aiTitle: "New Step",
      aiDescription: "Description",
      cfg: {
        selector_type: "css",
        primary_selector: "",
        fallback_selectors: [],
        confidence: 1,
      },
      step_url: sessionUrl
    };
    setSteps((prev) => [...prev, newStep]);
  };

  const handleEditInPreview = (step: ReviewStep) => {
    setEditingStep(step);
    setEditorUrl(step.step_url || sessionUrl);
    setEditorOpen(true);
  };

  const handleAddStepInPreview = () => {
    setEditingStep(null);
    setEditorUrl(sessionUrl);
    setEditorOpen(true);
  };

  const handleIframeLoad = (e: React.SyntheticEvent<HTMLIFrameElement>) => {
    const iframe = e.currentTarget;
    // Send Init Message to SDK inside iframe
    // Note: The SDK must be listening for 'PS_EDITOR_INIT'
    setTimeout(() => {
        if (editingStep) {
            iframe.contentWindow?.postMessage({
                type: 'PS_EDITOR_INIT',
                mode: 'edit',
                step: editingStep
            }, '*');
        } else {
            iframe.contentWindow?.postMessage({
                type: 'PS_EDITOR_INIT',
                mode: 'add'
            }, '*');
        }
    }, 1000); // Small delay to ensure SDK init
  };

  const handleMoveStep = (index: number, direction: 'up' | 'down') => {
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === steps.length - 1) return;

    const newSteps = [...steps];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    
    // Swap
    [newSteps[index], newSteps[targetIndex]] = [newSteps[targetIndex], newSteps[index]];
    
    // Update stepOrder
    newSteps.forEach((s, i) => {
        s.stepOrder = i + 1;
    });

    setSteps(newSteps);
  };

  const handleGenerateGuide = async () => {
    try {
      const payload = {
        sessionId: sessionId || DEFAULT_SESSION_ID,
        steps: steps.map((s, i) => ({ 
            stepId: s.stepId,
            stepOrder: i + 1,
            primarySelector: s.primarySelector,
            fallbackSelectors: s.fallbackSelectors,
            geometry: s.geometry,
            elementMeta: s.elementMeta,
            screenshot: s.screenshot,
            aiTitle: s.aiTitle,
            aiDescription: s.aiDescription,
            cfg: s.cfg ? (typeof s.cfg === 'object' ? JSON.stringify(s.cfg) : s.cfg) : null, 
            step_url: s.step_url || sessionUrl 
        })),
      };
      console.log("Saving Guide Payload:", JSON.stringify(payload, null, 2));
      const res = await fetch(`${API_BASE}/on-screen/update/session_by_id`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        alert("Guide updated successfully!");
      } else {
        alert("Failed to update guide.");
      }
    } catch (e) {
      console.error(e);
      alert("Error updating guide.");
    }
  };

  const handlePreviewStep = () => {
      // Find the iframe
      const iframe = document.querySelector('iframe');
      if (iframe && iframe.contentWindow && editingStep) {
          iframe.contentWindow.postMessage({
              type: 'PS_PREVIEW_STEP',
              step: editingStep
          }, '*');
      }
  };

  if (loading) {
    return (
      <div style={{ padding: 40, fontFamily: "ui-sans-serif, system-ui, sans-serif", textAlign: "center", color: "#64748b" }}>
        Loading session...
      </div>
    );
  }

  return (
    <div style={{ background: "#f8fafc", minHeight: "100vh", paddingBottom: 80 }}>
      <div style={{ maxWidth: 800, margin: "0 auto", padding: "40px 20px" }}>
        <SessionHeader
          title={title}
          description={description}
          url={sessionUrl}
          status={status}
          totalSteps={steps.length}
        />
        
        <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
          <DndContext 
            sensors={sensors} 
            collisionDetection={closestCenter} 
            onDragEnd={handleDragEnd}
          >
            <SortableContext 
              items={steps.map(s => s.stepId)} 
              strategy={verticalListSortingStrategy}
            >
              {steps.map((step, idx) => (
                <SortableStepCard 
                  key={step.stepId} 
                  step={step} 
                  index={idx} 
                  onUpdate={handleUpdateStep}
                  onDelete={handleDeleteStep}
                  onEditInPreview={handleEditInPreview}
                  onMoveUp={() => handleMoveStep(idx, 'up')}
                  onMoveDown={() => handleMoveStep(idx, 'down')}
                  isFirst={idx === 0}
                  isLast={idx === steps.length - 1}
                />
              ))}
            </SortableContext>
          </DndContext>
        </div>

        <div style={{ marginTop: 20, textAlign: "center", display: "flex", gap: 10, justifyContent: "center" }}>
          <button
            onClick={handleAddStepInPreview}
            style={{
               background: "#fff",
               color: "#0f172a",
               border: "1px solid #e2e8f0",
               padding: "12px 24px",
               borderRadius: 8,
               fontWeight: 600,
               fontSize: 14,
               cursor: "pointer",
               boxShadow: "0 1px 2px rgba(0,0,0,0.05)"
            }}
          >
            + Add Step
          </button>
             <button 
               onClick={handleGenerateGuide}
               style={{
                 background: "#0f172a",
                 color: "white",
                 border: "none",
                 padding: "12px 24px",
                 borderRadius: 8,
                 fontWeight: 600,
                 fontSize: 14,
                 cursor: "pointer",
                 boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.1)"
             }}>
                 Update Guide
             </button>
        </div>
      </div>

      {/* Editor Overlay */}
      {editorOpen && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(0,0,0,0.8)', zIndex: 1000, display: 'flex', flexDirection: 'column' }}>
            <div style={{ flex: 1, position: "relative", background: "#f1f5f9" }}>
               <iframe 
                   src={editorUrl} 
                   style={{ width: "100%", height: "100%", border: 'none', background: '#fff' }}
                   onLoad={handleIframeLoad}
                   allow="clipboard-write; clipboard-read; display-capture;" // Needed for some apps
               />
               
               {/* Floating Controls */}
               <div style={{ position: "absolute", bottom: 20, right: 20, display: "flex", gap: 12, zIndex: 2000 }}>
                   {editingStep && (
                       <button 
                         onClick={handlePreviewStep}
                         style={{
                           background: "#3b82f6",
                           color: "white",
                           border: "none",
                           borderRadius: 4,
                           padding: "10px 20px",
                           cursor: "pointer",
                           fontWeight: 600,
                           boxShadow: "0 4px 6px rgba(0,0,0,0.1)"
                         }}
                       >
                         Preview Step
                       </button>
                   )}
                   <button 
                     onClick={() => setEditorOpen(false)}
                     style={{
                       background: "#0f172a",
                       color: "white",
                       border: "none",
                       borderRadius: 4,
                       padding: "10px 20px",
                       cursor: "pointer",
                       fontWeight: 600,
                       boxShadow: "0 4px 6px rgba(0,0,0,0.1)"
                     }}
                   >
                     Back to Review
                   </button>
               </div>
            </div>
        </div>
      )}
    </div>
  );
};
