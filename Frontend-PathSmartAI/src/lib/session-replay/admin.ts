import { api } from "@/lib/api";

type UnknownRecord = Record<string, unknown>;

const isRecord = (v: unknown): v is UnknownRecord => !!v && typeof v === "object" && !Array.isArray(v);

const unwrapData = (payload: unknown): unknown => {
  if (!isRecord(payload)) return payload;
  if (!("data" in payload)) return payload;
  return payload.data;
};

export type SessionReplayListItem = {
  id: string;
  project_id?: string;
  user_id?: string;
  user_email?: string;
  started_at?: string;
  duration_ms?: number;
  has_errors?: boolean;
  error_count?: number;
  device?: string;
  browser?: string;
  last_activity_at?: string;
};

export type SessionReplayErrorItem = {
  id: string;
  message: string;
  stack?: string;
  level?: "error" | "warning";
  timestamp_ms?: number;
  time_offset_ms?: number;
};

export type SessionReplayConsoleItem = {
  id: string;
  level: "log" | "info" | "warn" | "error";
  message: string;
  time_offset_ms?: number;
  timestamp_ms?: number;
};

export type SessionReplayNetworkItem = {
  id: string;
  method: string;
  url: string;
  status?: number;
  duration_ms?: number;
  time_offset_ms?: number;
  timestamp_ms?: number;
};

export type SessionReplayFilters = {
  q?: string;
  projectId?: string;
  userId?: string;
  hasError?: boolean;
};

const normalizeList = (payload: unknown): SessionReplayListItem[] => {
  const data = unwrapData(payload);
  if (Array.isArray(data)) return data as SessionReplayListItem[];
  if (isRecord(data)) {
    const inner = unwrapData(data);
    if (Array.isArray(inner)) return inner as SessionReplayListItem[];
  }
  return [];
};

export const listReplaySessions = async (filters: SessionReplayFilters) => {
  const params: Record<string, string | boolean> = {};
  if (filters.q) params.q = filters.q;
  if (filters.projectId) params.project_id = filters.projectId;
  if (filters.userId) params.user_id = filters.userId;
  if (typeof filters.hasError === "boolean") params.has_error = filters.hasError;
  const res = await api.get("/api/session-replay/sessions", { params });
  return normalizeList(res.data as unknown);
};

export const getReplaySession = async (id: string) => {
  const res = await api.get(`/api/session-replay/sessions/${id}`);
  const payload = res.data as unknown;
  return unwrapData(payload) as SessionReplayListItem;
};

type ReplayEvent = { timestamp: number } & Record<string, unknown>;

const normalizeEvents = (payload: unknown): ReplayEvent[] => {
  const data = unwrapData(payload);
  if (Array.isArray(data)) {
    return (data as unknown[]).filter((e): e is ReplayEvent => isRecord(e) && typeof e.timestamp === "number");
  }
  if (isRecord(data) && Array.isArray(data.events)) {
    return (data.events as unknown[]).filter((e): e is ReplayEvent => isRecord(e) && typeof e.timestamp === "number");
  }
  return [];
};

export const getReplayEvents = async (id: string) => {
  const res = await api.get(`/api/session-replay/sessions/${id}/events`);
  return normalizeEvents(res.data as unknown);
};

export const getReplayErrors = async (id: string) => {
  const res = await api.get(`/api/session-replay/sessions/${id}/errors`);
  const payload = res.data as unknown;
  const data = unwrapData(payload);
  return Array.isArray(data) ? (data as SessionReplayErrorItem[]) : [];
};

export const getReplayConsole = async (id: string) => {
  const res = await api.get(`/api/session-replay/sessions/${id}/console`);
  const payload = res.data as unknown;
  const data = unwrapData(payload);
  return Array.isArray(data) ? (data as SessionReplayConsoleItem[]) : [];
};

export const getReplayNetwork = async (id: string) => {
  const res = await api.get(`/api/session-replay/sessions/${id}/network`);
  const payload = res.data as unknown;
  const data = unwrapData(payload);
  return Array.isArray(data) ? (data as SessionReplayNetworkItem[]) : [];
};

export const getReplayVideoUrl = async (id: string) => {
  const res = await api.get(`/session-replay/sessions/${id}/video`, { responseType: "blob" });
  const ct = (res.headers && (res.headers["content-type"] || res.headers["Content-Type"])) as string | undefined;
  const isJson = typeof ct === "string" && ct.toLowerCase().includes("application/json");
  if (isJson) {
    const data = unwrapData(res.data as unknown) as unknown;
    if (typeof data === "string") return data;
    if (data && typeof data === "object" && "url" in (data as Record<string, unknown>)) {
      const maybe = (data as Record<string, unknown>).url;
      if (typeof maybe === "string") return maybe;
    }
    throw new Error("Invalid video response");
  }
  const blob = res.data as Blob;
  return URL.createObjectURL(blob);
};
