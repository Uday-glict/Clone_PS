import { api } from "@/lib/api";

const DEFAULT_PRODUCT_ID = "49c0e345-49e0-4775-b2a2-de6e3892736a";
const DEFAULT_USER_ID = "49c0e345-49e0-4775-b2a2-de6e38927364";

const unwrap = (payload) => {
  if (payload && typeof payload === "object" && "data" in payload) return payload.data;
  return payload;
};

const isEmail = (v) => typeof v === "string" && v.includes("@");

const normalizeSessionListItem = (raw) => {
  if (!raw || typeof raw !== "object") return null;
  const sessionId = raw.session_id ?? raw.id ?? "";
  const userId = raw.user_id ?? "";
  return {
    ...raw,
    id: String(sessionId),
    user_id: typeof userId === "string" ? userId : String(userId),
    user_email: isEmail(userId) ? userId : undefined,
    started_at: raw.start_time ?? raw.started_at,
    last_activity_at: raw.end_time ?? raw.last_activity_at,
    duration_ms: typeof raw.duration_ms === "number" ? raw.duration_ms : undefined,
    error_count: typeof raw.error_count === "number" ? raw.error_count : undefined,
    has_errors: typeof raw.has_error === "boolean" ? raw.has_error : raw.has_errors,
  };
};

const normalizeSessionReplayDetail = (raw) => {
  if (!raw || typeof raw !== "object") return null;
  const sessionId = raw.session_id ?? raw.id ?? "";
  const userId = raw.user_id ?? "";
  return {
    ...raw,
    id: String(sessionId),
    user_id: typeof userId === "string" ? userId : String(userId),
    user_email: isEmail(userId) ? userId : undefined,
    started_at: raw.start_time ?? raw.started_at,
    last_activity_at: raw.end_time ?? raw.last_activity_at,
    duration_ms: typeof raw.duration_ms === "number" ? raw.duration_ms : undefined,
    error_count: typeof raw.error_count === "number" ? raw.error_count : undefined,
    has_errors: typeof raw.has_error === "boolean" ? raw.has_error : raw.has_errors,
    console: Array.isArray(raw.console) ? raw.console : [],
    network: Array.isArray(raw.network) ? raw.network : [],
    errors: Array.isArray(raw.errors) ? raw.errors : [],
    replay_file: typeof raw.replay_file === "string" ? raw.replay_file : null,
  };
};

const normalizeReplayFilePath = (path) => {
  if (typeof path !== "string") return null;
  const trimmed = path.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed;
  return `/${trimmed.replace(/^\/+/, "")}`;
};

export const getSessions = async (productId, userId, page = 1, limit = 10) => {
  const params = { page, limit };
  params.product_id = productId || DEFAULT_PRODUCT_ID;
  params.user_id = userId || DEFAULT_USER_ID;
  const res = await api.get("/session-replay/sessions", { params });
  const data = unwrap(res.data);
  if (!data || typeof data !== "object") return { page, limit, total: 0, sessions: [] };
  const rawSessions = Array.isArray(data.sessions) ? data.sessions : [];
  const sessions = rawSessions.map(normalizeSessionListItem).filter(Boolean);
  return {
    page: typeof data.page === "number" ? data.page : page,
    limit: typeof data.limit === "number" ? data.limit : limit,
    total: typeof data.total === "number" ? data.total : 0,
    sessions,
  };
};

export const getSessionReplay = async (sessionId) => {
  const res = await api.get(`/session-replay/sessions/${sessionId}`);
  const normalized = normalizeSessionReplayDetail(unwrap(res.data));
  if (!normalized) return normalized;

  const replayFileUrl = normalizeReplayFilePath(normalized.replay_file);
  if (!replayFileUrl) return normalized;

  try {
    const replayRes = await api.get(replayFileUrl);
    const replayPayload = unwrap(replayRes.data);
    const events = Array.isArray(replayPayload)
      ? replayPayload
      : replayPayload && typeof replayPayload === "object" && Array.isArray(replayPayload.events)
        ? replayPayload.events
        : [];
    return { ...normalized, replay_events: events };
  } catch {
    return normalized;
  }
};
