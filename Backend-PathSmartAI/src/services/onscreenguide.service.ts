import {
  createSessionRepo,
  createSessionStepRepo,
  completeSessionRepo,
  getSessionForReviewRepo,
  updateSessionStepsBySessionIdRepo,
  getOnScreenSessionsByUserIdRepo
} from "../repositories/onscreenguide.repository";

/**
 * Create on-screen session (start recording)
 */
export async function createSessionService(data: {
  sessionId: string;
  userId: string;
  main_title:string;
  main_description:string;
  product_id: string;
}) {
   console.log("Service - Create Session:", data);
  return await createSessionRepo(
    data.sessionId,
    data.userId,
    data.main_title,
    data.main_description,
    data.product_id
  );
}

/**
 * Create on-screen session step (each click)
 */
export async function createSessionStepService(data: {
  stepId: string;
  sessionId: string;
  stepOrder: number;
  primarySelector: string;
  fallbackSelectors: string[];
  geometry: Record<string, any>;
  elementMeta: Record<string, any>;
  screenshot: string | null;
  aiTitle: string | null;
  aiDescription: string | null;
  cfg?:any;
  url: string;
}) {

  console.log("21");
  return await createSessionStepRepo(data);
}

/**
 * Complete on-screen session (stop recording)
 */
export async function completeSessionService(data: {
  sessionId: string;
}) {
  return await completeSessionRepo(data.sessionId);
}

/**
 * Get on-screen session for review
 */
export async function getSessionForReviewService(
  sessionId: string
) {
  return await getSessionForReviewRepo(sessionId);
}

export async function updateSessionStepsBySessionIdService(data: {
  sessionId: string;
  steps: {
    stepId: string;
    stepOrder: number;
    primarySelector: string;
    fallbackSelectors: any[];
    geometry: Record<string, any>;
    elementMeta: Record<string, any>;
    screenshot: string | null;
    aiTitle: string | null;
    aiDescription: string | null;
    cfg?: any;
    step_url: string;
  }[];
}) {
  console.log("Service - Bulk Update Steps");

  return await updateSessionStepsBySessionIdRepo(data);
}

export async function getOnScreenSessionsByUserIdService(
  userId: string
) {
  console.log("Service - Get Sessions By User");

  return await getOnScreenSessionsByUserIdRepo(userId);
}
