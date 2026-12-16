import React, { useRef, useState, useEffect } from 'react';
import { toast } from 'sonner';
import { createPortal } from 'react-dom';
import { Eye, Edit2, Copy, Clock, BarChart3, Archive, Trash2, Send, Undo2 } from 'lucide-react';
import { useSharedComponents } from '../store/sharedComponentsStore';
import { sharedComponentsService, getSharedContextIds, mapApiToComponent } from '../services/sharedComponentsService';
import type { SharedComponent } from '../types/shared-components.types';

interface SharedRowMenuProps {
  component: SharedComponent;
  onClose?: () => void;
  triggerRef?: React.RefObject<HTMLElement>;
}

/**
 * Single row-action menu used by every list view (table + cards) and every
 * component type. Uses a React Portal so the dropdown escapes
 * overflow-hidden card containers. Measures trigger button for correct
 * positioning.
 */
export function SharedRowMenu({ component, onClose, triggerRef }: SharedRowMenuProps) {
  const {
    setPreviewComponent,
    selectComponent,
    setVersionDrawer,
    setUsageDrawer,
    updateBuilderState,
    openBuilder,
    openTemplateEditor,
    openBuilderEdit,

    archiveComponent,
    duplicateTemplateComponent,
    removeComponent,
    updateComponent,
  } = useSharedComponents();

  const menu = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const outside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!menu.current?.contains(target) && !triggerRef?.current?.contains(target)) onClose?.();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { onClose?.(); triggerRef?.current?.focus(); }
    };
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [triggerRef, onClose]);

  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useEffect(() => {
    const el = triggerRef?.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setPos({
      top: Math.max(8, Math.min(rect.bottom + 4, window.innerHeight - 342)),
      left: Math.max(8, rect.right - 176), // align menu's right edge to button's right edge (w-44 = 176px)
    });
  }, [triggerRef]);

  const isTemplate = component.type === 'custom-template';
  const isPublished = component.status === 'published';

  const done = () => onClose?.();

  const refreshRow = async (id: string) => {
    const full = await sharedComponentsService.get(id);
    const fresh = mapApiToComponent(full);
    if (fresh.id !== id || fresh.status !== (isPublished ? 'draft' : 'published')) {
      throw new Error('The status change could not be confirmed. Refresh the library.');
    }
    updateComponent(fresh);
  };

  const handlePublishToggle = async () => {
    const { userId } = getSharedContextIds();
    try {
      if (isPublished) await sharedComponentsService.unpublish(component.id, userId);
      else await sharedComponentsService.publish(component.id, userId);
      await refreshRow(component.id);
      toast.success(isPublished ? 'Moved to draft' : 'Published');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to change publication status');
    }
    done();
  };

  const handleEdit = () => {
    if (isTemplate) {
      openTemplateEditor(component.id);
      done();
      return;
    }
    if (component.type === 'snippet' || component.type === 'variable' || component.type === 'glossary' || component.type === 'custom-page' || component.type === 'custom') {
      const builder = component.type === 'custom' ? 'custom-component' : component.type;
      openBuilderEdit(builder as 'snippet' | 'variable' | 'glossary' | 'custom-page' | 'custom-component', component.id);
      done();
      return;
    }
    updateBuilderState({
      selectedType: component.type,
      name: component.name,
      description: component.description,
      content: component.content,
      tags: component.tags,
      category: component.category,
      visibility: component.visibility,
    });
    openBuilder();
    done();
  };

  const handleDuplicate = async () => {
    await duplicateTemplateComponent(component.id);
    toast.success('Draft copy created');
    done();
  };

  const handleArchive = async () => {
    await archiveComponent(component.id);
    toast.success('Archived');
    done();
  };

  const handleDelete = async () => {
    if (window.confirm('Delete "' + component.name + '"? This cannot be undone.')) {
      await removeComponent(component.id);
      toast.success('Deleted');
    }
    done();
  };

  const openDrawer = (which: 'version' | 'usage') => {
    selectComponent(component.id);
    if (which === 'version') setVersionDrawer(true);
    else setUsageDrawer(true);
    done();
  };

  const items = [
    { key: 'preview', icon: Eye, label: 'Preview', danger: false, action: () => { setPreviewComponent(component.id); done(); } },
    { key: 'edit', icon: Edit2, label: 'Edit', danger: false, action: handleEdit },
    {
      key: 'publish', icon: isPublished ? Undo2 : Send, label: isPublished ? 'Unpublish' : 'Publish',
      danger: false, action: handlePublishToggle,
    },
    { key: 'duplicate', icon: Copy, label: 'Duplicate', danger: false, action: handleDuplicate },
    { key: 'version', icon: Clock, label: 'Version History', danger: false, action: () => openDrawer('version') },
    { key: 'usage', icon: BarChart3, label: 'Usage Tracking', danger: false, action: () => openDrawer('usage') },
    ...(component.status !== 'archived' ? [{ key: 'archive', icon: Archive, label: 'Archive', danger: false, action: handleArchive }] : []),
    { key: 'delete', icon: Trash2, label: 'Delete', danger: true, action: handleDelete },
  ];

  if (!pos) return null;

  return createPortal(
    <div
      ref={menu}
      className="fixed max-h-[calc(100vh-16px)] overflow-y-auto w-44 bg-[var(--db-surface)] border border-[var(--db-border)] rounded-xl shadow-2xl z-[1000] p-1.5"
      style={{ top: pos.top, left: pos.left }}
      onClick={(e) => e.stopPropagation()}
    >
      {items.map((a) => (
        <button
          key={a.key}
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try { await a.action(); }
            catch (err) { toast.error(err instanceof Error ? err.message : 'Action failed'); }
            finally { setBusy(false); }
          }}
          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs transition-all ${
            a.danger ? 'text-red-400 hover:bg-red-500/10' : 'text-[var(--db-text)] hover:bg-[var(--db-surface2)]'
          }`}
        >
          <a.icon size={13} />
          {a.label}
        </button>
      ))}
    </div>,
    document.body
  );
}
