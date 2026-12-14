import React from "react";

type Props = {
  title: string;
  description: string;
  url: string;
  status: string;
  totalSteps: number;
};

export const SessionHeader: React.FC<Props> = ({
  title,
  description,
  url,
  status,
  totalSteps,
}) => {
  return (
    <div
      style={{
        marginBottom: 32,
        fontFamily: "ui-sans-serif, system-ui, sans-serif",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8 }}>
         <h1 style={{ fontSize: 24, fontWeight: 700, color: "#0f172a", margin: 0 }}>
             {title || "New Workflow"}
         </h1>
         <span style={{ 
             background: "#dbeafe", 
             color: "#1e40af", 
             fontSize: 12, 
             fontWeight: 600, 
             padding: "2px 8px", 
             borderRadius: 12 
         }}>
             {status}
         </span>
      </div>
      
      {description && (
        <p style={{ marginTop: 4, marginBottom: 12, color: "#475569", fontSize: 15 }}>
          {description}
        </p>
      )}
      
      <div style={{ display: "flex", alignItems: "center", gap: 16, color: "#64748b", fontSize: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span>📍</span>
            <span style={{ maxWidth: 400, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {url}
            </span>
        </div>
        <div style={{ width: 4, height: 4, background: "#cbd5e1", borderRadius: "50%" }} />
        <div>
            {totalSteps} steps
        </div>
      </div>
    </div>
  );
};

