import type { DocBlock, DocTableBlock } from "../types/knowledgeContent";

/**
 * Phase 7A - blocks back to HTML.
 *
 * `content` remains the stored HTML; this serializer is what the block model
 * produces when an article is rebuilt from `content_blocks` (exports and any
 * future editor that writes blocks directly). Every element carries
 * `data-block-id` so reader anchors and round-trips stay stable.
 */

const URL_PATTERN = /\b(https?:\/\/[^\s<>"']+)/g;

export function escapeContentHtml(value: string): string {
  return (value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function inlineHtml(value: string): string {
  return escapeContentHtml(value)
    .split(URL_PATTERN)
    .map((part, index) => {
      if (index % 2 === 0) return part;
      const href = part.replace(/[.,;:)]+$/, "");
      const trailing = part.slice(href.length);
      return `<a href="${href}" rel="noopener noreferrer nofollow" target="_blank">${href}</a>${trailing}`;
    })
    .join("");
}

function blockAttrs(block: DocBlock, extra: string[] = []): string {
  const attrs = [`data-block-id="${escapeContentHtml(block.id)}"`, `data-block-type="${block.type}"`];
  if (block.page) attrs.push(`data-page="${block.page}"`);
  if (block.dir) attrs.push(`dir="${block.dir}"`);
  if (block.align) attrs.push(`data-align="${block.align}"`);
  return [...attrs, ...extra].join(" ");
}

function tableHtml(block: DocTableBlock): string {
  const [first, ...rest] = block.rows;
  const head =
    block.header && first
      ? `<thead><tr>${first.map((cell) => `<th>${inlineHtml(cell)}</th>`).join("")}</tr></thead>`
      : "";
  const bodyRows = block.header ? rest : block.rows;
  const body = `<tbody>${bodyRows
    .map((row) => `<tr>${row.map((cell) => `<td>${inlineHtml(cell)}</td>`).join("")}</tr>`)
    .join("")}</tbody>`;
  const caption = block.caption ? `<caption>${inlineHtml(block.caption)}</caption>` : "";
  return `<div ${blockAttrs(block, ['class="doc-table-wrap"'])}><table class="doc-table">${caption}${head}${body}</table></div>`;
}

export function blockToHtml(block: DocBlock): string {
  switch (block.type) {
    case "heading":
      return `<h${block.level} id="block-${escapeContentHtml(block.id)}" ${blockAttrs(block)}>${inlineHtml(block.text)}</h${block.level}>`;

    case "paragraph":
      return `<p ${blockAttrs(block)}>${inlineHtml(block.text)}</p>`;

    case "list": {
      const tag = block.ordered ? "ol" : "ul";
      const start = block.ordered && block.start && block.start !== 1 ? ` start="${block.start}"` : "";
      const items = block.items
        .map((item) => `<li data-depth="${item.depth}">${inlineHtml(item.text)}</li>`)
        .join("");
      return `<${tag}${start} ${blockAttrs(block, ['class="doc-list"'])}>${items}</${tag}>`;
    }

    case "table":
      return tableHtml(block);

    case "image": {
      const align = block.align ?? "center";
      const caption = block.caption
        ? `<figcaption class="doc-caption">${inlineHtml(block.caption)}</figcaption>`
        : "";
      let style = "";
      if (typeof block.widthPct === "number") style = `width:${block.widthPct}%`;
      else if (block.width) style = `width:min(100%,${block.width}px)`;
      if (block.width && block.height) style += `;aspect-ratio:${block.width}/${block.height}`;
      const sizeAttrs =
        (block.width ? ` width="${block.width}"` : "") + (block.height ? ` height="${block.height}"` : "");
      return `<figure ${blockAttrs(block, [`class="doc-figure align-${align}"`])}><img src="${escapeContentHtml(block.url)}" alt="${escapeContentHtml(block.alt ?? "")}"${sizeAttrs}${style ? ` style="${style}"` : ""} loading="lazy" decoding="async">${caption}</figure>`;
    }

    case "video": {
      const align = block.align ?? "center";
      const poster = block.poster ? ` poster="${escapeContentHtml(block.poster)}"` : "";
      const style =
        block.width && block.height
          ? ` style="width:min(100%,${block.width}px);aspect-ratio:${block.width}/${block.height}"`
          : "";
      return `<figure ${blockAttrs(block, [`class="doc-figure align-${align}"`])}><video controls preload="metadata" src="${escapeContentHtml(block.url)}"${poster}${style}></video></figure>`;
    }

    case "quote":
      return `<blockquote ${blockAttrs(block)}>${inlineHtml(block.text)}</blockquote>`;

    case "code":
      return `<pre ${blockAttrs(block)}><code>${escapeContentHtml(block.text)}</code></pre>`;

    case "divider":
      return `<hr ${blockAttrs(block)}>`;

    default:
      return "";
  }
}

export function blocksToHtml(blocks: DocBlock[]): string {
  return blocks
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((block) => blockToHtml(block))
    .join("");
}
