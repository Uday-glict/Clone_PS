import React, { useRef, useState, useEffect } from 'react';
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
    deleteComponent,
    duplicateComponent,
    archiveComponent,
    duplicateTemplateComponent,
    removeComponent,
    updateComponent,
  } = useSharedComponents();

  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useEffect(() => {
    const el = triggerRef?.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setPos({
      top: rect.bottom + 4,
      left: rect.right - 176, // align menu's right edge to button's right edge (w-44 = 176px)
    });
  }, [triggerRef]);

  const isTemplate = component.type === 'custom-template';
  const isPublished = component.status === 'published';

  const done = () => onClose?.();

  const refreshRow = async (id: string) => {
    const full = await sharedComponentsService.get(id);
    updateComponent(mapApiToComponent(full));
  };

  const handlePublishToggle = async () => {
    const { userId } = getSharedContextIds();
    try {
      if (isPublished) await sharedComponentsService.unpublish(component.id, userId);
      else await sharedComponentsService.publish(component.id, userId);
      await refreshRow(component.id);
    } catch (e) {
      console.error('Publish toggle failed', e);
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

  const handleDuplicate = () => {
    if (isTemplate) {
      duplicateTemplateComponent(component.id).catch((e) => console.error('Duplicate template failed', e));
    } else {
      duplicateComponent({ ...component, id: `comp-${Date.now()}`, name: `${component.name} (Copy)`, version: 1, versions: [] });
    }
    done();
  };

  const handleArchive = () => {
    if (isTemplate) archiveComponent(component.id).catch((e) => console.error('Archive template failed', e));
    done();
  };

  const handleDelete = () => {
    if (isTemplate) {
      if (window.confirm(`Delete "${component.name}"? This cannot be undone.`)) {
        removeComponent(component.id).catch((e) => console.error('Delete template failed', e));
      }
    } else if (window.confirm(`Delete "${component.name}"?`)) {
      deleteComponent(component.id);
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
    ...(isTemplate ? [{ key: 'archive', icon: Archive, label: 'Archive', danger: false, action: handleArchive }] : []),
    { key: 'delete', icon: Trash2, label: 'Delete', danger: true, action: handleDelete },
  ];

  if (!pos) return null;

  return createPortal(
    <div
      className="fixed w-44 bg-[var(--db-surface)] border border-[var(--db-border)] rounded-xl shadow-2xl z-[1000] p-1.5"
      style={{ top: pos.top, left: pos.left }}
      onClick={(e) => e.stopPropagation()}
    >
      {items.map((a) => (
        <button
          key={a.key}
          onClick={a.action}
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
