import React from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import type { SessionReplayConsoleItem, SessionReplayErrorItem, SessionReplayNetworkItem } from "@/lib/session-replay/admin";

type Props = {
  className?: string;
  errors: SessionReplayErrorItem[];
  consoleLogs: SessionReplayConsoleItem[];
  network: SessionReplayNetworkItem[];
  onJumpToTimeOffsetMs: (ms: number) => void;
};

const formatMs = (ms?: number) => {
  if (typeof ms !== "number" || Number.isNaN(ms)) return "";
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
};

export function ReplayPanels({ className, errors, consoleLogs, network, onJumpToTimeOffsetMs }: Props) {
  return (
    <div className={cn(className)}>
      <Tabs defaultValue="errors">
        <TabsList className="w-full">
          <TabsTrigger value="errors" className="flex-1">
            Errors{errors.length ? ` (${errors.length})` : ""}
          </TabsTrigger>
          <TabsTrigger value="console" className="flex-1">
            Console{consoleLogs.length ? ` (${consoleLogs.length})` : ""}
          </TabsTrigger>
          <TabsTrigger value="network" className="flex-1">
            Network{network.length ? ` (${network.length})` : ""}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="errors" className="mt-4 space-y-2">
          {errors.length === 0 ? (
            <div className="text-sm text-muted-foreground text-center p-4">No errors</div>
          ) : (
            errors.map((e) => {
              const t = e.time_offset_ms ?? e.timestamp_ms;
              return (
                <button
                  key={e.id}
                  type="button"
                  className="w-full text-left p-2 rounded bg-muted/50 hover:bg-muted transition-colors"
                  onClick={() => {
                    if (typeof t === "number") onJumpToTimeOffsetMs(Math.max(0, t));
                  }}
                >
                  <div className="flex items-center gap-2 text-xs mb-1">
                    <span className={cn("font-medium", (e.level ?? "error") === "warning" ? "text-warning" : "text-destructive")}>
                      {(e.level ?? "error").toUpperCase()}
                    </span>
                    <span className="text-muted-foreground">{formatMs(t)}</span>
                  </div>
                  <div className="text-xs font-mono break-words">{e.message}</div>
                </button>
              );
            })
          )}
        </TabsContent>

        <TabsContent value="console" className="mt-4 space-y-2">
          {consoleLogs.length === 0 ? (
            <div className="text-sm text-muted-foreground text-center p-4">No console logs</div>
          ) : (
            consoleLogs.map((log) => {
              const t = log.time_offset_ms ?? log.timestamp_ms;
              const tone =
                log.level === "error" ? "text-destructive" : log.level === "warn" ? "text-warning" : "text-muted-foreground";
              return (
                <button
                  key={log.id}
                  type="button"
                  className="w-full text-left p-2 rounded bg-muted/50 hover:bg-muted transition-colors"
                  onClick={() => {
                    if (typeof t === "number") onJumpToTimeOffsetMs(Math.max(0, t));
                  }}
                >
                  <div className="flex items-center gap-2 text-xs mb-1">
                    <span className={cn("font-medium", tone)}>{log.level.toUpperCase()}</span>
                    <span className="text-muted-foreground">{formatMs(t)}</span>
                  </div>
                  <div className="text-xs font-mono break-words">{log.message}</div>
                </button>
              );
            })
          )}
        </TabsContent>

        <TabsContent value="network" className="mt-4 space-y-2">
          {network.length === 0 ? (
            <div className="text-sm text-muted-foreground text-center p-4">No network data</div>
          ) : (
            network.map((n) => {
              const t = n.time_offset_ms ?? n.timestamp_ms;
              return (
                <button
                  key={n.id}
                  type="button"
                  className="w-full text-left p-2 rounded bg-muted/50 hover:bg-muted transition-colors"
                  onClick={() => {
                    if (typeof t === "number") onJumpToTimeOffsetMs(Math.max(0, t));
                  }}
                >
                  <div className="flex items-center gap-2 text-xs mb-1">
                    <span className="font-medium text-muted-foreground">{n.method}</span>
                    <span className="text-muted-foreground">{formatMs(t)}</span>
                    {typeof n.status === "number" ? <span className="text-muted-foreground">{n.status}</span> : null}
                    {typeof n.duration_ms === "number" ? (
                      <span className="text-muted-foreground">{Math.round(n.duration_ms)}ms</span>
                    ) : null}
                  </div>
                  <div className="text-xs font-mono break-words">{n.url}</div>
                </button>
              );
            })
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

