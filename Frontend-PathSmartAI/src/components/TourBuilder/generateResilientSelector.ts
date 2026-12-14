import { analyzeGuide } from "../../lib/api";

export async function generateResilientSelector(payload: {
  target_page_url: string;
  target_element_description: string;
  selection_dom_snapshot: string;
}): Promise<string> {
  try {
    const res = await analyzeGuide(payload);
    const data = res.data as any;
    // Extract selector from various possible paths in response
    const loc = data?.element_locator || data?.data?.element_locator;
    if (loc?.primary_selector) return loc.primary_selector;
    if (data?.selector) return data.selector;
    return "";
  } catch (error) {
    console.error("Error generating resilient selector:", error);
    return "";
  }
}
