import { MediaService } from '../services/media.service';

/**
 * Embedded image extraction for imported PDFs.
 *
 * The exact page rendering is handled by the frontend pdf.js viewer; this is
 * what makes the *editable* sidecar show the document's pictures too, so the
 * rich editor does not look empty of images.
 *
 * Images are located through the page operator list (paintImageXObject /
 * paintJpegXObject / paintInlineImageXObject). The current transformation
 * matrix is tracked as we walk the operators, which gives each image its
 * position on the page, so images can be interleaved with the extracted text
 * in the right reading order instead of being dumped at the end.
 *
 * Raw pixel buffers are encoded to PNG with sharp (already a dependency).
 */

export type PdfImage = {
  /** Uploaded media URL, ready to use in an <img src>. */
  url: string;
  /** Position on the page in PDF user space (origin bottom-left). */
  x: number;
  y: number;
  width: number;
  height: number;
  page: number;
};

/** Cheap content fingerprint: dimensions plus a sample of the pixel bytes.
 *  Identical pictures on different pages produce the same key, which lets us
 *  upload once and recognise running header/footer artwork. */
function fingerprint(width: number, height: number, data: Uint8Array): string {
  let hash = 2166136261;
  const step = Math.max(1, Math.floor(data.length / 512));
  for (let i = 0; i < data.length; i += step) {
    hash ^= data[i];
    hash = Math.imul(hash, 16777619);
  }
  return `${width}x${height}#${(hash >>> 0).toString(36)}`;
}

type ExtractImagesOptions = {
  productId?: string;
  userId: string;
  articleId?: string;
  /** Guards against enormous documents. */
  maxImages?: number;
  /** Ignore icons/bullets/logos smaller than this (px). */
  minSize?: number;
  /** Test seam: overrides the media upload (defaults to MediaService). */
  upload?: (bytes: Buffer, filename: string) => Promise<string>;
};

// 48pt: below this a mark is an icon/bullet, above it it is artwork worth
// keeping. Judged against the drawn size, so small source bitmaps scaled up to
// a real diagram still import.
const DEFAULTS = { maxImages: 60, minSize: 48 };

/** Extracted images are capped in width so the editor stays responsive. */
const MAX_IMAGE_WIDTH = 1400;

/** Hard ceiling on image extraction time - never block an import for this. */
const TIME_BUDGET_MS = 45_000;

/** A picture repeated on this many pages is running header/footer artwork. */
const BOILERPLATE_PAGES = 3;

type Matrix = [number, number, number, number, number, number]; // a b c d e f

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

const multiply = (m1: Matrix, m2: Matrix): Matrix => [
  m1[0] * m2[0] + m1[2] * m2[1],
  m1[1] * m2[0] + m1[3] * m2[1],
  m1[0] * m2[2] + m1[2] * m2[3],
  m1[1] * m2[2] + m1[3] * m2[3],
  m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
  m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
];

// pdf.js opcode ids (see pdf.js src/core/ops.js)
const OP_SAVE = 10;
const OP_RESTORE = 11;
const OP_TRANSFORM = 12;
const OP_PAINT_JPEG_XOBJECT = 85;
const OP_PAINT_IMAGE_XOBJECT = 86;
const OP_PAINT_INLINE_IMAGE_XOBJECT = 88;

type AnyDoc = {
  getPage: (n: number) => Promise<any>;
  numPages: number;
};

async function loadSharp() {
  // Loaded lazily: image extraction is optional and must not break import.
  const mod: any = await import('sharp');
  return (mod.default ?? mod) as any;
}

/** Resolve a pdf.js image object (it may be a promise-like or plain value).
 *  Guarded by a timeout: an unresolvable reference must never hang an import. */
function resolveImage(page: any, ref: any, timeoutMs = 3000): Promise<any | null> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value: any | null) => {
      if (settled) return;
      settled = true;
      resolve(value ?? null);
    };
    const timer = setTimeout(() => done(null), timeoutMs);
    timer.unref?.();

    try {
      if (ref && typeof ref.then === 'function') {
        ref.then(
          (v: any) => done(v ?? null),
          () => done(null)
        );
        return;
      }
      if (page.objs?.has?.(ref)) {
        done(page.objs.get(ref));
        return;
      }
      if (page.commonObjs?.has?.(ref)) {
        done(page.commonObjs.get(ref));
        return;
      }
      page.objs?.get(ref, (value: any) => done(value ?? null));
    } catch {
      done(null);
    }
  });
}

/** Encode a raw pdf.js pixel buffer to PNG bytes via sharp. */
async function encodePng(img: any, sharp: any): Promise<Buffer | null> {
  const width = img?.width ?? 0;
  const height = img?.height ?? 0;
  if (!width || !height || !img.data) return null;
  // Reject absurd canvases (some PDFs declare huge images they never draw).
  if (width * height > 40_000_000) return null;

  // kind: 1 = 1bpp grayscale, 2 = 3bpp RGB, 3 = 4bpp RGBA
  const channels = img.kind === 3 ? 4 : img.kind === 2 ? 3 : 1;
  const expected = width * height * channels;
  if (!img.data || img.data.length < expected) return null;

  try {
    let pipeline = sharp(Buffer.from(img.data.buffer || img.data), {
      raw: { width, height, channels },
    });
    // Diagrams/screenshots stay legible but the editor must stay fast.
    if (width > MAX_IMAGE_WIDTH) {
      pipeline = pipeline.resize({ width: MAX_IMAGE_WIDTH, withoutEnlargement: true });
    }
    return await pipeline.png({ compressionLevel: 3 }).toBuffer();
  } catch {
    return null;
  }
}

/**
 * Extract embedded images with their page + position.
 * Returns [] when anything goes wrong - a document without images is normal.
 */
export async function extractPdfImages(
  doc: AnyDoc,
  opts: ExtractImagesOptions
): Promise<PdfImage[]> {
const { maxImages, minSize } = { ...DEFAULTS, ...opts };
  const results: PdfImage[] = [];
  const resultKeys: string[] = [];
  const seenKeys = new Map<
    string,
    { pages: Set<number>; count: number; boilerplate: boolean; url?: string }
  >();
  const startedAt = Date.now();

  let sharp: any;
  try {
    sharp = await loadSharp();
  } catch {
    return results;
  }

  for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
    if (results.length >= maxImages) break;
    if (Date.now() - startedAt > TIME_BUDGET_MS) {
      console.warn(
        'PDF image extraction stopped after time budget at page',
        pageNumber
      );
      break;
    }
    let page: any;
    try {
      page = await doc.getPage(pageNumber);
      const opList = await page.getOperatorList();

      let ctm: Matrix = [...IDENTITY] as Matrix;
      const stack: Matrix[] = [];

      for (let i = 0; i < opList.fnArray.length; i++) {
        const fn = opList.fnArray[i];
        const args = opList.argsArray[i];

        if (Date.now() - startedAt > TIME_BUDGET_MS) break;
        if (fn === OP_SAVE) {
          stack.push([...ctm] as Matrix);
          continue;
        }
        if (fn === OP_RESTORE) {
          const prev = stack.pop();
          if (prev) ctm = prev;
          continue;
        }
        if (fn === OP_TRANSFORM && Array.isArray(args)) {
          ctm = multiply(ctm, [args[0], args[1], args[2], args[3], args[4], args[5]]);
          continue;
        }

        const isPaint =
          fn === OP_PAINT_IMAGE_XOBJECT ||
          fn === OP_PAINT_JPEG_XOBJECT ||
          fn === OP_PAINT_INLINE_IMAGE_XOBJECT;
        if (!isPaint) continue;

        let ref: any = null;
        if (fn === OP_PAINT_INLINE_IMAGE_XOBJECT) {
          ref = args?.[0]; // inline images carry the object directly
        } else if (Array.isArray(args)) {
          ref = args[0];
        }
        if (!ref) continue;

        const img = await resolveImage(page, ref);
        if (!img || !img.width || !img.height) continue;

        // Placement on the page (image space is the unit square).
        const drawWidth = Math.abs(ctm[0]) || img.width;
        const drawHeight = Math.abs(ctm[3]) || img.height;

        // Skip icons, bullets and hairline rules — but judge size by how large
        // the picture is DRAWN, not by its intrinsic pixels. A small source
        // bitmap scaled up to a diagram must still be imported.
        if (img.width < minSize && drawWidth < minSize) continue;
        if (img.height < minSize && drawHeight < minSize) continue;

        // Running headers/footers (logos) repeat on many pages. Track them so
        // the editable document does not end up with 48 copies of one logo.
        const key = fingerprint(img.width, img.height, img.data as Uint8Array);
        const seen = seenKeys.get(key);
        const viewport = page.getViewport({ scale: 1 });
        const isSmall =
          drawWidth < viewport.width * 0.6 || drawHeight < viewport.height * 0.25;

        if (seen) {
          seen.pages.add(pageNumber);
          if (seen.pages.size >= BOILERPLATE_PAGES && isSmall) {
            seen.boilerplate = true;
          }
          if (seen.boilerplate) continue;
          // Same picture twice inside the content: show it once.
          if (seen.pages.size > 1 || seen.count > 1) continue;
          seen.count += 1;
        } else {
          seenKeys.set(key, { pages: new Set([pageNumber]), count: 1, boilerplate: false });
        }

        // Upload once per unique picture; reuse the URL afterwards.
        let url = seen?.url;
        if (!url) {
          const png = await encodePng(img, sharp);
          if (!png) continue;
          try {
            url = opts.upload
              ? await opts.upload(
                  png,
                  `pdf-image-p${pageNumber}-${results.length + 1}.png`
                )
              : await MediaService.uploadMedia(
                  png,
                  opts.productId,
                  opts.userId,
                  `pdf-image-p${pageNumber}-${results.length + 1}.png`,
                  'extracted',
                  opts.articleId
                );
          } catch {
            continue;
          }
          if (seen) seen.url = url;
        }

        results.push({
          url,
          x: ctm[4],
          y: ctm[5],
          width: drawWidth,
          height: drawHeight,
          page: pageNumber,
        });
        resultKeys.push(key);

        if (results.length >= maxImages) break;
      }
      page.cleanup?.();
    } catch {
      /* a page we cannot parse simply contributes no images */
    }
  }

  // Drop artwork identified as a running header/footer (page logos).
  const kept = results.filter((_, i) => !seenKeys.get(resultKeys[i])?.boilerplate);
  return kept;
}