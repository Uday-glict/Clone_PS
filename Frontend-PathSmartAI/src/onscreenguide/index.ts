import React from "react";
import { useOnScreenRecorder } from "./hooks/useOnScreenRecorder";
import { RecorderOverlay } from "./components/RecorderOverlay";

export const OnScreenGuideBuilder: React.FC = () => {
  const { state, stopRecording } = useOnScreenRecorder();
  return React.createElement(RecorderOverlay, { state, onStop: stopRecording });
};

export { SessionReview } from "./pages/SessionReview";
export { useOnScreenRecorder } from "./hooks/useOnScreenRecorder";
export { RecorderOverlay } from "./components/RecorderOverlay";
