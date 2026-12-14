import { chromium } from "playwright";
import {
  captureStepScreenshot,
  enhanceGuideStep,
  generateGuidePdf,
  generateGuideDoc
} from "../middleware/common_ai";
import { listStepsByTourAndUserSP, getTourStepById } from "../repositories/tourStep.repository";
import {
  insertExportTourStepsSP,
  insertExportTourStepsLogSP,
  insertExportTourStepsDetailsSP,
} from "../repositories/guide.respository";
import { env } from "../config/env";
const microsoft = require("../middleware/microsoftHandler");

export async function getGuideDocumentsByTourId(
  tourId: string,
  userId: string,
  type: string,
  format: string,
) {
  let exportId = tourId;

  try {
    console.log(tourId, userId, type, format, "2");

    const stepsData = await getTourStepById(tourId, type);
    console.log(stepsData, "stepsData 4");

    if (!stepsData || stepsData.length === 0) {
      throw new Error("No steps found for this tour");
    }

    // ✅ Sort by step_order (important now)
    const sortedSteps = stepsData.sort(
      (a: any, b: any) => a.step_order - b.step_order
    );

    const browser = await chromium.launch();
    const page = await browser.newPage({
      viewport: { width: 1280, height: 800 },
    });

    await insertExportTourStepsSP(exportId, userId, tourId, userId);

    const pdfSteps: any[] = [];

    for (const step of sortedSteps) {

      await insertExportTourStepsLogSP(
        tourId,
        userId,
        exportId,
        step.step_order,
        "pending",
        null,
        false,
        userId
      );

      console.log("Processing step:", step.step_order);

      // ✅ Map new structure to screenshot function
      const mappedStep = {
        step_no: step.step_order,
        cfg: step.display_css,   // renamed field
        target_url: step.target_url,
      };

      const { normalPath, highlightedPath } =
        await captureStepScreenshot(page, mappedStep, exportId);

      pdfSteps.push({
        stepNo: step.step_order,
        aiTitle: step.title || "",
        aiDescription: step.description || "",
        aiSummary: step.description || "",
        screenshotPath: normalPath,
        highlightedScreenshotPath: highlightedPath,
      });
    }
    console.log(pdfSteps, "pdfSteps");
    await browser.close();

    const guideSummary = `This guide contains ${pdfSteps.length} steps explaining the tour workflow.`;

    // =========================
    // DOCX EXPORT
    // =========================
    console.log(format, "format");
    if (format === "docs365") {

      const buffer = await microsoft.generateGuideDocx(pdfSteps);

      const uploadResponse =
        await microsoft.uploadDocToOneDrive(tourId, buffer, userId);

      await insertExportTourStepsLogSP(
        tourId,
        userId,
        exportId,
        pdfSteps.length,
        "success",
        null,
        true,
        userId
      );

      await insertExportTourStepsDetailsSP(
        tourId,
        pdfSteps,
        exportId
      );

      return {
        success: true,
        tourId,
        exportId,
        pdfPath: uploadResponse?.webUrl,
        totalSteps: pdfSteps.length,
      };
    }
    else if (format === "docs360") {
      try {
        const filePath = await generateGuideDoc(pdfSteps, exportId);
        console.log(filePath, "filePath");

        return {
          success: true,
          tourId,
          exportId,
          pdfPath: filePath,
          totalSteps: pdfSteps.length,
        };
      }

      catch (err: any) {
        console.log(err, "err");
      }

    }
    else if (format === "pdf") {

      const pdfPath = await generateGuidePdf(
        {
          guideTitle: `Tour Guide - ${tourId}`,
          guideSummary,
          steps: pdfSteps,
        },
        `uploads/exports/${exportId}`
      );

      await insertExportTourStepsLogSP(
        tourId,
        userId,
        exportId,
        pdfSteps.length,
        "success",
        null,
        true,
        userId
      );

      await insertExportTourStepsDetailsSP(
        tourId,
        pdfSteps,
        exportId
      );

      return {
        success: true,
        tourId,
        exportId,
        pdfPath: `${env.BACKEND_URL}/exports/${exportId}/guide.pdf`,
        totalSteps: pdfSteps.length,
      };
    }
    else {
      const toPublicUrl = (p: string | undefined) => {
        if (!p) return p;
        if (/^https?:\/\//i.test(p)) return p;
        const normalized = p.replace(/\\/g, "/");
        if (normalized.startsWith("uploads/")) {
          const rel = normalized.slice("uploads/".length);
          return `${env.BACKEND_URL}/${rel}`;
        }
        if (normalized.startsWith("/")) return `${env.BACKEND_URL}${normalized}`;
        return `${env.BACKEND_URL}/${normalized}`;
      };

      const pdfStepsWithUrls = pdfSteps.map((s: any) => ({
        ...s,
        screenshotPath: toPublicUrl(s.screenshotPath),
        highlightedScreenshotPath: toPublicUrl(s.highlightedScreenshotPath),
      }));

      return {
        success: true,
        tourId,
        exportId,
        pdfPath: pdfStepsWithUrls,
        totalSteps: pdfSteps.length,
      };
    }
  } catch (e: any) {

    await insertExportTourStepsLogSP(
      tourId,
      userId,
      exportId,
      0,
      "failed",
      e.message,
      false,
      userId
    );

    console.error("Error in getGuideDocumentsByTourId:", e.message);
    throw e;
  }
}
