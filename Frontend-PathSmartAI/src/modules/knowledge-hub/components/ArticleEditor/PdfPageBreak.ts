import { Node } from '@tiptap/core';

/**
 * Page boundary produced by PDF import.
 *
 * The exact PDF is the source of truth for how a page looks; this node only
 * keeps the editable article honest about where one page ended and the next
 * began, so the editor does not silently glue pages together.
 */
export const PdfPageBreak = Node.create({
  name: 'pdfPageBreak',
  group: 'block',
  atom: true,
  selectable: false,
  draggable: false,

  addAttributes() {
    return {
      page: {
        default: 1,
        parseHTML: (el: HTMLElement) => Number(el.getAttribute('data-page-break')) || 1,
        renderHTML: (attrs: Record<string, unknown>) => ({
          'data-page-break': String(attrs.page ?? 1),
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-page-break]' }];
  },

  renderHTML({ node }: { node: { attrs: { page?: number } } }) {
    const page = String(node.attrs.page ?? 1);
    return [
      'div',
      { class: 'pdf-page-break', 'data-page-break': page },
      ['span', { class: 'pdf-page-break-label' }, `Page ${page}`],
    ];
  },
});

export default PdfPageBreak;
