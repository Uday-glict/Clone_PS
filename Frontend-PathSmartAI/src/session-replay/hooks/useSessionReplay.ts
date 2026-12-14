import { useQuery } from "@tanstack/react-query";
import {
  getSessionErrors,
  getSessionLogs,
  getSessionMeta,
  getSessionNetwork,
  getSessionReplay,
  getSessionReplayData,
  getSessions,
} from "../services/sessionReplayApi";

export const useSessions = (productId: string | null | undefined) =>
  useQuery({
    queryKey: ["session-replay", "sessions", productId],
    enabled: !!productId,
    queryFn: () => getSessions(productId!),
  });

export const useSessionReplay = (sessionId: string | null | undefined) =>
  useQuery({
    queryKey: ["session-replay", "replay", sessionId],
    enabled: !!sessionId,
    queryFn: () => getSessionReplay(sessionId!),
  });

export const useSessionMeta = (sessionId: string | null | undefined) =>
  useQuery({
    queryKey: ["session-replay", "meta", sessionId],
    enabled: !!sessionId,
    queryFn: () => getSessionMeta(sessionId!),
  });

export const useSessionReplayData = (sessionId: string | null | undefined) =>
  useQuery({
    queryKey: ["session-replay", "replay-data", sessionId],
    enabled: !!sessionId,
    queryFn: () => getSessionReplayData(sessionId!),
  });

export const useSessionLogs = (sessionId: string | null | undefined) =>
  useQuery({
    queryKey: ["session-replay", "logs", sessionId],
    enabled: !!sessionId,
    queryFn: () => getSessionLogs(sessionId!),
  });

export const useSessionNetwork = (sessionId: string | null | undefined) =>
  useQuery({
    queryKey: ["session-replay", "network", sessionId],
    enabled: !!sessionId,
    queryFn: () => getSessionNetwork(sessionId!),
  });

export const useSessionErrors = (sessionId: string | null | undefined) =>
  useQuery({
    queryKey: ["session-replay", "errors", sessionId],
    enabled: !!sessionId,
    queryFn: () => getSessionErrors(sessionId!),
  });
