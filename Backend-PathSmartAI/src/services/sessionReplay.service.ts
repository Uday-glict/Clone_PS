import fs from "fs/promises";
import path from "path";
import {
  createSessionReplaySP,
  getSessionReplaySP,
  getSessionReplayDetailsSP,
  insertSessionErrorsBulkSP,
  insertSessionLogsBulkSP,
  insertSessionNetworkBulkSP,
  listSessionsByUserProductSP,
  listSessionErrorsSP,
  listSessionLogsSP,
  listSessionNetworkSP,
  updateSessionReplayEndSP,
} from "../repositories/sessionReplay.repository";

type RedisClient = any;
type BullQueue = any;

let redisSingleton: RedisClient | null = null;
let queueSingleton: BullQueue | null = null;

function requireRedis(): any {
  try {
    return require("ioredis");
  } catch {
    return null;
  }
}

function requireBullMQ(): any {
  try {
    return require("bullmq");
  } catch {
    return null;
  }
}

function getRedis(): RedisClient | null {
  if (redisSingleton) return redisSingleton;
  const Redis = requireRedis();
  if (!Redis) return null;
  const url = process.env.REDIS_URL;
  redisSingleton = url ? new Redis(url) : new Redis();
  return redisSingleton;
}

function getQueue(): BullQueue | null {
  if (queueSingleton) return queueSingleton;
  const bull = requireBullMQ();
  const redis = getRedis();
  if (!bull || !redis) return null;
  queueSingleton = new bull.Queue("session-replay", { connection: redis });
  return queueSingleton;
}

function safeSegment(value: string) {
  return value.replace(/[^a-zA-Z0-9._-]/g, "_");
}

async function readReplayEvents(sessionId: string) {
  const replayPath = path.resolve(process.cwd(), "uploads", "replays", `${safeSegment(sessionId)}.json`);

  const tryReadJson = async (filePath: string) => {
    const raw = await fs.readFile(filePath, "utf8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
    const events = (parsed as any)?.events;
    return Array.isArray(events) ? events : [];
  };

  try {
    return await tryReadJson(replayPath);
  } catch (e: any) {
    if (e?.code === "ENOENT") return [];
    return [];
  }
}

async function readReplayEventsFromSessionJsonl(input: { productId: string; sessionId: string }) {
  const productId = safeSegment(input.productId);
  const sessionId = safeSegment(input.sessionId);

  const candidates = [
    path.resolve(process.cwd(), "uploads", "sessions", productId, `${sessionId}.events.jsonl`),
    path.resolve(process.cwd(), "uploads", "sessions", productId, `${sessionId}.evevnts.jsonl`),
    path.resolve(process.cwd(), "uploads", "session", productId, `${sessionId}.events.jsonl`),
    path.resolve(process.cwd(), "uploads", "session", productId, `${sessionId}.evevnts.jsonl`),
  ];

  for (const filePath of candidates) {
    try {
      const content = await fs.readFile(filePath, "utf8");
      const lines = content.split("\n").filter((l) => l.trim().length > 0);
      const events: any[] = [];
      for (const line of lines) {
        try {
          const parsed = JSON.parse(line);
          if (Array.isArray(parsed)) {
            events.push(...parsed);
            continue;
          }
          const nested = (parsed as any)?.events;
          if (Array.isArray(nested)) {
            events.push(...nested);
            continue;
          }
          if (parsed && typeof parsed === "object") {
            events.push(parsed);
          }
        } catch {}
      }
      return events;
    } catch (e: any) {
      if (e?.code === "ENOENT") continue;
      continue;
    }
  }
  return [];
}

function toDate(value: string | number | Date | undefined): Date | undefined {
  if (value === undefined) return undefined;
  if (value instanceof Date) return value;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return undefined;
  return d;
}

function extractEventTimestamp(e: any): number | null {
  const ts = e?.timestamp;
  if (typeof ts === "number" && Number.isFinite(ts)) return ts;
  if (typeof ts === "string") {
    const n = Number(ts);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

async function scheduleMerge(input: { projectId: string; sessionId: string }) {
  const redis = getRedis();
  const queue = getQueue();
  if (!redis || !queue) return;

  const key = `sr:merge_scheduled:${input.projectId}:${input.sessionId}`;
  const ok = await redis.set(key, "1", "NX", "EX", 15);
  if (!ok) return;

  await queue.add(
    "merge-session",
    { projectId: input.projectId, sessionId: input.sessionId },
    {
      delay: 5000,
      removeOnComplete: true,
      removeOnFail: 1000,
    },
  );
}

export async function ingestSessionReplayService(input: {
  projectId: string;
  tenantId?: string | null;
  sessionId: string;
  visitorId?: string | null;
  userId?: string | null;
  startedAt?: string | number | Date;
  lastEventAt?: string | number | Date;
  metadata?: Record<string, unknown> | null;
  events: unknown[];
  consoleLogs?: Array<{ ts: string | number | Date; level: string; message: string; args?: unknown }>;
  networkCalls?: Array<{
    ts: string | number | Date;
    method?: string | null;
    url: string;
    status?: number | null;
    durationMs?: number | null;
    requestHeaders?: unknown;
    responseHeaders?: unknown;
    requestBody?: string | null;
    responseBody?: string | null;
    error?: string | null;
  }>;
  jsErrors?: Array<{
    ts: string | number | Date;
    message: string;
    stack?: string | null;
    source?: string | null;
    lineno?: number | null;
    colno?: number | null;
  }>;
}) {
  if (!input.projectId) throw new Error("projectId is required");
  if (!input.sessionId) throw new Error("sessionId is required");
  if (!Array.isArray(input.events) || input.events.length === 0) {
    throw new Error("events must be a non-empty array");
  }

  const startedAt = toDate(input.startedAt) ?? new Date();
  await createSessionReplaySP({
    productId: input.projectId,
    visitorId: input.visitorId ?? null,
    userId: input.userId ?? null,
    startTime: startedAt,
    sessionId: input.sessionId,
  });

  const projectDir = path.resolve(process.cwd(), "uploads", "sessions", safeSegment(input.projectId));
  await fs.mkdir(projectDir, { recursive: true });
  const eventsFile = path.join(projectDir, `${safeSegment(input.sessionId)}.events.jsonl`);
  await fs.appendFile(eventsFile, `${JSON.stringify(input.events)}\n`);

  if (input.consoleLogs?.length) {
    await insertSessionLogsBulkSP({
      sessionId: input.sessionId,
      logs: input.consoleLogs.map((l) => ({
        logType: l.level,
        message: l.message,
      })),
    });
  }

  if (input.networkCalls?.length) {
    await insertSessionNetworkBulkSP({
      sessionId: input.sessionId,
      calls: input.networkCalls.map((c) => ({
        url: c.url,
        method: c.method ?? "GET",
        status: c.status ?? null,
        duration: c.durationMs ?? null,
      })),
    });
  }

  if (input.jsErrors?.length) {
    await insertSessionErrorsBulkSP({
      sessionId: input.sessionId,
      errors: input.jsErrors.map((e) => ({
        message: e.message,
        stack: e.stack ?? null,
      })),
    });
  }

  await scheduleMerge({ projectId: input.projectId, sessionId: input.sessionId });

  const session = await getSessionReplaySP(input.sessionId);
  return {
    ok: true,
    status: session ? "recording" : "recording",
  };
}

export async function getSessionReplayMetaService(projectId: string, sessionId: string) {
  const session = await getSessionReplaySP(sessionId);
  if (!session) return null;
  if (String(session.product_id) !== String(projectId)) return null;
  return {
    projectId: session.product_id,
    sessionId: session.id,
    visitorId: session.visitor_id ?? null,
    userId: session.user_id ?? null,
    startedAt: session.start_time,
    endTime: session.end_time ?? null,
    hasError: session.has_error ?? false,
    replayFile: session.replay_file ?? null,
    createdAt: session.created_at,
  };
}

export async function mergeSessionReplayService(projectId: string, sessionId: string) {
  const session = await getSessionReplaySP(sessionId);
  if (!session) return null;
  if (String(session.product_id) !== String(projectId)) return null;

  const projectDir = path.resolve(process.cwd(), "uploads", "sessions", safeSegment(projectId));
  await fs.mkdir(projectDir, { recursive: true });

  const eventsFile = path.join(projectDir, `${safeSegment(sessionId)}.events.jsonl`);
  const events: unknown[] = [];
  try {
    const content = await fs.readFile(eventsFile, "utf8");
    const lines = content.split("\n").filter((l) => l.trim().length > 0);
    for (const line of lines) {
      try {
        const batch = JSON.parse(line);
        if (Array.isArray(batch)) events.push(...batch);
      } catch {}
    }
  } catch {}

  const consoleLogs = await listSessionLogsSP(sessionId);
  const networkCalls = await listSessionNetworkSP(sessionId);
  const jsErrors = await listSessionErrorsSP(sessionId);

  const filePath = path.join(projectDir, `${safeSegment(sessionId)}.json`);
  const payload = {
    productId: session.product_id,
    sessionId: session.id,
    visitorId: session.visitor_id ?? null,
    userId: session.user_id ?? null,
    startTime: session.start_time,
    endTime: new Date(),
    hasError: session.has_error ?? false,
    replayFile: filePath,
    events,
    consoleLogs,
    networkCalls,
    jsErrors,
  };

  await fs.writeFile(filePath, JSON.stringify(payload));
  await updateSessionReplayEndSP({ sessionId, endTime: payload.endTime, replayFile: filePath });

  return { ok: true, filePath };
}

export async function readReplayFileService(projectId: string, sessionId: string) {
  const session = await getSessionReplaySP(sessionId);
  if (!session) return null;
  if (String(session.product_id) !== String(projectId)) return null;

  const filePath =
    session.replay_file ??
    path.resolve(process.cwd(), "uploads", "sessions", safeSegment(projectId), `${safeSegment(sessionId)}.json`);

  try {
    const content = await fs.readFile(filePath, "utf8");
    return { filePath, content };
  } catch {
    return null;
  }
}

export async function listSessionReplaysByUserProductService(input: {
  productId: string;
  userId: string;
  page?: number;
  limit?: number;
}) {
  const page = Number.isFinite(input.page as number) && (input.page as number) > 0 ? (input.page as number) : 1;
  const limit =
    Number.isFinite(input.limit as number) && (input.limit as number) > 0 ? Math.min(input.limit as number, 100) : 10;

  const rows = await listSessionsByUserProductSP({
    productId: input.productId,
    userId: input.userId,
    page,
    limit,
  });

  const total = rows.length ? Number(rows[0]?.total_count ?? 0) : 0;
  const sessions = rows.map((r: any) => ({
    session_id: r.session_id,
    product_id: r.product_id,
    user_id: r.user_id,
    visitor_id: r.visitor_id,
    start_time: r.start_time,
    end_time: r.end_time,
    duration_ms: r.duration_ms ?? null,
    error_count: r.error_count ?? 0,
    has_error: r.has_error,
    created_at: r.created_at,
  }));

  return { page, limit, total, sessions };
}

function toJsonArray(value: any) {
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object" && typeof value.toJSON === "function") return value.toJSON();
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

export async function getSessionReplayDetailsService(sessionId: string) {
  const rows = await getSessionReplayDetailsSP(sessionId);
  const row = rows[0];
  if (!row) return null;

  const productId = String(row.product_id ?? "");
  const eventsFromSession = productId ? await readReplayEventsFromSessionJsonl({ productId, sessionId }) : [];
  const events = eventsFromSession.length ? eventsFromSession : await readReplayEvents(sessionId);

  return {
    session_id: row.session_id,
    product_id: row.product_id,
    user_id: row.user_id ?? null,
    visitor_id: row.visitor_id ?? null,
    start_time: row.start_time,
    end_time: row.end_time ?? null,
    duration_ms: row.duration_ms ?? null,
    console_count: row.console_count ?? null,
    network_count: row.network_count ?? null,
    error_count: row.error_count ?? null,
    has_error: row.has_error ?? false,
    console: toJsonArray(row.console),
    network: toJsonArray(row.network),
    errors: toJsonArray(row.errors),
    replay_file: row.replay_file ?? null,
    created_at: row.created_at,
    events,
  };
}
