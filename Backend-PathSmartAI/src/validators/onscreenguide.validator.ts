import { z } from "zod";

/**
 * Create Session
 */
export const createSessionSchema = z.object({
  sessionId: z.string().uuid(),
  userId: z.string().uuid(),
  product_id: z.string().uuid(),
  main_title: z.string(),
  main_description: z.string()
});

export const createStepSchema = z.object({
  stepId: z.string().uuid(),
  sessionId: z.string().uuid(),
  stepOrder: z.number().int().min(1),
  primarySelector: z.string(),
  fallbackSelectors: z.array(z.string()),
  geometry: z.record(z.any()),       
  elementMeta: z.record(z.any()),     
  aiTitle: z.string().nullable(),
  aiDescription: z.string().nullable()
});

/**
 * Complete Session
 */
export const completeSessionSchema = z.object({
  sessionId: z.string().uuid()
});

/**
 * Get Session for Review (params)
 */
export const getSessionSchema = z.object({
  sessionId: z.string().uuid()
});
