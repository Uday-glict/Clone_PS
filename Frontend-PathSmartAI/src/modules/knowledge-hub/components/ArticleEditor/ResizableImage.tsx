import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer, NodeViewWrapper } from '@tiptap/react';
import React, { useCallback, useRef, useState, useEffect } from 'react';

// ── Resize Handle Component ──
function ResizeHandle({ onResize, side }: { onResize: (dx: number, dy: number) => void; side: string }) {
  const startRef = useRef<{ x: number; y: number; w: number; h: number } | null>(null);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const img = (e.target as HTMLElement).closest('img') || (e.target as HTMLElement).parentElement?.querySelector('img');
    if (!img) return;
    const rect = img.getBoundingClientRect();
    startRef.current = { x: e.clientX, y: e.clientY, w: rect.width, h: rect.height };

    const handleMouseMove = (ev: MouseEvent) => {
      if (!startRef.current) return;
      const dx = ev.clientX - startRef.current.x;
      const dy = ev.clientY - startRef.current.y;
      onResize(dx, dy);
    };

    const handleMouseUp = () => {
      startRef.current = null;
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  }, [onResize]);

  const posClass = {
    'se': 'bottom-0 right-0 cursor-se-resize',
    'sw': 'bottom-0 left-0 cursor-sw-resize',
    'ne': 'top-0 right-0 cursor-ne-resize',
    'nw': 'top-0 left-0 cursor-nw-resize',
  }[side] || 'bottom-0 right-0 cursor-se-resize';

  return (
    <div
      onMouseDown={handleMouseDown}
      className={`absolute w-3 h-3 bg-[var(--db-accent)] border-2 border-white rounded-sm z-10 ${posClass}`}
    />
  );
}

// ── Resizable Image NodeView ──
function ResizableImageNodeView({ node, updateAttributes }: any) {
  const [selected, setSelected] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const startRef = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const aspectRef = useRef(1);

  const src = node.attrs.src;
  const alt = node.attrs.alt || '';
  const width = node.attrs.width;
  const height = node.attrs.height;

  useEffect(() => {
    if (width && height) {
      aspectRef.current = Number(width) / Number(height);
    } else if (containerRef.current) {
      const img = containerRef.current.querySelector('img');
      if (img) {
        const onLoad = () => { aspectRef.current = img.naturalWidth / img.naturalHeight; };
        img.addEventListener('load', onLoad);
        return () => img.removeEventListener('load', onLoad);
      }
    }
  }, [width, height, src]);

  const handleResize = useCallback((dx: number, dy: number, corner: string) => {
    const img = containerRef.current?.querySelector('img');
    if (!img) return;
    const rect = img.getBoundingClientRect();
    const currentW = rect.width;
    const currentH = rect.height;

    let newW = currentW;
    let newH = currentH;

    if (corner === 'se') {
      newW = Math.max(60, currentW + dx);
      newH = Math.max(40, currentH + dy);
    } else if (corner === 'sw') {
      newW = Math.max(60, currentW - dx);
      newH = Math.max(40, currentH + dy);
    } else if (corner === 'ne') {
      newW = Math.max(60, currentW + dx);
      newH = Math.max(40, currentH - dy);
    } else if (corner === 'nw') {
      newW = Math.max(60, currentW - dx);
      newH = Math.max(40, currentH - dy);
    }

    // Maintain aspect ratio
    if (aspectRef.current > 0) {
      newH = Math.round(newW / aspectRef.current);
    }

    updateAttributes({ width: `${newW}px`, height: `${newH}px` });
  }, [updateAttributes]);

  // Imported PDF images carry a percentage width ("42%") meaning 42% of the
  // text column. A percentage on the <img> would resolve against this
  // shrink-to-fit wrapper instead (42% of 42%), so the wrapper owns the
  // percentage and the image fills it. Resized images keep pixel widths.
  const percentWidth =
    typeof width === 'string' && width.trim().endsWith('%') ? width.trim() : null;

  return (
    <NodeViewWrapper>
      <div
        ref={containerRef}
        className={`relative group ${percentWidth ? 'block' : 'inline-block'}`}
        style={percentWidth ? { width: percentWidth } : undefined}
        onClick={() => setSelected(true)}
        onBlur={() => setSelected(false)}
        tabIndex={0}
      >
        <img
          src={src}
          alt={alt}
          style={{
            width: percentWidth ? '100%' : width || 'auto',
            height: height || 'auto',
            maxWidth: '100%',
            display: 'block',
          }}
          className="rounded-lg"
        />
        {selected && (
          <>
            <ResizeHandle side="se" onResize={(dx, dy) => handleResize(dx, dy, 'se')} />
            <ResizeHandle side="sw" onResize={(dx, dy) => handleResize(dx, dy, 'sw')} />
            <ResizeHandle side="ne" onResize={(dx, dy) => handleResize(dx, dy, 'ne')} />
            <ResizeHandle side="nw" onResize={(dx, dy) => handleResize(dx, dy, 'nw')} />
            {/* Size label */}
            <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-[var(--db-surface)] border border-[var(--db-border)] rounded text-[10px] text-[var(--db-text3)] whitespace-nowrap shadow-sm">
              {Math.round(Number(width) || containerRef.current?.querySelector('img')?.getBoundingClientRect().width || 0)} × {Math.round(Number(height) || containerRef.current?.querySelector('img')?.getBoundingClientRect().height || 0)}
            </div>
          </>
        )}
      </div>
    </NodeViewWrapper>
  );
}

// ── Tiptap Node Extension ──
export const ResizableImage = Node.create({
  name: 'resizableImage',
  group: 'block',
  atom: true,

  addAttributes() {
    return {
      src: { default: null },
      alt: { default: null },
      title: { default: null },
      width: { default: null },
      height: { default: null },
    };
  },

  parseHTML() {
    return [{ tag: 'img[src]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['img', mergeAttributes(HTMLAttributes)];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ResizableImageNodeView);
  },

  // Commands to insert image
  addCommands(): any {
    return {
      setImage:
        (options: { src: string; alt?: string; title?: string; width?: string; height?: string }) =>
        ({ commands }: any) => {
          return commands.insertContent({
            type: this.name,
            attrs: options,
          });
        },
    };
  },
});
