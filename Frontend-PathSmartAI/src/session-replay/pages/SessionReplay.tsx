import React, { useMemo, useRef, useState } from "react";
import { useSessionMeta, useSessionReplayData } from "../hooks/useSessionReplay";
import { ReplayPlayer, type ReplayPlayerHandle } from "../components/ReplayPlayer";
import { ConsolePanel } from "../components/ConsolePanel";
import { NetworkPanel } from "../components/NetworkPanel";
import { ErrorPanel } from "../components/ErrorPanel";

type Props = {
  sessionId: string;
};

export default function SessionReplay({ sessionId }: Props) {
  const { data: meta } = useSessionMeta(sessionId);
  const { data } = useSessionReplayData(sessionId);
  const [speed, setSpeed] = useState(1);
  const playerRef = useRef<ReplayPlayerHandle | null>(null);
  const events = useMemo(() => data?.events ?? [], [data]);
  const logs = useMemo(() => data?.console ?? [], [data]);
  const network = useMemo(() => data?.network ?? [], [data]);
  const errors = useMemo(() => data?.errors ?? [], [data]);

  return (
    <div className="grid grid-cols-3 gap-6">
      <div className="col-span-2 space-y-4">
        <div className="border rounded overflow-hidden">
          <div className="aspect-video bg-black">
            <ReplayPlayer ref={playerRef} events={events as any[]} className="w-full h-full" />
          </div>
          <div className="p-3 border-t flex items-center gap-3">
            <button
              type="button"
              className="px-3 py-1 border rounded"
              onClick={() => playerRef.current?.play()}
            >
              Play
            </button>
            <button
              type="button"
              className="px-3 py-1 border rounded"
              onClick={() => playerRef.current?.pause()}
            >
              Pause
            </button>
            <select
              className="border rounded px-2 py-1"
              value={String(speed)}
              onChange={(e) => {
                const v = Number(e.target.value);
                setSpeed(v);
                playerRef.current?.setSpeed(v);
              }}
            >
              <option value="0.5">0.5x</option>
              <option value="1">1x</option>
              <option value="1.5">1.5x</option>
              <option value="2">2x</option>
              <option value="4">4x</option>
            </select>
          </div>
        </div>
        <div className="border rounded p-3 text-sm">
          <div className="flex items-center gap-4">
            <div>Session: {String((meta as any)?.sessionId ?? sessionId)}</div>
            <div>Errors: {errors.length}</div>
            <div>Events: {events.length}</div>
          </div>
        </div>
      </div>
      <div className="space-y-4">
        <div className="border rounded p-3">
          <div className="font-medium mb-2 text-sm">Errors</div>
          <ErrorPanel
            items={(errors as any[]) ?? []}
            onJump={(ms) => {
              playerRef.current?.seek(ms);
            }}
          />
        </div>
        <div className="border rounded p-3">
          <div className="font-medium mb-2 text-sm">Console</div>
          <ConsolePanel
            logs={(logs as any[]) ?? []}
            onJump={(ms) => {
              playerRef.current?.seek(ms);
            }}
          />
        </div>
        <div className="border rounded p-3">
          <div className="font-medium mb-2 text-sm">Network</div>
          <NetworkPanel
            items={(network as any[]) ?? []}
            onJump={(ms) => {
              playerRef.current?.seek(ms);
            }}
          />
        </div>
      </div>
    </div>
  );
}
