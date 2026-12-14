import React, { useState, useMemo, useCallback } from 'react';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  DragOverlay,
  defaultDropAnimationSideEffects,
  type DragStartEvent,
  type DragEndEvent,
  type DragOverEvent,
  type DropAnimation,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { SortableTreeNode, type TreeItemData } from './SortableTreeNode';
import { cn } from '@/lib/utils';

export const DocBaseTree = React.memo(function DocBaseTree({
  items,
  selectedId,
  onSelect,
  onReorder,
  onExpand,
  onAction,
}: {
  items: TreeItemData[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onReorder: (activeId: string, overId: string, parentId: string | null) => void;
  onAction: (type: any, id: string) => void;
  onExpand?: (id: string, isExpanded: boolean) => void;
}) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [activeId, setActiveId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    })
  );

  const toggleExpand = useCallback((id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      const willExpand = !next.has(id);
      if (willExpand) {
         next.add(id);
      } else {
         next.delete(id);
      }
      if (onExpand) {
         onExpand(id, willExpand);
      }
      return next;
    });
  }, [onExpand]);

  // FLATTEN TREE FOR RENDERING
  const flattenedItems = useMemo(() => {
    const flattened: { node: TreeItemData, depth: number }[] = [];
    
    function walk(nodes: TreeItemData[], depth: number) {
      nodes.forEach(node => {
        flattened.push({ node, depth });
        if (expandedIds.has(node.id) && node.children) {
          walk(node.children, depth + 1);
        }
      });
    }
    
    walk(items, 0);
    return flattened;
  }, [items, expandedIds]);

  const sortedIds = useMemo(() => flattenedItems.map(f => f.node.id), [flattenedItems]);

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(String(event.active.id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveId(null);

    if (over && active.id !== over.id) {
      // Reorder logic trigger
      const activeItem = flattenedItems.find(f => f.node.id === active.id);
      const overItem = flattenedItems.find(f => f.node.id === over.id);
      
      if (activeItem && overItem) {
         const newParentId = activeItem.node.isArticle
           ? (overItem.node.isArticle ? overItem.node.parentId : overItem.node.id)
           : (overItem.node.isArticle ? overItem.node.parentId : overItem.node.parentId);
         onReorder(
           String(active.id), 
           String(over.id), 
           newParentId
         );
      }
    }
  };

  const activeNode = useMemo(() => {
    if (!activeId) return null;
    return flattenedItems.find(f => f.node.id === activeId);
  }, [activeId, flattenedItems]);

  const dropAnimation: DropAnimation = {
    sideEffects: defaultDropAnimationSideEffects({
      styles: {
        active: {
          opacity: '0.5',
        },
      },
    }),
  };

  return (
    <div className="flex flex-col gap-0.5">
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <SortableContext
          items={sortedIds}
          strategy={verticalListSortingStrategy}
        >
          {flattenedItems.map(({ node, depth }) => (
            <SortableTreeNode
              key={node.id}
              node={node}
              depth={depth}
              selectedId={selectedId}
              isExpanded={expandedIds.has(node.id)}
              onToggle={toggleExpand}
              onSelect={onSelect}
              onAction={onAction}
            />
          ))}
        </SortableContext>

        <DragOverlay dropAnimation={dropAnimation}>
          {activeNode ? (
            <SortableTreeNode
              node={activeNode.node}
              depth={activeNode.depth}
              selectedId={selectedId}
              isExpanded={expandedIds.has(activeNode.node.id)}
              onToggle={() => {}}
              onSelect={() => {}}
              onAction={() => {}}
            />
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
});
