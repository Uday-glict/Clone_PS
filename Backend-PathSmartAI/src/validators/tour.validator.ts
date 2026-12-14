import { z } from "zod";


export const createTourSchema = z.object({
  product_id: z.string().uuid(),          // required
  user_id: z.string().uuid(),             // required
  tour_name: z.string().min(1),           // required
  tour_goal: z.string().optional().nullable(), // optional
});

export const updateTourSchema = z.object({
  tour_name: z.string().min(1).optional(),
  tour_goal: z.string().optional().nullable(),
  status: z.enum(["draft", "active", "archived"]).optional(),
  is_active: z.boolean().optional(),
  modified_by: z.string().uuid()
}).refine((data) => Object.keys(data).length > 1, {
  message: "No fields to update"
});