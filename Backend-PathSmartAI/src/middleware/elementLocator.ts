import { Request, Response, NextFunction } from "express";
import { generateResilientSelector } from "../services/selector.service";


export function resolveElementLocator() {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { target_page_url, target_element_description, selection_dom_snapshot } = req.body as any;
     
      const result = await generateResilientSelector({ target_page_url, target_element_description, selection_dom_snapshot });
     
      console.log(result," Element locator generated in middleware");
      (req.body as any).element_locator = result;
      next();
    } catch (e: any) {
      return res.status(500).json({ error: "Failed to generate resilient selector. Details: " + e.message });
    }
  };
}


