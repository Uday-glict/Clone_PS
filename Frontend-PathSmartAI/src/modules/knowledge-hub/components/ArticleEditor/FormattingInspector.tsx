import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Extension } from '@tiptap/core';
import type { Editor } from '@tiptap/react';
import { Bold, Italic, Underline, Strikethrough, Type, Highlighter } from 'lucide-react';
import { cn } from '@/lib/utils';

export const EDITOR_FONT_FAMILIES = [
  { label: 'Inter', value: 'Inter, system-ui, sans-serif' },
  { label: 'DM Sans', value: 'DM Sans, sans-serif' },
  { label: 'Sora', value: 'Sora, sans-serif' },
  { label: 'IBM Plex Mono', value: 'IBM Plex Mono, monospace' },
  { label: 'JetBrains Mono', value: 'JetBrains Mono, monospace' },
] as const;

export const EDITOR_FONT_SIZES = ['12px', '14px', '16px', '18px', '20px', '24px', '28px', '32px'];

/** Adds explicit typography attributes to the existing TextStyle mark. */
export const FontFormatting = Extension.create({
  name: 'fontFormatting',
  addGlobalAttributes() {
    return [{
      types: ['textStyle'],
      attributes: {
        fontFamily: {
          default: null,
          parseHTML: (element: HTMLElement) => element.style.fontFamily || null,
          renderHTML: (attributes: { fontFamily?: string | null }) => attributes.fontFamily ? { style: `font-family: ${attributes.fontFamily}` } : {},
        },
        fontSize: {
          default: null,
          parseHTML: (element: HTMLElement) => element.style.fontSize || null,
          renderHTML: (attributes: { fontSize?: string | null }) => attributes.fontSize ? { style: `font-size: ${attributes.fontSize}` } : {},
        },
      },
    }];
  },
  addCommands() {
    return {
      setFontFamily: (fontFamily: string) => ({ chain }: any) => chain().setMark('textStyle', { fontFamily }).run(),
      unsetFontFamily: () => ({ chain }: any) => chain().setMark('textStyle', { fontFamily: null }).run(),
      setFontSize: (fontSize: string) => ({ chain }: any) => chain().setMark('textStyle', { fontSize }).run(),
      unsetFontSize: () => ({ chain }: any) => chain().setMark('textStyle', { fontSize: null }).run(),
    };
  },
});

type FormatValue = string | boolean | null;
export type FormattingSnapshot = {
  fontFamily: FormatValue;
  fontSize: FormatValue;
  fontWeight: FormatValue;
  color: FormatValue;
  highlight: FormatValue;
  element: FormatValue;
  bold: FormatValue;
  italic: FormatValue;
  underline: FormatValue;
  strike: FormatValue;
};

type RenderedFormatting = {
  fontFamily: string;
  fontSize: string;
  fontWeight: string;
  color: string;
  backgroundColor: string;
  textDecoration: string;
};

const EMPTY_SNAPSHOT: FormattingSnapshot = {
  fontFamily: null, fontSize: null, fontWeight: null, color: null, highlight: null,
  element: null, bold: false, italic: false, underline: false, strike: false,
};

const labelForNode = (name: string, attrs: any): string => {
  if (name === 'heading') return `Heading ${attrs?.level ?? ''}`.trim();
  if (name === 'bulletList') return 'Bullet list';
  if (name === 'orderedList') return 'Numbered list';
  if (name === 'listItem') return 'List item';
  if (name === 'codeBlock') return 'Code block';
  if (name === 'blockquote') return 'Blockquote';
  if (name === 'horizontalRule') return 'Divider';
  return name === 'paragraph' ? 'Paragraph' : name;
};

const mixed = (values: FormatValue[]): FormatValue => {
  const unique = [...new Set(values.map(value => value ?? null))];
  return unique.length === 1 ? unique[0] : 'Mixed';
};

const markAttribute = (node: any, markName: string, attrName?: string): any => {
  const mark = node.marks?.find((candidate: any) => candidate.type.name === markName);
  return mark ? (attrName ? mark.attrs?.[attrName] ?? null : true) : false;
};

function inspectRenderedFormatting(editor: Editor): RenderedFormatting | null {
  const selection = window.getSelection();
  const node = selection?.anchorNode;
  const element = node instanceof HTMLElement ? node : node?.parentElement;
  if (!element || !editor.view.dom.contains(element)) return null;
  const style = window.getComputedStyle(element);
  return {
    fontFamily: style.fontFamily,
    fontSize: style.fontSize,
    fontWeight: style.fontWeight,
    color: style.color,
    backgroundColor: style.backgroundColor,
    textDecoration: style.textDecorationLine || style.textDecoration,
  };
}

export function inspectFormatting(editor: Editor, position?: number): FormattingSnapshot {
  const { from, to, empty } = editor.state.selection;
  const start = position ?? from;
  const end = position ?? (empty ? from : to);
  const ranges: any[] = [];
  const elements: string[] = [];
  editor.state.doc.nodesBetween(Math.max(0, start), Math.min(editor.state.doc.content.size, Math.max(start, end)), (node: any) => {
    if (node.isText && node.text) ranges.push(node);
    if (node.isBlock) elements.push(labelForNode(node.type.name, node.attrs));
  });
  if (!ranges.length) {
    const resolved = editor.state.doc.resolve(start);
    ranges.push({ marks: resolved.marks(), isText: true });
  }
  const values = (mark: string, attr?: string) => ranges.map(node => markAttribute(node, mark, attr));
  const textStyles = ranges.map(node => node.marks?.find((candidate: any) => candidate.type.name === 'textStyle')?.attrs ?? {});
  const styleValues = (key: string) => textStyles.map(attrs => attrs[key] ?? null);
  const boldValues = values('bold').map(Boolean);
  const italicValues = values('italic').map(Boolean);
  const underlineValues = values('underline').map(Boolean);
  const strikeValues = values('strike').map(Boolean);
  const weight = boldValues.every(Boolean) ? 'bold' : boldValues.every(value => !value) ? 'normal' : 'Mixed';
  return {
    fontFamily: mixed(styleValues('fontFamily')),
    fontSize: mixed(styleValues('fontSize')),
    fontWeight: weight,
    color: mixed(styleValues('color')),
    highlight: mixed(values('highlight', 'color')),
    element: mixed(elements.length ? elements : ['Paragraph']),
    bold: mixed(boldValues), italic: mixed(italicValues), underline: mixed(underlineValues), strike: mixed(strikeValues),
  };
}

const display = (value: FormatValue, fallback: string) => value === 'Mixed' ? 'Mixed' : value || fallback;

function IconButton({ active, label, onClick, children }: { active: FormatValue; label: string; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" aria-label={label} title={label} onMouseDown={event => event.preventDefault()} onClick={onClick}
    className={cn('h-7 w-7 rounded-md flex items-center justify-center text-[var(--db-text2)] hover:bg-[var(--db-surface3)]', active === true && 'bg-[var(--db-accent)]/15 text-[var(--db-accent)]')}>
    {children}
  </button>;
}

export function FormattingInspector({ editor, editable }: { editor: Editor; editable: boolean }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const hideTimer = useRef<number | undefined>(undefined);
  const [snapshot, setSnapshot] = useState<FormattingSnapshot>(EMPTY_SNAPSHOT);
  const [rendered, setRendered] = useState<RenderedFormatting | null>(null);
  const [selectionPosition, setSelectionPosition] = useState<{ top: number; left: number } | null>(null);
  const [hover, setHover] = useState<{ snapshot: FormattingSnapshot; rendered: RenderedFormatting | null; top: number; left: number } | null>(null);

  const updateSelection = useCallback(() => {
    if (editor.isDestroyed || !rootRef.current) return;
    const selection = editor.state.selection;
    if (selection.empty) {
      setSelectionPosition(null);
      return;
    }
    const native = window.getSelection();
    const rect = native?.rangeCount ? native.getRangeAt(0).getBoundingClientRect() : null;
    if (!rect || !rect.width && !rect.height) return;
    setSnapshot(inspectFormatting(editor));
    setRendered(inspectRenderedFormatting(editor));
    setSelectionPosition({ top: Math.max(8, rect.top - 48), left: Math.max(8, Math.min(window.innerWidth - 420, rect.left + rect.width / 2 - 210)) });
    setHover(null);
  }, [editor]);

  useEffect(() => {
    editor.on('selectionUpdate', updateSelection);
    editor.on('transaction', updateSelection);
    return () => { editor.off('selectionUpdate', updateSelection); editor.off('transaction', updateSelection); };
  }, [editor, updateSelection]);

  const positionFromPoint = (event: { clientX: number; clientY: number }): number | null => {
    const doc = document as Document & { caretRangeFromPoint?: (x: number, y: number) => Range; caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } };
    const range = doc.caretRangeFromPoint?.(event.clientX, event.clientY);
    if (range && editor.view.dom.contains(range.startContainer)) return editor.view.posAtDOM(range.startContainer, range.startOffset);
    const point = doc.caretPositionFromPoint?.(event.clientX, event.clientY);
    if (point && editor.view.dom.contains(point.offsetNode)) return editor.view.posAtDOM(point.offsetNode, point.offset);
    return null;
  };

  const handleMove = (event: { clientX: number; clientY: number; target: EventTarget | null }) => {
    if (!editable || editor.state.selection.from !== editor.state.selection.to) return;
    const position = positionFromPoint(event);
    if (position == null) return;
    const target = event.target as HTMLElement;
    if (!target.closest('p,h1,h2,h3,h4,h5,h6,li,blockquote,pre,td,th')) return;
    window.clearTimeout(hideTimer.current);
    const rect = target.getBoundingClientRect();
    const next = { snapshot: inspectFormatting(editor, position), rendered: inspectRenderedFormatting(editor), top: Math.min(window.innerHeight - 86, rect.bottom + 8), left: Math.max(8, Math.min(window.innerWidth - 330, rect.left)) };
    setHover(current => JSON.stringify(current) === JSON.stringify(next) ? current : next);
  };

  const handleLeave = () => { hideTimer.current = window.setTimeout(() => setHover(null), 120); };
  useEffect(() => {
    const dom = editor.view.dom;
    dom.addEventListener('mousemove', handleMove as EventListener);
    dom.addEventListener('mouseleave', handleLeave);
    return () => { dom.removeEventListener('mousemove', handleMove as EventListener); dom.removeEventListener('mouseleave', handleLeave); };
  });
  const apply = (command: () => boolean) => { if (editable) command(); updateSelection(); };
  const toolbar = selectionPosition && (
    <div className="fixed z-[80] rounded-lg border border-[var(--db-border)] bg-[var(--db-surface)] px-1.5 py-1 shadow-xl" style={selectionPosition} data-testid="formatting-selection-inspector" role="toolbar" aria-label="Formatting inspector">
      <div className="flex items-center gap-1">
      <select aria-label="Font family" value={typeof snapshot.fontFamily === 'string' && snapshot.fontFamily !== 'Mixed' ? snapshot.fontFamily : ''} onMouseDown={event => event.stopPropagation()} onChange={event => apply(() => (editor.chain().focus() as any).setFontFamily(event.target.value).run())} className="h-7 max-w-32 rounded border border-[var(--db-border)] bg-[var(--db-bg)] px-1 text-[11px]">
        <option value="">{display(snapshot.fontFamily, rendered?.fontFamily ? `Font (${rendered.fontFamily})` : 'Font')}</option>{EDITOR_FONT_FAMILIES.map(font => <option key={font.value} value={font.value}>{font.label}</option>)}
      </select>
      <select aria-label="Font size" value={typeof snapshot.fontSize === 'string' && snapshot.fontSize !== 'Mixed' ? snapshot.fontSize : ''} onMouseDown={event => event.stopPropagation()} onChange={event => apply(() => (editor.chain().focus() as any).setFontSize(event.target.value).run())} className="h-7 w-16 rounded border border-[var(--db-border)] bg-[var(--db-bg)] px-1 text-[11px]">
        <option value="">{display(snapshot.fontSize, rendered?.fontSize ? `Size (${rendered.fontSize})` : 'Size')}</option>{EDITOR_FONT_SIZES.map(size => <option key={size}>{size}</option>)}
      </select>
      <IconButton label="Bold" active={snapshot.bold} onClick={() => apply(() => editor.chain().focus().toggleBold().run())}><Bold size={14} /></IconButton>
      <IconButton label="Italic" active={snapshot.italic} onClick={() => apply(() => editor.chain().focus().toggleItalic().run())}><Italic size={14} /></IconButton>
      <IconButton label="Underline" active={snapshot.underline} onClick={() => apply(() => editor.chain().focus().toggleUnderline().run())}><Underline size={14} /></IconButton>
      <IconButton label="Strikethrough" active={snapshot.strike} onClick={() => apply(() => editor.chain().focus().toggleStrike().run())}><Strikethrough size={14} /></IconButton>
      <label className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md hover:bg-[var(--db-surface3)]" title="Text color" aria-label="Text color">
        <Type size={13} style={{ color: snapshot.color && snapshot.color !== 'Mixed' ? String(snapshot.color) : undefined }} />
        <input type="color" aria-label="Text color" value={typeof snapshot.color === 'string' && snapshot.color.startsWith('#') ? snapshot.color : '#111827'} onMouseDown={event => event.stopPropagation()} onChange={event => apply(() => editor.chain().focus().setColor(event.target.value).run())} className="sr-only" />
      </label>
      <label className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md hover:bg-[var(--db-surface3)]" title="Background highlight" aria-label="Background highlight">
        <Highlighter size={13} style={{ color: snapshot.highlight && snapshot.highlight !== 'Mixed' ? String(snapshot.highlight) : undefined }} />
        <input type="color" aria-label="Background highlight" value={typeof snapshot.highlight === 'string' && snapshot.highlight.startsWith('#') ? snapshot.highlight : '#fff59d'} onMouseDown={event => event.stopPropagation()} onChange={event => apply(() => editor.chain().focus().toggleHighlight({ color: event.target.value }).run())} className="sr-only" />
      </label>
      </div>
      {rendered && <div className="border-t border-[var(--db-border)] mt-1 px-1 pt-1 text-[10px] text-[var(--db-text3)]" data-testid="formatting-rendered-details">
        Rendered: {rendered.fontFamily} · {rendered.fontSize} · weight {rendered.fontWeight} · {rendered.color}
        {snapshot.fontFamily === null || snapshot.fontSize === null ? ' · inherited typography' : ''}
      </div>}
    </div>
  );
  const info = hover && <div className="fixed z-[79] pointer-events-none rounded-md border border-[var(--db-border)] bg-[var(--db-surface)] px-2.5 py-2 text-[10px] leading-4 shadow-lg" style={{ top: hover.top, left: hover.left }} role="status" data-testid="formatting-hover-inspector">
    <div className="font-semibold text-[var(--db-text)]">{display(hover.snapshot.element, 'Text')}</div>
    <div>Font: {display(hover.snapshot.fontFamily, 'Inherited')} · Size: {display(hover.snapshot.fontSize, 'Inherited')}</div>
    <div>Weight: {display(hover.snapshot.fontWeight, 'Inherited')} · Color: {display(hover.snapshot.color, 'Inherited')}</div>
    <div>Highlight: {display(hover.snapshot.highlight, 'None')}</div>
    {hover.rendered && <div className="mt-1 border-t border-[var(--db-border)] pt-1">Rendered: {hover.rendered.fontFamily} · {hover.rendered.fontSize} · {hover.rendered.fontWeight}</div>}
  </div>;
  return <div ref={rootRef} className="absolute inset-0 pointer-events-none">{toolbar}<div>{info}</div></div>;
}
