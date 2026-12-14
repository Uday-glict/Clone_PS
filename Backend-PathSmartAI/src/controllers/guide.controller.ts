import { Request, Response, NextFunction } from "express";
import { generateResilientSelector } from "../services/selector.service";
import { getGuideDocumentsByTourId } from "../services/guide.service";

export async function analyzeGuideController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const {
      target_page_url,
      target_element_description,
      selection_dom_snapshot,
    } = req.body;
    if (!target_page_url || !target_element_description) {
      return res.status(400).json({
        error: "Missing required analysis data (URL or description).",
      });
    }
    const result = await generateResilientSelector({
      target_page_url,
      target_element_description,
      selection_dom_snapshot,
    });
    res.json({ success: true, element_locator: result });
  } catch (e: any) {
    return res.status(500).json({
      error: "Failed to generate resilient selector. Details: " + e.message,
    });
  }
}
export async function getGuideDocsController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const { tourId,userId,type,format } = req.params;
    console.log(tourId, "Fetching guide documents for tour ID");
    console.log("1");

    const results = await getGuideDocumentsByTourId(tourId,userId,type,format); 
    console.log(results,"guide docs results");

    return res.status(200).json({
      success: true,
      tourId,
      data: results,
    });

  } catch (e: any) {
    console.error("Guide docs generation failed:", e);

    return res.status(500).json({
      success: false,
      error: "Failed to fetch guide documents",
      details: e.message,
    });
  }
}

