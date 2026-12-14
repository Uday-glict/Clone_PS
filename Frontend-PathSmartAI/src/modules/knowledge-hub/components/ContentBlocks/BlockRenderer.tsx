import type { CSSProperties } from 'react';
import { cn } from '@/lib/utils';
import type {
  DocBlock,
  DocHeadingBlock,
  DocImageBlock,
  DocListBlock,
  DocTableBlock,
  DocVideoBlock,
} from '../../types/knowledgeContent';
import './doc-body.css';
import { sanitizeHtml } from '../../utils/mediaHandling';

/**
 * Phase 7A - renders the canonical `content_blocks` array.
 *
 * One renderer for every surface (import preview, editor preview, quick
 * preview, reader), so a document cannot look different in two places.
 * Text is rendered as React nodes, never as raw HTML.
 */

const HEADING_TAG = { 1: 'h1', 2: 'h2', 3: 'h3', 4: 'h4', 5: 'h5', 6: 'h6' } as const;

function imageStyle(block: DocImageBlock): CSSProperties {
  const style: CSSProperties = {};
  if (typeof block.widthPct === 'number' && block.widthPct > 0) {
    style.width = `${Math.min(100, block.widthPct)}%`;
  } else if (block.width && block.width > 0) {
    style.width = `min(100%, ${block.width}px)`;
  }
  if (block.width && block.height) style.aspectRatio = `${block.width} / ${block.height}`;
  return style;
}

function videoStyle(block: DocVideoBlock): CSSProperties {
  const style: CSSProperties = {};
  if (block.width && block.width > 0) style.width = `min(100%, ${block.width}px)`;
  if (block.width && block.height) style.aspectRatio = `${block.width} / ${block.height}`;
  return style;
}

function Heading({ block }: { block: DocHeadingBlock }) {
  const Tag = HEADING_TAG[block.level] ?? 'h2';
  return (
    <Tag id={`block-${block.id}`} data-block-id={block.id} data-block-type="heading">
      {block.html
        ? <span dangerouslySetInnerHTML={{ __html: sanitizeHtml(block.html) }} />
        : block.text}
    </Tag>
  );
}

function List({ block }: { block: DocListBlock }) {
  const Tag = block.ordered ? 'ol' : 'ul';
  const start = block.ordered && block.start && block.start !== 1 ? block.start : undefined;
  return (
    <Tag start={start} data-block-id={block.id} data-block-type="list" className="doc-list">
      {block.items.map((item, index) => (
        <li key={`${block.id}-${index}`} data-depth={item.depth}>
          {item.html ? <span dangerouslySetInnerHTML={{ __html: sanitizeHtml(item.html) }} /> : item.text}
        </li>
      ))}
    </Tag>
  );
}

function Table({ block }: { block: DocTableBlock }) {
  const [first, ...rest] = block.rows;
  const bodyRows = block.header ? rest : block.rows;
  return (
    <div className="doc-table-wrap" data-block-id={block.id} data-block-type="table">
      <table className="doc-table">
        {block.caption ? <caption>{block.caption}</caption> : null}
        {block.header && first ? (
          <thead>
            <tr>
              {first.map((cell, index) => (
                <th key={`h-${index}`}>
                  {block.htmlRows?.[0]?.[index]
                    ? <span dangerouslySetInnerHTML={{ __html: sanitizeHtml(block.htmlRows[0][index]) }} />
                    : cell}
                </th>
              ))}
            </tr>
          </thead>
        ) : null}
        <tbody>
          {bodyRows.map((row, rowIndex) => (
            <tr key={`r-${rowIndex}`}>
              {row.map((cell, cellIndex) => (
                <td key={`c-${cellIndex}`}>
                  {block.htmlRows?.[block.header ? rowIndex + 1 : rowIndex]?.[cellIndex]
                    ? <span dangerouslySetInnerHTML={{ __html: sanitizeHtml(block.htmlRows[block.header ? rowIndex + 1 : rowIndex][cellIndex]) }} />
                    : cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Media({ block }: { block: DocImageBlock | DocVideoBlock }) {
  const align = block.align ?? 'center';
  const isVideo = block.type === 'video';
  return (
    <figure
      className={cn('doc-figure', `align-${align}`)}
      data-block-id={block.id}
      data-block-type={block.type}
    >
      {isVideo ? (
        <video
          controls
          preload="metadata"
          src={(block as DocVideoBlock).url}
          poster={(block as DocVideoBlock).poster}
          style={videoStyle(block as DocVideoBlock)}
        />
      ) : (
        <img
          src={block.url}
          alt={block.alt ?? ''}
          width={block.width}
          height={block.height}
          style={imageStyle(block as DocImageBlock)}
          loading="lazy"
          decoding="async"
        />
      )}
      {'caption' in block && block.caption ? (
        <figcaption className="doc-caption">{block.caption}</figcaption>
      ) : null}
    </figure>
  );
}

function renderBlock(block: DocBlock) {
  switch (block.type) {
    case 'heading':
      return <Heading key={block.id} block={block} />;

    case 'paragraph':
      return (
        <p key={block.id} data-block-id={block.id} data-block-type="paragraph">
          {block.html ? <span dangerouslySetInnerHTML={{ __html: sanitizeHtml(block.html) }} /> : block.text}
        </p>
      );

    case 'list':
      return <List key={block.id} block={block} />;

    case 'table':
      return <Table key={block.id} block={block} />;

    case 'image':
    case 'video':
      if (!block.url) return null;
      return <Media key={block.id} block={block} />;

    case 'quote':
      return (
        <blockquote key={block.id} data-block-id={block.id} data-block-type="quote">
          {block.html ? <span dangerouslySetInnerHTML={{ __html: sanitizeHtml(block.html) }} /> : block.text}
        </blockquote>
      );

    case 'code':
      return (
        <pre key={block.id} data-block-id={block.id} data-block-type="code">
          <code>{block.text}</code>
        </pre>
      );

    case 'divider':
      return <hr key={block.id} data-block-id={block.id} data-block-type="divider" />;

    default:
      return null;
  }
}

export function BlockRenderer({
  blocks,
  className,
  dir,
}: {
  blocks: DocBlock[] | null | undefined;
  className?: string;
  dir?: 'ltr' | 'rtl';
}) {
  if (!Array.isArray(blocks) || blocks.length === 0) return null;

  const ordered = blocks.slice().sort((a, b) => a.order - b.order);

  return (
    <article
      className={cn('doc-body', className)}
      dir={dir}
      data-testid="block-renderer"
      data-block-count={ordered.length}
    >
      {ordered.map(renderBlock)}
    </article>
  );
}

export default BlockRenderer;
