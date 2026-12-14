import React from "react";

type NetItem = {
  id?: string;
  method?: string;
  url?: string;
  status?: number;
  duration_ms?: number;
  time_offset_ms?: number;
  timestamp_ms?: number;
};

type Props = {
  items: NetItem[];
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

export function NetworkPanel({ items, onJump, className }: Props) {
  return (
    <div className={className}>
      <div className="space-y-2">
        {items.map((n, i) => {
          const t = n.time_offset_ms ?? n.timestamp_ms;
          return (
            <button
              key={n.id ?? `net-${i}`}
              type="button"
              className="w-full text-left p-2 rounded bg-muted/50 hover:bg-muted transition-colors"
              onClick={() => {
                if (typeof t === "number") onJump(Math.max(0, t));
              }}
            >
              <div className="flex items-center gap-2 text-xs mb-1">
                <span className="font-medium text-muted-foreground">{n.method || "GET"}</span>
                <span className="text-muted-foreground">{fmt(t)}</span>
                {typeof n.status === "number" ? <span className="text-muted-foreground">{n.status}</span> : null}
                {typeof n.duration_ms === "number" ? (
                  <span className="text-muted-foreground">{Math.round(n.duration_ms)}ms</span>
                ) : null}
              </div>
              <div className="text-xs font-mono break-words">{n.url}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

