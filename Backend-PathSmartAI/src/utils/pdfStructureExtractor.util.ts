import { AppError } from '../errors/AppError';
import type { PdfVideo } from './pdfVideoExtractor.util';

/**
 * PDF structure extraction (server side).
 *
 * Goal: produce an *editable* sidecar (HTML + text) from a PDF while the
 * pixel-exact rendering is handled by the frontend pdf.js viewer (the uploaded
 * PDF itself is the source of truth).
 *
 * What it recovers from the PDF text layer:
 *   - headings, by clustering font sizes (largest ranked -> h1)
 *   - paragraphs and line breaks
 *   - bulleted lists, by leading bullet glyphs
 *   - monospace lines as <pre><code>
 *   - page count, word count, read time, heading list (with page numbers)
 *
 * Deliberate non-goals: table structure and embedded images are NOT
 * reconstructed into HTML. They render perfectly in the exact-PDF view, and
 * PDF -> HTML table reconstruction is the least reliable transformation here.
 */

export type ExtractedHeading = { text: string; level: 1 | 2 | 3; page: number };

export type ExtractedStructure = {
  html: string;
  text: string;
  headings: ExtractedHeading[];
  /** PDF user-space page size per page (1-based page numbers). */
  pageSizes: { page: number; width: number; height: number }[];
  /** Video attachments that could actually be stored (never placeholders). */
  videos: PdfVideo[];
  meta: {
    pageCount: number;
    wordCount: number;
    readMinutes: number;
    headingCount: number;
    scannedPdf: boolean;
    imageCount: number;
    /** RichMedia/Movie annotations: playable in the exact PDF only. */
    videoAnnotations: number;
  };
};

/** Options for extraction; images are uploaded as article media when the
 *  caller supplies product/user/article ids. */
export type ExtractPdfOptions = {
  productId?: string;
  userId?: string;
  articleId?: string;
  /** Set false to skip image extraction (much faster). */
  extractImages?: boolean;
  /** Test seam: overrides the media upload used for extracted images. */
  uploadImage?: (bytes: Buffer, filename: string) => Promise<string>;
};

type TextItem = {
  str: string;
  height: number;
  fontName: string;
  width: number;
  x: number;
  y: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
};

/** Physical text alignment recovered from line geometry. */
type Align = 'left' | 'center' | 'right' | 'justify';

const BULLETS = /^[\u2022\u25AA\u25CF\u25E6\u2043\u2219\u2023\u00B7]\s+/;
const DOT_LEADER_PATTERN = /[.·•]{4,}/;
const DOT_LEADERS = /[.·•]{4,}/g;
const MONO_FONT = /mono|code|courier|consol/i;
/** Font names/families that carry a visual weight or style. */
const BOLD_FONT = /bold|black|heavy|semibold|demibold|extrabold|ultrabold|demi\b/i;
const ITALIC_FONT = /italic|oblique/i;
const UNDERLINE_FONT = /underline|underlined/i;
const MAX_HEADING_LEN = 120;
/** Top/bottom share of a page treated as the header/footer band. */
const EDGE_BAND_RATIO = 0.85;

/** pdfjs-dist v5 is ESM-only; the backend compiles to CommonJS, so a plain
 *  `await import()` would be downlevelled to require() and crash. Building the
 *  importer through `new Function` keeps a real dynamic import at runtime. */
const dynamicImport = new Function('specifier', 'return import(specifier)') as (
  specifier: string
) => Promise<any>;

export function isEncryptedPdfError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /password|encrypted/i.test(msg);
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

type FontMark = { bold: boolean; italic: boolean; underline: boolean; family: string };

/**
 * Text content only exposes a generic family ("sans-serif"), so weight and
 * slant cannot be recovered from it. The embedded font objects behind the
 * page's operator list do carry the real name (`ABCDEF+Arial-BoldMT`), which is
 * what identifies emphasis. Any failure here degrades to plain text rather
 * than failing the import.
 */
async function readPageFontMarks(page: any, pdfjs: any): Promise<Map<string, FontMark>> {
  const marks = new Map<string, FontMark>();
  try {
    const opList = await page.getOperatorList();
    const setFontOp = pdfjs?.OPS?.setFont;
    if (setFontOp === undefined || !opList?.fnArray) return marks;
    for (let i = 0; i < opList.fnArray.length; i++) {
      if (opList.fnArray[i] !== setFontOp) continue;
      const id = String(opList.argsArray?.[i]?.[0] ?? '');
      if (!id || marks.has(id)) continue;
      let font: any = null;
      try {
        font = page.commonObjs?.get?.(id) ?? null;
      } catch {
        font = null;
      }
      const family = String(font?.family ?? font?.name ?? '');
      const label = `${family} ${String(font?.name ?? '')}`;
      marks.set(id, {
        bold: font?.bold === true || BOLD_FONT.test(label),
        italic: font?.italic === true || ITALIC_FONT.test(label),
        underline: UNDERLINE_FONT.test(label),
        family,
      });
    }
  } catch {
    // Keep the empty map: no emphasis, but the document still imports.
  }
  return marks;
}

/** Group text items into visual lines by baseline, then order left-to-right. */
function groupIntoLines(items: TextItem[]): { y: number; items: TextItem[] }[] {
  const lines: { y: number; items: TextItem[] }[] = [];
  for (const item of items) {
    const tolerance = Math.max(2, item.height * 0.5);
    const line = lines.find((l) => Math.abs(l.y - item.y) <= tolerance);
    if (line) line.items.push(item);
    else lines.push({ y: item.y, items: [item] });
  }
  for (const line of lines) line.items.sort((a, b) => a.x - b.x);
  return lines;
}

export async function extractPdfStructure(
  buffer: Buffer,
  opts?: ExtractPdfOptions
): Promise<ExtractedStructure> {
  if (!buffer || buffer.length === 0) {
    throw new AppError('Uploaded file is empty.', 400);
  }

  let pdfjs: any;
  try {
    pdfjs = await dynamicImport('pdfjs-dist/legacy/build/pdf.mjs');
  } catch (err) {
    throw new AppError('PDF processing is unavailable on this server.', 500);
  }

  let doc: any;
  try {
    const task = pdfjs.getDocument({
      data: new Uint8Array(buffer),
      useSystemFonts: false,
      isEvalSupported: false,
      disableFontFace: false,
      verbosity: 0, // keep font-parser chatter out of the server logs
    });
    doc = await task.promise;
  } catch (err) {
    if (isEncryptedPdfError(err)) {
      throw new AppError(
        'PDF is password-protected. Remove the password and re-import.',
        400
      );
    }
    throw new AppError('Failed to parse PDF document. The file may be corrupt.', 400);
  }

  try {
    if (!doc.numPages) {
      throw new AppError('PDF contains no pages.', 400);
    }

    // Pass 1 - read the text layer of every page, keeping font metrics, and
    // fold each visual line into a record.
    type Line = {
      text: string;
      page: number;
      maxSize: number;
      dominantFont: string;
      mono: boolean;
      bullet: boolean;
      weight: number;
      y: number;
      atEdge: boolean;
      columns: string[];
      xStart: number;
      xEnd: number;
      /** Physical alignment inferred from the page margins. */
      align: Align;
      /** Individual text runs with their x extents (used to split columns). */
      parts: {
        text: string;
        xStart: number;
        xEnd: number;
        bold: boolean;
        italic: boolean;
        underline: boolean;
      }[];
    };

    const lines: Line[] = [];
    const pageSizes: { page: number; width: number; height: number }[] = [];
    const sizeWeights = new Map<number, number>();
    const fontWeights = new Map<string, number>();

    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const viewport = page.getViewport({ scale: 1 });
      pageSizes.push({ page: p, width: viewport.width, height: viewport.height });
      const content = await page.getTextContent();
      const fontStyles: Record<string, any> = (content as any).styles ?? {};
      const fontMarks = await readPageFontMarks(page, pdfjs);
      const items: TextItem[] = content.items
        .filter((i: any) => typeof i?.str === 'string')
        .map((i: any) => {
          const fontName = String(i.fontName ?? '');
          // pdf.js exposes the embedded font family per fontName; the internal
          // name alone is often "g_d0_f1", so both are searched for weight clues.
          const mark = fontMarks.get(fontName);
          const family = mark?.family || String(fontStyles[fontName]?.fontFamily ?? '');
          const fontLabel = `${fontName} ${family}`;
          return {
            str: i.str,
            // pdf.js v5 text items carry no x/y: position is transform[4]/[5]
            // and the font size is transform[3].
            height: Math.abs(i.transform?.[3] ?? i.height ?? 0),
            fontName,
            width: i.width ?? 0,
            x: i.transform?.[4] ?? i.x ?? 0,
            y: i.transform?.[5] ?? i.y ?? 0,
            bold: (mark?.bold ?? false) || BOLD_FONT.test(fontLabel),
            italic: (mark?.italic ?? false) || ITALIC_FONT.test(fontLabel),
            underline: (mark?.underline ?? false) || UNDERLINE_FONT.test(fontLabel),
          };
        })
        .filter((i: TextItem) => i.str.trim().length > 0);

      items.sort((a, b) => b.y - a.y || a.x - b.x);
      for (const item of items) {
        const key = Math.round(item.height * 10) / 10;
        sizeWeights.set(key, (sizeWeights.get(key) ?? 0) + item.str.length);
        fontWeights.set(
          item.fontName,
          (fontWeights.get(item.fontName) ?? 0) + item.str.length
        );
      }

      for (const group of groupIntoLines(items)) {
        const text = group.items
          .map((i) => i.str)
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (!text) continue;
        const heaviest = group.items.reduce((a: TextItem, b: TextItem) =>
          a.str.length >= b.str.length ? a : b
        );
        const y = group.y;
        const parts = group.items
          .map((i) => ({
            text: i.str.trim(),
            xStart: i.x,
            xEnd: i.x + (i.width || 0),
            bold: i.bold,
            italic: i.italic,
            underline: i.underline,
          }))
          .filter((part) => part.text.length > 0);
        lines.push({
          text,
          page: p,
          maxSize: Math.round(Math.max(...group.items.map((i) => i.height)) * 10) / 10,
          dominantFont: heaviest.fontName,
          mono: group.items.every((i) => MONO_FONT.test(i.fontName)),
          bullet: BULLETS.test(text),
          weight: text.length,
          y,
          columns: group.items.length > 1
            ? group.items.map((item) => item.str.trim()).filter(Boolean)
            : [],
          atEdge:
            y >= viewport.height * EDGE_BAND_RATIO ||
            y <= viewport.height * (1 - EDGE_BAND_RATIO),
          xStart: Math.min(...parts.map((p) => p.xStart)),
          xEnd: Math.max(...parts.map((p) => p.xEnd)),
          align: 'left',
          parts,
        });
      }
      page.cleanup();
    }

    // Running headers/footers repeat verbatim on many pages near the top or
    // bottom edge. They are not content, so drop them (a genuine heading never
    // repeats on 3+ pages).
    const normalize = (t: string) => t.toLowerCase().replace(/\s+/g, ' ').trim();
const pageSets = new Map<string, Set<number>>();
    for (const line of lines) {
      if (!line.atEdge || line.text.length > 80) continue;
      const key = normalize(line.text);
      if (!pageSets.has(key)) pageSets.set(key, new Set());
      (pageSets.get(key) as Set<number>).add(line.page);
    }
    const boilerplate = new Set(
      [...pageSets.entries()]
        .filter(([, pages]) => pages.size >= 3)
        .map(([key]) => key)
    );
    const dedupedLines = boilerplate.size
      ? lines.filter((l) => !boilerplate.has(normalize(l.text)))
      : lines;

    // Footer/header text that ends with its own page number changes on every
    // page, so the "repeats on 3 pages" test above cannot catch it.
    const contentLines = dedupedLines.filter(
      (line) =>
        !(
          line.atEdge &&
          line.text.length <= 100 &&
          new RegExp(`(?:^|\\s)${line.page}\\s*$`).test(line.text)
        )
    );

    // --- Physical alignment -------------------------------------------------
    // The text layer carries x extents but not alignment, so alignment is
    // recovered from the page's own margins: the left/right edges that most
    // lines share. Centred text sits inside both; right-aligned text only
    // touches the right; a line touching both edges is justified.
    const modeOf = (values: number[]) => {
      if (!values.length) return 0;
      const bins = new Map<number, number>();
      for (const value of values) {
        const key = Math.round(value / 4) * 4;
        bins.set(key, (bins.get(key) ?? 0) + 1);
      }
      return [...bins.entries()].sort((a, b) => b[1] - a[1])[0][0];
    };

    const pageMargins = new Map<number, { left: number; right: number; center: number }>();
    for (let p = 1; p <= doc.numPages; p++) {
      const pageLines = contentLines.filter((l) => l.page === p);
      // Long body lines define the margins; a page made only of headings still
      // gets a usable guess from whatever it has.
      const body = pageLines.filter((l) => l.text.length >= 20 && !l.bullet && !l.mono);
      const source = body.length >= 4 ? body : pageLines;
      const width = pageSizes.find((s) => s.page === p)?.width ?? 612;
      const left = source.length ? modeOf(source.map((l) => l.xStart)) : 0;
      const right = source.length ? modeOf(source.map((l) => l.xEnd)) : width;
      pageMargins.set(p, { left, right, center: (left + right) / 2 });
    }

    const ALIGN_TOLERANCE = 8;
    const alignFor = (line: Line): Align => {
      const margins = pageMargins.get(line.page);
      if (!margins || margins.right - margins.left < 40) return 'left';
      const tol = Math.max(ALIGN_TOLERANCE, line.maxSize * 0.6);
      const atLeft = line.xStart <= margins.left + tol;
      const atRight = line.xEnd >= margins.right - tol;
      if (atLeft && atRight) return 'justify';
      // Right-aligned text starts in the right half; an indented first line also
      // ends at the right margin, so the start position is what separates them.
      if (atRight && line.xStart >= margins.center) return 'right';
      if (!atLeft) {
        const centered =
          Math.abs((line.xStart + line.xEnd) / 2 - margins.center) <= tol * 1.5 &&
          line.xStart > margins.left + tol;
        if (centered) return 'center';
      }
      return 'left';
    };

    for (const line of contentLines) line.align = alignFor(line);

    // Pass 2 - classify. Headings are detected by BOTH signals, because real
    // documents mix conventions: some scale headings up (larger font size),
    // others keep the body size and only switch to a bold/heading font.
    //   bodyFont  = the font carrying most characters
    //   bodySize  = the size carrying most characters
    const bodyFont = [...fontWeights.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
    const bodySize = [...sizeWeights.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
    const minHeadingSize = bodySize * 0.95; // smaller than this is footer/caption noise

    const isHeadingLine = (line: Line) =>
      !line.mono &&
      !line.bullet &&
      line.text.length <= MAX_HEADING_LEN &&
      line.maxSize >= minHeadingSize &&
      !/[.!?;,]$/.test(line.text) &&
      // Continuation sentences often switch font (links, product names) and
      // would otherwise be promoted to headings; real headings do not begin
      // mid-sentence in lower case.
      !/^[a-z]/.test(line.text.trim()) &&
      (line.dominantFont !== bodyFont ||
        (line.maxSize > bodySize && line.maxSize !== bodySize));

    const headingLines = contentLines.filter(isHeadingLine);

    // Assign h1/h2/h3 by ranking the distinct sizes found on heading lines.
    const headingSizes = [
      ...new Set(headingLines.map((l) => l.maxSize)),
    ]
      .sort((a, b) => b - a)
      .slice(0, 3);
    const sizeLevel = (size: number): 1 | 2 | 3 => {
      const idx = headingSizes.indexOf(size);
      return ((idx === -1 ? 0 : idx) + 1) as 1 | 2 | 3;
    };

    // Numbered sections carry their own depth ("1" -> h1, "1.1" -> h2,
    // "2.2.1" -> h3), which is more reliable than font-size ranking when a
    // document uses one size for several levels.
    const numberedLevel = (text: string): 1 | 2 | 3 | null => {
      const match = /^(\d+(?:\.\d+){0,3})\.?\s+\S/.exec(text.trim());
      if (!match) return null;
      const depth = match[1].split('.').length;
      return Math.min(3, depth) as 1 | 2 | 3;
    };

    const levelFor = (line: Line): 1 | 2 | 3 =>
      numberedLevel(line.text) ?? sizeLevel(line.maxSize);

    const headings: ExtractedHeading[] = [];
    const htmlParts: string[] = [];
    const textParts: string[] = [];
    let listOpen = false;
    let tableOpen = false;

    const alignStyle = (align: Align) =>
      align === 'left' ? '' : ` style="text-align:${align}"`;

    // PDF table-of-contents leaders are presentation furniture, not content.
    // Keep the referenced page number but remove the long literal dot run that
    // otherwise expands the editor and creates a broken-looking layout.
    const cleanDotLeaderText = (value: string) =>
      value
        .replace(/\s+[.·•]{4,}\s+(?=\d{1,4}\s*$)/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    type Run = { text: string; bold: boolean; italic: boolean; underline: boolean };
    const renderRun = (run: Run) => {
      let out = escapeHtml(run.text);
      if (!out) return '';
      if (run.underline) out = `<u>${out}</u>`;
      if (run.italic) out = `<em>${out}</em>`;
      if (run.bold) out = `<strong>${out}</strong>`;
      return out;
    };

    /** Render a visual line, keeping the bold/italic/underline runs the text
     *  layer exposes instead of flattening everything to plain text. */
    const renderLine = (line: Line, opts?: { stripBullet?: boolean; skipBold?: boolean }) => {
      const source = line.parts.length
        ? line.parts
        : [
            {
              text: line.text,
              xStart: line.xStart,
              xEnd: line.xEnd,
              bold: false,
              italic: false,
              underline: false,
            },
          ];
      const runs: Run[] = [];
      source.forEach((part, index) => {
        let text = part.text;
        if (index === 0 && opts?.stripBullet) text = text.replace(BULLETS, '');
        if (!text) return;
        const bold = opts?.skipBold ? false : part.bold;
        const last = runs[runs.length - 1];
        if (last && last.bold === bold && last.italic === part.italic && last.underline === part.underline) {
          last.text = `${last.text} ${text}`;
        } else {
          runs.push({ text, bold, italic: part.italic, underline: part.underline });
        }
      });
      return runs
        .map(renderRun)
        .join(' ')
        .replace(/\s+[.·•]{4,}\s+(?=\d{1,4}\s*$)/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    };

    // A visual paragraph in a PDF is many text lines. Emitting one <p> per line
    // (the old behaviour) shredded every wrapped sentence, so consecutive body
    // lines are accumulated and flushed when something structural interrupts
    // them, when the text ends a sentence, or when the line gap grows.
    let paragraph: {
      text: string;
      html: string;
      page: number;
      lastY: number;
      size: number;
      align: Align;
      lineCount: number;
      justified: number;
    } | null = null;
    const flushParagraph = () => {
      if (!paragraph) return;
      // A justified block needs at least two wrapped lines; a single full-width
      // line is just left-aligned text.
      const alignment: Align =
        paragraph.lineCount > 1 && paragraph.justified >= paragraph.lineCount - 1
          ? 'justify'
          : paragraph.align === 'justify'
            ? 'left'
            : paragraph.align;
      htmlParts.push(`<p${alignStyle(alignment)}>${paragraph.html}</p>`);
      paragraph = null;
    };

    const closeList = () => {
      if (listOpen) {
        htmlParts.push('</ul>');
        listOpen = false;
      }
    };

    // A real table row is a line whose text runs are separated by *cell-sized*
    // gaps (word spacing is a few points), and whose cell boundaries repeat on
    // the neighbouring lines. Run count alone is not a signal: a sentence with
    // a bold word also has several runs.
    type TableCells = { cells: string[]; starts: number[] };
    const tableCells = (line: Line): TableCells | null => {
      if (line.mono || line.bullet) return null;
      // A numbered section heading ("2.4.1 Organization Summary Page") has two
      // cell-sized runs; TOC rows also start with a number but end with one.
      if (
        numberedLevel(line.text) !== null &&
        line.maxSize >= minHeadingSize &&
        line.text.length <= MAX_HEADING_LEN &&
        !/(?:\s\d{1,4})$/.test(line.text)
      ) {
        return null;
      }
      const parts = line.parts.slice().sort((a, b) => a.xStart - b.xStart);
      if (parts.length < 2) return null;
      const cells: string[] = [];
      const starts: number[] = [parts[0].xStart];
      let current = parts[0].text;
      for (let i = 1; i < parts.length; i++) {
        const gap = parts[i].xStart - parts[i - 1].xEnd;
        if (gap >= 12) {
          cells.push(current);
          starts.push(parts[i].xStart);
          current = parts[i].text;
        } else {
          current = `${current} ${parts[i].text}`;
        }
      }
      cells.push(current);
      if (cells.length < 2 || cells.length > 8) return null;
      return { cells, starts };
    };

    const tableCandidates = new Set<Line>();
    const tableRowCells = new Map<Line, string[]>();
    const tableHeaderRows = new Set<Line>();

    const cleanTableCell = (value: string, tocLike: boolean) =>
      tocLike ? value.replace(DOT_LEADERS, ' ').replace(/\s+/g, ' ').trim() : value;

    for (let p = 1; p <= doc.numPages; p++) {
      const pageLines = contentLines.filter((l) => l.page === p);
      let run: { line: Line; data: TableCells }[] = [];

      const flushRun = () => {
        if (run.length >= 2) {
          const tocLike = run.some((row) =>
            row.data.cells.some((cell) => DOT_LEADER_PATTERN.test(cell))
          );
          // A header row is materially shorter than the rows beneath it; a TOC's
          // first entry reads like the rest and stays a normal row.
          const firstLength = run[0].data.cells.join('').length;
          const dataLength =
            run.slice(1).reduce((sum, row) => sum + row.data.cells.join('').length, 0) /
            Math.max(1, run.length - 1);
          if (dataLength > 0 && firstLength <= dataLength * 0.85) {
            tableHeaderRows.add(run[0].line);
          }
          for (const row of run) {
            tableCandidates.add(row.line);
            tableRowCells.set(
              row.line,
              row.data.cells.map((cell) => cleanTableCell(cell, tocLike))
            );
          }
        }
        run = [];
      };

      for (const line of pageLines) {
        const data = tableCells(line);
        if (!data) {
          // A wrapped cell continues on the next visual line. It starts at one of
          // the table's *later* columns; body text starting at the first column
          // ends the table instead of being absorbed into it.
          const open = run[run.length - 1];
          if (open && line.parts.length) {
            const index = open.data.starts.findIndex(
              (start, columnIndex) =>
                columnIndex > 0 && Math.abs(line.xStart - start) <= 8
            );
            if (index > 0) {
              open.data.cells[index] = `${open.data.cells[index]} ${line.text}`.trim();
              continue;
            }
          }
          flushRun();
          continue;
        }
        const previous = run[run.length - 1];
        const sameShape =
          !previous ||
          (previous.data.starts.length === data.starts.length &&
            previous.data.starts.every(
              (start, index) => Math.abs(start - data.starts[index]) <= 8
            ) &&
            Math.abs(previous.line.y - line.y) <=
              Math.max(45, Math.max(previous.line.maxSize, line.maxSize) * 4));
        if (!sameShape) flushRun();
        run.push({ line, data });
      }
      flushRun();
    }

    // --- Column-aware reading order ---------------------------------------
    // A two-column page read line-by-line (top-to-bottom, then left-to-right)
    // interleaves the columns. Detect a vertical gutter and read the left
    // column top-down, then the right column. Pages that look like tables are
    // left untouched: row order matters more there than column order.
    const GUTTER_BINS = 60;
    const MIN_GUTTER_RATIO = 0.12;

    const detectGutter = (pageLines: Line[], width: number, height: number): number | null => {
      if (pageLines.length < 4 || width <= 0) return null;
      const binWidth = width / GUTTER_BINS;
      const covered = new Array<boolean>(GUTTER_BINS).fill(false);
      for (const line of pageLines) {
        // Running headers/footers (date, title, page number) sit in the page
        // margins and would paint over the gutter. They are not body text, so
        // they must not hide the column boundary.
        if (height > 0 && (line.y > height * 0.92 || line.y < height * 0.08)) continue;
        if (line.xEnd - line.xStart > width * 0.7) continue;
        const segments = line.parts.length
          ? line.parts
          : [{ xStart: line.xStart, xEnd: line.xEnd }];
        for (const part of segments) {
          const from = Math.max(0, Math.floor(part.xStart / binWidth));
          const to = Math.min(
            GUTTER_BINS - 1,
            Math.floor(Math.max(part.xStart, part.xEnd - 0.01) / binWidth)
          );
          for (let b = from; b <= to; b++) covered[b] = true;
        }
      }
      // Longest contiguous run of empty bins that is wide enough and does not
      // touch either page edge.
      let best: { start: number; end: number } | null = null;
      let runStart = -1;
      for (let b = 0; b <= GUTTER_BINS; b++) {
        const empty = b < GUTTER_BINS && !covered[b];
        if (empty && runStart === -1) runStart = b;
        if (!empty && runStart !== -1) {
          const run = { start: runStart, end: b - 1 };
          runStart = -1;
          if (
            run.start > 0 &&
            run.end < GUTTER_BINS - 1 &&
            (run.end - run.start + 1) * binWidth >= width * MIN_GUTTER_RATIO &&
            (!best || run.end - run.start > best.end - best.start)
          ) {
            best = run;
          }
        }
      }
      if (!best) return null;
      const gutterStart = best.start * binWidth;
      const gutterEnd = (best.end + 1) * binWidth;
      // Count text runs, not whole lines: a two-column visual line spans both
      // columns, so its own extent never fits on one side of the gutter.
      const runs = pageLines.flatMap((l) =>
        l.parts.length ? l.parts : [{ xStart: l.xStart, xEnd: l.xEnd }]
      );
      const left = runs.filter((p) => p.xEnd <= gutterStart + 1).length;
      const right = runs.filter((p) => p.xStart >= gutterEnd - 1).length;
      if (left < 2 || right < 2) return null;
      return (gutterStart + gutterEnd) / 2;
    };

    const orderPageLines = (
      pageLines: Line[],
      width: number,
      height: number,
      hasTable: boolean
    ): Line[] => {
      if (hasTable || pageLines.length < 2) return pageLines;
      const gutter = detectGutter(pageLines, width, height);
      if (gutter === null) return pageLines;

      const sideOf = (part: { xStart: number; xEnd: number }): 'left' | 'right' | 'span' => {
        if (part.xEnd <= gutter) return 'left';
        if (part.xStart >= gutter) return 'right';
        return 'span';
      };

      // Rebuild a line from one side's runs, so a visual line that carries
      // text from both columns becomes two correctly-ordered lines.
      const makeSide = (line: Line, parts: Line['parts']): Line => ({
        ...line,
        text: parts
          .map((p) => p.text)
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim(),
        columns: [],
        xStart: Math.min(...parts.map((p) => p.xStart)),
        xEnd: Math.max(...parts.map((p) => p.xEnd)),
        parts,
      });

      const spanning: Line[] = [];
      const left: Line[] = [];
      const right: Line[] = [];

      for (const line of pageLines) {
        if (line.parts.length === 0) {
          spanning.push(line);
          continue;
        }
        // A run that genuinely straddles the gutter means the line spans the
        // whole page (heading, footnote): keep its place, do not split it.
        if (line.parts.some((p) => sideOf(p) === 'span')) {
          spanning.push(line);
          continue;
        }
        const leftParts = line.parts.filter((p) => sideOf(p) === 'left');
        const rightParts = line.parts.filter((p) => sideOf(p) === 'right');
        if (leftParts.length && rightParts.length) {
          left.push(makeSide(line, leftParts));
          right.push(makeSide(line, rightParts));
        } else if (leftParts.length) {
          left.push(makeSide(line, leftParts));
        } else {
          right.push(makeSide(line, rightParts));
        }
      }

      if (left.length < 2 || right.length < 2) return pageLines;
      const byY = (a: Line, b: Line) => b.y - a.y;
      return [...spanning.sort(byY), ...left.sort(byY), ...right.sort(byY)];
    };

    const tablePages = new Set<number>();
    const tableRowsByPage = new Map<number, Line[]>();
    for (const line of tableCandidates) {
      tablePages.add(line.page);
      if (!tableRowsByPage.has(line.page)) tableRowsByPage.set(line.page, []);
      (tableRowsByPage.get(line.page) as Line[]).push(line);
    }

    /**
     * Two columns of running text produce exactly the same geometry as a
     * two-column table: repeated column starts on every visual line. The one
     * stable difference is vertical extent - a text layout fills most of the
     * page, a table is a bounded block. So a page whose "table" spans most of
     * its height with only two columns is read column-by-column; a bounded
     * block (or any table with three or more columns) keeps row order.
     */
    const isTwoColumnLayout = (page: number): boolean => {
      const rows = tableRowsByPage.get(page) ?? [];
      if (rows.length < 4) return false;
      const columns = rows.reduce(
        (max, line) => Math.max(max, tableRowCells.get(line)?.length ?? 0),
        0
      );
      if (columns !== 2) return false;
      const pageHeight = pageSizes.find((s) => s.page === page)?.height ?? 0;
      if (pageHeight <= 0) return false;
      const ys = rows.map((line) => line.y);
      const extent = Math.max(...ys) - Math.min(...ys);
      return extent / pageHeight >= 0.6;
    };

    const orderedContentLines: Line[] = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const pageLines = contentLines.filter((l) => l.page === p);
      const size = pageSizes.find((s) => s.page === p);
      const width = size?.width ?? 612;
      const height = size?.height ?? 792;
      const tableLocksPage = tablePages.has(p) && !isTwoColumnLayout(p);
      orderedContentLines.push(...orderPageLines(pageLines, width, height, tableLocksPage));
    }

    // Images (uploaded media + page position) are interleaved with the text
    // so the editable document keeps the original reading order.
    const images = await (async () => {
      if (opts?.extractImages === false || !opts?.userId) return [];
      try {
        const { extractPdfImages } = await import('./pdfImageExtractor.util');
        return await extractPdfImages(doc, {
          productId: opts.productId,
          userId: opts.userId,
          articleId: opts.articleId,
          upload: opts.uploadImage,
        });
      } catch (err) {
        // Images are a progressive enhancement: never fail the import.
        console.warn('PDF image extraction skipped:', (err as Error)?.message);
        return [];
      }
    })();
    type PositionedImage = { url: string; x: number; y: number; width: number; height: number };
    const imagesByPage = new Map<number, PositionedImage[]>();
    for (const img of images) {
      if (!imagesByPage.has(img.page)) imagesByPage.set(img.page, []);
      (imagesByPage.get(img.page) as PositionedImage[]).push({
        url: img.url,
        x: img.x,
        y: img.y,
        width: img.width,
        height: img.height,
      });
    }

    // Video attachments are extracted the same way. RichMedia/Movie annotations
    // are counted but cannot be read by pdf.js, so they are never fabricated.
    const videoResult = await (async () => {
      if (!opts?.userId) return { videos: [] as PdfVideo[], videoAnnotations: 0 };
      try {
        const { extractPdfVideos } = await import('./pdfVideoExtractor.util');
        return await extractPdfVideos(doc, {
          productId: opts.productId,
          userId: opts.userId,
          articleId: opts.articleId,
        });
      } catch (err) {
        console.warn('PDF video extraction skipped:', (err as Error)?.message);
        return { videos: [] as PdfVideo[], videoAnnotations: 0 };
      }
    })();
    const videosByPage = new Map<number, PdfVideo[]>();
    for (const video of videoResult.videos) {
      if (!videosByPage.has(video.page)) videosByPage.set(video.page, []);
      (videosByPage.get(video.page) as PdfVideo[]).push(video);
    }

    // Image width is expressed as a percentage of the page it sits on, so the
    // editable article keeps the original picture-to-page proportion instead
    // of stretching every diagram to the full column width.
    const pageWidth = (page: number) =>
      pageSizes.find((s) => s.page === page)?.width ?? 612;
    const imageHtml = (img: PositionedImage, page: number) => {
      const pct = Math.min(
        100,
        Math.max(1, Math.round((img.width / pageWidth(page)) * 100))
      );
      // The proportion travels twice on purpose:
      //  - `style` makes browsers render it (a bare `width="73%"` attribute is
      //    invalid and ignored by the layout engine);
      //  - the `width` attribute survives Tiptap's image node, the canonical
      //    block converter and the sanitizer, so the editor, preview and Reader
      //    View all resize the picture to the same share of the column.
      // Centring mirrors how figures sit in the source document.
      return `<img src="${escapeHtml(img.url)}" alt="" width="${pct}%" class="pdf-import-image" style="width:${pct}%;display:block;margin:0 auto;" />`;
    };

    for (let p = 1; p <= doc.numPages; p++) {
      const pageLines = orderedContentLines.filter((l) => l.page === p);
      if (p > 1) {
        closeList();
        flushParagraph();
        if (tableOpen) {
          htmlParts.push('</table>');
          tableOpen = false;
        }
        htmlParts.push(
          `<div class="pdf-page-break" data-page-break="${p}"><span class="pdf-page-break-label">Page ${p}</span></div>`
        );
      }

      // Images on this page, top-down (PDF y grows upwards).
      const pendingImages = (imagesByPage.get(p) ?? [])
        .slice()
        .sort((a, b) => b.y - a.y);

      for (const line of pageLines) {
        if (tableCandidates.has(line)) {
          closeList();
          flushParagraph();
          if (!tableOpen) {
            htmlParts.push('<table>');
            tableOpen = true;
          }
          const cellTag = tableHeaderRows.has(line) ? 'th' : 'td';
          const cells = tableRowCells.get(line) ?? line.columns;
          htmlParts.push(
            `<tr>${cells.map((cell) => `<${cellTag}>${escapeHtml(cell)}</${cellTag}>`).join('')}</tr>`
          );
          textParts.push(cleanDotLeaderText(line.text));
          continue;
        }
        if (tableOpen) {
          htmlParts.push('</table>');
          tableOpen = false;
        }
        // Emit images that sit above this text line.
        while (pendingImages.length && pendingImages[0].y > (line.y ?? 0)) {
          const img = pendingImages.shift() as PositionedImage;
          closeList();
          flushParagraph();
          htmlParts.push(imageHtml(img, p));
        }

        textParts.push(cleanDotLeaderText(line.text));

        if (isHeadingLine(line)) {
          const level = levelFor(line);
          headings.push({ text: line.text, level, page: line.page });
          // A heading always terminates a list: emitting it inside <ul> produced
          // invalid markup whenever a list ran into the next section.
          closeList();
          flushParagraph();
          htmlParts.push(`<h${level}${alignStyle(line.align === 'justify' ? 'left' : line.align)}>${renderLine(line, { skipBold: true })}</h${level}>`);
        } else if (line.bullet) {
          flushParagraph();
          if (!listOpen) {
            htmlParts.push('<ul>');
            listOpen = true;
          }
          htmlParts.push(
            `<li${alignStyle(line.align)}>${renderLine(line, { stripBullet: true })}</li>`
          );
        } else if (line.mono && line.text.length > 8) {
          closeList();
          flushParagraph();
          htmlParts.push(`<pre><code>${escapeHtml(line.text)}</code></pre>`);
        } else {
          const gap = paragraph
            ? (paragraph as { lastY: number }).lastY - line.y
            : Number.POSITIVE_INFINITY;
          const sameParagraph =
            paragraph !== null &&
            paragraph.page === line.page &&
            !/[.!?:;]$/.test(paragraph.text.trim()) &&
            gap >= -1 &&
            gap <= Math.max(paragraph.size * 2.4, 28);

          if (sameParagraph && paragraph) {
            paragraph.text = `${paragraph.text} ${line.text}`.replace(/\s+/g, ' ').trim();
            paragraph.html = `${paragraph.html} ${renderLine(line)}`.replace(/\s+/g, ' ').trim();
            paragraph.lastY = line.y;
            paragraph.lineCount += 1;
            if (line.align === 'justify') paragraph.justified += 1;
          } else {
            closeList();
            flushParagraph();
            paragraph = {
              text: line.text,
              html: renderLine(line),
              page: line.page,
              lastY: line.y,
              size: line.maxSize,
              align: line.align,
              lineCount: 1,
              justified: line.align === 'justify' ? 1 : 0,
            };
          }
        }
      }

      // Close page-scoped structures so nothing leaks across a page break.
      if (tableOpen) {
        htmlParts.push('</table>');
        tableOpen = false;
      }
      closeList();
      flushParagraph();
      // Remaining images (captions, full-page art, image-only pages).
      for (const img of pendingImages) {
        closeList();
        flushParagraph();
        htmlParts.push(imageHtml(img, p));
      }
      // Videos close out their page: the exact PDF remains the authority for
      // exact placement, and the attachment order is preserved here.
      for (const video of videosByPage.get(p) ?? []) {
        closeList();
        flushParagraph();
        const pct = Math.min(100, Math.max(1, Math.round(video.width)));
        htmlParts.push(
          `<video controls preload="metadata" width="${pct}%" src="${escapeHtml(video.mediaUrl)}"></video>`
        );
      }
    }
    closeList();

    const text = textParts.join('\n');
    const wordCount = text.split(/\s+/).filter(Boolean).length;

    return {
      html: htmlParts.join('\n').trim(),
      text,
      headings,
      pageSizes,
      videos: videoResult.videos,
      meta: {
        pageCount: doc.numPages,
        wordCount,
        readMinutes: Math.max(1, Math.round(wordCount / 200)),
        headingCount: headings.length,
        scannedPdf: text.trim().length === 0,
        imageCount: images.length,
        videoAnnotations: videoResult.videoAnnotations,
      },
    };
  } finally {
    await doc.destroy();
  }
}
