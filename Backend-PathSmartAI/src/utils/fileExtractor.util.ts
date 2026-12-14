import * as mammoth from "mammoth";
import fs from "fs";
import { AppError } from "../errors/AppError";
import pino from "pino";
import { MediaService } from "../services/media.service";
import { extractPdfStructure } from "./pdfStructureExtractor.util";

const logger = pino();

export interface ExtractedMedia {
  mediaId?: string;
  mediaUrl: string;
  mediaBase64: string;
  mediaName: string;
  mediaType: string;
}

export interface ExtractedDocument {
  html: string;
  text: string;
  media: ExtractedMedia[];
}

export class FileExtractorUtil {
  private static MAX_FILE_SIZE = 26214400; // 25 MB (raised from 10 MB to match the import route limit)
  private static ALLOWED_MIMETYPES = [
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ];
  private static ALLOWED_EXTENSIONS = [".pdf", ".docx"];

  /**
   * Validates file before extraction.
   */
  static validateFile(file: Express.Multer.File | { buffer: Buffer; originalname: string; mimetype: string }): void {
    const fileName = file.originalname.toLowerCase();
    const extension = fileName.substring(fileName.lastIndexOf("."));

    if (!this.ALLOWED_EXTENSIONS.includes(extension)) {
      logger.warn({ fileName, extension }, "Validation failed: Unsupported extension");
      throw new AppError(`Unsupported file extension: ${extension}. Only .pdf and .docx are allowed.`, 400);
    }

    // A correct extension plus a generic binary type is a valid document that
    // the client simply did not label (drag/drop bridges, curl, older browsers).
    const genericMime = !file.mimetype || file.mimetype === "application/octet-stream";
    if (!this.ALLOWED_MIMETYPES.includes(file.mimetype) && !genericMime) {
      logger.warn({ fileName, mimetype: file.mimetype }, "Validation failed: Unsupported mimetype");
      throw new AppError("Invalid file type. Please upload a valid PDF or DOCX document.", 400);
    }

    if (file.buffer.length > this.MAX_FILE_SIZE) {
      logger.warn({ fileName, size: file.buffer.length }, "Validation failed: File too large");
      throw new AppError("File size exceeds 25MB limit.", 400);
    }

    if (file.buffer.length === 0) {
      logger.warn({ fileName }, "Validation failed: Empty upload");
      throw new AppError("Uploaded file is empty.", 400);
    }
  }

  /**
   * Extracts content from uploaded file and converts it to HTML with media.
   */
  static async extractFileContent(
    file: Express.Multer.File,
    options?: { userId?: string; productId?: string; articleId?: string }
  ): Promise<ExtractedDocument> {
    try {
      this.validateFile(file);

      const fileName = file.originalname;
      const isPdf = file.mimetype === "application/pdf" || fileName.toLowerCase().endsWith(".pdf");

      logger.info({ fileName, size: file.buffer.length }, "Extraction started");

      if (isPdf) {
        return await this.parsePdfBuffer(file.buffer, fileName, options);
      } else {
        return await this.parseDocxBuffer(file.buffer, fileName, options);
      }
    } catch (error) {
      if (error instanceof AppError) throw error;
      logger.error({ error }, "Unexpected extraction failure");
      throw new AppError("An unexpected error occurred during file extraction.", 500);
    }
  }

  /**
   * Extracts content from a local file path with media.
   */
  static async extractFromPath(
    filePath: string,
    mimetype: string,
    options?: { userId?: string; productId?: string; articleId?: string }
  ): Promise<ExtractedDocument> {
    try {
      if (!fs.existsSync(filePath)) {
        throw new AppError("Temporary file not found for processing.", 404);
      }

      const buffer = fs.readFileSync(filePath);
      const fileName = filePath.split(/[\\/]/).pop() || "unknown";

      this.validateFile({ buffer, originalname: fileName, mimetype });

      logger.info({ fileName, size: buffer.length }, "Path-based extraction started");

      if (mimetype === "application/pdf" || fileName.toLowerCase().endsWith(".pdf")) {
        return await this.parsePdfBuffer(buffer, fileName, options);
      } else {
        return await this.parseDocxBuffer(buffer, fileName, options);
      }
    } catch (error) {
      if (error instanceof AppError) throw error;
      logger.error({ error }, "Path-based extraction failure");
      throw new AppError("An unexpected error occurred during document processing.", 500);
    }
  }

  /**
   * Internal helper for PDF parsing.
   *
   * Keep this path identical to import-preview. The old implementation used
   * pdf-parse here, which flattened the saved article even though preview had
   * already recovered headings, page breaks, lists, tables and images through
   * pdfStructureExtractor.
   */
  private static async parsePdfBuffer(
    buffer: Buffer,
    fileName: string,
    options?: { userId?: string; productId?: string; articleId?: string }
  ): Promise<ExtractedDocument> {
    try {
      logger.info({ fileName }, "PDF parsing started");
      const structure = await extractPdfStructure(buffer, {
        productId: options?.productId,
        userId: options?.userId,
        articleId: options?.articleId,
      });

      const media: ExtractedMedia[] = structure.videos.map((video, index) => ({
        mediaUrl: video.mediaUrl,
        mediaBase64: "",
        mediaName: `${fileName}-video-${index + 1}`,
        mediaType: video.mediaType,
      }));

      logger.info(
        {
          fileName,
          textLength: structure.text.length,
          pageCount: structure.meta.pageCount,
          headingCount: structure.meta.headingCount,
          imageCount: structure.meta.imageCount,
        },
        "PDF parsing successful"
      );

      // A scanned PDF is valid input: the exact source PDF remains available
      // to the reader, while the editable sidecar is intentionally empty.
      return { html: structure.html, text: structure.text, media };
    } catch (err: any) {
      logger.error({ fileName, error: err.message }, "PDF parsing failed");
      
      if (err.message && (err.message.includes("encrypted") || err.message.includes("password"))) {
        throw new AppError("This PDF is password protected or encrypted and cannot be processed.", 400);
      }
      
      if (err instanceof AppError) throw err;
      throw new AppError("Failed to parse PDF document. It might be corrupted or in an unsupported format.", 400);
    }
  }

  /**
   * Internal helper for DOCX parsing with image extraction and media saving.
   */
  private static async parseDocxBuffer(
    buffer: Buffer,
    fileName: string,
    options?: { userId?: string; productId?: string; articleId?: string }
  ): Promise<ExtractedDocument> {
    try {
      logger.info({ fileName }, "DOCX parsing started");
      const mediaFiles: ExtractedMedia[] = [];
      let imageIndex = 0;
      
      const result = await mammoth.convertToHtml({ buffer }, {
        // Word's Title/Subtitle styles carry document structure that mammoth
        // otherwise flattens into plain paragraphs.
        styleMap: [
          "p[style-name='Title'] => h1:fresh",
          "p[style-name='Title Char'] => h1:fresh",
          "p[style-name='Subtitle'] => p.subtitle:fresh",
        ],
        convertImage: mammoth.images.imgElement(async (image) => {
          const imgBuffer = await image.read();
          const contentType = image.contentType;
          const imgName = `http://localhost:3000${fileName}-image-${++imageIndex}.${this.getExtension(contentType)}`;
          const base64Data = imgBuffer.toString("base64");
          const dataUri = `data:${contentType};base64,${base64Data}`;
          
          let mediaUrl = dataUri;
          
          if (options?.userId) {
            try {
              mediaUrl = await MediaService.uploadMedia(
                dataUri,
                options.productId,
                options.userId,
                imgName,
                "extracted",
                options.articleId
              );
            } catch (err) {
              logger.error({ err, imgName }, "Failed to save media to DB, using base64 instead");
            }
          }
          
          mediaFiles.push({
            mediaUrl,
            mediaBase64: dataUri,
            mediaName: imgName,
            mediaType: "image"
          });
          
          return {
            src: mediaUrl
          };
        })
      });
      
      const textResult = await mammoth.extractRawText({ buffer });

      const extractedText = (textResult.value || "").trim();

      if (!extractedText && mediaFiles.length === 0) {
        logger.warn({ fileName, textLength: extractedText.length }, "DOCX contains no readable text or media");
        throw new AppError("The Word document appears to be empty or contains no readable text.", 400);
      }

      logger.info({ fileName, textLength: extractedText.length, mediaCount: mediaFiles.length }, "DOCX parsing successful");
      return { html: result.value, text: extractedText, media: mediaFiles };
    } catch (err: any) {
      logger.error({ fileName, error: err.message }, "DOCX parsing failed");
      if (err instanceof AppError) throw err;
      throw new AppError("Failed to parse Word document. The file might be corrupted.", 400);
    }
  }

  private static getExtension(mimeType: string): string {
    const mimeToExt: Record<string, string> = {
      "image/jpeg": "jpg",
      "image/jpg": "jpg",
      "image/png": "png",
      "image/gif": "gif",
      "image/webp": "webp",
      "image/svg+xml": "svg",
      "image/bmp": "bmp"
    };
    return mimeToExt[mimeType] || "png";
  }
}
