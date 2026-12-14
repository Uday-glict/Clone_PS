import * as cheerio from "cheerio";
import { MediaService } from "../services/media.service";

export class MediaExtractorUtil {
  /**
   * Parses HTML content, detects inline base64 images/videos,
   * uploads them via MediaService, and replaces the src in the HTML.
   */
  static async processContentMedia(htmlContent: string, productId: string | undefined, userId: string, articleId?: string): Promise<string> {
    const $ = cheerio.load(htmlContent);
    
    const tags = $("img, video, video source");
    const uploadPromises: Promise<void>[] = [];

    tags.each((_, element) => {
      const el = $(element);
      const src = el.attr("src");
      
      if (src && src.startsWith("data:")) {
        const promise = MediaService.uploadMedia(src, productId, userId, undefined, "inline", articleId)
          .then((fileUrl) => {
             el.attr("src", fileUrl);
          })
          .catch((err) => {
            console.error("Error uploading inline media", err);
          });
        uploadPromises.push(promise);
      }
    });

    await Promise.all(uploadPromises);

    const bodyContent = $("body").html();
    return bodyContent || $.html();
  }
}
