import { z } from "zod";

export const createProductSchema = z.object({
  user_id: z.string().uuid(),
  product_name: z.string().min(1),
  product_description: z.string().min(1),
  environment: z.string().min(1),
  target_url: z.string().url()
});

export const updateProductSchema = z.object({
  product_name: z.string().min(1),
  product_description: z.string().min(1),
  environment: z.string().min(1),
  target_url: z.string().url(),
  status: z.string().min(1),
  modified_by: z.string().uuid(),
  reason: z.string()
});

export const softDeleteProductSchema = z.object({
  user_id: z.string().uuid(),
  reason: z.string()
});
