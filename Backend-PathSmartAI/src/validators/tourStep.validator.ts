import { z } from "zod";

export const createTourStepSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional().nullable(),
  step_order: z.number().int().positive()
});

export const createTourStepsBulkSchema = z.array(createTourStepSchema).min(1);

export const updateTourStepSchema = z.object({
  title: z.string().min(1).optional(),
  description: z.string().optional().nullable(),
  step_order: z.number().int().positive().optional()
}).refine((data) => Object.keys(data).length > 0, { message: "No fields to update" });
