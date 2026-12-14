import fs from "fs";
import { Page, Frame, Locator, ElementHandle } from "playwright";
import path from "path";
import PDFDocument from "pdfkit";
import {
  Document,
  Packer,
  Paragraph,
  HeadingLevel,
  AlignmentType,
  ImageRun,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  PageBreak,
} from "docx";
import { insertExportTourStepsLogSP } from "../repositories/guide.respository";


type EnhancedStepResult = {
  aiTitle: string;
  aiDescription: string;
  aiStepSummary: string;
};

const OLLAMA_URL = process.env.OLLAMA_URL || "http://localhost:11434";

export async function enhanceGuideStep(step: {
  title?: string;
  description?: string;
  target_url?: string;
}): Promise<EnhancedStepResult> {
  /**
   * Build input context
   */
  const inputContext = `
Title: ${step.title ?? "N/A"}
Description: ${step.description ?? "N/A"}
Page URL: ${step.target_url ?? "N/A"}
`;

  /**
   * Improved, production-grade prompt
   */
  const fullPrompt = `
You are an expert UI/UX documentation writer for SaaS products.

Your task:
- Improve the given title and description if they exist
- If title or description is missing or weak, enhance it intelligently
- Do NOT change the original meaning
- Keep language clear, concise, and instructional

Output requirements:
- Return ONLY valid JSON
- No markdown
- No explanations
- No extra text
- No trailing commas

JSON format (STRICT):
{
  "aiTitle": "Improved title (max 6 words)",
  "aiDescription": "Improved description (2–3 short lines, professional tone)",
  "aiStepSummary": "Very short summary derived from aiDescription (1 line)"
}

Rules:
- aiTitle must be based on input title if provided
- aiDescription must be based on input description if provided
- aiStepSummary must be a compressed meaning of aiDescription
- Use simple present tense
- Do NOT mention URLs explicitly unless required

Input Data:
${inputContext}
`;

  /**
   * Retry helper (handles local CPU load / slow inference)
   */
  const fetchWithRetry = async (
    retries = 2,
    delay = 1500
  ): Promise<Response> => {
    const res = await fetch(`${OLLAMA_URL}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "llama3",
        prompt: fullPrompt,
        stream: false,
        options: {
          temperature: 0.3,
          num_predict: 300
        }
      })
    });

    if (!res.ok && retries > 0) {
      console.warn(`Ollama busy. Retrying in ${delay}ms...`);
      await new Promise((r) => setTimeout(r, delay));
      return fetchWithRetry(retries - 1, delay * 2);
    }

    return res;
  };

  /**
   * Call Ollama
   */
  const response = await fetchWithRetry();
  const data = await response.json();

  console.log("Ollama raw response:", data);

  if (!response.ok) {
    throw new Error(
      `Ollama API Error (${response.status}): ${data?.error || "Unknown error"}`
    );
  }

  const rawText = data?.response;

  if (!rawText) {
    throw new Error("Ollama returned an empty response.");
  }

  console.log("Ollama raw text response:", rawText);

  try {
    const parsed = JSON.parse(rawText);

    return {
      aiTitle: parsed.aiTitle || step.title || "Untitled Step",
      aiDescription:
        parsed.aiDescription ||
        step.description ||
        "No description available.",
      aiStepSummary:
        parsed.aiStepSummary ||
        parsed.aiTitle ||
        step.title ||
        "Step action"
    };
  } catch (err: any) {
    await insertExportTourStepsLogSP(step.title || "unknown", "system", "system", 0, 'failed', `${err.message}`, false, "system");
    console.error("Failed to parse Ollama JSON. Raw text:", rawText);

    // 🔒 Guaranteed safe fallback (NEVER breaks export)
    return {
      aiTitle: step.title || "Untitled Step",
      aiDescription: step.description || "No description available.",
      aiStepSummary: step.title || "Step action"
    };
  }
}

export async function locateElement(
  context: Page | Frame,
  cfg: {
    selector_type: "xpath" | "css";
    primary_selector: string;
    fallback_selectors?: string[];
  }
): Promise<Locator | null> {
  // 1. Build priority list of selectors
  const selectors = [
    cfg.primary_selector,
    ...(cfg.fallback_selectors || [])
  ].filter(Boolean); // remove empty/null

  for (const selector of selectors) {
    try {
      // 2. Intelligent XPath detection
      // Only apply cfg.selector_type to primary_selector, otherwise guess based on syntax
      const isPrimary = selector === cfg.primary_selector;
      const explicitXpath = isPrimary && cfg.selector_type === "xpath";
      const implicitXpath = selector.startsWith("//") || selector.startsWith("(//") || selector.startsWith("xpath=");

      const isXPath = explicitXpath || implicitXpath;

      // Remove "xpath=" prefix if present to avoid duplication
      const cleanSelector = selector.replace(/^xpath=/, "");

      const locator = isXPath
        ? context.locator(`xpath=${cleanSelector}`)
        : context.locator(cleanSelector);

      // 3. Smart Wait: Give each selector a chance to appear (React hydration etc.)
      // We use a short timeout (5s) to avoid slowing down too much on failures
      try {
        await locator.first().waitFor({ state: "attached", timeout: 5000 });
      } catch (e) {
        // Timeout means not found yet, but we check count() to be sure
      }

      // 4. Verification
      const count = await locator.count();
      if (count > 0) {
        // Found it!
        console.log(`Element located using: ${selector} (Count: ${count})`);
        return locator.first();
      }
    } catch (err) {
      console.warn(`Selector check failed for: ${selector}`, err);
      continue;
    }
  }

  return null;
}


/**
 * Highlight element by injecting overlay box
 */
export async function highlightElement(
  context: Page | Frame,
  element: Locator | ElementHandle
) {
  let box;

  // ✅ Locator
  if ("boundingBox" in element) {
    box = await element.boundingBox();
  } else {
    throw new Error(
      "highlightElement: element is not a Playwright Locator or ElementHandle"
    );
  }

  if (!box) return;

  await context.evaluate((rect) => {
    const old = document.getElementById("__pathsmart_highlight__");
    if (old) old.remove();

    const overlay = document.createElement("div");
    overlay.id = "__pathsmart_highlight__";
    overlay.style.position = "absolute";
    overlay.style.top = `${rect.y + window.scrollY}px`;
    overlay.style.left = `${rect.x + window.scrollX}px`;
    overlay.style.width = `${rect.width}px`;
    overlay.style.height = `${rect.height}px`;
    overlay.style.border = "3px solid #4f46e5";
    overlay.style.borderRadius = "6px";
    overlay.style.boxShadow = "0 0 0 9999px rgba(0,0,0,0.25)";
    overlay.style.zIndex = "999999";
    overlay.style.pointerEvents = "none";

    document.body.appendChild(overlay);
  }, box);
}

/**
 * Capture FULL PAGE screenshot with highlighted element
 */
export async function captureStepScreenshot(
  page: Page,
  step: any,
  exportId: string
): Promise<{ normalPath: string; highlightedPath: string }> {
  try {
    await page.goto(step.target_url, { waitUntil: "networkidle" });
    try {
      await page.waitForLoadState("domcontentloaded", { timeout: 10000 });
    } catch (e) {
      console.warn("Wait for domcontentloaded timeout, proceeding...");
    }

    // ✅ Force consistent resolution
    await page.setViewportSize({ width: 1580, height: 920 });

    let element: Locator | null = null;
    let context: Page | Frame = page;

    // Ensure cfg is an object
    let cfg = step.cfg;
    if (typeof cfg === "string") {
      try {
        cfg = JSON.parse(cfg);
      } catch (e) {
        console.warn("Failed to parse step.cfg JSON:", e);
      }
    }

    // Sanity check for cfg
    if (!cfg || !cfg.primary_selector) {
      console.warn("Invalid selector config:", cfg);
      throw new Error(`Invalid selector configuration for step ${step.step_no}`);
    }

    element = await locateElement(page, cfg);

    if (!element) {
      for (const frame of page.frames()) {
        if (frame === page.mainFrame()) continue;
        element = await locateElement(frame, cfg);
        if (element) {
          context = frame;
          break;
        }
      }
    }

    if (!element) {
      throw new Error(`Element not found for step ${step.step_no}`);
    }

    await element.scrollIntoViewIfNeeded();
    await element.waitFor({ state: "visible", timeout: 5000 });

    const dir = `uploads/exports/${exportId}`;
    fs.mkdirSync(dir, { recursive: true });

    const box = await element.boundingBox();
    if (!box) throw new Error("Bounding box not found");

    // 🔥 Fixed export region size (for 1280 layout)
    const REGION_WIDTH = 1250;
    const REGION_HEIGHT = 800;

    const viewportWidth = 1580;
    const viewportHeight = 820;

    // Center region around element
    let clipX = box.x + box.width / 2 - REGION_WIDTH / 2;
    let clipY = box.y + box.height / 2 - REGION_HEIGHT / 2;

    // Prevent overflow outside viewport
    clipX = Math.max(0, Math.min(clipX, viewportWidth - REGION_WIDTH));
    clipY = Math.max(0, Math.min(clipY, viewportHeight - REGION_HEIGHT));

    const clip = {
      x: clipX,
      y: clipY,
      width: REGION_WIDTH,
      height: REGION_HEIGHT,
    };

    /* -----------------------------
       📸 NORMAL SCREENSHOT
    ------------------------------*/
    const normalPath = `${dir}/step-${step.step_no}-normal.png`;

    await page.screenshot({
      path: normalPath,
      clip,
    });

    /* -----------------------------
       📸 HIGHLIGHTED SCREENSHOT
    ------------------------------*/
    await highlightElement(context, element);
    await page.waitForTimeout(300);

    const highlightedPath = `${dir}/step-${step.step_no}-highlight.png`;

    await page.screenshot({
      path: highlightedPath,
      clip,
    });

    return {
      normalPath,
      highlightedPath,
    };
  } catch (err) {
    console.error("Error in captureStepScreenshot:", err);
    await insertExportTourStepsLogSP(
      step.title || "unknown",
      "system",
      "system",
      step.step_no,
      "failed",
      `${(err as Error).message}`,
      false,
      "system"
    );
    throw err;
  }
}


export type GuidePdfInput = {
  guideTitle: string;
  guideSummary: string;
  steps: Array<{
    stepNo: number;
    aiTitle: string;
    aiDescription: string;
    aiSummary?: string;
    screenshotPath: string;
    highlightedScreenshotPath?: string;
  }>;
};

export interface GuideDocxInput {
  guideTitle: string;
  guideSummary: string;
  steps: {
    stepNo: number;
    aiTitle: string;
    aiDescription: string;
    aiSummary?: string;
    screenshotBase64?: string;
    highlightedScreenshotBase64?: string;
    display_css?: string;
    display_type?: string;
  }[];
}

async function base64ToCompressedImage(
  base64: string | undefined
): Promise<Buffer | null> {
  if (!base64) return null;
  const trimmed = base64.trim();
  if (!trimmed) return null;
  const commaIndex = trimmed.indexOf(",");
  const raw =
    trimmed.startsWith("data:image") && commaIndex !== -1
      ? trimmed.slice(commaIndex + 1)
      : trimmed;

  let sourceBuffer: Buffer;
  try {
    sourceBuffer = Buffer.from(raw, "base64");
  } catch {
    return null;
  }

  if (sourceBuffer.length < 8) return null;

  const sharpModule = require("sharp");
  const image = sharpModule(sourceBuffer, { failOnError: true });
  const metadata = await image.metadata();

  const width =
    metadata.width && metadata.width > 0 ? metadata.width : undefined;

  let pipeline = image;

  if (width && width > 1200) {
    pipeline = pipeline.resize({ width: 1200 });
  }

  const compressed = await pipeline.jpeg({ quality: 75 }).toBuffer();

  return compressed;
}

/* =========================================================
   OVERVIEW TABLE (FIRST PAGE)
========================================================= */

function drawOverviewTable(
  doc: PDFKit.PDFDocument,
  startY: number,
  steps: {
    stepNo: number;
    aiTitle: string;
    aiSummary?: string;
  }[]
) {
  const margin = doc.page.margins.left;
  const pageWidth = doc.page.width;
  const tableWidth = pageWidth - margin * 2;

  const colStep = 60;
  const colTitle = 200;
  const colSummary = tableWidth - colStep - colTitle;

  const rowHeight = 28;
  let y = startY;

  /* ---------- Header ---------- */
  doc.rect(margin, y, tableWidth, rowHeight).fill("#F1F5F9");

  doc
    .fillColor("#0F172A")
    .fontSize(12)
    .text("Step", margin + 10, y + 8, { width: colStep })
    .text("Title", margin + colStep + 10, y + 8, {
      width: colTitle,
    })
    .text("Summary", margin + colStep + colTitle + 10, y + 8, {
      width: colSummary,
    });

  doc
    .strokeColor("#CBD5E1")
    .rect(margin, y, tableWidth, rowHeight)
    .stroke();

  y += rowHeight;

  /* ---------- Rows ---------- */
  steps.forEach((step, index) => {
    const bg = index % 2 === 0 ? "#FFFFFF" : "#F8FAFC";

    doc.rect(margin, y, tableWidth, rowHeight).fill(bg);

    doc
      .fillColor("#020617")
      .fontSize(11)
      .text(String(step.stepNo), margin + 10, y + 8, {
        width: colStep,
      })
      .text(step.aiTitle, margin + colStep + 10, y + 8, {
        width: colTitle,
        ellipsis: true,
      })
      .text(step.aiSummary || "-", margin + colStep + colTitle + 10, y + 8, {
        width: colSummary,
        ellipsis: true,
      });

    doc
      .strokeColor("#E2E8F0")
      .rect(margin, y, tableWidth, rowHeight)
      .stroke();

    y += rowHeight;
  });

  doc.moveDown(2);
}

/* =========================================================
   STEP CONTENT BOX (ONLY FOR STEP PAGES)
========================================================= */

function drawContentBox(
  doc: PDFKit.PDFDocument,
  startY: number,
  height: number
) {
  const margin = doc.page.margins.left;
  const pageWidth = doc.page.width;

  doc
    .save()
    .roundedRect(
      margin - 10,
      startY - 10,
      pageWidth - margin * 2 + 20,
      height,
      8
    )
    .lineWidth(1)
    .strokeColor("#CBD5E1")
    .stroke()
    .restore();
}

/* =========================================================
   MAIN PDF GENERATOR
========================================================= */

export async function generateGuidePdf(
  data: GuidePdfInput,
  outputDir: string,
  fileName = "guide.pdf"
): Promise<string> {
  try {
    fs.mkdirSync(outputDir, { recursive: true });
    const outputPath = path.join(outputDir, fileName);

    const doc = new PDFDocument({
      size: "A4",
      margin: 60,
    });

    doc.pipe(fs.createWriteStream(outputPath));

    doc
      .fontSize(28)
      .text(data.guideTitle, { align: "center" })
      .moveDown(1.5);

    doc
      .fontSize(14)
      .fillColor("gray")
      .text("Guide Overview", { align: "center" })
      .moveDown(1);

    doc
      .fontSize(12)
      .fillColor("black")
      .text(data.guideSummary, { lineGap: 6 })
      .moveDown(1.5);

    doc.fontSize(16).text("Steps Overview").moveDown(0.5);

    drawOverviewTable(
      doc,
      doc.y,
      data.steps.map((s) => ({
        stepNo: s.stepNo,
        aiTitle: s.aiTitle,
        aiSummary: s.aiSummary,
      }))
    );

    doc.addPage();

    for (const step of data.steps) {
      const contentStartY = doc.y;

      doc
        .fontSize(18)
        .text(`Step ${step.stepNo}: ${step.aiTitle}`)
        .moveDown(0.5);

      doc.fontSize(12).text(step.aiDescription, { lineGap: 5 }).moveDown(0.5);

      if (step.aiSummary) {
        doc
          .fontSize(11)
          .fillColor("gray")
          .text(`Summary: ${step.aiSummary}`)
          .fillColor("black")
          .moveDown(0.5);
      }

      if (fs.existsSync(step.screenshotPath)) {
        doc.image(step.screenshotPath, {
          fit: [450, 300],
          align: "center",
        });
      }

      if (
        step.highlightedScreenshotPath &&
        fs.existsSync(step.highlightedScreenshotPath)
      ) {
        doc.moveDown(0.5);
        doc.image(step.highlightedScreenshotPath, {
          fit: [450, 300],
          align: "center",
        });
      }

      const contentHeight = doc.y - contentStartY + 20;

      // ✅ Draw boundary ONLY for step content
      drawContentBox(doc, contentStartY, contentHeight);

      doc.addPage();
    }

    const centerY = doc.page.height / 2 - 40;

    doc
      .fontSize(26)
      .text("Thank You", 0, centerY, {
        align: "center",
      })
      .moveDown(1);

    doc
      .fontSize(12)
      .fillColor("gray")
      .text(
        "We hope this guide helps you complete your task smoothly.\n\nPowered by Pathsmart AI",
        { align: "center" }
      )
      .fillColor("black");

    doc.end();

    return outputPath;
  }
  catch (err) {
    console.error("Error in generateGuidePdf:", err);
    throw err;
  }
}

export async function generateGuideDocx(
  data: GuideDocxInput
): Promise<Buffer> {
  const children: any[] = [];

  children.push(
    new Paragraph({
      text: data.guideTitle,
      heading: HeadingLevel.HEADING_1,
      alignment: AlignmentType.CENTER,
    })
  );

  children.push(
    new Paragraph({
      text: "Guide Overview",
      alignment: AlignmentType.CENTER,
    })
  );

  if (data.guideSummary) {
    children.push(
      new Paragraph({
        children: [new TextRun({ text: data.guideSummary })],
      })
    );
  }

  children.push(new Paragraph({ text: "" }));

  children.push(
    new Paragraph({
      text: "Steps Overview",
      heading: HeadingLevel.HEADING_2,
    })
  );

  children.push(new Paragraph({ text: "" }));

  const overviewRows = [
    new TableRow({
      children: [
        new TableCell({ children: [new Paragraph("Step No")] }),
        new TableCell({ children: [new Paragraph("Title")] }),
        new TableCell({ children: [new Paragraph("Summary")] }),
      ],
    }),
    ...data.steps.map(
      (step) =>
        new TableRow({
          children: [
            new TableCell({
              children: [new Paragraph(step.stepNo.toString())],
            }),
            new TableCell({
              children: [new Paragraph(step.aiTitle)],
            }),
            new TableCell({
              children: [new Paragraph(step.aiSummary || "")],
            }),
          ],
        })
    ),
  ];

  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: overviewRows,
    })
  );

  for (let index = 0; index < data.steps.length; index++) {
    const step = data.steps[index];
    if (index > 0) {
      children.push(
        new Paragraph({
          text: "",
          pageBreakBefore: true,
        })
      );
    }

    const stepChildren: any[] = [];

    stepChildren.push(
      new Paragraph({
        text: `Step ${step.stepNo}: ${step.aiTitle}`,
        heading: HeadingLevel.HEADING_2,
      })
    );

    if (step.aiDescription) {
      stepChildren.push(
        new Paragraph({
          text: step.aiDescription,
        })
      );
    }

    if (step.aiSummary) {
      stepChildren.push(
        new Paragraph({
          children: [
            new TextRun({
              text: `Summary: ${step.aiSummary}`,
              italics: true,
            }),
          ],
        })
      );
    }

    if (step.screenshotBase64) {
      stepChildren.push(new Paragraph({ text: "" }));
    }

    if (step.screenshotBase64) {
      const normalBuffer = await base64ToCompressedImage(
        step.screenshotBase64
      );
      if (normalBuffer) {
        stepChildren.push(
          new Paragraph({
            children: [
              new ImageRun({
                data: normalBuffer,
                transformation: {
                  width: 450,
                },
              } as any),
            ],
          })
        );
      }
    }

    if (step.highlightedScreenshotBase64) {
      const highlightedBuffer = await base64ToCompressedImage(
        step.highlightedScreenshotBase64
      );
      if (highlightedBuffer) {
        stepChildren.push(
          new Paragraph({
            children: [
              new ImageRun({
                data: highlightedBuffer,
                transformation: {
                  width: 450,
                },
              } as any),
            ],
          })
        );
      }
    }

    if (step.display_type || step.display_css) {
      stepChildren.push(new Paragraph({ text: "" }));
      if (step.display_type) {
        stepChildren.push(
          new Paragraph({
            children: [
              new TextRun({ text: "Display type: " }),
              new TextRun({ text: step.display_type }),
            ],
          })
        );
      }

      if (step.display_css) {
        let selectorInfo = step.display_css;
        if (selectorInfo.length > 400) {
          selectorInfo = selectorInfo.slice(0, 400) + "...";
        }
        stepChildren.push(
          new Paragraph({
            children: [
              new TextRun({ text: "Display config: " }),
              new TextRun({ text: selectorInfo }),
            ],
          })
        );
      }
    }

    const stepTable = new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              children: stepChildren,
            }),
          ],
        }),
      ],
    });

    children.push(stepTable);
  }

  children.push(
    new Paragraph({
      text: "Thank You",
      alignment: AlignmentType.CENTER,
      heading: HeadingLevel.HEADING_1,
    })
  );

  children.push(
    new Paragraph({
      text:
        "We hope this guide helps you complete your task smoothly.\n\nPowered by Pathsmart AI",
      alignment: AlignmentType.CENTER,
    })
  );

  const doc = new Document({
    creator: "Pathsmart AI",
    title: data.guideTitle,
    description: data.guideSummary,
    sections: [
      {
        properties: {},
        children,
      },
    ],
  });

  return await Packer.toBuffer(doc);
}
export async function generateGuideDoc(steps: any[], guideId: string) {
  try {
    steps.sort((a, b) => a.stepNo - b.stepNo);

    const children: any[] = [];

    // =========================
    // ✅ TITLE (BIG + CENTER)
    // =========================
    children.push(
      new Paragraph({
        children: [
          new TextRun({
            text: "Tour Guide",
            bold: true,
            size: 40,
          }),
        ],
        alignment: AlignmentType.CENTER,
        spacing: { after: 400 },
      })
    );

    // =========================
    // ✅ OVERVIEW
    // =========================
    children.push(
      new Paragraph({
        text: "Guide Overview",
        alignment: AlignmentType.CENTER,
        spacing: { after: 200 },
      })
    );

    children.push(
      new Paragraph({
        children: [
          new TextRun({
            text: `This guide contains ${steps.length} steps explaining the tour workflow.`,
            color: "666666",
          }),
        ],
        alignment: AlignmentType.CENTER,
        spacing: { after: 400 },
      })
    );

    // =========================
    // ✅ TABLE OVERVIEW
    // =========================
    const tableRows = [
      new TableRow({
        children: ["Step", "Title", "Summary"].map((t) =>
          new TableCell({
            children: [
              new Paragraph({
                children: [new TextRun({ text: t, bold: true })],
              }),
            ],
          })
        ),
      }),
      ...steps.map(
        (s) =>
          new TableRow({
            children: [
              new TableCell({
                children: [new Paragraph(String(s.stepNo))],
              }),
              new TableCell({
                children: [new Paragraph(s.aiTitle)],
              }),
              new TableCell({
                children: [new Paragraph(s.aiSummary || "")],
              }),
            ],
          })
      ),
    ];

    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: tableRows,
      })
    );

    children.push(new Paragraph({ children: [new PageBreak()] }));

    // =========================
    // ✅ STEP CARDS (LIKE PDF)
    // =========================
    for (const step of steps) {
      const cardContent: any[] = [];

      // Title
      cardContent.push(
        new Paragraph({
          children: [
            new TextRun({
              text: `Step ${step.stepNo}: ${step.aiTitle}`,
              bold: true,
              size: 28,
            }),
          ],
          spacing: { after: 200 },
        })
      );

      // Description
      cardContent.push(
        new Paragraph({
          text: step.aiDescription,
          spacing: { after: 150 },
        })
      );

      // Summary
      if (step.aiSummary) {
        cardContent.push(
          new Paragraph({
            children: [
              new TextRun({
                text: `Summary: ${step.aiSummary}`,
                italics: true,
                color: "666666",
              }),
            ],
            spacing: { after: 200 },
          })
        );
      }

      // Image helper
      const addImage = (imgRel: string) => {
        const imgPath = path.join(process.cwd(), imgRel);
        if (!fs.existsSync(imgPath)) return;

        const img = fs.readFileSync(imgPath);
        const ext = path.extname(imgPath).toLowerCase();

        const type =
          ext === ".png"
            ? "png"
            : ext === ".jpg" || ext === ".jpeg"
            ? "jpg"
            : "png";

        cardContent.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new ImageRun({
                data: img,
                transformation: { width: 450, height: 300 },
                type,
              }),
            ],
            spacing: { after: 200 },
          })
        );
      };

      addImage(step.screenshotPath);
      addImage(step.highlightedScreenshotPath);

      // =========================
      // ✅ CARD BOX (LIKE PDF)
      // =========================
      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          margins: {
            top: 200,
            bottom: 200,
            left: 300,
            right: 300,
          },
          borders: {
            top: { style: BorderStyle.SINGLE, size: 2, color: "CCCCCC" },
            bottom: { style: BorderStyle.SINGLE, size: 2, color: "CCCCCC" },
            left: { style: BorderStyle.SINGLE, size: 2, color: "CCCCCC" },
            right: { style: BorderStyle.SINGLE, size: 2, color: "CCCCCC" },
          },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  children: cardContent,
                }),
              ],
            }),
          ],
        })
      );

      // New page for each step
      children.push(new Paragraph({ children: [new PageBreak()] }));
    }

    // =========================
    // ✅ FOOTER
    // =========================
    children.push(
      new Paragraph({
        children: [
          new TextRun({
            text: "Thank You",
            bold: true,
            size: 32,
          }),
        ],
        alignment: AlignmentType.CENTER,
        spacing: { after: 200 },
      })
    );

    children.push(
      new Paragraph({
        text:
          "We hope this guide helps you complete your task smoothly.\n\nPowered by Pathsmart AI",
        alignment: AlignmentType.CENTER,
      })
    );

    // =========================
    // ✅ CREATE DOC
    // =========================
    const doc = new Document({
      sections: [
        {
          properties: {
            page: {
              margin: {
                top: 800,
                bottom: 800,
                left: 800,
                right: 800,
              },
            },
          },
          children,
        },
      ],
    });

    const buffer = await Packer.toBuffer(doc);

    const outputDir = path.join(
      process.cwd(),
      "uploads",
      "exports",
      guideId
    );

    fs.mkdirSync(outputDir, { recursive: true });

    const filePath = path.join(outputDir, `guide_${Date.now()}.docx`);
    fs.writeFileSync(filePath, buffer);

    return filePath;
  } catch (err) {
    console.error("DOCX UI error:", err);
    throw err;
  }
}