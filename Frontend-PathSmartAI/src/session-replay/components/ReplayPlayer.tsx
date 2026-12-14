import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import "rrweb-player/dist/style.css";

type RrwebEvent = { timestamp: number } & Record<string, unknown>;
type RrwebReplayer = {
  play?: (timeOffset?: number) => void;
  pause?: () => void;
  goto?: (timeOffset: number, play?: boolean) => void;
  setConfig?: (cfg: { speed?: number }) => void;
  setSpeed?: (speed: number) => void;
};
type RrwebPlayerInstance = {
  getReplayer?: () => RrwebReplayer;
  replayer?: RrwebReplayer;
  player?: { replayer?: RrwebReplayer };
  goto?: (timeOffset: number, play?: boolean) => void;
  setSpeed?: (speed: number) => void;
  play?: () => void;
  pause?: () => void;
};
type RrwebPlayerCtor = new (opts: { target: HTMLElement; props: Record<string, unknown> }) => RrwebPlayerInstance;

export type ReplayPlayerHandle = {
  seek: (timeOffsetMs: number) => void;
  play: () => void;
  pause: () => void;
  setSpeed: (speed: number) => void;
};

type Props = {
  events: RrwebEvent[];
  className?: string;
};

export const ReplayPlayer = forwardRef<ReplayPlayerHandle, Props>(function ReplayPlayer({ events, className }, ref) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<RrwebPlayerInstance | null>(null);
  const replayerRef = useRef<RrwebReplayer | null>(null);
  const [ready, setReady] = useState(false);

  const sortedEvents = useMemo(() => {
    return [...events].sort((a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0));
  }, [events]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    if (sortedEvents.length === 0) {
      mount.replaceChildren();
      playerRef.current = null;
      replayerRef.current = null;
      setReady(false);
      return;
    }
    let cancelled = false;
    const init = async () => {
      mount.replaceChildren();
      const mod: unknown = await import("rrweb-player");
      if (cancelled) return;
      const modObj = mod as { default?: unknown };
      const PlayerCtor: RrwebPlayerCtor | undefined =
        typeof modObj?.default === "function"
          ? (modObj.default as RrwebPlayerCtor)
          : typeof mod === "function"
            ? (mod as RrwebPlayerCtor)
            : undefined;
      if (!PlayerCtor) return;
      playerRef.current = new PlayerCtor({
        target: mount,
        props: {
          events: sortedEvents,
          autoPlay: false,
          showController: true,
          speedOption: [0.5, 1, 1.5, 2, 4],
        },
      });
      replayerRef.current =
        playerRef.current?.getReplayer?.() ??
        playerRef.current?.replayer ??
        playerRef.current?.player?.replayer ??
        null;
      setReady(true);
    };
    init();
    return () => {
      cancelled = true;
      mount.replaceChildren();
      playerRef.current = null;
      replayerRef.current = null;
      setReady(false);
    };
  }, [sortedEvents]);

  useImperativeHandle(
    ref,
    () => ({
      seek: (timeOffsetMs: number) => {
        const p = playerRef.current;
        if (p && typeof p.goto === "function") {
          try {
            p.goto(timeOffsetMs, false);
          } catch {
            return;
          }
          return;
        }
        const r = replayerRef.current;
        if (!r) return;
        try {
          r.pause?.();
          if (typeof r.play === "function") {
            r.play(timeOffsetMs);
            r.pause?.();
            return;
          }
          if (typeof r.goto === "function") {
            r.goto(timeOffsetMs, false);
          }
        } catch {
          return;
        }
      },
      play: () => {
        const p = playerRef.current;
        if (p && typeof p.play === "function") {
          try {
            p.play();
          } catch {
            return;
          }
          return;
        }
        const r = replayerRef.current;
        try {
          r?.play?.();
        } catch {
          return;
        }
      },
      pause: () => {
        const p = playerRef.current;
        if (p && typeof p.pause === "function") {
          try {
            p.pause();
          } catch {
            return;
          }
          return;
        }
        const r = replayerRef.current;
        try {
          r?.pause?.();
        } catch {
          return;
        }
      },
      setSpeed: (speed: number) => {
        const p = playerRef.current;
        if (p && typeof p.setSpeed === "function") {
          try {
            p.setSpeed(speed);
          } catch {
            return;
          }
          return;
        }
        const r = replayerRef.current;
        try {
          if (typeof r?.setConfig === "function") {
            r.setConfig({ speed });
          } else if (typeof r?.setSpeed === "function") {
            r.setSpeed(speed);
          }
        } catch {
          return;
        }
      },
    }),
    [],
  );

  return <div ref={mountRef} className={className} data-ready={ready ? "1" : "0"} />;
});

