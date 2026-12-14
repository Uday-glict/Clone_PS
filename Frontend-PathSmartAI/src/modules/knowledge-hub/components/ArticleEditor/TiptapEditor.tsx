import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useEditor, EditorContent, ReactNodeViewRenderer, ReactRenderer } from '@tiptap/react';
import { StarterKit } from '@tiptap/starter-kit';
import { Color } from '@tiptap/extension-color';
import { TextStyle } from '@tiptap/extension-text-style';
import { Image } from '@tiptap/extension-image';
import { ResizableImage } from './ResizableImage';
import { PdfPageBreak } from './PdfPageBreak';
import { Table } from '@tiptap/extension-table';
import { TableRow } from '@tiptap/extension-table-row';
import { TableHeader } from '@tiptap/extension-table-header';
import { TableCell } from '@tiptap/extension-table-cell';
import { Link } from '@tiptap/extension-link';
import { Highlight } from '@tiptap/extension-highlight';
import { Placeholder } from '@tiptap/extension-placeholder';
import { Typography } from '@tiptap/extension-typography';
import { CodeBlockLowlight } from '@tiptap/extension-code-block-lowlight';
import { common, createLowlight } from 'lowlight';
import { Suggestion } from '@tiptap/suggestion';
import { PluginKey } from '@tiptap/pm/state';
import tippy from 'tippy.js';
import 'tippy.js/dist/tippy.css';
import { 
  Bold, Italic, List, ListOrdered, Type, 
  Table as TableIcon, Image as ImageIcon, Link as LinkIcon,
  Code, Quote, Palette, Trash2, Search, Info, AlertTriangle, 
  Zap, Code2, AlignLeft, AlignCenter, AlignRight, Underline as UnderlineIcon,
  Heading1, Heading2, Heading3, Heading4, Heading5, Heading6,
  Highlighter, CheckSquare, Text, Image as ImageIcon2, FileCode,
  MoreHorizontal, Hash, FileText, X, Edit3, Braces, BookOpen, Loader2,
  AlignJustify, Strikethrough, Minus, Undo2, Redo2, IndentIncrease, IndentDecrease,
  RemoveFormatting
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

import { Underline } from '@tiptap/extension-underline';
import { TextAlign } from '@tiptap/extension-text-align';
import { Node, mergeAttributes, Extension } from '@tiptap/core';
import { SharedRefExtension, SharedReferenceNode, placeholdersToEditorHtml, editorHtmlToPlaceholders, type PublishedSharedRef } from './SharedRefMenu';
import { AssetImagePickerDialog } from '../../shared-components/components/AssetImagePickerDialog';
import { SnippetPickerDialog } from '../../shared-components/components/SnippetPickerDialog';
import { Scissors } from 'lucide-react';
import { toast } from 'sonner';
import { sharedComponentsService, getSharedContextIds } from '../../shared-components/services/sharedComponentsService';
import { FontFormatting, FormattingInspector } from './FormattingInspector';

type SlashCommandItem = {
  id: string;
  name: string;
  description: string;
  icon: any;
  group: 'headings' | 'text' | 'blocks' | 'media' | 'lists';
  command: ({ editor, range }: any) => void;
};

const SlashCommandsList = ({ items, command }: { items: SlashCommandItem[], command: any }) => {
  const [selectedIndex, setSelectedIndex] = useState(0);

  const selectItem = useCallback((index: number) => {
    const item = items[index];
    if (item) {
      command(item);
    }
  }, [items, command]);

  React.useEffect(() => setSelectedIndex(0), [items]);

  const onKeyDown = useCallback((props: any) => {
    if (props.event.key === 'ArrowUp') {
      props.event.preventDefault();
      setSelectedIndex((i) => (i + items.length - 1) % items.length);
      return true;
    }
    if (props.event.key === 'ArrowDown') {
      props.event.preventDefault();
      setSelectedIndex((i) => (i + 1) % items.length);
      return true;
    }
    if (props.event.key === 'Enter') {
      props.event.preventDefault();
      selectItem(selectedIndex);
      return true;
    }
    return false;
  }, [items, selectedIndex, selectItem]);

  if (items.length === 0) return null;

  return (
    <div className="w-72 bg-[var(--db-surface)] border border-[var(--db-border)] rounded-xl shadow-2xl overflow-hidden max-h-80 overflow-y-auto">
      <div className="p-2">
        {items.map((item, index) => (
          <button
            key={item.id}
            onClick={() => selectItem(index)}
            className={cn(
              "w-full flex items-center gap-3 p-2 rounded-lg text-left transition-all",
              index === selectedIndex ? "bg-[var(--db-accent)]/10 text-[var(--db-accent)]" : "hover:bg-[var(--db-surface2)] text-[var(--db-text)]"
            )}
          >
            <div className="w-8 h-8 rounded-lg bg-[var(--db-surface2)] flex items-center justify-center">
              <item.icon size={16} />
            </div>
            <div className="flex-1">
              <p className="text-sm font-medium">{item.name}</p>
              <p className="text-xs text-[var(--db-text3)]">{item.description}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};

const slashSuggestion = {
  char: '/',
  allow: ({ editor }: any) => {
    return !editor.isActive('codeBlock') && !editor.isActive('code');
  },
  items: ({ query }: { query: string }) => {
    const commands: SlashCommandItem[] = [
      { id: 'h1', name: 'Heading 1', description: 'Large section heading', icon: Heading1, group: 'headings', command: ({ editor, range }: any) => editor.chain().focus().deleteRange(range).setHeading({ level: 1 }).run() },
      { id: 'h2', name: 'Heading 2', description: 'Medium section heading', icon: Heading2, group: 'headings', command: ({ editor, range }: any) => editor.chain().focus().deleteRange(range).setHeading({ level: 2 }).run() },
      { id: 'h3', name: 'Heading 3', description: 'Small section heading', icon: Heading3, group: 'headings', command: ({ editor, range }: any) => editor.chain().focus().deleteRange(range).setHeading({ level: 3 }).run() },
      { id: 'h4', name: 'Heading 4', description: 'Extra small heading', icon: Heading4, group: 'headings', command: ({ editor, range }: any) => editor.chain().focus().deleteRange(range).setHeading({ level: 4 }).run() },
      { id: 'h5', name: 'Heading 5', description: 'Tiny heading', icon: Heading5, group: 'headings', command: ({ editor, range }: any) => editor.chain().focus().deleteRange(range).setHeading({ level: 5 }).run() },
      { id: 'h6', name: 'Heading 6', description: 'Micro heading', icon: Heading6, group: 'headings', command: ({ editor, range }: any) => editor.chain().focus().deleteRange(range).setHeading({ level: 6 }).run() },
      { id: 'p', name: 'Paragraph', description: 'Plain text paragraph', icon: FileText, group: 'text', command: ({ editor, range }: any) => editor.chain().focus().deleteRange(range).setParagraph().run() },
      { id: 'bold', name: 'Bold', description: 'Bold text', icon: Bold, group: 'text', command: ({ editor, range }: any) => editor.chain().focus().deleteRange(range).toggleBold().run() },
      { id: 'italic', name: 'Italic', description: 'Italic text', icon: Italic, group: 'text', command: ({ editor, range }: any) => editor.chain().focus().deleteRange(range).toggleItalic().run() },
      { id: 'underline', name: 'Underline', description: 'Underlined text', icon: UnderlineIcon, group: 'text', command: ({ editor, range }: any) => editor.chain().focus().deleteRange(range).toggleUnderline().run() },
      { id: 'bullet-list', name: 'Bullet List', description: 'Unordered list', icon: List, group: 'lists', command: ({ editor, range }: any) => editor.chain().focus().deleteRange(range).toggleBulletList().run() },
      { id: 'numbered-list', name: 'Numbered List', description: 'Ordered list', icon: ListOrdered, group: 'lists', command: ({ editor, range }: any) => editor.chain().focus().deleteRange(range).toggleOrderedList().run() },
      { id: 'blockquote', name: 'Blockquote', description: 'Quoted text', icon: Quote, group: 'blocks', command: ({ editor, range }: any) => editor.chain().focus().deleteRange(range).toggleBlockquote().run() },
      { id: 'code', name: 'Inline Code', description: 'Inline code snippet', icon: Code, group: 'blocks', command: ({ editor, range }: any) => editor.chain().focus().deleteRange(range).toggleCode().run() },
      { id: 'code-block', name: 'Code Block', description: 'Syntax highlighted code block', icon: Code2, group: 'blocks', command: ({ editor, range }: any) => editor.chain().focus().deleteRange(range).toggleCodeBlock().run() },
      { id: 'table', name: 'Table', description: 'Insert table', icon: TableIcon, group: 'blocks', command: ({ editor, range }: any) => editor.chain().focus().deleteRange(range).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
      { id: 'image', name: 'Image', description: 'Insert image URL', icon: ImageIcon2, group: 'media', command: ({ editor, range }: any) => { const url = window.prompt('Image URL'); if (url) editor.chain().focus().deleteRange(range).setImage({ src: url }).run(); } },
      { id: 'link', name: 'Link', description: 'Insert hyperlink', icon: LinkIcon, group: 'text', command: ({ editor, range }: any) => { const url = window.prompt('URL'); if (url) editor.chain().focus().deleteRange(range).setLink({ href: url }).run(); } },
    ];

    return commands.filter(item => 
      item.name.toLowerCase().includes(query.toLowerCase()) || 
      item.description.toLowerCase().includes(query.toLowerCase())
    );
  },
  render: () => {
    let component: any;
    let popup: any;

    return {
      onStart: (props: any) => {
        component = new ReactRenderer(SlashCommandsList, {
          props,
          editor: props.editor,
        });

        if (!props.clientRect) {
          return;
        }

        popup = tippy('body', {
          getReferenceClientRect: props.clientRect,
          appendTo: () => document.body,
          content: component.element,
          showOnCreate: true,
          interactive: true,
          trigger: 'manual',
          placement: 'bottom-start',
        });
      },
      onUpdate(props: any) {
        component.updateProps(props);

        if (!props.clientRect) {
          return;
        }

        popup[0].setProps({
          getReferenceClientRect: props.clientRect,
        });
      },
      onKeyDown(props: any) {
        if (props.event.key === 'Escape') {
          popup[0].hide();
          return true;
        }
        return component.ref?.onKeyDown(props) || false;
      },
      onExit() {
        popup[0].destroy();
        component.destroy();
      }
    };
  }
};

const SlashExtension = Extension.create({
  name: 'slash',

  // Distinct from SharedRefExtension's key: without this, prosemirror throws
  // `RangeError: Adding different instances of a keyed plugin (suggestion$)`
  // because @tiptap/suggestion defaults every Suggestion() call to the same
  // `new PluginKey('suggestion')`.
  addOptions() {
    return {
      suggestion: slashSuggestion,
    };
  },

  addProseMirrorPlugins() {
    return [
      Suggestion({
        editor: this.editor,
        ...this.options.suggestion,
        pluginKey: new PluginKey('slash-menu'),
      }),
    ];
  },
});

const Video = Node.create({
  name: 'video',
  group: 'block',
  selectable: true,
  draggable: true,
  atom: true,

  addAttributes() {
    return {
      src: { default: null },
      controls: { default: true },
      width: { default: '100%' },
      height: { default: 'auto' },
    };
  },

  parseHTML() {
    return [{ tag: 'video' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', { class: 'video-container my-8 rounded-xl overflow-hidden bg-black shadow-lg' }, 
      ['video', mergeAttributes(HTMLAttributes, { class: 'w-full h-auto' })]
    ];
  },
});

const lowlight = createLowlight(common);

const COLORS = [
  '#eaeaf5', '#5eead4', '#60a5fa', '#a78bfa', '#fbbf24', 
  '#f87171', '#34d399', '#fb923c', '#000000', '#ffffff'
];

export const TiptapEditor = React.memo(function TiptapEditor({
  content,
  onChange,
  complexity = 'advanced',
  articleId,
  userId,
  editable = true,
  insertRef,
  publishedSharedRefs = [],
}: {
  content: string;
  onChange: (html: string) => void;
  complexity?: 'basic' | 'advanced';
  articleId?: string;
  userId?: string;
  editable?: boolean;
  /** Optional external handle: insertRef.current(text) inserts at the cursor. */
  insertRef?: React.MutableRefObject<((text: string) => void) | null>;
  /** Published values used only for editor display; saved content remains placeholders. */
  publishedSharedRefs?: PublishedSharedRef[];
}) {
  const [showSidebar, setShowSidebar] = useState(false);
  const [showImagePicker, setShowImagePicker] = useState(false);
  const [showSnippetPicker, setShowSnippetPicker] = useState(false);
  // Last HTML this editor emitted, so external content swaps are not mistaken
  // for user typing.
  const lastEmittedRef = useRef<string | null>(null);
  // Toolbar Variables / Glossary pickers (data from the shared-components API)
  const [refPanel, setRefPanel] = useState<'variable' | 'glossary' | null>(null);
  const [refLists, setRefLists] = useState<{
    variable: { name: string; slug: string; value: string }[] | null;
    glossary: { term: string; definition: string }[] | null;
  }>({ variable: null, glossary: null });
  const [refQuery, setRefQuery] = useState('');
  const [refLoading, setRefLoading] = useState(false);
  // Live word/character counts for the status bar.
  const [docStats, setDocStats] = useState({ words: 0, characters: 0 });
  const editorContent = useMemo(
    () => placeholdersToEditorHtml(content || '', publishedSharedRefs),
    [content, publishedSharedRefs]
  );

  const extensions = useMemo(() => [
    StarterKit.configure({
      heading: { levels: [1, 2, 3, 4, 5, 6] },
      codeBlock: false, // Replaced by lowlight
    }),
    SlashExtension,
    SharedRefExtension.configure({ articleId, userId }),
    SharedReferenceNode,
    TextStyle,
    FontFormatting,
    Color,
    Highlight.configure({ multicolor: true }),
    Link.configure({ 
      openOnClick: false,
      HTMLAttributes: {
        class: 'text-accent hover:underline cursor-pointer',
      },
    }),
    ResizableImage.configure({ 
      HTMLAttributes: {
        class: 'rounded-xl border border-border max-w-full my-8',
      },
    }),
    Table.configure({ 
      resizable: true,
      HTMLAttributes: {
        class: 'db-editor-table',
      },
    }),
    TableRow, TableHeader, TableCell,
    Typography,
    Placeholder.configure({
      placeholder: 'Start writing your high-fidelity documentation...',
    }),
    CodeBlockLowlight.configure({
      lowlight,
    }),
    Underline,
    TextAlign.configure({
      types: ['heading', 'paragraph', 'listItem', 'tableCell', 'tableHeader'],
      alignments: ['left', 'center', 'right', 'justify'],
    }),
    Video,
    PdfPageBreak,
  ], [articleId, userId]);

  const editor = useEditor({
    extensions,
    content: editorContent,
    editable,
    editorProps: {
      attributes: {
        class: 'prose-document dark:prose-invert max-w-none focus:outline-none min-h-[500px]',
      },
      handlePaste: (view, event) => {
        const html = event.clipboardData?.getData('text/html');
        if (html && html.includes('<!DOCTYPE html>')) {
           // If it's a full document, we let the parent handle it or we can try to insert it
           // For now, let Tiptap try its best but we've improved body extraction in parent
        }
        return false;
      },
    },
    onUpdate: ({ editor }) => {
      // Remember what we emitted so an external content swap (re-extract,
      // import, version restore) is not mistaken for user typing.
      lastEmittedRef.current = editorHtmlToPlaceholders(editor.getHTML());
      const text = editor.getText().replace(/\u00a0/g, ' ');
      setDocStats({
        words: text.trim() ? text.trim().split(/\s+/).length : 0,
        characters: text.replace(/\s/g, '').length,
      });
      onChange(lastEmittedRef.current);
  },
  });

  // External content changes must be pushed into the editor: Tiptap only
  // reads `content` when it is first created.
  useEffect(() => {
    if (!editor || !content) return;
    if (content === lastEmittedRef.current) return;
    // Deferred out of the render lifecycle: Tiptap calls flushSync internally,
    // which React forbids while rendering.
    queueMicrotask(() => {
      if (!editor.isDestroyed && content !== lastEmittedRef.current) {
        lastEmittedRef.current = content;
        editor.commands.setContent(editorContent, { emitUpdate: false });
      }
    });
  }, [editor, content, editorContent]);

  // Keep the status-bar counts correct for initial load and external swaps,
  // not only for typing.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const text = editor.getText().replace(/\u00a0/g, ' ');
    setDocStats({
      words: text.trim() ? text.trim().split(/\s+/).length : 0,
      characters: text.replace(/\s/g, '').length,
    });
  }, [editor, content]);

  // Per-user lock: flip editability when lock state changes
  useEffect(() => {
    if (editor && editor.isEditable !== editable) {
      editor.setEditable(editable);
    }
  }, [editor, editable]);

  // Expose cursor insertion to the editor toolbox (variables / glossary / etc.)
  useEffect(() => {
    if (!insertRef) return;
    insertRef.current = (text: string) => {
      if (!editor) return;
      editor.chain().focus().insertContent(placeholdersToEditorHtml(text, publishedSharedRefs)).run();
    };
    return () => {
      insertRef.current = null;
    };
  }, [editor, insertRef, publishedSharedRefs]);

  // Toolbar pickers: fetch published variables + glossary from the
  // shared-components API the first time a picker opens.
  useEffect(() => {
    if (!refPanel) return;
    if (refLists.variable !== null && refLists.glossary !== null) return;
    let cancelled = false;
    setRefLoading(true);
    const { productId } = getSharedContextIds();
    sharedComponentsService
      .list({ productId, status: 'published', page: 1, limit: 100 })
      .then((data) => {
        if (cancelled) return;
        const rows = data.items ?? [];
        setRefLists({
          variable: rows
            .filter((r) => String(r.type) === 'variable')
            .map((r) => ({
              name: String(r.name ?? r.slug ?? ''),
              slug: String(r.slug ?? ''),
              value: String(r.value_text ?? ''),
            })),
          glossary: rows
            .filter((r) => String(r.type) === 'glossary')
            .map((r) => ({
              term: String(r.term ?? r.name ?? ''),
              definition: String(r.definition ?? ''),
            })),
        });
      })
      .catch(() => {
        if (!cancelled) setRefLists({ variable: [], glossary: [] });
      })
      .finally(() => {
        if (!cancelled) setRefLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refPanel, refLists]);

  const openRefPanel = (kind: 'variable' | 'glossary') => (open: boolean) => {
    if (open) {
      setRefPanel(kind);
      setRefQuery('');
    } else {
      setRefPanel((prev) => (prev === kind ? null : prev));
    }
  };

  const insertSharedRef = (text: string, label: string) => {
    if (!editor) return;
    editor.chain().focus().insertContent(text).run();
    setRefPanel(null);
    setRefQuery('');
    toast.success(`Inserted ${label}`);
  };

  const renderRefPanel = (kind: 'variable' | 'glossary') => {
    const q = refQuery.trim().toLowerCase();
    const list = (refLists[kind] ?? []).filter((item: any) => {
      if (!q) return true;
      const hay =
        kind === 'variable'
          ? `${item.name} ${item.slug} ${item.value}`
          : `${item.term} ${item.definition}`;
      return hay.toLowerCase().includes(q);
    });
    return (
      <div className="p-2 space-y-2 max-h-72 overflow-y-auto custom-scrollbar">
        <Input
          autoFocus
          value={refQuery}
          onChange={(e) => setRefQuery(e.target.value)}
          placeholder={kind === 'variable' ? 'Search variables...' : 'Search glossary terms...'}
          className="h-8 text-xs bg-[var(--db-surface2)] border-[var(--db-border)]"
        />
        {(refLoading || refLists[kind] === null) && (
          <div className="flex items-center gap-2 text-xs text-[var(--db-text3)] py-1" data-testid="ref-panel-loading">
            <Loader2 size={12} className="animate-spin" /> Loading...
          </div>
        )}
        {!refLoading && refLists[kind] !== null && refLists[kind]!.length === 0 && (
          <p className="text-xs text-[var(--db-text3)] py-1" data-testid="ref-panel-empty">
            No published {kind === 'variable' ? 'variables' : 'glossary terms'} yet. Create them in Shared Components.
          </p>
        )}
        {!refLoading &&
          list.map((item: any) =>
            kind === 'variable' ? (
              <button
                key={item.slug || item.name}
                data-testid="ref-variable-item"
                onClick={() => insertSharedRef(`{{variable.${item.slug}}}`, 'variable')}
                className="w-full text-left p-2 rounded-lg hover:bg-[var(--db-surface2)] border border-transparent hover:border-[var(--db-border)] flex items-center justify-between gap-2 transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--db-text)] truncate">{item.name}</p>
                  <p className="text-[10px] font-mono text-[var(--db-text3)] truncate">{`{{variable.${item.slug}}}`}</p>
                </div>
                <span className="text-[10px] text-[var(--db-text3)] truncate max-w-[40%] text-right">{item.value}</span>
              </button>
            ) : (
              <button
                key={item.term}
                data-testid="ref-glossary-item"
                onClick={() => insertSharedRef(item.term, 'glossary term')}
                className="w-full text-left p-2 rounded-lg hover:bg-[var(--db-surface2)] border border-transparent hover:border-[var(--db-border)] transition-colors"
              >
                <p className="text-xs font-semibold text-[var(--db-text)]">{item.term}</p>
                <p className="text-[10px] text-[var(--db-text3)] line-clamp-2">{item.definition || 'No definition yet.'}</p>
              </button>
            )
          )}
        {!refLoading && refLists[kind] !== null && refLists[kind]!.length > 0 && list.length === 0 && (
          <p className="text-xs text-[var(--db-text3)] py-1">No matches for "{refQuery}".</p>
        )}
      </div>
    );
  };

  if (!editor) return null;

  return (
    <div className="flex flex-col w-full h-full border border-[var(--db-border)] rounded-xl overflow-hidden bg-[var(--db-surface)] text-[var(--db-text)] transition-all focus-within:border-[var(--db-accent)]/30">
      {/* TOOLBAR */}
      <div className="flex flex-wrap items-center gap-1.5 p-2 bg-[var(--db-bg)]/50 backdrop-blur-md sticky top-0 z-20 border-b border-[var(--db-border)]">
        <div className="flex items-center gap-1 border-r border-[var(--db-border)] pr-2">
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0"
            title="Undo (Ctrl+Z)"
            disabled={!editable || !editor.can().undo()}
            onClick={() => editor.chain().focus().undo().run()}
          >
            <Undo2 size={16} />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0"
            title="Redo (Ctrl+Shift+Z)"
            disabled={!editable || !editor.can().redo()}
            onClick={() => editor.chain().focus().redo().run()}
          >
            <Redo2 size={16} />
          </Button>
        </div>

        <div className="flex items-center gap-1 border-r border-[var(--db-border)] pr-2">
           <Button variant="ghost" size="sm" className={cn("h-8 w-8 p-0", editor.isActive('heading', { level: 1 }) && "bg-[var(--db-surface3)] text-[var(--db-accent)]")} onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}><Heading1 size={16} /></Button>
           <Button variant="ghost" size="sm" className={cn("h-8 w-8 p-0", editor.isActive('heading', { level: 2 }) && "bg-[var(--db-surface3)] text-[var(--db-accent)]")} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}><Heading2 size={16} /></Button>
           <Button variant="ghost" size="sm" className={cn("h-8 w-8 p-0", editor.isActive('heading', { level: 3 }) && "bg-[var(--db-surface3)] text-[var(--db-accent)]")} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}><Heading3 size={16} /></Button>
           <Button variant="ghost" size="sm" className={cn("h-8 w-8 p-0", editor.isActive('heading', { level: 4 }) && "bg-[var(--db-surface3)] text-[var(--db-accent)]")} onClick={() => editor.chain().focus().toggleHeading({ level: 4 }).run()} title="Heading 4"><Heading4 size={16} /></Button>
        </div>

        <div className="flex items-center gap-1 border-r border-[var(--db-border)] pr-2">
          <Button variant="ghost" size="sm" className={cn("h-8 w-8 p-0", editor.isActive('bold') && "bg-[var(--db-surface3)] text-[var(--db-accent)]")} onClick={() => editor.chain().focus().toggleBold().run()}><Bold size={16} /></Button>
          <Button variant="ghost" size="sm" className={cn("h-8 w-8 p-0", editor.isActive('italic') && "bg-[var(--db-surface3)] text-[var(--db-accent)]")} onClick={() => editor.chain().focus().toggleItalic().run()}><Italic size={16} /></Button>
          <Button variant="ghost" size="sm" className={cn("h-8 w-8 p-0", editor.isActive('underline') && "bg-[var(--db-surface3)] text-[var(--db-accent)]")} onClick={() => editor.chain().focus().toggleUnderline().run()}><UnderlineIcon size={16} /></Button>
          <Button variant="ghost" size="sm" className={cn("h-8 w-8 p-0", editor.isActive('strike') && "bg-[var(--db-surface3)] text-[var(--db-accent)]")} onClick={() => editor.chain().focus().toggleStrike().run()} title="Strikethrough"><Strikethrough size={16} /></Button>
          <Button variant="ghost" size="sm" className={cn("h-8 w-8 p-0", editor.isActive('code') && "bg-[var(--db-surface3)] text-[var(--db-accent)]")} onClick={() => editor.chain().focus().toggleCode().run()}><Code size={16} /></Button>
          <Button variant="ghost" size="sm" className="h-8 w-8 p-0" title="Clear formatting" onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}><RemoveFormatting size={16} /></Button>
        </div>

        <div className="flex items-center gap-1 border-r border-[var(--db-border)] pr-2">
          <Button variant="ghost" size="sm" className={cn("h-8 w-8 p-0", editor.isActive({ textAlign: 'left' }) && "bg-[var(--db-surface3)] text-[var(--db-accent)]")} onClick={() => editor.chain().focus().setTextAlign('left').run()}><AlignLeft size={16} /></Button>
          <Button variant="ghost" size="sm" className={cn("h-8 w-8 p-0", editor.isActive({ textAlign: 'center' }) && "bg-[var(--db-surface3)] text-[var(--db-accent)]")} onClick={() => editor.chain().focus().setTextAlign('center').run()}><AlignCenter size={16} /></Button>
          <Button variant="ghost" size="sm" className={cn("h-8 w-8 p-0", editor.isActive({ textAlign: 'right' }) && "bg-[var(--db-surface3)] text-[var(--db-accent)]")} onClick={() => editor.chain().focus().setTextAlign('right').run()}><AlignRight size={16} /></Button>
          <Button variant="ghost" size="sm" className={cn("h-8 w-8 p-0", editor.isActive({ textAlign: 'justify' }) && "bg-[var(--db-surface3)] text-[var(--db-accent)]")} onClick={() => editor.chain().focus().setTextAlign('justify').run()} title="Justify"><AlignJustify size={16} /></Button>
        </div>

        {complexity === 'advanced' && (
          <div className="flex items-center gap-1 border-r border-[var(--db-border)] pr-2">
             <Button variant="ghost" size="sm" className="h-8 w-8 p-0 hover:text-blue-400" onClick={() => editor.chain().focus().insertContent(':::info\nYour informational message here\n:::').run()}><Info size={16} /></Button>
             <Button variant="ghost" size="sm" className="h-8 w-8 p-0 hover:text-yellow-500" onClick={() => editor.chain().focus().insertContent(':::warning\nCritical warning message here\n:::').run()}><AlertTriangle size={16} /></Button>
             <Button variant="ghost" size="sm" className="h-8 w-8 p-0 hover:text-green-500" onClick={() => editor.chain().focus().insertContent(':::tip\nHelpful pro-tip here\n:::').run()}><Zap size={16} /></Button>
          </div>
        )}

        <div className="flex items-center gap-1 border-r border-[var(--db-border)] pr-2">
          <Button variant="ghost" size="sm" className={cn("h-8 w-8 p-0", editor.isActive('bulletList') && "bg-[var(--db-surface3)] text-[var(--db-accent)]")} onClick={() => editor.chain().focus().toggleBulletList().run()}><List size={16} /></Button>
          <Button variant="ghost" size="sm" className={cn("h-8 w-8 p-0", editor.isActive('orderedList') && "bg-[var(--db-surface3)] text-[var(--db-accent)]")} onClick={() => editor.chain().focus().toggleOrderedList().run()}><ListOrdered size={16} /></Button>
          <Button variant="ghost" size="sm" className="h-8 w-8 p-0" title="Increase list indent (Tab)" disabled={!editable || !editor.can().sinkListItem('listItem')} onClick={() => editor.chain().focus().sinkListItem('listItem').run()}><IndentIncrease size={16} /></Button>
          <Button variant="ghost" size="sm" className="h-8 w-8 p-0" title="Decrease list indent (Shift+Tab)" disabled={!editable || !editor.can().liftListItem('listItem')} onClick={() => editor.chain().focus().liftListItem('listItem').run()}><IndentDecrease size={16} /></Button>
        </div>

        {complexity === 'advanced' && (
          <div className="flex items-center gap-1 border-r border-[var(--db-border)] pr-2">
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="ghost" size="sm" className="h-8 w-8 p-0"><Palette size={16} /></Button>
              </PopoverTrigger>
              <PopoverContent className="w-40 p-2 bg-[var(--db-surface)] border-[var(--db-border)]">
                <div className="grid grid-cols-5 gap-1">
                  {COLORS.map(color => (
                    <button
                      key={color}
                      className="w-6 h-6 rounded border border-[var(--db-border)]"
                      style={{ backgroundColor: color }}
                      onClick={() => editor.chain().focus().setColor(color).run()}
                    />
                  ))}
                </div>
              </PopoverContent>
            </Popover>

            <Popover>
              <PopoverTrigger asChild>
                <Button variant="ghost" size="sm" className="h-8 w-8 p-0"><Type size={16} className="bg-yellow-200 text-black rounded-sm" /></Button>
              </PopoverTrigger>
              <PopoverContent className="w-40 p-2 bg-[var(--db-surface)] border-[var(--db-border)]">
                <div className="grid grid-cols-5 gap-1">
                  {COLORS.map(color => (
                    <button
                      key={color}
                      className="w-6 h-6 rounded border border-[var(--db-border)]"
                      style={{ backgroundColor: color }}
                      onClick={() => editor.chain().focus().toggleHighlight({ color }).run()}
                    />
                  ))}
                  <button
                    className="w-6 h-6 rounded border border-[var(--db-border)] flex items-center justify-center text-[10px]"
                    onClick={() => editor.chain().focus().unsetHighlight().run()}
                  >X</button>
                </div>
              </PopoverContent>
            </Popover>
          </div>
        )}

        {complexity === 'advanced' && (
          <div className="flex items-center gap-1 border-r border-[var(--db-border)] pr-2">
             <Button variant="ghost" size="sm" className={cn("h-8 w-8 p-0", editor.isActive('blockquote') && "bg-[var(--db-surface3)]")} onClick={() => editor.chain().focus().toggleBlockquote().run()}><Quote size={16} /></Button>
             <Button variant="ghost" size="sm" className={cn("h-8 w-8 p-0", editor.isActive('codeBlock') && "bg-[var(--db-surface3)]")} onClick={() => editor.chain().focus().toggleCodeBlock().run()}><Code2 size={16} /></Button>
             <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={() => editor.chain().focus().setHorizontalRule().run()} title="Horizontal divider"><Minus size={16} /></Button>
             <div className="h-4 w-px bg-[var(--db-border)] mx-1" />
             <Button variant="ghost" size="sm" className={cn("h-8 w-8 p-0", editor.isActive('link') && "bg-[var(--db-surface3)]")} onClick={() => {
               const url = window.prompt('URL');
               if (url) editor.chain().focus().setLink({ href: url }).run();
             }}><LinkIcon size={16} /></Button>
             <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}><TableIcon size={16} /></Button>
          </div>
        )}

        <div className="flex items-center gap-1 border-r border-[var(--db-border)] pr-2">
          <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={() => setShowImagePicker(true)} title="Insert Image from Assets"><ImageIcon size={16} /></Button>
          <Button variant="ghost" size="sm" className="h-8 w-8 p-0 hover:text-purple-400" onClick={() => setShowSnippetPicker(true)} title="Insert Snippet"><Scissors size={16} /></Button>
        </div>

        {/* Shared Components: Variables + Glossary pickers (API-backed) */}
        <div className="flex items-center gap-1 border-r border-[var(--db-border)] pr-2">
          <Popover open={refPanel === 'variable'} onOpenChange={openRefPanel('variable')}>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="sm" className="h-8 gap-1.5 px-2 text-blue-300 hover:text-blue-200" title="Insert variable" data-testid="toolbar-variables-btn">
                <Braces size={16} />
                <span className="text-xs font-medium">Variables</span>
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-72 p-0 bg-[var(--db-surface)] border-[var(--db-border)] z-50" data-testid="toolbar-variables-panel">
              {renderRefPanel('variable')}
            </PopoverContent>
          </Popover>

          <Popover open={refPanel === 'glossary'} onOpenChange={openRefPanel('glossary')}>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="sm" className="h-8 gap-1.5 px-2 text-emerald-300 hover:text-emerald-200" title="Insert glossary term" data-testid="toolbar-glossary-btn">
                <BookOpen size={16} />
                <span className="text-xs font-medium">Glossary</span>
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-72 p-0 bg-[var(--db-surface)] border-[var(--db-border)] z-50" data-testid="toolbar-glossary-panel">
              {renderRefPanel('glossary')}
            </PopoverContent>
          </Popover>
        </div>

        <div className="ml-auto">
          <Button variant="ghost" size="sm" onClick={() => setShowSidebar(!showSidebar)}><Edit3 size={16} /></Button>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        <div className="relative flex-1 overflow-y-auto px-4 py-6 sm:px-8 lg:px-12 bg-white dark:bg-[var(--db-bg)] custom-scrollbar">
          <div className="max-w-5xl mx-auto prose dark:prose-invert prose-document tiptap-docbase">
            <EditorContent editor={editor} />
          </div>
          <FormattingInspector editor={editor} editable={editable} />
        </div>

        {showSidebar && (
          <div className="w-80 border-l border-[var(--db-border)] bg-[var(--db-surface)] shrink-0 overflow-y-auto custom-scrollbar">
            <div className="p-4 border-b border-[var(--db-border)] flex items-center justify-between">
              <span className="font-bold text-sm">Text Styles</span>
              <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={() => setShowSidebar(false)}><X size={16} /></Button>
            </div>
            
            <div className="p-4 space-y-6">
              {/* Headings */}
              <div className="space-y-3">
                <div className="text-xs font-bold text-[var(--db-text3)] uppercase tracking-widest">Headings</div>
                <div className="grid grid-cols-3 gap-2">
                  {([1,2,3,4,5,6] as const).map(level => (
                    <Button 
                      key={level}
                      variant="ghost"
                      size="sm"
                      className={cn(
                        "h-8 text-xs font-bold",
                        editor.isActive('heading', { level }) && "bg-[var(--db-surface3)] text-[var(--db-accent)]"
                      )}
                      onClick={() => editor.chain().focus().toggleHeading({ level }).run()}
                    >
                      H{level}
                    </Button>
                  ))}
                </div>
                <div className="grid grid-cols-1 gap-2">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className={cn("h-10", editor.isActive('paragraph') && "bg-[var(--db-surface3)] text-[var(--db-accent)]")}
                    onClick={() => editor.chain().focus().setParagraph().run()}
                  >
                    <FileText size={16} />
                    <span className="ml-2">Paragraph</span>
                  </Button>
                </div>
              </div>

              {/* Text Formatting */}
              <div className="space-y-3">
                <div className="text-xs font-bold text-[var(--db-text3)] uppercase tracking-widest">Typography</div>
                <div className="grid grid-cols-4 gap-2">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className={cn("h-10", editor.isActive('bold') && "bg-[var(--db-surface3)] text-[var(--db-accent)]")}
                    onClick={() => editor.chain().focus().toggleBold().run()}
                  >
                    <Bold size={16} />
                  </Button>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className={cn("h-10", editor.isActive('italic') && "bg-[var(--db-surface3)] text-[var(--db-accent)]")}
                    onClick={() => editor.chain().focus().toggleItalic().run()}
                  >
                    <Italic size={16} />
                  </Button>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className={cn("h-10", editor.isActive('underline') && "bg-[var(--db-surface3)] text-[var(--db-accent)]")}
                    onClick={() => editor.chain().focus().toggleUnderline().run()}
                  >
                    <UnderlineIcon size={16} />
                  </Button>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className={cn("h-10", editor.isActive('code') && "bg-[var(--db-surface3)] text-[var(--db-accent)]")}
                    onClick={() => editor.chain().focus().toggleCode().run()}
                  >
                    <Code size={16} />
                  </Button>
                </div>
              </div>

              {/* Palette */}
              <div className="space-y-3">
                <div className="text-xs font-bold text-[var(--db-text3)] uppercase tracking-widest">Palette</div>
                <div className="text-xs text-[var(--db-text3)] mb-2">Text Color</div>
                <div className="grid grid-cols-5 gap-2">
                  {COLORS.map(color => (
                    <button
                      key={color}
                      className="w-8 h-8 rounded-full border border-[var(--db-border)]"
                      style={{ backgroundColor: color }}
                      onClick={() => editor.chain().focus().setColor(color).run()}
                    />
                  ))}
                </div>
                <div className="text-xs text-[var(--db-text3)] mb-2 mt-4">Highlight</div>
                <div className="grid grid-cols-5 gap-2">
                  {COLORS.map(color => (
                    <button
                      key={color}
                      className="w-8 h-8 rounded-full border border-[var(--db-border)]"
                      style={{ backgroundColor: color }}
                      onClick={() => editor.chain().focus().toggleHighlight({ color }).run()}
                    />
                  ))}
                </div>
              </div>

              {/* Alignment */}
              <div className="space-y-3">
                <div className="text-xs font-bold text-[var(--db-text3)] uppercase tracking-widest">Alignment</div>
                <div className="grid grid-cols-4 gap-2">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className={cn("h-10", editor.isActive({ textAlign: 'left' }) && "bg-[var(--db-surface3)] text-[var(--db-accent)]")}
                    onClick={() => editor.chain().focus().setTextAlign('left').run()}
                  >
                    <AlignLeft size={16} />
                  </Button>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className={cn("h-10", editor.isActive({ textAlign: 'center' }) && "bg-[var(--db-surface3)] text-[var(--db-accent)]")}
                    onClick={() => editor.chain().focus().setTextAlign('center').run()}
                  >
                    <AlignCenter size={16} />
                  </Button>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className={cn("h-10", editor.isActive({ textAlign: 'right' }) && "bg-[var(--db-surface3)] text-[var(--db-accent)]")}
                    onClick={() => editor.chain().focus().setTextAlign('right').run()}
                  >
                    <AlignRight size={16} />
                  </Button>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className={cn("h-10", editor.isActive({ textAlign: 'justify' }) && "bg-[var(--db-surface3)] text-[var(--db-accent)]")}
                    onClick={() => editor.chain().focus().setTextAlign('justify').run()}
                  >
                    <AlignJustify size={16} />
                  </Button>
                </div>
              </div>

              {/* Lists & Blocks */}
              <div className="space-y-3">
                <div className="text-xs font-bold text-[var(--db-text3)] uppercase tracking-widest">Formatting & Lists</div>
                <div className="grid grid-cols-2 gap-2">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className={cn("h-10", editor.isActive('bulletList') && "bg-[var(--db-surface3)] text-[var(--db-accent)]")}
                    onClick={() => editor.chain().focus().toggleBulletList().run()}
                  >
                    <List size={16} />
                    <span className="ml-2">Bullet</span>
                  </Button>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className={cn("h-10", editor.isActive('orderedList') && "bg-[var(--db-surface3)] text-[var(--db-accent)]")}
                    onClick={() => editor.chain().focus().toggleOrderedList().run()}
                  >
                    <ListOrdered size={16} />
                    <span className="ml-2">Numbered</span>
                  </Button>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className={cn("h-10", editor.isActive('blockquote') && "bg-[var(--db-surface3)] text-[var(--db-accent)]")}
                    onClick={() => editor.chain().focus().toggleBlockquote().run()}
                  >
                    <Quote size={16} />
                    <span className="ml-2">Quote</span>
                  </Button>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className={cn("h-10", editor.isActive('codeBlock') && "bg-[var(--db-surface3)] text-[var(--db-accent)]")}
                    onClick={() => editor.chain().focus().toggleCodeBlock().run()}
                  >
                    <Code2 size={16} />
                    <span className="ml-2">Code</span>
                  </Button>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="h-10"
                    onClick={() => {
                      const url = window.prompt('Image URL');
                      if (url) editor.chain().focus().setImage({ src: url }).run();
                    }}
                  >
                    <ImageIcon size={16} />
                    <span className="ml-2">Image</span>
                  </Button>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className={cn("h-10", editor.isActive('link') && "bg-[var(--db-surface3)] text-[var(--db-accent)]")}
                    onClick={() => {
                      const url = window.prompt('URL');
                      if (url) editor.chain().focus().setLink({ href: url }).run();
                    }}
                  >
                    <LinkIcon size={16} />
                    <span className="ml-2">Link</span>
                  </Button>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="h-10"
                    onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
                  >
                    <TableIcon size={16} />
                    <span className="ml-2">Table</span>
                  </Button>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="h-10 hover:text-blue-400"
                    onClick={() => editor.chain().focus().insertContent(':::info\nYour informational message here\n:::').run()}
                  >
                    <Info size={16} />
                    <span className="ml-2">Info</span>
                  </Button>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="h-10 hover:text-yellow-500"
                    onClick={() => editor.chain().focus().insertContent(':::warning\nCritical warning message here\n:::').run()}
                  >
                    <AlertTriangle size={16} />
                    <span className="ml-2">Warning</span>
                  </Button>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="h-10 hover:text-green-500"
                    onClick={() => editor.chain().focus().insertContent(':::tip\nHelpful pro-tip here\n:::').run()}
                  >
                    <Zap size={16} />
                    <span className="ml-2">Tip</span>
                  </Button>
                </div>
              </div>

            </div>
          </div>
        )}
      </div>

      {/* Status bar: live document size, visible while writing. */}
      <div className="flex items-center justify-between gap-3 border-t border-[var(--db-border)] bg-[var(--db-bg)]/60 px-4 py-1.5 text-xs text-[var(--db-text3)]">
        <span>
          {docStats.words.toLocaleString()} {docStats.words === 1 ? 'word' : 'words'}
          <span className="mx-2 opacity-50">·</span>
          {docStats.characters.toLocaleString()} characters
        </span>
        <span className="tabular-nums">
          {docStats.words === 0 ? 'Empty document' : `~${Math.max(1, Math.ceil(docStats.words / 200))} min read`}
        </span>
      </div>

      <style>{`
        .tiptap-docbase .ProseMirror:focus { outline: none; }
        .prose-document { 
          color: var(--db-text); 
          line-height: 1.8;
          font-size: 16px;
          font-family: 'Inter', system-ui, -apple-system, sans-serif;
        }
        .prose-document h1 { font-size: 2.5rem; font-weight: 900; margin-bottom: 1.5rem; color: var(--db-text); letter-spacing: -0.02em; }
        .prose-document h2 { font-size: 1.8rem; font-weight: 700; margin-top: 2rem; margin-bottom: 1rem; color: var(--db-text); border-bottom: 1px solid var(--db-border); padding-bottom: 0.5rem; }
        .prose-document h3, .prose-document h4, .prose-document h5, .prose-document h6 { color: var(--db-text); }
        .prose-document p { margin-bottom: 1.25rem; color: var(--db-text); }
        .prose-document img { max-width: 100%; height: auto; border-radius: 8px; margin: 2rem 0; box-shadow: 0 4px 20px rgba(0,0,0,0.1); }
        .prose-document video { max-width: 100%; height: auto; border-radius: 12px; margin: 2rem 0; background: #000; }
        .prose-document table { width: 100%; max-width: 100%; table-layout: auto; border-collapse: collapse; margin: 2rem 0; border: 1px solid var(--db-border); }
        .prose-document th, .prose-document td { border: 1px solid var(--db-border); padding: .75rem 1rem; text-align: left; color: var(--db-text); overflow-wrap: anywhere; hyphens: auto; }
        .prose-document th { background: var(--db-surface2); font-weight: 700; }

        .tiptap-docbase pre { background: var(--db-surface2) !important; padding: 1rem !important; border-radius: 8px !important; border: 1px solid var(--db-border) !important; font-family: 'IBM Plex Mono', monospace !important; font-size: 13px !important; }
        .tiptap-docbase blockquote { border-left: 4px solid var(--db-accent); background: var(--db-surface2); padding: 1rem; border-radius: 0 8px 8px 0; font-style: italic; color: var(--db-text); }
        .tiptap-docbase table { width: 100%; border-collapse: collapse; margin: 2rem 0; }
        .tiptap-docbase th, .tiptap-docbase td { border: 1px solid var(--db-border); padding: 0.75rem; text-align: left; }
        .tiptap-docbase th { background: var(--db-surface2); font-weight: bold; }
        .tiptap-docbase p.is-editor-empty:first-child::before { content: attr(data-placeholder); float: left; color: var(--db-text3); pointer-events: none; height: 0; }
        
        /* Syntax Highlighting Base */
        .hljs-comment, .hljs-quote { color: #6272a4; }
        .hljs-keyword, .hljs-selector-tag { color: #ff79c6; }
        .hljs-number, .hljs-literal, .hljs-variable, .hljs-template-variable, .hljs-tag .hljs-attr { color: #bd93f9; }
        .hljs-string, .hljs-doctag, .hljs-regexp, .hljs-addition { color: #f1fa8c; }
        .hljs-title, .hljs-section, .hljs-selector-id, .hljs-selector-class { color: #50fa7b; }
      `}</style>
      <AssetImagePickerDialog
        open={showImagePicker}
        onClose={() => setShowImagePicker(false)}
        onSelect={(url, alt) => {
          editor.chain().focus().setImage({ src: url, alt: alt || '' }).run();
        }}
      />
      <SnippetPickerDialog
        open={showSnippetPicker}
        onClose={() => setShowSnippetPicker(false)}
        onSelect={(slug, name, content) => {
          if (content) {
            editor.chain().focus().insertContent(content).run();
          } else {
            editor.chain().focus().insertContent(`[[snippet:${slug}]]`).run();
          }
        }}
      />
    </div>
  );
});
