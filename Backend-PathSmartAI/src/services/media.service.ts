import { StorageService } from "./storage.service";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { pool } from "../db";
import { env } from "../config/env";

export class MediaService {
  /**
   * Uploads media, saves to the configured storage, and inserts DB record
   * @param fileData base64 string or Buffer
   * @param productId product uuid
   * @param userId user uuid
   * @param originalName optional file name
   * @param mediaType optional media type e.g., 'inline', 'attachment'
   * @param articleId optional article id
   */
  static async uploadMedia(
    fileData: string | Buffer, 
    productId: string | undefined, 
    userId: string, 
    originalName?: string,
    mediaType?: string,
    articleId?: string
  ) {
    const baseUploads = path.join(process.cwd(), "uploads");
    let uploadDir = baseUploads;
    
    if (productId) uploadDir = path.join(uploadDir, productId);
    if (articleId) uploadDir = path.join(uploadDir, articleId);

    let buffer: Buffer;
    let extension = "bin";
    let mimeType = "";
    
    if (typeof fileData === "string") {
      const matches = fileData.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
      if (matches && matches.length === 3) {
        mimeType = matches[1];
        fileData = matches[2];
        const extMatch = mimeType.split("/")[1];
        if (extMatch) {
           extension = extMatch;
           if(extension.includes('+')) extension = extension.split('+')[0];
        }
      }
      buffer = Buffer.from(fileData, "base64");
    } else {
      buffer = fileData;
      if (originalName) {
        const parts = originalName.split('.');
        if (parts.length > 1) {
          extension = parts.pop() || "bin";
        }
      }
    }

    // Determine correct extension based on mimeType or original extension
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
      "video/x-ms-wmv": "wmv"
    };

    if (mimeType && mimeToExt[mimeType]) {
      extension = mimeToExt[mimeType];
    }

    // Extensions come from user-supplied filenames or MIME subtypes. Strip
    // anything that is not alphanumeric so a crafted name cannot influence the
    // path (`x./../../etc` and similar).
    extension = extension.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 12) || "bin";

    const uniqueFilename = `${crypto.randomUUID()}.${extension}`;
    const filePath = path.resolve(uploadDir, uniqueFilename);
    // Containment: the resolved path must stay inside uploads/ no matter what
    // was supplied for productId/articleId/extension.
    const uploadsRoot = path.resolve(baseUploads);
    if (filePath !== uploadsRoot && !filePath.startsWith(uploadsRoot + path.sep)) {
      throw new Error("Resolved media path escapes the uploads directory");
    }

    if (env.STORAGE_PROVIDER === "supabase") {
      await StorageService.saveArticle(path.relative(uploadsRoot, filePath).split(path.sep).join("/"), buffer);
    } else {
      if (process.env.VERCEL) throw new Error("Configure Supabase Storage for article uploads on Vercel");
      await fs.promises.mkdir(uploadDir, {recursive:true});
      await fs.promises.writeFile(filePath, buffer);
    }

    // Build URL from configuration instead of a hardcoded localhost origin.
    const baseUrl = (env.BACKEND_URL || `http://localhost:${env.PORT}`).replace(/\/+$/, "");
    let fileUrl = `${baseUrl}/uploads`;
    if (productId) fileUrl += `/${productId}`;
    if (articleId) fileUrl += `/${articleId}`;
    fileUrl += `/${uniqueFilename}`;

    try {
      await pool.query(
        `INSERT INTO tbl_media_details (
          media_id, product_id, user_id, media_name, media_url, media_type, article_id, created_by, created_date, is_active
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), true)`,
        [
          crypto.randomUUID(), 
          productId || null, 
          userId, 
          originalName || uniqueFilename, 
          fileUrl,
          mediaType || null,
          articleId || null,
          userId
        ]
      );
    } catch (e) {
      console.error("Failed to insert media into DB", e);
    }

    return fileUrl;
  }
}
