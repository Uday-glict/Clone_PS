import { z } from "zod";

export const guideAnalyzeSchema = z.object({
  target_page_url: z.string().url(),
  target_element_description: z.string().min(1),
  selection_dom_snapshot: z.string().optional()
});
