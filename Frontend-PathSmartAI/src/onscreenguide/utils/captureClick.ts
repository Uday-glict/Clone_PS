import { buildElementMeta, buildSelectorCandidates } from "./selectorUtils";

export type Geometry = {
  relativeX: number;
  relativeY: number;
  elementX: number;
  elementY: number;
  elementWidth: number;
  elementHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  scrollY: number;
  imgWidth?: number;
  imgHeight?: number;
  imgScale?: number;
};

export type CaptureResult = {
  elementMeta: ReturnType<typeof buildElementMeta>;
  geometry: Geometry;
  primarySelector: string;
  fallbackSelectors: string[];
};

export function captureClick(event: MouseEvent): CaptureResult | null {
  const target = event.target as HTMLElement | null;
  if (!target || !(target instanceof HTMLElement)) return null;

  const rect = target.getBoundingClientRect();
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const scrollY = window.scrollY;

  const relativeX = event.clientX;
  const relativeY = event.clientY;

  // Calculate element position relative to viewport (client coords)
  // For html2canvas (which scrolls), we might need absolute coords?
  // Actually html2canvas captures document body.
  // If we scroll, html2canvas needs to know.
  // screenshotUtils passes scrollX/Y to html2canvas to account for window scroll.
  // The drawing context will be in document coordinates if we aren't careful?
  // No, html2canvas returns a canvas of the size of the viewport or document?
  // Usually document.body capture creates a large canvas.
  // But we passed { scrollX: -window.scrollX, scrollY: -window.scrollY } which usually maps viewport to 0,0.
  // Let's assume we want viewport coordinates for drawing if we use that config,
  // OR absolute coordinates if the canvas is full page.
  // Let's stick to adding scrollY to top if the canvas is full height.
  // But wait, screenshotUtils uses:
  // scrollX: -window.scrollX, scrollY: -window.scrollY
  // This typically attempts to capture the visible part (viewport).
  // If so, client rects (x,y) are correct.
  // Let's store client rects in geometry as elementX/elementY.

  const elementMeta = buildElementMeta(target);
  const { primarySelector, fallbackSelectors } = buildSelectorCandidates(
    elementMeta
  );

  const geometry: Geometry = {
    relativeX,
    relativeY,
    elementX: rect.left,
    elementY: rect.top,
    elementWidth: rect.width,
    elementHeight: rect.height,
    viewportWidth,
    viewportHeight,
    scrollY,
  };

  return {
    elementMeta,
    geometry,
    primarySelector,
    fallbackSelectors,
  };
}

