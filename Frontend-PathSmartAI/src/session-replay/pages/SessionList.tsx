import React, { useMemo, useState } from "react";
import { useSessions } from "../hooks/useSessionReplay";

type Props = {
  productId: string;
  onOpenReplay?: (sessionId: string) => void;
};

export default function SessionList({ productId, onOpenReplay }: Props) {
  const { data, isLoading } = useSessions(productId);
  const rows = useMemo(() => data ?? [], [data]);
  const [q, setQ] = useState("");
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return rows;
    return rows.filter((r: any) => {
      const a = String(r.sessionId || r.id || "").toLowerCase();
      const b = String(r.userId || "").toLowerCase();
      return a.includes(s) || b.includes(s);
    });
  }, [q, rows]);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by session or user"
          className="border rounded px-3 py-2 w-full"
        />
      </div>
      <div className="overflow-auto border rounded">
        <table className="w-full text-sm">
          <thead className="bg-muted/50">
            <tr>
              <th className="text-left p-2">Session ID</th>
              <th className="text-left p-2">User ID</th>
              <th className="text-left p-2">Start Time</th>
              <th className="text-left p-2">Has Error</th>
              <th className="text-right p-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={5} className="p-4 text-center text-muted-foreground">
                  Loading...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-4 text-center text-muted-foreground">
                  No sessions
                </td>
              </tr>
            ) : (
              filtered.map((r: any) => {
                const id = r.sessionId || r.id;
                return (
                  <tr key={id} className="border-t">
                    <td className="p-2">{id}</td>
                    <td className="p-2">{r.userId || "—"}</td>
                    <td className="p-2">{r.startTime || "—"}</td>
                    <td className="p-2">{String(r.hasError ?? false)}</td>
                    <td className="p-2 text-right">
                      <button
                        type="button"
                        className="px-3 py-1 border rounded hover:bg-accent"
                        onClick={() => onOpenReplay?.(id)}
                      >
                        Replay
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

