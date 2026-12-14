import React from "react";

type LogItem = { id?: string; level?: string; message?: string; time_offset_ms?: number; timestamp_ms?: number };

type Props = {
  logs: LogItem[];
  onJump: (ms: number) => void;
  className?: string;
};

const fmt = (ms?: number) => {
  if (typeof ms !== "number") return "";
  const s = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
};

export function ConsolePanel({ logs, onJump, className }: Props) {
  return (
    <div className={className}>
      <div className="space-y-2">
        {logs.map((l, i) => {
          const t = l.time_offset_ms ?? l.timestamp_ms;
          const tone =
            l.level === "error" ? "text-destructive" : l.level === "warn" ? "text-yellow-500" : "text-muted-foreground";
          return (
            <button
              key={l.id ?? `log-${i}`}
              type="button"
              className="w-full text-left p-2 rounded bg-muted/50 hover:bg-muted transition-colors"
              onClick={() => {
                if (typeof t === "number") onJump(Math.max(0, t));
              }}
            >
              <div className="flex items-center gap-2 text-xs mb-1">
                <span className={`font-medium ${tone}`}>{(l.level ?? "log").toUpperCase()}</span>
                <span className="text-muted-foreground">{fmt(t)}</span>
              </div>
              <div className="text-xs font-mono break-words">{l.message}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

