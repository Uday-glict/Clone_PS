import fs from "fs";
import path from "path";
import { v4 as uuidv4 } from "uuid";
import pino from "pino";

const logger = pino();

export interface MediaFile {
  mediaId: string;
  tempFileId?: string;
  mediaType: "image" | "video" | "document";
  mediaName: string;
  mediaUrl: string;
  mediaFormat: string;
  mediaSize: number;
  mediaSourceType: string;
  mediaBase64?: string;
}

export class MediaStorageUtil {
  private static baseDir = path.join(process.cwd(), "uploads", "media");

  static ensureDirectories() {
    const dirs = [
      this.baseDir,
      path.join(this.baseDir, "images"),
      path.join(this.baseDir, "videos"),
      path.join(this.baseDir, "documents"),
    ];

    dirs.forEach((dir) => {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
        logger.info({ dir }, "Created media directory");
      }
    });
  }

  static getMediaType(mimeType: string): "image" | "video" | "document" {
    if (mimeType.startsWith("image/")) return "image";
    if (mimeType.startsWith("video/")) return "video";
    return "document";
  }

  static getExtension(mimeType: string): string {
    const mimeToExt: Record<string, string> = {
      "image/jpeg": "jpg",
      "image/jpg": "jpg",
      "image/png": "png",
      "image/gif": "gif",
      "image/webp": "webp",
      "image/svg+xml": "svg",
      "image/bmp": "bmp",
      "video/mp4": "mp4",
      "video/webm": "webm",
      "video/ogg": "ogg",
      "video/quicktime": "mov",
      "video/x-msvideo": "avi",
      "video/x-flv": "flv",
      "video/x-matroska": "mkv",
      "video/x-ms-wmv": "wmv",
      "application/pdf": "pdf",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
    };
    return mimeToExt[mimeType] || "bin";
  }

  static async saveMedia(
    buffer: Buffer,
    originalName: string,
    mimeType: string,
    tempFileId?: string,
    sourceType: string = "extracted"
  ): Promise<MediaFile> {
    this.ensureDirectories();

    const mediaType = this.getMediaType(mimeType);
    const extension = this.getExtension(mimeType);
    const mediaId = uuidv4();
    const uniqueFilename = `${mediaId}.${extension}`;
    const subDir = mediaType === "image" ? "images" : mediaType === "video" ? "videos" : "documents";
    const filePath = path.join(this.baseDir, subDir, uniqueFilename);
    const fileUrl = `/uploads/media/${subDir}/${uniqueFilename}`;

    fs.writeFileSync(filePath, buffer);

    const mediaBase64 = buffer.toString("base64");
    const dataUri = `data:${mimeType};base64,${mediaBase64}`;

    logger.info({ mediaId, filePath, fileUrl }, "Media saved successfully");

    return {
      mediaId,
      tempFileId,
      mediaType,
      mediaName: originalName,
      mediaUrl: fileUrl,
      mediaFormat: extension,
      mediaSize: buffer.length,
      mediaSourceType: sourceType,
      mediaBase64: dataUri,
    };
  }
}
