import { useCallback, useEffect, useRef, useState } from "react";
import { captureClick } from "../utils/captureClick";
import { captureClickScreenshot } from "../utils/screenshotUtils";
import { v4 as uuidv4 } from 'uuid';
import { API_BASE_URL } from "@/config/env";

const API_BASE =
  (window as any).__ONSCREEN_API_BASE__ || API_BASE_URL;

export type RecorderState = {
  isRecording: boolean;
  sessionId: string | null;
  startUrl: string | null;
};

export type UseOnScreenRecorder = {
  state: RecorderState;
  stopRecording: () => void;
};

export function useOnScreenRecorder(): UseOnScreenRecorder {
  const [isRecording, setIsRecording] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [startUrl, setStartUrl] = useState<string | null>(null);
  const stepCounterRef = useRef(0);
  const isRecordingRef = useRef(false);

  useEffect(() => {
    isRecordingRef.current = isRecording;
  }, [isRecording]);

  const startSession = useCallback(async () => {
    if (isRecordingRef.current) return;
    const id = uuidv4();
    const url = window.location.href;
    // const userId = localStorage.getItem("auth_user_id") || "anonymous";
    const userId = "f65bc1a3-bacf-4600-a541-28edea8c2703"; // Dummy user ID as requested
    const payload = {
      sessionId: id,
      userId,
      startUrl: url,
    };
    try {
      const res = await fetch(`${API_BASE}/on-screen/session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      console.log("OnScreen START SESSION", { payload, response: json });
      if (!res.ok || !json?.success) {
        alert("Start session API did not confirm success.");
      }
    } catch (e) {
      console.error("OnScreen START SESSION error", e);
      alert("Start session API call failed.");
    }
    stepCounterRef.current = 0;
    setSessionId(id);
    setStartUrl(url);
    setIsRecording(true);
  }, []);

  const completeSession = useCallback(async () => {
    if (!sessionId) return;
    const payload = { sessionId };
    try {
      const res = await fetch(`${API_BASE}/on-screen/session/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      console.log("OnScreen COMPLETE SESSION", { payload, response: json });
      if (!res.ok || !json?.success) {
        alert("Complete session API did not confirm success.");
      }
    } catch (e) {
      console.error("OnScreen COMPLETE SESSION error", e);
      alert("Complete session API call failed.");
    }
    const baseAdmin = `${window.location.origin}/pathsmart-admin`;
    window.location.href = `${baseAdmin}/on-screen/session/${sessionId}/review`;
  }, [sessionId]);

  const stopRecording = useCallback(() => {
    if (!isRecordingRef.current) return;
    setIsRecording(false);
  }, []);

  const handleClick = useCallback(
    async (event: MouseEvent) => {
      if (!isRecordingRef.current || !sessionId) return;
      const captured = captureClick(event);
      if (!captured) return;

      const stepId = uuidv4();
      const stepOrder = ++stepCounterRef.current;

      const screenshot = await captureClickScreenshot({
        x: captured.geometry.elementX,
        y: captured.geometry.elementY,
        width: captured.geometry.elementWidth,
        height: captured.geometry.elementHeight,
      });

      const payload = {
        stepId,
        sessionId,
        stepOrder,
        primarySelector: captured.primarySelector,
        fallbackSelectors: captured.fallbackSelectors,
        geometry: captured.geometry,
        elementMeta: captured.elementMeta,
        screenshot,
        aiTitle: null,
        aiDescription: null,
        cfg: {
          selector_type: "css",
          primary_selector: captured.primarySelector,
          fallback_selectors: captured.fallbackSelectors,
          confidence: 0.7,
        },
      };

      try {
        const res = await fetch(`${API_BASE}/on-screen/session/step`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = await res.json().catch(() => null);
        console.log("OnScreen STEP", { payload, response: json });
        if (!res.ok || !json?.success) {
          alert("Step API did not confirm success.");
        }
      } catch (e) {
        console.error("OnScreen STEP error", e);
        alert("Step API call failed.");
      }
    },
    [sessionId]
  );

  useEffect(() => {
    if (!isRecording) return;

    const clickListener = (event: MouseEvent) => {
      handleClick(event);
    };

    document.addEventListener("click", clickListener, true);

    return () => {
      document.removeEventListener("click", clickListener, true);
    };
  }, [isRecording, handleClick]);

  useEffect(() => {
    const keyListener = (event: KeyboardEvent) => {
      if (
        event.ctrlKey &&
        event.altKey &&
        (event.code === "KeyG" || event.key === "g" || event.key === "G")
      ) {
        event.preventDefault();
        if (isRecordingRef.current) {
          stopRecording();
        } else {
          startSession();
        }
      }
    };

    window.addEventListener("keydown", keyListener);
    return () => {
      window.removeEventListener("keydown", keyListener);
    };
  }, [startSession, stopRecording]);

  useEffect(() => {
    if (!isRecording && sessionId) {
      completeSession();
    }
  }, [isRecording, sessionId, completeSession]);

  return {
    state: { isRecording, sessionId, startUrl },
    stopRecording,
  };
}
