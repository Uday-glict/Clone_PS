import React from "react";

type ErrItem = { id?: string; message?: string; level?: string; time_offset_ms?: number; timestamp_ms?: number; stack?: string };

type Props = {
  items: ErrItem[];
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

export function ErrorPanel({ items, onJump, className }: Props) {
  return (
    <div className={className}>
      <div className="space-y-2">
        {items.map((e, i) => {
          const t = e.time_offset_ms ?? e.timestamp_ms;
          const tone = (e.level ?? "error") === "warning" ? "text-yellow-500" : "text-destructive";
          return (
            <button
              key={e.id ?? `err-${i}`}
              type="button"
              className="w-full text-left p-2 rounded bg-muted/50 hover:bg-muted transition-colors"
              onClick={() => {
                if (typeof t === "number") onJump(Math.max(0, t));
              }}
            >
              <div className="flex items-center gap-2 text-xs mb-1">
                <span className={`font-medium ${tone}`}>{(e.level ?? "error").toUpperCase()}</span>
                <span className="text-muted-foreground">{fmt(t)}</span>
              </div>
              <div className="text-xs font-mono break-words">{e.message}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

