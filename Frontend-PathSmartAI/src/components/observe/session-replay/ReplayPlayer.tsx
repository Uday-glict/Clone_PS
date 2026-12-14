import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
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
  className?: string;
  events?: RrwebEvent[] | null;
  videoUrl?: string | null;
};

export const ReplayPlayer = forwardRef<ReplayPlayerHandle, Props>(function ReplayPlayer(
  { className, events, videoUrl },
  ref,
) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playerRef = useRef<RrwebPlayerInstance | null>(null);
  const replayerRef = useRef<RrwebReplayer | null>(null);
  const [mode, setMode] = useState<"rrweb" | "video" | "empty">("empty");

  const sortedEvents = useMemo(() => {
    if (!events || !Array.isArray(events) || events.length === 0) return [];
    return [...events].sort((a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0));
  }, [events]);

  useEffect(() => {
    if (sortedEvents.length > 0) {
      setMode("rrweb");
    } else if (videoUrl) {
      setMode("video");
    } else {
      setMode("empty");
    }
  }, [sortedEvents.length, videoUrl]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    if (mode !== "rrweb") {
      mount.replaceChildren();
      playerRef.current = null;
      replayerRef.current = null;
      return;
    }

    let isCancelled = false;

    const init = async () => {
      mount.replaceChildren();
      const mod: unknown = await import("rrweb-player");
      if (isCancelled) return;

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
    };

    init();

    return () => {
      isCancelled = true;
      mount.replaceChildren();
      playerRef.current = null;
      replayerRef.current = null;
    };
  }, [mode, sortedEvents]);

  useImperativeHandle(
    ref,
    () => ({
      seek: (timeOffsetMs: number) => {
        if (mode === "video" && videoRef.current) {
          videoRef.current.currentTime = Math.max(0, timeOffsetMs / 1000);
          return;
        }

        if (mode === "rrweb") {
          const player = playerRef.current;
          if (player && typeof player.goto === "function") {
            try {
              player.goto(timeOffsetMs, false);
            } catch {
              return;
            }
            return;
          }

          const replayer = replayerRef.current;
          if (!replayer) return;
          try {
            replayer.pause?.();
            if (typeof replayer.play === "function") {
              replayer.play(timeOffsetMs);
              replayer.pause?.();
              return;
            }
            if (typeof replayer.goto === "function") {
              replayer.goto(timeOffsetMs);
              return;
            }
          } catch {
            return;
          }
        }
      },
      play: () => {
        if (mode === "video" && videoRef.current) {
          void videoRef.current.play();
          return;
        }
        if (mode === "rrweb") {
          const player = playerRef.current;
          if (player && typeof player.play === "function") {
            try {
              player.play();
            } catch {
              return;
            }
            return;
          }

          const replayer = replayerRef.current;
          try {
            replayer?.play?.();
            return;
          } catch {
            return;
          }
        }
      },
      pause: () => {
        if (mode === "video" && videoRef.current) {
          videoRef.current.pause();
          return;
        }
        if (mode === "rrweb") {
          const player = playerRef.current;
          if (player && typeof player.pause === "function") {
            try {
              player.pause();
            } catch {
              return;
            }
            return;
          }

          const replayer = replayerRef.current;
          try {
            replayer?.pause?.();
            return;
          } catch {
            return;
          }
        }
      },
      setSpeed: (speed: number) => {
        if (mode === "video" && videoRef.current) {
          videoRef.current.playbackRate = speed;
          return;
        }
        if (mode === "rrweb") {
          const player = playerRef.current;
          if (player && typeof player.setSpeed === "function") {
            try {
              player.setSpeed(speed);
            } catch {
              return;
            }
            return;
          }

          const replayer = replayerRef.current;
          try {
            if (typeof replayer?.setConfig === "function") {
              replayer.setConfig({ speed });
            } else if (typeof replayer?.setSpeed === "function") {
              replayer.setSpeed(speed);
            }
          } catch {
            return;
          }
        }
      },
    }),
    [mode],
  );

  return (
    <div className={cn("w-full h-full", className)}>
      {mode === "video" ? (
        <video ref={videoRef} src={videoUrl ?? undefined} controls className="w-full h-full object-contain bg-black" />
      ) : mode === "rrweb" ? (
        <div ref={mountRef} className="w-full h-full bg-black" />
      ) : (
        <div className="w-full h-full bg-black flex items-center justify-center text-muted-foreground">
          No replay data found
        </div>
      )}
    </div>
  );
});
