import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, Filter, Download } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { getSessions } from "@/services/sessionReplayApi";
import type { SessionReplayListItem } from "@/lib/session-replay/admin";

const fallbackSessions: SessionReplayListItem[] = [
  {
    id: "local-demo-1",
    user_email: "john@example.com",
    duration_ms: 5 * 60_000 + 23_000,
    has_errors: true,
    error_count: 2,
    device: "Desktop",
    browser: "Chrome",
  },
  {
    id: "local-demo-2",
    user_email: "sarah@example.com",
    duration_ms: 12 * 60_000 + 45_000,
    has_errors: false,
    error_count: 0,
    device: "Mobile",
    browser: "Safari",
  },
  {
    id: "local-demo-3",
    user_email: "mike@example.com",
    duration_ms: 8 * 60_000 + 12_000,
    has_errors: true,
    error_count: 1,
    device: "Tablet",
    browser: "Firefox",
  },
];

const formatDuration = (durationMs?: number) => {
  if (typeof durationMs !== "number" || Number.isNaN(durationMs)) return "—";
  const totalSeconds = Math.max(0, Math.floor(durationMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}m ${String(seconds).padStart(2, "0")}s`;
};

export default function Sessions() {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [projectId, setProjectId] = useState("49c0e345-49e0-4775-b2a2-de6e3892736a");
  const [userId, setUserId] = useState("49c0e345-49e0-4775-b2a2-de6e38927364");
  const [hasError, setHasError] = useState<boolean | undefined>(undefined);

  const productIdParam = projectId.trim() ? projectId.trim() : undefined;
  const userIdParam = userId.trim() ? userId.trim() : undefined;

  const { data: sessionsData, isLoading } = useQuery({
    queryKey: ["observe", "session-replay", "sessions", productIdParam, userIdParam],
    queryFn: async () => {
      try {
        const res = await getSessions(productIdParam, userIdParam, 1, 50);
        return res.sessions as SessionReplayListItem[];
      } catch {
        return fallbackSessions;
      }
    },
  });

  const sessions = useMemo(() => {
    const list = sessionsData ?? [];
    const query = q.trim().toLowerCase();
    const searched =
      query.length === 0
        ? list
        : list.filter((row) => {
            const id = String(row.id || "").toLowerCase();
            const user = String(row.user_email || row.user_id || "").toLowerCase();
            return id.includes(query) || user.includes(query);
          });
    if (typeof hasError === "boolean") return searched.filter((row) => (row.has_errors ?? false) === hasError);
    return searched;
  }, [hasError, q, sessionsData]);

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Sessions</h1>
          <p className="text-muted-foreground mt-1">
            View and filter user sessions across your application
          </p>
        </div>
        <Button variant="outline" className="border-accent text-accent hover:bg-accent/10">
          <Download className="mr-2 h-4 w-4" />
          Export
        </Button>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by user, email, or session ID..."
                className="pl-10"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className="border-accent text-accent hover:bg-accent/10">
                  <Filter className="mr-2 h-4 w-4" />
                  Filters
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-80">
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="sr-project">Project ID</Label>
                    <Input id="sr-project" value={projectId} onChange={(e) => setProjectId(e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="sr-user">User ID</Label>
                    <Input id="sr-user" value={userId} onChange={(e) => setUserId(e.target.value)} />
                  </div>
                  <div className="flex items-center justify-between">
                    <Label htmlFor="sr-has-error">Has error</Label>
                    <Switch
                      id="sr-has-error"
                      checked={hasError === true}
                      onCheckedChange={(checked) => setHasError(checked ? true : undefined)}
                    />
                  </div>
                </div>
              </PopoverContent>
            </Popover>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="text-sm text-muted-foreground p-6 text-center">Loading sessions…</div>
          ) : sessions.length === 0 ? (
            <div className="text-sm text-muted-foreground p-6 text-center">No sessions found.</div>
          ) : (
            <div className="space-y-2">
              {(sessions ?? []).map((session) => (
                <div
                  key={session.id}
                  className="flex items-center justify-between p-4 rounded-lg bg-muted/50 hover:bg-muted transition-colors cursor-pointer"
                  onClick={() => navigate(`/observe/replays/${session.id}`)}
                >
                  <div className="flex-1">
                    <div className="font-medium">{session.user_email || session.user_id || "Unknown user"}</div>
                    <div className="text-sm text-muted-foreground">
                      {session.device || "—"} • {session.browser || "—"}
                    </div>
                  </div>
                  <div className="flex items-center gap-6 text-sm">
                    <div>
                      <div className="font-medium">{formatDuration(session.duration_ms)}</div>
                      <div className="text-muted-foreground">Duration</div>
                    </div>
                    <div>
                      <div className={session.has_errors ? "font-medium text-destructive" : "font-medium text-muted-foreground"}>
                        {session.error_count ?? 0}
                      </div>
                      <div className="text-muted-foreground">Errors</div>
                    </div>
                    <div className="text-muted-foreground">{session.last_activity_at || session.started_at || "—"}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
