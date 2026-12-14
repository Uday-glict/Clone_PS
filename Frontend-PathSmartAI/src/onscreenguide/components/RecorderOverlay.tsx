import React from "react";
import { RecorderState } from "../hooks/useOnScreenRecorder";

type Props = {
  state: RecorderState;
  onStop: () => void;
};

export const RecorderOverlay: React.FC<Props> = ({ state, onStop }) => {
  if (!state.isRecording) return null;
  return (
    <>
      <div
        style={{
          position: "fixed",
          bottom: 16,
          left: "50%",
          transform: "translateX(-50%)",
          background: "rgba(220,38,38,0.95)",
          color: "#fff",
          padding: "8px 16px",
          borderRadius: 999,
          fontFamily: "system-ui, sans-serif",
          fontSize: 12,
          display: "flex",
          alignItems: "center",
          gap: 8,
          zIndex: 2147483647,
        }}
      >
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: "50%",
            background: "#fecaca",
            boxShadow: "0 0 8px rgba(254,226,226,0.9)",
          }}
        />
        <span>On-screen guide recording... (Ctrl+Alt+G to stop)</span>
      </div>
      <button
        type="button"
        onClick={onStop}
        style={{
          position: "fixed",
          top: 12,
          right: 12,
          background: "#111827",
          color: "#f9fafb",
          border: "none",
          borderRadius: 999,
          padding: "6px 12px",
          fontFamily: "system-ui, sans-serif",
          fontSize: 12,
          cursor: "pointer",
          zIndex: 2147483647,
          boxShadow: "0 2px 8px rgba(0,0,0,0.4)",
        }}
      >
        Stop Recording
      </button>
    </>
  );
};

