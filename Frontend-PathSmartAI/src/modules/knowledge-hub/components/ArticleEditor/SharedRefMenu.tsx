import React, { useCallback, useState } from "react";
import { ReactRenderer } from "@tiptap/react";
import { Extension, Node, mergeAttributes } from "@tiptap/core";
import { Suggestion } from "@tiptap/suggestion";
import { PluginKey } from "@tiptap/pm/state";
import tippy from "tippy.js";
import "tippy.js/dist/tippy.css";
import { FileText, Scissors, Type, LayoutTemplate, Puzzle, Globe } from "lucide-react";
import { cn } from "@/lib/utils";
import { apiClient } from "@/services/apiClient";
import {
  sharedComponentsService,
  getSharedContextIds,
} from "../../shared-components/services/sharedComponentsService";

/** DB type → placeholder text + icon for the [[ autocomplete menu. */
export const SHARED_REF_KINDS = [
  { dbType: "template", label: "Template", icon: FileText, toPlaceholder: (slug: string) => `[[template:${slug}]]` },
  { dbType: "snippet", label: "Snippet", icon: Scissors, toPlaceholder: (slug: string) => `[[snippet:${slug}]]` },
  { dbType: "variable", label: "Variable", icon: Type, toPlaceholder: (slug: string) => `{{variable.${slug}}}` },
  { dbType: "custom-component", label: "Component", icon: Puzzle, toPlaceholder: (slug: string) => `[[component:${slug}]]` },
  { dbType: "custom-page", label: "Page", icon: LayoutTemplate, toPlaceholder: (slug: string) => `[[page:${slug}]]` },
] as const;

export interface SharedRefItem {
  componentId: string;
  dbType: string;
  slug: string;
  name: string;
  placeholder: string;
  icon: any;
}

export type PublishedSharedRef = {
  type: "variable" | "snippet";
  slug: string;
  displayValue: string;
};

const SHARED_PLACEHOLDER_RE = /\{\{variable\.([a-zA-Z0-9._-]+)\}\}|\[\[snippet:([a-zA-Z0-9._-]+)\]\]/g;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function displayLabel(ref: PublishedSharedRef | undefined, placeholder: string): string {
  const value = ref?.displayValue?.trim();
  return value || placeholder;
}

/** Convert persisted placeholders to non-editable editor atoms for display. */
export function placeholdersToEditorHtml(
  html: string,
  refs: PublishedSharedRef[] = []
): string {
  const byKey = new Map(refs.map((ref) => [`${ref.type}:${ref.slug}`, ref]));
  return html.replace(SHARED_PLACEHOLDER_RE, (placeholder, variableSlug, snippetSlug) => {
    const type = variableSlug ? "variable" : "snippet";
    const slug = variableSlug || snippetSlug;
    const ref = byKey.get(`${type}:${slug}`);
    return `<span data-shared-reference="true" data-ref-type="${type}" data-ref-slug="${escapeHtml(slug)}" data-placeholder="${escapeHtml(placeholder)}" data-display-value="${escapeHtml(displayLabel(ref, placeholder))}" contenteditable="false" class="shared-reference-token">${escapeHtml(displayLabel(ref, placeholder))}</span>`;
  });
}

/** Restore editor atoms to canonical placeholders before article save. */
export function editorHtmlToPlaceholders(html: string): string {
  if (typeof DOMParser === "undefined") return html;
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("span[data-shared-reference]").forEach((element) => {
    const placeholder = element.getAttribute("data-placeholder");
    if (placeholder) element.replaceWith(doc.createTextNode(placeholder));
  });
  return doc.body.innerHTML;
}

export const SharedReferenceNode = Node.create({
  name: "sharedReference",
  inline: true,
  group: "inline",
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      refType: { default: null },
      refSlug: { default: null },
      placeholder: { default: null },
      displayValue: { default: null },
    };
  },
  parseHTML() {
    return [{
      tag: "span[data-shared-reference]",
      getAttrs: (element) => {
        const node = element as HTMLElement;
        return {
          refType: node.dataset.refType ?? null,
          refSlug: node.dataset.refSlug ?? null,
          placeholder: node.dataset.placeholder ?? null,
          displayValue: node.dataset.displayValue ?? node.textContent ?? null,
        };
      },
    }];
  },
  renderHTML({ HTMLAttributes }) {
    const placeholder = String(HTMLAttributes["data-placeholder"] ?? HTMLAttributes.placeholder ?? "");
    const displayValue = String(HTMLAttributes["data-display-value"] ?? HTMLAttributes.displayValue ?? placeholder);
    return [
      "span",
      mergeAttributes(HTMLAttributes, {
        "data-shared-reference": "true",
        "data-placeholder": placeholder,
        "data-display-value": displayValue,
        contenteditable: "false",
        class: "shared-reference-token",
      }),
      displayValue,
    ];
  },
});

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Glossary has NO insert entry: terms auto-link server-side at resolve.
const INSERTABLE = new Set<string>(SHARED_REF_KINDS.map((k) => k.dbType));

let publishedCache: { at: number; rows: Record<string, any>[] } | null = null;

async function loadPublishedRefs(): Promise<SharedRefItem[]> {
  const { productId } = getSharedContextIds();
  if (!publishedCache || Date.now() - publishedCache.at > 30_000) {
    const data = await sharedComponentsService.list({
      productId,
      status: "published",
      page: 1,
      limit: 100,
    });
    publishedCache = { at: Date.now(), rows: data.items ?? [] };
  }
  const items: SharedRefItem[] = [];
  for (const row of publishedCache.rows) {
    const dbType = String(row.type ?? "");
    if (!INSERTABLE.has(dbType)) continue;
    const slug = String(row.slug ?? "");
    if (!slug) continue;
    const kind = SHARED_REF_KINDS.find((k) => k.dbType === dbType)!;
    items.push({
      componentId: String(row.component_id ?? row.id ?? ""),
      dbType,
      slug,
      name: String(row.name ?? slug),
      placeholder: kind.toPlaceholder(slug),
      icon: kind.icon,
    });
  }
  return items;
}

/** Record insert usage; fire-and-forget, never blocks typing. */
export function recordSharedUsage(
  componentId: string,
  articleId: string | undefined,
  userId: string | undefined
): void {
  if (!componentId || !articleId || !UUID_RE.test(articleId)) return;
  const body: Record<string, string> = { articleId };
  if (userId && UUID_RE.test(userId)) body.userId = userId;
  apiClient.post(`/shared-components/${componentId}/usage`, body).catch(() => {});
}

export const SharedRefMenuList = React.forwardRef(
  (
    {
      items,
      command,
    }: {
      items: SharedRefItem[];
      command: (item: SharedRefItem) => void;
    },
    ref: React.Ref<{ onKeyDown: (props: any) => boolean }>
  ) => {
  const [selectedIndex, setSelectedIndex] = useState(0);

  const selectItem = useCallback(
    (index: number) => {
      const item = items[index];
      if (item) command(item);
    },
    [items, command]
  );

  React.useEffect(() => setSelectedIndex(0), [items]);

  const onKeyDown = useCallback(
    (props: any) => {
      if (items.length === 0) return false;
      if (props.event.key === "ArrowUp") {
        props.event.preventDefault();
        setSelectedIndex((i) => (i + items.length - 1) % items.length);
        return true;
      }
      if (props.event.key === "ArrowDown") {
        props.event.preventDefault();
        setSelectedIndex((i) => (i + 1) % items.length);
        return true;
      }
      if (props.event.key === "Enter") {
        props.event.preventDefault();
        selectItem(selectedIndex);
        return true;
      }
      return false;
    },
    [items, selectedIndex, selectItem]
  );

  React.useImperativeHandle(ref, () => ({ onKeyDown }), [onKeyDown]);

  if (items.length === 0) return null;

  return (
    <div className="w-80 bg-[var(--db-surface)] border border-[var(--db-border)] rounded-xl shadow-2xl overflow-hidden max-h-80 overflow-y-auto">
      <div className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)] flex items-center gap-1.5">
        <Globe size={11} /> Shared components
      </div>
      <div className="p-2 pt-0">
        {items.map((item, index) => (
          <button
            key={`${item.dbType}:${item.slug}`}
            onClick={() => selectItem(index)}
            className={cn(
              "w-full flex items-center gap-3 p-2 rounded-lg text-left transition-all",
              index === selectedIndex
                ? "bg-[var(--db-accent)]/10 text-[var(--db-accent)]"
                : "hover:bg-[var(--db-surface2)] text-[var(--db-text)]"
            )}
          >
            <div className="w-8 h-8 rounded-lg bg-[var(--db-surface2)] flex items-center justify-center shrink-0">
              <item.icon size={16} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{item.name}</p>
              <p className="text-xs text-[var(--db-text3)] font-mono truncate">{item.placeholder}</p>
            </div>
            <span className="text-[9px] px-1.5 py-0.5 rounded font-mono uppercase border border-[var(--db-border)] text-[var(--db-text3)] shrink-0">
              {item.dbType}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
  }
);

export interface SharedRefSuggestionOptions {
  articleId?: string;
  userId?: string;
}

/**
 * `[[` autocomplete: lists published components, inserts the exact
 * placeholder (`{{variable.slug}}` / `[[template|snippet|component|page:slug]]`)
 * and records usage. Same tippy render pattern as the `/` slash menu.
 */
export function createSharedRefSuggestion(options: SharedRefSuggestionOptions = {}) {
  return {
    char: "[[",
    allow: ({ editor }: any) => {
      return !editor.isActive("codeBlock") && !editor.isActive("code");
    },
    items: async ({ query }: { query: string }) => {
      try {
        const all = await loadPublishedRefs();
        const q = query.trim().toLowerCase();
        if (!q) return all.slice(0, 20);
        return all
          .filter(
            (i) =>
              i.name.toLowerCase().includes(q) ||
              i.slug.toLowerCase().includes(q) ||
              i.dbType.toLowerCase().includes(q)
          )
          .slice(0, 20);
      } catch {
        return [];
      }
    },
    command: ({ editor, range, props }: any) => {
      const item = props as SharedRefItem;
      editor.chain().focus().deleteRange(range).insertContent(item.placeholder).run();
      recordSharedUsage(item.componentId, options.articleId, options.userId);
    },
    render: () => {
      let component: any;
      let popup: any;

      return {
        onStart: (props: any) => {
          component = new ReactRenderer(SharedRefMenuList, {
            props,
            editor: props.editor,
          });

          if (!props.clientRect) return;

          popup = tippy("body", {
            getReferenceClientRect: props.clientRect,
            appendTo: () => document.body,
            content: component.element,
            showOnCreate: true,
            interactive: true,
            trigger: "manual",
            placement: "bottom-start",
          });
        },
        onUpdate(props: any) {
          component.updateProps(props);

          if (!props.clientRect) return;

          popup[0].setProps({
            getReferenceClientRect: props.clientRect,
          });
        },
        onKeyDown(props: any) {
          if (props.event.key === "Escape") {
            popup[0].hide();
            return true;
          }
          return component.ref?.onKeyDown?.(props) ?? false;
        },
        onExit() {
          popup?.[0]?.destroy();
          component.destroy();
        },
      };
    },
  };
}

export const SharedRefExtension = Extension.create({
  name: "sharedRef",

  addOptions() {
    return {
      suggestion: createSharedRefSuggestion(),
      articleId: undefined as string | undefined,
      userId: undefined as string | undefined,
    };
  },

  addProseMirrorPlugins() {
    return [
      Suggestion({
        editor: this.editor,
        ...this.options.suggestion,
        // Distinct from SlashExtension's key: without this, prosemirror throws
        // `RangeError: Adding different instances of a keyed plugin (suggestion$)`
        // because @tiptap/suggestion defaults every Suggestion() call to the same
        // `new PluginKey('suggestion')`.
        pluginKey: new PluginKey('shared-ref-menu'),
        command: ({ editor, range, props }: any) => {
          const item = props as SharedRefItem;
          editor.chain().focus().deleteRange(range).insertContent(item.placeholder).run();
          recordSharedUsage(item.componentId, this.options.articleId, this.options.userId);
        },
      }),
    ];
  },
});
