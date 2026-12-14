import React, { useState } from "react";
import { Geometry } from "../utils/captureClick";

export type ReviewStep = {
  stepId: string;
  sessionId: string;
  stepOrder: number;
  primarySelector: string;
  fallbackSelectors: string[];
  geometry: Geometry;
  elementMeta: {
    tag: string;
    id: string;
    classList: string[];
    text: string;
    ariaLabel: string;
  };
  screenshot: string;
  aiTitle: string | null;
  aiDescription: string | null;
  step_url?: string;
  cfg?: {
    selector_type: string;
    primary_selector: string;
    fallback_selectors: string[];
    confidence: number;
  };
};

type Props = {
  step: ReviewStep;
  index: number;
  onUpdate: (stepId: string, data: Partial<ReviewStep>) => void;
  onDelete: (stepId: string) => void;
  onEditInPreview?: (step: ReviewStep) => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  isFirst?: boolean;
  isLast?: boolean;
  dragHandleProps?: any;
};

export const StepCard: React.FC<Props> = ({ step, index, onUpdate, onDelete, onEditInPreview, onMoveUp, onMoveDown, isFirst, isLast, dragHandleProps }) => {
  const [title, setTitle] = useState(step.aiTitle || `Click ${step.elementMeta.text || step.elementMeta.tag}`);
  const [description, setDescription] = useState(step.aiDescription || "");
  const [selector, setSelector] = useState(step.cfg?.primary_selector || step.primarySelector || "");
  const [showGeometry, setShowGeometry] = useState(false);
  const [geometry, setGeometry] = useState(step.geometry);

  // Sync state with props when step updates (e.g. from editor)
  React.useEffect(() => {
    setTitle(step.aiTitle || `Click ${step.elementMeta.text || step.elementMeta.tag}`);
    setDescription(step.aiDescription || "");
    setSelector(step.cfg?.primary_selector || step.primarySelector || "");
    setGeometry(step.geometry);
  }, [step]);

  const handleBlur = () => {
    onUpdate(step.stepId, {
      aiTitle: title,
      aiDescription: description,
      geometry,
      cfg: {
        ...(step.cfg || {
          selector_type: "css",
          fallback_selectors: step.fallbackSelectors || [],
          confidence: 0.7
        }),
        primary_selector: selector
      }
    });
  };

  const renderHighlight = () => {
    // use local geometry state for immediate feedback
    const { elementX, elementY, elementWidth, elementHeight, imgWidth, imgHeight, imgScale } = geometry;
    if (
      typeof elementX !== "number" ||
      typeof elementY !== "number" ||
      !imgWidth ||
      !imgHeight
    ) {
      return null;
    }

    const scale = imgScale || 1;
    const x = elementX * scale;
    const y = elementY * scale;
    const w = elementWidth * scale;
    const h = elementHeight * scale;

    const left = (x / imgWidth) * 100;
    const top = (y / imgHeight) * 100;
    const width = (w / imgWidth) * 100;
    const height = (h / imgHeight) * 100;

    return (
      <div
        style={{
          position: "absolute",
          left: `${left}%`,
          top: `${top}%`,
          width: `${width}%`,
          height: `${height}%`,
          border: "3px solid #f97316",
          background: "rgba(249, 115, 22, 0.2)",
          boxShadow: "0 0 0 1px rgba(255,255,255,0.3), 0 4px 6px rgba(0,0,0,0.1)",
          borderRadius: 4,
          pointerEvents: "none",
          zIndex: 10,
        }}
      />
    );
  };

  return (
    <div
      style={{
        background: "#fff",
        border: "1px solid #e2e8f0",
        borderRadius: 12,
        padding: 24,
        marginBottom: 24,
        fontFamily: "ui-sans-serif, system-ui, sans-serif",
        boxShadow: "0 1px 3px rgba(0,0,0,0.05)"
      }}
    >
      <div style={{ display: "flex", alignItems: "flex-start", gap: 16, marginBottom: 16 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "center" }}>
          {dragHandleProps && (
            <div {...dragHandleProps} style={{ cursor: 'grab', color: '#94a3b8', marginBottom: 2, display: 'flex', padding: 2 }} title="Drag to reorder">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="9" cy="12" r="1" />
                <circle cx="9" cy="5" r="1" />
                <circle cx="9" cy="19" r="1" />
                <circle cx="15" cy="12" r="1" />
                <circle cx="15" cy="5" r="1" />
                <circle cx="15" cy="19" r="1" />
              </svg>
            </div>
          )}
          <div
            style={{
              background: "#f1f5f9",
              color: "#64748b",
              fontWeight: 600,
              fontSize: 14,
              height: 32,
              width: 32,
              borderRadius: "50%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0
            }}
          >
            {index + 1}
          </div>
          {onMoveUp && (
            <button
              onClick={onMoveUp}
              disabled={isFirst}
              style={{
                background: "transparent",
                border: "none",
                cursor: isFirst ? "default" : "pointer",
                color: isFirst ? "#cbd5e1" : "#64748b",
                padding: 0,
                display: "flex"
              }}
              title="Move Up"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 15l-6-6-6 6"/>
              </svg>
            </button>
          )}
          {onMoveDown && (
            <button
              onClick={onMoveDown}
              disabled={isLast}
              style={{
                background: "transparent",
                border: "none",
                cursor: isLast ? "default" : "pointer",
                color: isLast ? "#cbd5e1" : "#64748b",
                padding: 0,
                display: "flex"
              }}
              title="Move Down"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 9l6 6 6-6"/>
              </svg>
            </button>
          )}
        </div>
        <div style={{ flex: 1 }}>
           <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={handleBlur}
            placeholder="Action Title"
            style={{
              width: "100%",
              fontSize: 18,
              fontWeight: 600,
              color: "#0f172a",
              border: "none",
              background: "transparent",
              marginBottom: 8,
              outline: "none"
            }}
          />
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onBlur={handleBlur}
            placeholder="Add a description..."
            rows={2}
            style={{
              width: "100%",
              fontSize: 14,
              color: "#475569",
              border: "none",
              background: "transparent",
              resize: "none",
              outline: "none",
              fontFamily: "inherit"
            }}
          />
          <div style={{ marginTop: 8 }}>
            <label style={{ fontSize: 12, fontWeight: 600, color: "#64748b", display: "block", marginBottom: 4 }}>
              Selector (CFG)
            </label>
            <input
              value={selector}
              onChange={(e) => setSelector(e.target.value)}
              onBlur={handleBlur}
              placeholder="CSS Selector"
              style={{
                width: "100%",
                padding: "6px 8px",
                fontSize: 12,
                fontFamily: "monospace",
                border: "1px solid #e2e8f0",
                borderRadius: 4,
                color: "#334155"
              }}
             />
           </div>
           
           <div style={{ marginTop: 12, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ fontSize: 12, color: "#64748b", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "60%" }}>
                {step.step_url && (
                  <span title={step.step_url}>
                    🔗 {step.step_url}
                  </span>
                )}
              </div>
              {onEditInPreview && (
                <button
                  onClick={() => onEditInPreview(step)}
                  style={{
                    background: "#e0f2fe",
                    color: "#0284c7",
                    border: "none",
                    borderRadius: 4,
                    padding: "6px 12px",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: "pointer"
                  }}
                >
                  Update / Edit
                </button>
              )}
           </div>

           <div style={{ marginTop: 8 }}>
             <button
                onClick={() => setShowGeometry(!showGeometry)}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#64748b",
                  fontSize: 12,
                  cursor: "pointer",
                  textDecoration: "underline",
                  padding: 0
                }}
             >
               {showGeometry ? "Hide Highlight Controls" : "Adjust Highlight"}
             </button>
             
             {showGeometry && (
               <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 8 }}>
                 <div>
                   <label style={{ fontSize: 10, color: "#94a3b8" }}>X</label>
                   <input
                      type="number"
                      value={geometry.elementX}
                      onChange={(e) => setGeometry({ ...geometry, elementX: Number(e.target.value) })}
                      onBlur={handleBlur}
                      style={{ width: "100%", fontSize: 12, padding: 4, border: "1px solid #e2e8f0", borderRadius: 4 }}
                   />
                 </div>
                 <div>
                   <label style={{ fontSize: 10, color: "#94a3b8" }}>Y</label>
                   <input
                      type="number"
                      value={geometry.elementY}
                      onChange={(e) => setGeometry({ ...geometry, elementY: Number(e.target.value) })}
                      onBlur={handleBlur}
                      style={{ width: "100%", fontSize: 12, padding: 4, border: "1px solid #e2e8f0", borderRadius: 4 }}
                   />
                 </div>
                 <div>
                   <label style={{ fontSize: 10, color: "#94a3b8" }}>Width</label>
                   <input
                      type="number"
                      value={geometry.elementWidth}
                      onChange={(e) => setGeometry({ ...geometry, elementWidth: Number(e.target.value) })}
                      onBlur={handleBlur}
                      style={{ width: "100%", fontSize: 12, padding: 4, border: "1px solid #e2e8f0", borderRadius: 4 }}
                   />
                 </div>
                 <div>
                   <label style={{ fontSize: 10, color: "#94a3b8" }}>Height</label>
                   <input
                      type="number"
                      value={geometry.elementHeight}
                      onChange={(e) => setGeometry({ ...geometry, elementHeight: Number(e.target.value) })}
                      onBlur={handleBlur}
                      style={{ width: "100%", fontSize: 12, padding: 4, border: "1px solid #e2e8f0", borderRadius: 4 }}
                   />
                 </div>
               </div>
             )}
           </div>
         </div>
         <button
          onClick={() => onDelete(step.stepId)}
          style={{
            background: "transparent",
            border: "none",
            color: "#ef4444",
            cursor: "pointer",
            padding: 4,
            display: "flex",
            alignItems: "center",
            justifyContent: "center"
          }}
          title="Delete Step"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 6h18"></path>
            <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path>
            <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path>
          </svg>
        </button>
      </div>

      <div style={{ 
        marginTop: 16, 
        border: "1px solid #e2e8f0", 
        borderRadius: 8, 
        overflow: "hidden",
        background: "#f8fafc",
        position: "relative"
      }}>
        <div style={{ maxHeight: 500, overflow: "auto", position: "relative" }}>
          {step.screenshot ? (
            <>
              <img
                src={step.screenshot}
                alt={`Step ${index + 1}`}
                style={{
                  width: "100%",
                  display: "block",
                  objectFit: "contain"
                }}
              />
              {renderHighlight()}
            </>
          ) : (
            <div style={{ 
              padding: 40, 
              textAlign: "center", 
              color: "#94a3b8",
              fontStyle: "italic",
              background: "#f1f5f9"
            }}>
              No screenshot available
            </div>
          )}
        </div>
      </div>

      <div
        style={{
          marginTop: 16,
          padding: 12,
          background: "#f8fafc",
          borderRadius: 6,
          fontSize: 11,
          color: "#94a3b8",
          fontFamily: "monospace"
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", cursor: "pointer" }} onClick={(e) => {
             const target = e.currentTarget.nextElementSibling as HTMLElement;
             if (target) target.style.display = target.style.display === "none" ? "block" : "none";
        }}>
           <span>Technical Details (Click to toggle)</span>
           <span>{step.primarySelector}</span>
        </div>
        <div style={{ display: "none", marginTop: 8 }}>
            <div><strong>Tag:</strong> {step.elementMeta.tag}</div>
            <div><strong>Text:</strong> {step.elementMeta.text}</div>
            <div><strong>Classes:</strong> {step.elementMeta.classList.join(".")}</div>
            <div><strong>Selector:</strong> {step.primarySelector}</div>
        </div>
      </div>
    </div>
  );
};

