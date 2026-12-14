import React, { useState, useRef } from 'react';
import {
  Star, MoreHorizontal, Eye, Edit3, Copy, BarChart3, Trash2, Archive
} from 'lucide-react';
import { useSharedComponents } from '../store/sharedComponentsStore';
import { getSharedContextIds } from '../services/sharedComponentsService';
import { SharedRowMenu } from './SharedRowMenu';
import { COMPONENT_TYPE_CONFIG } from '../types/shared-components.types';
import type { SharedComponent, ViewMode } from '../types/shared-components.types';

/** R7 Owner display: "You" for rows created by the current dev user id,
 *  else the first 8 chars of the creator UUID. Shared by card + table views. */
export function displayOwnerName(createdBy: string): string {
  if (!createdBy || createdBy === 'You') return 'You';
  if (createdBy === getSharedContextIds().userId) return 'You';
  return createdBy.slice(0, 8);
}

interface ComponentCardProps {
  component: SharedComponent;
  viewMode: ViewMode;
}

export function ComponentCard({ component, viewMode }: ComponentCardProps) {
  const {
    selectComponent, setPreviewComponent, toggleFavorite,
    deleteComponent, duplicateComponent, setVersionDrawer, setUsageDrawer, openBuilder
  } = useSharedComponents();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuBtnRef = useRef<HTMLButtonElement>(null);

  const typeConfig = COMPONENT_TYPE_CONFIG[component.type];
  const isDraft = component.status === 'draft';
  const isArchived = component.status === 'archived';
  const statusColor = isDraft ? 'var(--db-yellow)' : isArchived ? 'var(--db-red)' : 'var(--db-green)';

  if (viewMode === 'list') {
    return (
      <div
        className="db-card flex items-center gap-4 px-5 py-3 hover:bg-[var(--db-surface2)] transition-all cursor-pointer group border-b border-[var(--db-border)] last:border-b-0 rounded-none"
        onClick={() => selectComponent(component.id)}
      >
        <div className="w-8 h-8 rounded-lg flex items-center justify-center text-sm shrink-0" style={{ backgroundColor: `${typeConfig.color}22` }}>
          {typeConfig.icon}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-medium text-sm truncate">{component.name}</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded font-mono uppercase" style={{ backgroundColor: `${statusColor}22`, color: statusColor }}>
              {component.status}
            </span>
          </div>
          <div className="text-xs text-[var(--db-text2)]">
            {typeConfig.label} &middot; Used {component.usageCount}x
          </div>
        </div>
        <div className="hidden md:flex items-center gap-3 text-xs text-[var(--db-text2)]">
          <span>{component.updatedAt.split('T')[0]}</span>
          <span>{displayOwnerName(component.createdBy)}</span>
        </div>
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <button
            onClick={(e) => { e.stopPropagation(); toggleFavorite(component.id); }}
            className="p-1.5 rounded-md hover:bg-[var(--db-surface3)] transition-colors"
          >
            <Star size={14} className={component.isFavorite ? 'fill-[var(--db-yellow)] text-[var(--db-yellow)]' : 'text-[var(--db-text3)]'} />
          </button>
          <div className="relative">
            <button
              ref={menuBtnRef}
              onClick={(e) => { e.stopPropagation(); setMenuOpen(!menuOpen); }}
              className="p-1.5 rounded-md hover:bg-[var(--db-surface3)] transition-colors"
            >
              <MoreHorizontal size={14} />
            </button>
            {menuOpen && <CardMenu component={component} onClose={() => setMenuOpen(false)} triggerRef={menuBtnRef} />}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="db-card relative overflow-hidden group hover:border-[var(--db-border2)] transition-all duration-200 cursor-pointer hover:shadow-lg hover:shadow-black/10"
      onClick={() => selectComponent(component.id)}
    >
      <div className="h-1 w-full absolute top-0 left-0" style={{ backgroundColor: typeConfig.color }} />
      <div className="p-5 pt-6">
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center text-lg shrink-0"
              style={{ backgroundColor: `${typeConfig.color}18` }}
            >
              {typeConfig.icon}
            </div>
          </div>
          <button
            onClick={(e) => { e.stopPropagation(); toggleFavorite(component.id); }}
            className="p-1 rounded-md hover:bg-[var(--db-surface3)] transition-colors"
          >
            <Star size={15} className={component.isFavorite ? 'fill-[var(--db-yellow)] text-[var(--db-yellow)]' : 'text-[var(--db-border2)]'} />
          </button>
        </div>

        <div className="mb-2">
          <h3 className="font-bold text-sm truncate">{component.name}</h3>
          <p className="text-xs text-[var(--db-text2)] mt-1 line-clamp-2">{component.description}</p>
        </div>

        <div className="flex items-center gap-2 mb-3 flex-wrap">
          <span className="text-[10px] px-2 py-0.5 rounded font-mono uppercase tracking-widest border border-[var(--db-border2)] text-[var(--db-text2)]">
            {typeConfig.label}
          </span>
          <span
            className="text-[10px] px-2 py-0.5 rounded font-mono uppercase tracking-widest"
            style={{ backgroundColor: `${statusColor}18`, color: statusColor }}
          >
            {component.status}
          </span>
          {component.isFavorite && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--db-yellow)]/10 text-[var(--db-yellow)]">
              ★ Fav
            </span>
          )}
        </div>

        <div className="flex items-center justify-between text-xs text-[var(--db-text2)]">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <BarChart3 size={11} />
              {component.usageCount}
            </span>
          </div>
          <span>{displayOwnerName(component.createdBy)}</span>
        </div>

        <div className="absolute top-2 right-10 opacity-0 group-hover:opacity-100 transition-opacity flex gap-0.5">
          <button
            onClick={(e) => { e.stopPropagation(); setPreviewComponent(component.id); }}
            className="p-1.5 rounded-md bg-[var(--db-surface3)] hover:bg-[var(--db-surface2)] text-[var(--db-text2)] hover:text-[var(--db-text)] transition-all"
            title="Preview"
          >
            <Eye size={13} />
          </button>
          <div className="relative">
            <button
              ref={menuBtnRef}
              onClick={(e) => { e.stopPropagation(); setMenuOpen(!menuOpen); }}
              className="p-1.5 rounded-md bg-[var(--db-surface3)] hover:bg-[var(--db-surface2)] text-[var(--db-text2)] hover:text-[var(--db-text)] transition-all"
              title="More actions"
            >
              <MoreHorizontal size={13} />
            </button>
            {menuOpen && <CardMenu component={component} onClose={() => setMenuOpen(false)} triggerRef={menuBtnRef} />}
          </div>
        </div>
      </div>
    </div>
  );
}

function CardMenu({ component, onClose, triggerRef }: { component: SharedComponent; onClose: () => void; triggerRef: React.RefObject<HTMLElement> }) {
  return <SharedRowMenu component={component} onClose={onClose} triggerRef={triggerRef} />;
}
