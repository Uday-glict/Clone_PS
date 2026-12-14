import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export type ReaderImage = { url: string; alt: string };

type ReaderImageLightboxProps = {
  images: ReaderImage[];
  index: number;
  onIndexChange(next: number): void;
  onClose(): void;
};

/**
 * Document360-style image viewer: zoom, download, previous/next, close.
 * Only real `<img>` elements already rendered in the article are opened.
 */
export function ReaderImageLightbox({
  images,
  index,
  onIndexChange,
  onClose,
}: ReaderImageLightboxProps) {
  const [zoom, setZoom] = useState(1);
  const current = images[index];

  useEffect(() => {
    setZoom(1);
  }, [index]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      else if (event.key === 'ArrowLeft' && images.length > 1) {
        onIndexChange((index - 1 + images.length) % images.length);
      } else if (event.key === 'ArrowRight' && images.length > 1) {
        onIndexChange((index + 1) % images.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, images.length, onClose, onIndexChange]);

  if (!current) return null;

  const step = (delta: number) => onIndexChange((index + delta + images.length) % images.length);

  return (
    <div
      data-testid="reader-image-viewer"
      role="dialog"
      aria-modal="true"
      aria-label={current.alt || 'Image viewer'}
      className="fixed inset-0 z-[100] flex flex-col bg-black/90 text-white"
      onClick={onClose}
    >
      <div
        className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 py-2"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="min-w-0 truncate text-sm text-white/80">{current.alt}</div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setZoom((value) => Math.max(0.5, Number((value - 0.25).toFixed(2))))}
            aria-label="Zoom out"
            data-testid="reader-image-zoom-out"
            className="rounded p-2 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
          >
            <ZoomOut size={18} />
          </button>
          <span className="w-12 text-center text-xs tabular-nums text-white/70">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((value) => Math.min(3, Number((value + 0.25).toFixed(2))))}
            aria-label="Zoom in"
            data-testid="reader-image-zoom-in"
            className="rounded p-2 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
          >
            <ZoomIn size={18} />
          </button>
          <a
            href={current.url}
            download
            target="_blank"
            rel="noreferrer"
            aria-label="Download image"
            data-testid="reader-image-download"
            className="rounded p-2 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Download size={18} />
          </a>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close image viewer"
            data-testid="reader-image-close"
            className="rounded p-2 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      <div
        className="relative flex min-h-0 flex-1 items-center justify-center overflow-auto p-4"
        onClick={(event) => event.stopPropagation()}
      >
        {images.length > 1 && (
          <button
            type="button"
            onClick={() => step(-1)}
            aria-label="Previous image"
            data-testid="reader-image-prev"
            className="absolute left-3 top-1/2 z-10 -translate-y-1/2 rounded-full bg-black/50 p-2 text-white/90 transition-colors hover:bg-black/80"
          >
            <ChevronLeft size={24} />
          </button>
        )}
        <img
          src={current.url}
          alt={current.alt}
          data-testid="reader-image-current"
          style={{ transform: `scale(${zoom})` }}
          className="max-h-full max-w-full object-contain transition-transform duration-150"
        />
        {images.length > 1 && (
          <button
            type="button"
            onClick={() => step(1)}
            aria-label="Next image"
            data-testid="reader-image-next"
            className="absolute right-3 top-1/2 z-10 -translate-y-1/2 rounded-full bg-black/50 p-2 text-white/90 transition-colors hover:bg-black/80"
          >
            <ChevronRight size={24} />
          </button>
        )}
      </div>

      {images.length > 1 && (
        <div className="shrink-0 pb-3 text-center text-xs tabular-nums text-white/60">
          {index + 1} / {images.length}
        </div>
      )}
    </div>
  );
}
