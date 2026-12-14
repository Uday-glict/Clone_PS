import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minus,
  Plus,
  ExternalLink,
  Download,
  AlertTriangle,
} from 'lucide-react';

// The worker is bundled with the app (no CDN dependency).
pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;

export type PdfViewerProps = {
  src: string;
  pageCount?: number;
  className?: string;
  title?: string;
  initialPage?: number;
  /** 'panel' keeps the fixed-height scroll box; 'inline' lets the page scroll. */
  layout?: 'inline' | 'panel';
  /** 'continuous' stacks every page; 'single' shows only the current page. */
  pageMode?: 'continuous' | 'single';
  showToolbar?: boolean;
  onReady?: (pageCount: number) => void;
  onPageChange?: (page: number) => void;
};

const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];
const CACHE_PAGES = 3; // canvases kept live around the current page
const NEAR_VIEWPORT_PX = 1200; // start rendering a little before it is visible
const FALLBACK_BOX = { width: 800, height: 1030 };

type PageMetrics = { width: number; height: number };

/**
 * Renders a PDF exactly as it was authored - pdf.js draws the real page
 * content (backgrounds, images, fonts, spacing, headers/footers), so what the
 * user sees here is identical to opening the file in any PDF reader.
 *
 * Pages render lazily as they approach the viewport, only a few canvases stay
 * in memory, and each page also gets a text layer so the content stays
 * selectable, copyable and searchable.
 */
export function PdfViewer({
  src,
  pageCount,
  className = '',
  title,
  initialPage = 1,
  layout = 'inline',
  pageMode = 'continuous',
  showToolbar = true,
  onReady,
  onPageChange,
}: PdfViewerProps) {
  const isInline = layout === 'inline';
  const docRef = useRef<any>(null);
  const metricsRef = useRef<Map<number, PageMetrics>>(new Map());
  const canvasRefs = useRef<Map<number, HTMLCanvasElement>>(new Map());
  const textRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const sectionRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  const [total, setTotal] = useState(pageCount ?? 0);
  const [scale, setScale] = useState(1);
  const [fitWidth, setFitWidth] = useState(true);
  const [current, setCurrent] = useState(initialPage);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [, forceMetrics] = useState(0);
  // Width of the scroll viewport: drives fit-width so every page is rendered
  // at ONE scale (identical page sizes down the column).
  const [viewportWidth, setViewportWidth] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  /* ------------------------- container width ------------------------- */
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const update = () => setViewportWidth(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [status]);

  /* ------------------------- page metrics ------------------------- */
  const loadMetrics = useCallback(async (pageNumber: number) => {
    const doc = docRef.current;
    if (!doc || metricsRef.current.has(pageNumber)) return;
    try {
      const page = await doc.getPage(pageNumber);
      const base = page.getViewport({ scale: 1 });
      metricsRef.current.set(pageNumber, { width: base.width, height: base.height });
      page.cleanup();
      forceMetrics((n) => n + 1); // placeholders pick up the real size
    } catch {
      /* keep the fallback box size */
    }
  }, []);

  /**
   * ONE scale for the whole document. Fit-width is derived from the widest
   * measured page, so mixed page sizes (portrait + landscape) still line up
   * as a uniform column instead of each page choosing its own zoom.
   */
  const effectiveScale = useMemo(() => {
    const widths: number[] = [];
    metricsRef.current.forEach((m) => widths.push(m.width));
    const widest = widths.length ? Math.max(...widths) : FALLBACK_BOX.width;
    if (!fitWidth) return scale;
    // 32px page gutter plus 2px rounding safety: the page box must never push
    // the wrapper into a horizontal scrollbar.
    const available = Math.max(0, (viewportWidth || 900) - 34);
    return Math.min(1.5, Math.max(0.25, available / widest));
  }, [viewportWidth, fitWidth, scale, total, forceMetrics]);

  /* ------------------------- load the document ------------------------- */
  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    setError(null);
    setCurrent(initialPage);
    metricsRef.current = new Map();

    const task = pdfjsLib.getDocument({
      url: src,
      isEvalSupported: false,
      disableAutoFetch: false,
    });

    task.promise
      .then(async (doc: any) => {
        if (cancelled) {
          doc.destroy();
          return;
        }
        docRef.current = doc;
        setTotal(doc.numPages);
        setStatus('ready');
        onReady?.(doc.numPages);

        // Measure every page up front (cheap metadata call, no rendering).
        // Exact placeholders from the start mean no scroll jumps, and one
        // shared scale for the whole document - mixed portrait/landscape pages
        // still line up as a uniform column.
        for (let p = 1; p <= doc.numPages; p++) {
          if (cancelled) return;
          try {
            const page = await doc.getPage(p);
            const base = page.getViewport({ scale: 1 });
            metricsRef.current.set(p, { width: base.width, height: base.height });
            // No page.cleanup() here: getPage returns a cached proxy that the
            // renderer may be using concurrently, and clearing it aborts an
            // in-flight render (blank pages).
          } catch {
            /* keep the fallback box size for this page */
          }
        }
        forceMetrics((n) => n + 1);
      })
      .catch((e: any) => {
        if (cancelled) return;
        setError(e?.message || 'Failed to load PDF');
        setStatus('error');
      });

    return () => {
      cancelled = true;
      const doc = docRef.current;
      docRef.current = null;
      if (doc) doc.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  /* ------------------------- render one page ------------------------- */
  // Per-page serialization instead of cancellation: pdf.js forbids rendering
  // the same canvas concurrently, and a cancelled render used to skip the text
  // layer. Queueing guarantees every render completes (canvas + text).
  const renderQueueRef = useRef<Map<number, Promise<void>>>(new Map());

  const renderPage = useCallback(
    async (pageNumber: number) => {
      const inFlight = renderQueueRef.current.get(pageNumber);
      if (inFlight) {
        try {
          await inFlight;
        } catch {
          /* previous attempt failed; run again below */
        }
      }

      const job = (async () => {
        const doc = docRef.current;
        const canvas = canvasRefs.current.get(pageNumber);
        if (!doc || !canvas) return;

        const page = await doc.getPage(pageNumber);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        // CSS pixels for the page box...
        const cssViewport = page.getViewport({ scale: effectiveScale });
        // ...and device pixels for a sharp bitmap.
        const bitmapViewport = page.getViewport({ scale: effectiveScale * dpr });

        canvas.width = Math.max(1, Math.floor(bitmapViewport.width));
        canvas.height = Math.max(1, Math.floor(bitmapViewport.height));

        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        // PDF pages are white regardless of the surrounding UI theme.
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({
          canvasContext: ctx,
          viewport: bitmapViewport,
          background: '#ffffff',
        }).promise;

        // Text layer: keeps the page content selectable / copyable. pdf.js
        // sizes this container with `var(--scale-factor) * pageWidth`, so the
        // factor MUST be provided here or the layer collapses to inherited
        // font sizes and overflows the page.
        const host = textRefs.current.get(pageNumber);
        if (host) {
          host.innerHTML = '';
          host.style.setProperty('--scale-factor', String(effectiveScale));
          try {
            const textContent = await page.getTextContent();
            await new pdfjsLib.TextLayer({
              textContentSource: textContent,
              container: host,
              viewport: cssViewport,
            } as any).render();
          } catch (err) {
            // Selection is a progressive enhancement - never break rendering.
            console.warn('[PdfViewer] text layer unavailable on page', pageNumber, err);
          }
        }
        page.cleanup();
      })();

      renderQueueRef.current.set(pageNumber, job);
      try {
        await job;
      } catch {
        /* one bad page must not break the viewer */
      } finally {
        if (renderQueueRef.current.get(pageNumber) === job) {
          renderQueueRef.current.delete(pageNumber);
        }
      }
    },
    [effectiveScale]
  );

  /* ------------------------- lazy rendering ------------------------- */
  useEffect(() => {
    if (status !== 'ready') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .map((e) => ({
            page: Number((e.target as HTMLElement).dataset.page),
            // How much of the page is actually on screen - the most reliable
            // "what is the reader looking at" signal, including pages scrolled
            // to the centre of the viewport.
            visible: e.intersectionRect?.height ?? 0,
          }))
          .filter((v) => v.page > 0);
        if (visible.length === 0) return;

        for (const v of visible) {
          void loadMetrics(v.page);
          void renderPage(v.page);
        }
      },
      { root: isInline ? null : scrollRef.current, rootMargin: `${NEAR_VIEWPORT_PX}px 0px` }
    );

    sectionRefs.current.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [status, total, renderPage, loadMetrics, onPageChange, isInline]);

  // Seed metrics for the first pages so the scrollbar is right immediately.
  useEffect(() => {
    if (status !== 'ready') return;
    for (let p = Math.max(1, initialPage); p <= Math.min(total, initialPage + 2); p++) {
      void loadMetrics(p);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, total]);

  useEffect(() => {
    if (status !== 'ready' || pageMode !== 'single') return;
    // The page section is remounted when `current` changes, so the observer
    // above never sees it. Render it explicitly after layout settles.
    void loadMetrics(current);
    const frame = window.requestAnimationFrame(() => {
      void renderPage(current);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [status, pageMode, current, renderPage, loadMetrics]);

  /* ------------------------- current page tracking ------------------------- */
  // Derived from the actual scroll position rather than from observer batches:
  // the reader's page is the one under the middle of the viewport, which is
  // stable for every scroll offset and container size. In inline layout the
  // page scrolls with the document, so the window is the scroll source.
  useEffect(() => {
    if (status !== 'ready' || pageMode === 'single') return;
    const container = scrollRef.current;
    if (!container) return;

    // Inline layout scrolls with whatever ancestor actually scrolls: the window
    // in the import modal, but the reader's <main> in Reader View. Listening on
    // `window` there left the "Page X of N" counter stuck on page 1.
    const findScrollParent = (start: HTMLElement | null): HTMLElement | Window => {
      let node = start?.parentElement ?? null;
      while (node) {
        const style = window.getComputedStyle(node);
        if (/(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight) {
          return node;
        }
        node = node.parentElement;
      }
      return window;
    };
    const inlineTarget = isInline ? findScrollParent(container) : null;

    let frame = 0;
    const syncCurrent = () => {
      frame = 0;
      const midpoint = isInline
        ? inlineTarget instanceof HTMLElement
          ? inlineTarget.getBoundingClientRect().top + inlineTarget.clientHeight / 2
          : window.innerHeight / 2
        : container.getBoundingClientRect().top + container.clientHeight / 2;

      let bestPage = 1;
      let bestDistance = Number.POSITIVE_INFINITY;
      sectionRefs.current.forEach((el, pageNumber) => {
        const rect = el.getBoundingClientRect();
        const contains = midpoint >= rect.top && midpoint <= rect.bottom;
        const distance = contains ? 0 : Math.min(Math.abs(midpoint - rect.top), Math.abs(midpoint - rect.bottom));
        if (distance < bestDistance) {
          bestDistance = distance;
          bestPage = pageNumber;
        }
      });

      setCurrent((prev) => (prev === bestPage ? prev : bestPage));
      onPageChange?.(bestPage);
    };

    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(syncCurrent);
    };

    syncCurrent();
    const target: HTMLElement | Window = isInline ? (inlineTarget as HTMLElement | Window) : container;
    target.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      target.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [status, total, onPageChange, isInline, pageMode]);

  /* ------------------------- memory bound ------------------------- */
  useEffect(() => {
    if (status !== 'ready') return;
    // Keep a window of canvases around the current page; release the rest so
    // long documents do not accumulate hundreds of bitmaps.
    const keep = new Set<number>();
    const from = Math.max(1, current - 1);
    for (let p = from; p < from + CACHE_PAGES + 1; p++) {
      if (p >= 1 && p <= total) keep.add(p);
    }
    for (const [pageNumber, canvas] of canvasRefs.current.entries()) {
      if (!keep.has(pageNumber)) {
        // Release both layers: a canvas keeps its last bitmap if only the
        // bitmap is cleared, and a stale text layer keeps painting ghost text
        // at the old zoom over the page below.
        canvas.width = 0;
        canvas.height = 0;
        const host = textRefs.current.get(pageNumber);
        if (host) {
          host.innerHTML = '';
          host.style.removeProperty('--scale-factor');
        }
      } else if (canvas.width === 0) {
        // Re-acquired window (e.g. scrolled back): render it again.
        void renderPage(pageNumber);
      }
    }
  }, [current, total, status, renderPage]);

  /* ------------------------- controls ------------------------- */
  const goToPage = (pageNumber: number) => {
    const clamped = Math.min(Math.max(1, pageNumber), total || 1);
    setCurrent(clamped);
    sectionRefs.current.get(clamped)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const zoom = (direction: 1 | -1) => {
    setFitWidth(false);
    setScale((prev) => {
      const idx = ZOOM_STEPS.findIndex((z) => z >= prev - 0.001);
      const next = Math.min(ZOOM_STEPS.length - 1, Math.max(0, (idx === -1 ? 2 : idx) + direction));
      return ZOOM_STEPS[next];
    });
  };

  const pages = useMemo(
    () =>
      pageMode === 'single'
        ? [Math.min(Math.max(1, current), total || 1)]
        : Array.from({ length: total }, (_, i) => i + 1),
    [total, pageMode, current]
  );

  /* ------------------------- error fallback ------------------------- */
  // Error fallback. An <iframe> cannot be used here: the backend sends
  // `frame-ancestors 'self'` (helmet CSP), which blocks framing across the
  // 8080 -> 3000 origins. Offer the original file directly instead.
  if (status === 'error') {
    return (
      <div
        className={`rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] p-6 ${className}`}
        data-testid="pdf-fallback"
      >
        <div className="flex items-start gap-3">
          <AlertTriangle size={18} className="text-yellow-400 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[var(--db-text)]">
              Interactive preview unavailable
            </p>
            <p className="text-xs text-[var(--db-text2)] mt-1 break-words">
              {error || 'The PDF could not be rendered here.'} You can still open or download the
              original document - it will look exactly the same.
            </p>
            <div className="flex items-center gap-3 mt-4">
              <a
                href={src}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="pdf-fallback-open"
                className="px-4 py-2 rounded-lg bg-[var(--db-accent)] text-[var(--db-bg)] text-xs font-bold inline-flex items-center gap-2"
              >
                <ExternalLink size={14} /> Open original PDF
              </a>
              <a
                href={src}
                download
                className="px-4 py-2 rounded-lg border border-[var(--db-border)] text-[var(--db-text2)] text-xs font-bold inline-flex items-center gap-2"
              >
                <Download size={14} /> Download
              </a>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`rounded-xl border border-[var(--db-border)] bg-[var(--db-surface2)] overflow-hidden ${className}`}
      data-testid="pdf-viewer"
      data-layout={layout}
      data-page-mode={pageMode}
      data-page-count={total || undefined}
    >
      {showToolbar && (
      <div
        className="flex items-center gap-1 px-3 py-2 border-b border-[var(--db-border)] bg-[var(--db-surface)]"
        data-testid="pdf-toolbar"
      >
        <button
          data-testid="pdf-prev-page"
          onClick={() => goToPage(current - 1)}
          className="p-1.5 rounded hover:bg-[var(--db-surface2)] text-[var(--db-text2)]"
          aria-label="Previous page"
        >
          <ChevronLeft size={16} />
        </button>
        <span
          data-testid="pdf-page-indicator"
          className="text-xs font-medium text-[var(--db-text)] min-w-[92px] text-center"
        >
          {status === 'loading' ? 'Loading…' : `Page ${current} of ${total}`}
        </span>
        <button
          data-testid="pdf-next-page"
          onClick={() => goToPage(current + 1)}
          className="p-1.5 rounded hover:bg-[var(--db-surface2)] text-[var(--db-text2)]"
          aria-label="Next page"
        >
          <ChevronRight size={16} />
        </button>

        <div className="w-px h-4 bg-[var(--db-border)] mx-1" />

        <button
          data-testid="pdf-zoom-out"
          onClick={() => zoom(-1)}
          className="p-1.5 rounded hover:bg-[var(--db-surface2)] text-[var(--db-text2)]"
          aria-label="Zoom out"
        >
          <Minus size={16} />
        </button>
        <button
          data-testid="pdf-zoom-in"
          onClick={() => zoom(1)}
          className="p-1.5 rounded hover:bg-[var(--db-surface2)] text-[var(--db-text2)]"
          aria-label="Zoom in"
        >
          <Plus size={16} />
        </button>
        <button
          onClick={() => {
            setFitWidth(true);
            setScale(1);
          }}
          className="p-1.5 rounded hover:bg-[var(--db-surface2)] text-[var(--db-text2)]"
          aria-label="Fit width"
          title="Fit width"
        >
          <Maximize2 size={16} />
        </button>

        <div className="ml-auto flex items-center gap-1">
          <a
            href={src}
            target="_blank"
            rel="noopener noreferrer"
            className="p-1.5 rounded hover:bg-[var(--db-surface2)] text-[var(--db-text2)]"
            aria-label="Open in new tab"
            title="Open original"
          >
            <ExternalLink size={16} />
          </a>
          <a
            href={src}
            download
            className="p-1.5 rounded hover:bg-[var(--db-surface2)] text-[var(--db-text2)]"
            aria-label="Download"
            title="Download"
          >
            <Download size={16} />
          </a>
        </div>
      </div>
      )}

      <div
        ref={scrollRef}
        data-testid="pdf-scroll"
        className={
          isInline
            ? 'relative w-full overflow-x-hidden bg-[var(--db-surface3)]/40'
            : 'relative overflow-auto custom-scrollbar bg-[var(--db-surface3)]/40'
        }
        style={isInline ? undefined : { maxHeight: '78vh' }}
      >
        {status === 'loading' && (
          <div className="p-10 text-center text-sm text-[var(--db-text3)]">Loading document…</div>
        )}

        {pages.map((pageNumber) => {
          const metrics = metricsRef.current.get(pageNumber) ?? FALLBACK_BOX;
          // One scale for every page -> the column is a uniform stack.
          const cssWidth = Math.max(1, Math.round(metrics.width * effectiveScale));
          const cssHeight = Math.max(1, Math.round(metrics.height * effectiveScale));
          return (
            <div
              key={pageNumber}
              data-testid={`pdf-page-${pageNumber}`}
              data-page={pageNumber}
              ref={(el) => {
                if (el) sectionRefs.current.set(pageNumber, el);
                else sectionRefs.current.delete(pageNumber);
              }}
              className="flex justify-center px-4 py-5"
            >
              <div
                data-testid={`pdf-page-box-${pageNumber}`}
                // overflow-hidden is essential: pdf.js positions text spans in
                // absolute coordinates, so an unclipped layer bleeds text over
                // the neighbouring pages.
                className="relative bg-white shadow-lg ring-1 ring-black/20 shrink-0 overflow-hidden"
                style={{ width: `${cssWidth}px`, height: `${cssHeight}px` }}
              >
                <canvas
                  data-testid={`pdf-canvas-${pageNumber}`}
                  ref={(el) => {
                    if (el) canvasRefs.current.set(pageNumber, el);
                    else canvasRefs.current.delete(pageNumber);
                  }}
                  className="block"
                  style={{ width: `${cssWidth}px`, height: `${cssHeight}px` }}
                />
                <div
                  ref={(el) => {
                    if (el) textRefs.current.set(pageNumber, el);
                    else textRefs.current.delete(pageNumber);
                  }}
                  // pdf.js sizes this container itself as
                  // `var(--scale-factor) * pageWidth`; --scale-factor is set in
                  // renderPage. Clipped so a stale/oversized layer can never
                  // paint outside the page.
                  className="textLayer absolute left-0 top-0 select-text overflow-hidden"
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default PdfViewer;
