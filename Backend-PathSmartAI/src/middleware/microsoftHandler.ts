import axios from "axios";
const microsoft = require("../repositories/microsoft.repository");

import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  ImageRun,
  HeadingLevel,
  AlignmentType,
  Table,
  TableRow,
  TableCell,
  WidthType,
  VerticalAlign,
  Footer,
} from "docx";
import sizeOf from "image-size";

import { BufferValidator } from "../utils/bufferValidator";
import sharp from "sharp";
import fs from "fs";
import path from "path";

declare const guard: any;
declare const repo: any;




export async function resolveAndCompressImage(
  imagePath?: string
): Promise<{ buffer: Buffer; type: "png" | "jpg" } | null> {
  try {
    if (!imagePath) return null;

    const absolutePath = path.resolve(imagePath);

    if (!fs.existsSync(absolutePath)) {
      console.warn("Image not found:", absolutePath);
      return null;
    }

    const originalBuffer = fs.readFileSync(absolutePath);

    const metadata = await sharp(originalBuffer).metadata();

    let processedBuffer: Buffer;
    let type: "png" | "jpg" = "png";

    if (metadata.format === "png") {
      // Keep PNG (lossless)
      processedBuffer = await sharp(originalBuffer)
        .rotate()
        .resize({
          width: 1800, // higher resolution
          withoutEnlargement: true,
        })
        .png({ compressionLevel: 3 }) // lower compression = better quality
        .toBuffer();

      type = "png";
    } else {
      // For JPG
      processedBuffer = await sharp(originalBuffer)
        .rotate()
        .resize({
          width: 1800,
          withoutEnlargement: true,
        })
        .jpeg({ quality: 95 }) // high quality
        .toBuffer();

      type = "jpg";
    }

    return { buffer: processedBuffer, type };

  } catch (err) {
    console.error("Image processing failed:", err);
    return null;
  }
}



export async function ensureMicrosoftConnection(req: any) {
  try {
    console.log(req.params.userId, "user id check");
    const integration = await microsoft.getMicrosoftIntegrationSP(
      req.params.userId,
    );
    console.log(integration, "integration check");
    console.log(integration[0].id, "integration check");
    const now = new Date();
    const expiry = new Date(integration[0].expires_at);
    console.log("not expire");

    if (now >= expiry) {
      console.log("Access token expired. Refreshing...");
      console.log("expire");
      const refreshResponse = await axios.post(
        "https://login.microsoftonline.com/common/oauth2/v2.0/token",
        new URLSearchParams({
          client_id: process.env.MS_CLIENT_ID!,
          client_secret: process.env.MS_CLIENT_SECRET!,
          refresh_token: integration[0].refresh_token,
          grant_type: "refresh_token",
        }),
        {
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
          },
        },
      );
      console.log(refreshResponse.data, "refresh response check");
      const newAccessToken = refreshResponse.data.access_token;
      const newRefreshToken = refreshResponse.data.refresh_token;
      const newExpiresIn = refreshResponse.data.expires_in;

      console.log("Token refreshed successfully. Updating database...");
      console.log("New access token:", newAccessToken);
      console.log("New refresh token:", newRefreshToken);
      console.log("New expires in:", newExpiresIn);

      const newExpiryDate = new Date(Date.now() + newExpiresIn * 1000);



      await microsoft.insertMicrosoftIntegrationSP(
        req.params.userId,
        req.params.userId,
        req.params.email,
        newAccessToken,
        newRefreshToken,
        newExpiryDate,
        true,
      );

      return { access_token: newAccessToken, is_expired: true };
    }

    return { access_token: integration[0].access_token, is_expired: false };

  } catch (error: any) {

    console.error("ensureMicrosoftConnection error:", error);
    throw error;
  }
}

interface StepInput {
  stepNo: number;
  aiTitle: string;
  aiDescription: string;
  aiSummary?: string;
  screenshotPath?: string;
  highlightedScreenshotPath?: string;
}

export async function generateGuideDocx(
  stepsInput: any,
  guideId: string
): Promise<Buffer> {

  if (!Array.isArray(stepsInput) || stepsInput.length === 0) {
    throw new Error("Steps array is invalid or empty");
  }

  const sections: any[] = [];

  /* ============================================================
     1️⃣ COVER PAGE
  ============================================================ */

  const coverChildren: any[] = [];

  coverChildren.push(
    new Paragraph({
      text: `Tour Guide - ${guideId}`,
      heading: HeadingLevel.HEADING_1,
      alignment: AlignmentType.CENTER,
      spacing: { after: 400 },
    })
  );

  coverChildren.push(
    new Paragraph({
      text: "Guide Overview",
      heading: HeadingLevel.HEADING_2,
      spacing: { after: 200 },
    })
  );

  coverChildren.push(
    new Paragraph({
      text: `This guide contains ${stepsInput.length} steps explaining the tour workflow.`,
      spacing: { after: 400 },
    })
  );

  coverChildren.push(
    new Paragraph({
      text: "Steps Overview",
      heading: HeadingLevel.HEADING_2,
      spacing: { after: 200 },
    })
  );

  const overviewRows = [
    new TableRow({
      children: [
        createHeaderCell("Step"),
        createHeaderCell("Title"),
        createHeaderCell("Summary"),
      ],
    }),
  ];

  for (const step of stepsInput) {
    overviewRows.push(
      new TableRow({
        children: [
          createValueCell(step.stepNo.toString()),
          createValueCell(step.aiTitle || ""),
          createValueCell(step.aiDescription || ""),
        ],
      })
    );
  }

  coverChildren.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: overviewRows,
    })
  );

  sections.push({
    properties: {},
    children: coverChildren,
  });

  /* ============================================================
     2️⃣ STEP PAGES
  ============================================================ */

  for (const step of stepsInput) {

    const children: any[] = [];

    children.push(
      new Paragraph({
        text: `Step ${step.stepNo}: ${step.aiTitle}`,
        heading: HeadingLevel.HEADING_2,
        spacing: { after: 200 },
      })
    );

    children.push(
      new Paragraph({
        text: step.aiDescription || "",
        spacing: { after: 150 },
      })
    );

    children.push(
      new Paragraph({
        children: [
          new TextRun({
            text: `Summary: ${step.aiDescription || ""}`,
            italics: true,
            color: "666666",
          }),
        ],
        spacing: { after: 300 },
      })
    );

    // Highlight Screenshot (Primary)
    await pushImage(children, step.highlightedScreenshotPath);

    // Normal Screenshot (Secondary)
    await pushImage(children, step.screenshotPath);

    sections.push({
      properties: {
        page: {
          margin: {
            top: 1000,
            bottom: 1000,
            left: 1200,
            right: 1200,
          },
        },
      },
      children,
    });
  }

  /* ============================================================
     3️⃣ THANK YOU PAGE
  ============================================================ */

  sections.push({
    properties: {},
    children: [
      new Paragraph({
        text: "Thank You",
        heading: HeadingLevel.HEADING_1,
        alignment: AlignmentType.CENTER,
        spacing: { after: 300 },
      }),
      new Paragraph({
        text: "We hope this guide helps you complete your task smoothly.",
        alignment: AlignmentType.CENTER,
        spacing: { after: 200 },
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({
            text: "Powered by Pathsmart AI",
            italics: true,
          }),
        ],
      }),
    ],
  });

  const doc = new Document({ sections });

  return await Packer.toBuffer(doc);
}

/* ============================================================
   HELPER FUNCTIONS
============================================================ */

function createHeaderCell(text: string) {
  return new TableCell({
    shading: { fill: "E5E7EB" },
    children: [
      new Paragraph({
        children: [new TextRun({ text, bold: true })],
      }),
    ],
  });
}

function createValueCell(text: string) {
  return new TableCell({
    children: [new Paragraph(text)],
  });
}

async function pushImage(children: any[], imagePath: string) {
  const result = await resolveAndCompressImage(imagePath);
  if (!result?.buffer) return;

  const dimensions = sizeOf(result.buffer);
  const displayWidth = 600;
  const ratio = displayWidth / (dimensions.width || displayWidth);
  const calculatedHeight = Math.round(
    (dimensions.height || 400) * ratio
  );

  children.push(
    new Paragraph({
      children: [
        new ImageRun({
          data: result.buffer,
          transformation: {
            width: displayWidth,
            height: calculatedHeight,
          },
          type: result.type,
        }),
      ],
      alignment: AlignmentType.CENTER,
      spacing: { before: 200, after: 200 },
    })
  );
}


exports.uploadDocToOneDrive = async (
  guide: any,
  buffer: any,
  userId: string
) => {
  try {


    console.log("Uploading document to OneDrive for user", userId, guide);
    const data = await microsoft.getMicrosoftIntegrationSP(userId);
    console.log(data, "data");
    console.log(data, "access token check in upload function");
    console.log(data[0].access_token, "access token check in upload function");

    const token = data[0].access_token;


    if (!Buffer.isBuffer(buffer)) {
      throw new Error("Invalid DOCX buffer");
    }

    const response = await axios.put(
      `https://graph.microsoft.com/v1.0/me/drive/root:/Guides/Guide-${guide}.docx:/content`,
      buffer,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        },
        maxBodyLength: Infinity,
        maxContentLength: Infinity,
        transformRequest: [(data) => data],
      }
    );
    console.log(response.data, "upload response check final");


    await microsoft.insertMicrosoftGuideDetailsSP(
      guide,
      userId,
      response.data.id,
      response.data.webUrl,
      response.data.parentReference?.id ?? null,
      response.data.name,
      response.data.eTag?.split(",")[1]?.replace('"', '') ?? null,
      1,
      "in_sync",
      response.data.eTag,
      new Date(),
      new Date(response.data.lastModifiedDateTime),
      response.data.size,
      response.data.file?.hashes?.quickXorHash ?? null
    );

    return response.data;

  }

  catch (err: any) {
    console.log(err, "error check in upload function");
    console.error("Error in uploadDocToOneDrive:", err.message);
    throw err;
  }
}

