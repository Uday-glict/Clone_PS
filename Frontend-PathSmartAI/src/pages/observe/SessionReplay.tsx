import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Play, Pause, Video } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { getSessionVideo } from "@/lib/session-replay/storage";
import { useQuery } from "@tanstack/react-query";
import {
  getReplayVideoUrl,
  type SessionReplayConsoleItem,
  type SessionReplayErrorItem,
  type SessionReplayNetworkItem,
} from "@/lib/session-replay/admin";
import { ReplayPlayer, type ReplayPlayerHandle } from "@/components/observe/session-replay/ReplayPlayer";
import { ReplayPanels } from "@/components/observe/session-replay/ReplayPanels";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getSessionReplay } from "@/services/sessionReplayApi";

export default function SessionReplay() {
  type RrwebEvent = { timestamp: number } & Record<string, unknown>;

  const { id } = useParams();
  const [isPlaying, setIsPlaying] = useState(false);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoLoading, setVideoLoading] = useState(true);
  const [speed, setSpeed] = useState("1");
  const playerRef = useRef<ReplayPlayerHandle | null>(null);

  useEffect(() => {
    const loadVideo = async () => {
      if (id) {
        try {
          try {
            const url = await getReplayVideoUrl(id);
            setVideoUrl(url);
          } catch {
            const blob = await getSessionVideo(id);
            if (blob) {
              setVideoUrl(URL.createObjectURL(blob));
            }
          }
        } catch (e) {
          console.error("Failed to load video", e);
        } finally {
          setVideoLoading(false);
        }
        return;
      }
      setVideoLoading(false);
    };
    loadVideo();
  }, [id]);

  useEffect(() => {
    return () => {
      if (videoUrl && videoUrl.startsWith("blob:")) {
        URL.revokeObjectURL(videoUrl);
      }
    };
  }, [videoUrl]);

  useEffect(() => {
    if (!playerRef.current) return;
    playerRef.current.setSpeed(Number(speed));
  }, [speed]);

  const sessionId = id ?? "";

  const { data: replay, isLoading: replayLoading } = useQuery({
    queryKey: ["observe", "session-replay", "detail", sessionId],
    enabled: !!sessionId,
    queryFn: async () => {
      try {
        return await getSessionReplay(sessionId);
      } catch {
        return null;
      }
    },
  });

  const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
  const toArray = (v: unknown): unknown[] | undefined => (Array.isArray(v) ? v : undefined);

  const replayRecord = useMemo<Record<string, unknown>>(() => (isRecord(replay) ? replay : {}), [replay]);
  const replayPanels = useMemo<Record<string, unknown>>(() => {
    const panels = replayRecord["panels"];
    return isRecord(panels) ? panels : {};
  }, [replayRecord]);

  const events = useMemo<RrwebEvent[]>(() => {
    const replayInner = isRecord(replayRecord["replay"]) ? replayRecord["replay"] : undefined;
    const raw = toArray(replayRecord["events"]) ?? toArray(replayRecord["replay_events"]) ?? (replayInner ? toArray(replayInner["events"]) : undefined) ?? [];
    const isRrwebEvent = (e: unknown): e is RrwebEvent => isRecord(e) && typeof e.timestamp === "number";
    return raw.filter(isRrwebEvent);
  }, [replayRecord]);

  const errors = useMemo<SessionReplayErrorItem[]>(() => {
    const raw =
      toArray(replayRecord["errors"]) ??
      toArray(replayRecord["error_logs"]) ??
      toArray(replayRecord["js_errors"]) ??
      toArray(replayPanels["errors"]) ??
      [];
    return raw.map((v, i) => {
      const e = isRecord(v) ? v : {};
      return {
        id: String(typeof e.id === "string" || typeof e.id === "number" ? e.id : i),
        message: String(typeof e.message === "string" ? e.message : typeof e.error === "string" ? e.error : ""),
        stack: typeof e.stack === "string" ? e.stack : undefined,
        level: e.level === "warning" ? "warning" : "error",
        timestamp_ms: typeof e.timestamp_ms === "number" ? e.timestamp_ms : undefined,
        time_offset_ms: typeof e.time_offset_ms === "number" ? e.time_offset_ms : undefined,
      };
    });
  }, [replayPanels, replayRecord]);

  const consoleLogs = useMemo<SessionReplayConsoleItem[]>(() => {
    const raw =
      toArray(replayRecord["consoleLogs"]) ??
      toArray(replayRecord["console_logs"]) ??
      toArray(replayRecord["console"]) ??
      toArray(replayPanels["console"]) ??
      [];
    return raw.map((v, i) => {
      const l = isRecord(v) ? v : {};
      const levelRaw = typeof l.level === "string" ? l.level : "";
      return {
        id: String(typeof l.id === "string" || typeof l.id === "number" ? l.id : i),
        level: levelRaw === "error" ? "error" : levelRaw === "warn" ? "warn" : levelRaw === "info" ? "info" : "log",
        message: String(typeof l.message === "string" ? l.message : typeof l.text === "string" ? l.text : ""),
        timestamp_ms: typeof l.timestamp_ms === "number" ? l.timestamp_ms : undefined,
        time_offset_ms: typeof l.time_offset_ms === "number" ? l.time_offset_ms : undefined,
      };
    });
  }, [replayPanels, replayRecord]);

  const network = useMemo<SessionReplayNetworkItem[]>(() => {
    const raw = toArray(replayRecord["network"]) ?? toArray(replayRecord["network_logs"]) ?? toArray(replayPanels["network"]) ?? [];
    return raw.map((v, i) => {
      const n = isRecord(v) ? v : {};
      return {
        id: String(typeof n.id === "string" || typeof n.id === "number" ? n.id : i),
        method: String(typeof n.method === "string" ? n.method : ""),
        url: String(typeof n.url === "string" ? n.url : ""),
        status: typeof n.status === "number" ? n.status : undefined,
        duration_ms: typeof n.duration_ms === "number" ? n.duration_ms : undefined,
        timestamp_ms: typeof n.timestamp_ms === "number" ? n.timestamp_ms : undefined,
        time_offset_ms: typeof n.time_offset_ms === "number" ? n.time_offset_ms : undefined,
      };
    });
  }, [replayPanels, replayRecord]);

  const title = useMemo(() => {
    const userEmail = replayRecord["user_email"];
    const userId = replayRecord["user_id"];
    if (typeof userEmail === "string" && userEmail.trim()) return `Session Replay • ${userEmail}`;
    if (typeof userId === "string" && userId.trim()) return `Session Replay • ${userId}`;
    return "Session Replay";
  }, [replayRecord]);

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">{title}</h1>
          <p className="text-muted-foreground mt-1">Session ID: {sessionId}</p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-6">
        <div className="col-span-2 space-y-4">
          <Card>
            <CardContent className="p-0">
              <div className="aspect-video bg-black flex items-center justify-center relative overflow-hidden">
                {replayLoading ? (
                  <div className="text-muted-foreground">Loading replay...</div>
                ) : (
                  <ReplayPlayer ref={playerRef} events={events} videoUrl={videoUrl} />
                )}
              </div>

              <div className="p-4 border-t border-border bg-card">
                <div className="flex items-center gap-4">
                  <Button
                    variant="outline"
                    onClick={() => {
                      if (!playerRef.current) return;
                      if (isPlaying) {
                        playerRef.current.pause();
                        setIsPlaying(false);
                      } else {
                        playerRef.current.play();
                        setIsPlaying(true);
                      }
                    }}
                    className="border-accent text-accent hover:bg-accent/10"
                    disabled={replayLoading || (!videoUrl && events.length === 0 && videoLoading)}
                  >
                    {isPlaying ? <Pause className="mr-2 h-4 w-4" /> : <Play className="mr-2 h-4 w-4" />}
                    {isPlaying ? "Pause" : "Play"}
                  </Button>
                  <div className="w-40">
                    <Select value={speed} onValueChange={setSpeed}>
                      <SelectTrigger>
                        <SelectValue placeholder="Speed" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="0.5">0.5x</SelectItem>
                        <SelectItem value="1">1x</SelectItem>
                        <SelectItem value="1.5">1.5x</SelectItem>
                        <SelectItem value="2">2x</SelectItem>
                        <SelectItem value="4">4x</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex-1">
                    <p className="text-sm text-muted-foreground">
                      {events.length > 0
                        ? "Playing from rrweb events"
                        : videoUrl
                          ? "Playing from video"
                          : "Waiting for replay data..."}
                    </p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              {errors && errors.length > 0 ? (
                <div className="text-sm">
                  <div className="font-medium text-foreground">Errors detected: {errors.length}</div>
                  <div className="text-muted-foreground mt-1">Use the Errors panel to jump to a timestamp.</div>
                </div>
              ) : (
                <div className="text-sm text-muted-foreground">No errors detected for this session.</div>
              )}
            </CardContent>
          </Card>
        </div>

        <div>
          <Card>
            <CardContent className="p-4">
              <ReplayPanels
                errors={errors}
                consoleLogs={consoleLogs}
                network={network}
                onJumpToTimeOffsetMs={(ms) => {
                  playerRef.current?.seek(ms);
                }}
              />
            </CardContent>
          </Card>
          {!videoUrl && events.length === 0 && !replayLoading ? (
            <div className="mt-4 text-center text-xs text-muted-foreground">
              <Video className="h-10 w-10 mx-auto mb-2" />
              No rrweb events or video found for this session.
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
