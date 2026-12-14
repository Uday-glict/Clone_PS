import { MediaService } from '../services/media.service';

/**
 * Video extraction for imported PDFs.
 *
 * Library constraint (pdfjs-dist 5.7.284): the annotation factory only builds
 * Link / Text / Widget / FileAttachment and the markup annotations. `RichMedia`
 * and `Movie` fall through to a bare annotation, so no media stream is exposed.
 *
 * Therefore the only payload we can actually read is an embedded
 * **FileAttachment** whose filename is a video. RichMedia/Movie annotations are
 * counted so the UI can tell the user the exact PDF has video it cannot embed,
 * and we never invent a video for them.
 */

export type PdfVideo = {
  mediaType: 'video';
  mediaUrl: string;
  page: number;
  /** Position/size as percentages of the page box (origin bottom-left). */
  x: number;
  y: number;
  width: number;
  height: number;
};

export type PdfVideoResult = { videos: PdfVideo[]; videoAnnotations: number };

export type ExtractVideosOptions = {
  productId?: string;
  userId?: string;
  articleId?: string;
  /** Test seam: overrides the media upload (defaults to MediaService). */
  upload?: (bytes: Uint8Array, filename: string) => Promise<string>;
};

const VIDEO_FILE = /\.(mp4|webm|mov|m4v)$/i;
/** Subtypes pdf.js cannot read a payload from. */
const UNREADABLE_MEDIA = new Set(['RichMedia', 'Movie']);

type AnyDoc = {
  numPages: number;
  getPage: (n: number) => Promise<any>;
};

const pct = (value: number, total: number) =>
  total > 0 ? Math.round((value / total) * 1000) / 10 : 0;

export async function extractPdfVideos(
  doc: AnyDoc,
  opts: ExtractVideosOptions
): Promise<PdfVideoResult> {
  const videos: PdfVideo[] = [];
  let videoAnnotations = 0;

  const upload: ExtractVideosOptions['upload'] =
    opts.upload ??
    (opts.userId
      ? async (bytes, filename) =>
          MediaService.uploadMedia(
            Buffer.from(bytes),
            opts.productId,
            opts.userId as string,
            filename,
            'video',
            opts.articleId
          )
      : undefined);

  for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
    try {
      const page = await doc.getPage(pageNumber);

      let viewport: { width: number; height: number } | null = null;
      try {
        const v = page.getViewport?.({ scale: 1 });
        if (v?.width > 0 && v?.height > 0) viewport = v;
      } catch {
        viewport = null;
      }

      const annotations = await page.getAnnotations?.({ intent: 'display' });
      if (!Array.isArray(annotations)) continue;

      for (const annot of annotations) {
        try {
          const subtype = String(annot?.subtype ?? '');
          if (UNREADABLE_MEDIA.has(subtype)) {
            // Playable in the exact PDF, never in the editable sidecar.
            videoAnnotations++;
            continue;
          }
          if (subtype !== 'FileAttachment') continue;

          const filename = String(annot?.file?.filename ?? '');
          if (!VIDEO_FILE.test(filename)) continue;

          const content = annot?.file?.content;
          if (!content || !upload) continue;
          const bytes =
            content instanceof Uint8Array ? content : new Uint8Array(content);
          if (bytes.length === 0) continue;

          let mediaUrl: string;
          try {
            mediaUrl = await upload(bytes, filename);
          } catch {
            continue;
          }
          if (!mediaUrl) continue;

          const rect = Array.isArray(annot?.rect)
            ? annot.rect.map((n: any) => Number(n)).filter((n: number) => Number.isFinite(n))
            : [];
          const [x0, y0, x1, y1] =
            rect.length === 4
              ? [
                  Math.min(rect[0], rect[2]),
                  Math.min(rect[1], rect[3]),
                  Math.max(rect[0], rect[2]),
                  Math.max(rect[1], rect[3]),
                ]
              : [0, 0, 0, 0];

          videos.push({
            mediaType: 'video',
            mediaUrl,
            page: pageNumber,
            x: viewport ? pct(x0, viewport.width) : 0,
            y: viewport ? pct(y0, viewport.height) : 0,
            width: viewport ? pct(x1 - x0, viewport.width) : 0,
            height: viewport ? pct(y1 - y0, viewport.height) : 0,
          });
        } catch {
          // One odd annotation must never fail the import.
        }
      }
      page.cleanup?.();
    } catch {
      // A page we cannot read contributes no videos.
    }
  }

  return { videos, videoAnnotations };
}
