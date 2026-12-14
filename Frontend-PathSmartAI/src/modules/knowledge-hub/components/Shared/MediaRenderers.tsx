import React, { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { Image as ImageIcon, Video, AlertCircle, Loader2, ZoomIn } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ImagePreviewModal } from './ImagePreviewModal';
import { useMediaPreview } from '../../hooks/useMediaPreview';

// ============================================================================
// Loading Skeleton Component
// ============================================================================
const MediaSkeleton: React.FC<{ type?: 'image' | 'video' }> = ({ type = 'image' }) => {
  return (
    <div className="w-full bg-[var(--db-surface2)] rounded-xl overflow-hidden animate-pulse">
      <div className="aspect-video bg-[var(--db-surface)] flex items-center justify-center">
        {type === 'image' ? (
          <ImageIcon size={48} className="text-[var(--db-text3)] opacity-50" />
        ) : (
          <Video size={48} className="text-[var(--db-text3)] opacity-50" />
        )}
      </div>
    </div>
  );
};

// ============================================================================
// Error State Component
// ============================================================================
const MediaError: React.FC<{ 
  type?: 'image' | 'video'; 
  message?: string;
  onRetry?: () => void;
}> = ({ type = 'image', message = 'Failed to load', onRetry }) => {
  return (
    <div className="w-full bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-800 rounded-xl p-8 flex flex-col items-center justify-center gap-4">
      <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center">
        <AlertCircle size={24} className="text-red-600 dark:text-red-400" />
      </div>
      <div className="text-center">
        <p className="font-medium text-red-900 dark:text-red-100">{message}</p>
        <p className="text-sm text-red-700 dark:text-red-300 mt-1">
          {type === 'image' ? 'Image could not be loaded' : 'Video could not be loaded'}
        </p>
      </div>
      {onRetry && (
        <button
          onClick={onRetry}
          className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-medium transition-colors"
        >
          Retry
        </button>
      )}
    </div>
  );
};

// ============================================================================
// Inline Image Renderer (with click-to-zoom, lazy loading, error handling)
// ============================================================================
interface InlineImageRendererProps {
  src: string;
  alt?: string;
  className?: string;
  onLoad?: () => void;
  onError?: (error: Error) => void;
}

export const InlineImageRenderer: React.FC<InlineImageRendererProps> = ({
  src,
  alt = 'Image',
  className,
  onLoad,
  onError
}) => {
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const imgRef = useRef<HTMLImageElement>(null);
  const { openImage, isOpen, closePreview } = useMediaPreview();

  const handleLoad = useCallback(() => {
    setIsLoading(false);
    setHasError(false);
    onLoad?.();
  }, [onLoad]);

  const handleError = useCallback(() => {
    setIsLoading(false);
    setHasError(true);
    onError?.(new Error('Failed to load image'));
  }, [onError]);

  const handleRetry = useCallback(() => {
    setHasError(false);
    setIsLoading(true);
    setRetryKey(prev => prev + 1);
  }, []);

  const handleClick = useCallback(() => {
    if (!hasError) {
      openImage(src, alt);
    }
  }, [src, alt, hasError, openImage]);

  if (hasError) {
    return <MediaError type="image" onRetry={handleRetry} />;
  }

  return (
    <>
      <div className={cn("relative group", className)}>
        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-[var(--db-surface2)] rounded-xl">
            <Loader2 size={32} className="text-[var(--db-accent)] animate-spin" />
          </div>
        )}
        
        <img
          key={retryKey}
          ref={imgRef}
          src={src}
          alt={alt}
          loading="lazy"
          onLoad={handleLoad}
          onError={handleError}
          onClick={handleClick}
          className={cn(
            "w-full h-auto rounded-xl transition-all duration-300",
            "cursor-zoom-in hover:shadow-xl hover:scale-[1.01]",
            isLoading && "opacity-0",
            !isLoading && "opacity-100"
          )}
        />
        
        {!isLoading && !hasError && (
          <div className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity">
            <div className="w-10 h-10 rounded-full bg-black/50 backdrop-blur-sm flex items-center justify-center text-white">
              <ZoomIn size={20} />
            </div>
          </div>
        )}
      </div>

      <ImagePreviewModal 
        isOpen={isOpen}
        onClose={closePreview}
        src={src}
        alt={alt}
      />
    </>
  );
};

// ============================================================================
// Inline Video Renderer
// ============================================================================
interface InlineVideoRendererProps {
  src: string;
  className?: string;
  poster?: string;
  autoPlay?: boolean;
  loop?: boolean;
  muted?: boolean;
}

export const InlineVideoRenderer: React.FC<InlineVideoRendererProps> = ({
  src,
  className,
  poster,
  autoPlay = false,
  loop = false,
  muted = true
}) => {
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  const handleLoadedData = useCallback(() => {
    setIsLoading(false);
    setHasError(false);
  }, []);

  const handleError = useCallback(() => {
    setIsLoading(false);
    setHasError(true);
  }, []);

  if (hasError) {
    return <MediaError type="video" />;
  }

  return (
    <div className={cn("relative", className)}>
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-[var(--db-surface2)] rounded-xl z-10">
          <Loader2 size={32} className="text-[var(--db-accent)] animate-spin" />
        </div>
      )}
      
      <video
        src={src}
        poster={poster}
        controls
        autoPlay={autoPlay}
        loop={loop}
        muted={muted}
        playsInline
        onLoadedData={handleLoadedData}
        onError={handleError}
        className={cn(
          "w-full rounded-xl",
          isLoading && "opacity-0",
          !isLoading && "opacity-100"
        )}
      />
    </div>
  );
};

// ============================================================================
// Enhanced HTML Media Renderer
// ============================================================================
interface MediaRendererProps {
  html: string;
  className?: string;
  media?: Array<{
    mediaType: 'image' | 'video';
    mediaUrl?: string;
    mediaBase64?: string;
  }>;
}

export const MediaRenderer: React.FC<MediaRendererProps> = ({ 
  html, 
  className,
  media 
}) => {
  const { openImage } = useMediaPreview();

  const processedHtml = useMemo(() => {
    if (!html) return '';
    
    let processed = html;

    // Make links open in new tabs
    processed = processed.replace(
      /<a\s+(?![^>]*target=)/gi,
      '<a target="_blank" rel="noopener noreferrer" '
    );

    return processed;
  }, [html]);

  const handleImageClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const img = target.closest('img');
    
    if (img) {
      e.preventDefault();
      openImage(img.src, img.alt || 'Image');
    }
  }, [openImage]);

  if (!html) {
    return null;
  }

  return (
    <>
      <div 
        className={cn("prose-document max-w-none", className)}
        dangerouslySetInnerHTML={{ __html: processedHtml }}
        onClick={handleImageClick}
      />
      
      {/* Render additional media items if provided */}
      {media && media.length > 0 && (
        <div className="mt-8 space-y-6">
          <h3 className="text-lg font-semibold text-[var(--db-text)]">Attached Media</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {media.map((item, index) => {
              const src = item.mediaUrl || item.mediaBase64 || '';
              if (!src) return null;
              
              if (item.mediaType === 'image') {
                return (
                  <InlineImageRenderer 
                    key={index}
                    src={src}
                    alt={item.mediaName || `Attached media ${index + 1}`}
                  />
                );
              }
              
              if (item.mediaType === 'video') {
                return (
                  <InlineVideoRenderer 
                    key={index}
                    src={src}
                  />
                );
              }
              
              return null;
            })}
          </div>
        </div>
      )}
    </>
  );
};

export default MediaRenderer;
