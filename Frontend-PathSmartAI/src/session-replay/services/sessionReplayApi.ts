import { api } from "@/lib/api";

export type SessionRow = {
  sessionId: string;
  userId?: string;
  startTime?: string;
  hasError?: boolean;
};

export type ReplayPayload = {
  events: unknown[];
  console: unknown[];
  network: unknown[];
  errors: unknown[];
};

export const getSessions = async (productId: string) => {
  const res = await api.get(`/api/session-replay/product/${productId}`);
  const data = res.data as unknown;
  if (Array.isArray(data)) return data as SessionRow[];
  if (isDataWrapper<SessionRow[]>(data)) return data.data;
  return [];
};

export const getSessionReplay = async (sessionId: string) => {
  const res = await api.get(`/api/session-replay/${sessionId}`);
  const payload = res.data as unknown;
  if (isReplayPayload(payload)) return payload;
  if (isReplayWrapper(payload)) return payload.data as ReplayPayload;
  return { events: [], console: [], network: [], errors: [] };
};

// New: APIs per latest contract
export const getSessionMeta = async (sessionId: string) => {
  const res = await api.get(`/session-replay/sessions/${sessionId}`);
  return res.data as Record<string, unknown>;
};

export const getSessionReplayData = async (sessionId: string) => {
  const res = await api.get(`/session-replay/sessions/${sessionId}/replay`);
  const payload = res.data as ReplayPayload | { data: ReplayPayload };
  if (payload && "events" in payload) return payload as ReplayPayload;
  if (payload && "data" in payload) return (payload as any).data as ReplayPayload;
  return { events: [], console: [], network: [], errors: [] };
};

export const getSessionLogs = async (sessionId: string) => {
  const res = await api.get(`/api/session-replay/${sessionId}/logs`);
  const payload = res.data as unknown[] | { data: unknown[] };
  if (Array.isArray(payload)) return payload;
  if (payload && "data" in payload && Array.isArray((payload as any).data)) return (payload as any).data;
  return [];
};

export const getSessionNetwork = async (sessionId: string) => {
  const res = await api.get(`/api/session-replay/${sessionId}/network`);
  const payload = res.data as unknown[] | { data: unknown[] };
  if (Array.isArray(payload)) return payload;
  if (payload && "data" in payload && Array.isArray((payload as any).data)) return (payload as any).data;
  return [];
};

export const getSessionErrors = async (sessionId: string) => {
  const res = await api.get(`/api/session-replay/${sessionId}/errors`);
  const payload = res.data as unknown[] | { data: unknown[] };
  if (Array.isArray(payload)) return payload;
  if (payload && "data" in payload && Array.isArray((payload as any).data)) return (payload as any).data;
  return [];
};

export const ingestEvents = async (payload: {
  sessionId: string;
  events: unknown[];
  console: unknown[];
  network: unknown[];
  errors: unknown[];
}) => {
  await api.post(`/session-replay/ingest`, payload);
};
