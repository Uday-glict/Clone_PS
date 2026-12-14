import React, { useState, useEffect, useMemo } from 'react';
import {
  X, Plus, Pencil, Upload, FileText, Archive, RotateCcw, Copy, Clock, User, Filter
} from 'lucide-react';
import { useSharedComponents } from '../store/sharedComponentsStore';
import { sharedComponentsService } from '../services/sharedComponentsService';
import { displayOwnerName } from './ComponentCard';
import type { SharedComponent } from '../types/shared-components.types';

type ActivityType = 'create' | 'edit' | 'publish' | 'draft' | 'archive' | 'restore' | 'clone';

interface ActivityEntry {
  id: string;
  type: ActivityType;
  description: string;
  user: string;
  timestamp: Date;
}

const ACTIVITY_ICONS: Record<ActivityType, React.ReactNode> = {
  create: <Plus size={14} />,
  edit: <Pencil size={14} />,
  publish: <Upload size={14} />,
  draft: <FileText size={14} />,
  archive: <Archive size={14} />,
  restore: <RotateCcw size={14} />,
  clone: <Copy size={14} />,
};

const ACTIVITY_LABELS: Record<ActivityType, string> = {
  create: 'Created',
  edit: 'Edited',
  publish: 'Published',
  draft: 'Saved as Draft',
  archive: 'Archived',
  restore: 'Restored',
  clone: 'Cloned',
};

const ACTIVITY_COLORS: Record<ActivityType, string> = {
  create: 'var(--db-green)',
  edit: 'var(--db-accent)',
  publish: 'var(--db-blue)',
  draft: 'var(--db-yellow)',
  archive: 'var(--db-text2)',
  restore: 'var(--db-purple)',
  clone: 'var(--teal)',
};

const FILTER_OPTIONS: { value: ActivityType | 'all'; label: string }[] = [
  { value: 'all', label: 'All Activity' },
  { value: 'create', label: 'Created' },
  { value: 'edit', label: 'Edited' },
  { value: 'publish', label: 'Published' },
  { value: 'draft', label: 'Drafted' },
  { value: 'archive', label: 'Archived' },
  { value: 'restore', label: 'Restored' },
  { value: 'clone', label: 'Cloned' },
];

function getRelativeTime(date: Date): string {
  const diff = Date.now() - date.getTime();
  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const weeks = Math.floor(days / 7);

  if (seconds < 60) return 'Just now';
  if (minutes < 60) return `${minutes} minute${minutes > 1 ? 's' : ''} ago`;
  if (hours < 24) return `${hours} hour${hours > 1 ? 's' : ''} ago`;
  if (days < 7) return `${days} day${days > 1 ? 's' : ''} ago`;
  if (weeks < 4) return `${weeks} week${weeks > 1 ? 's' : ''} ago`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function getDateRangeLabel(dates: Date[]): string {
  if (dates.length === 0) return '';
  const sorted = [...dates].sort((a, b) => a.getTime() - b.getTime());
  const start = sorted[0];
  const end = sorted[sorted.length - 1];
  const fmt: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };
  if (start.getFullYear() !== end.getFullYear()) {
    return `${start.toLocaleDateString('en-US', { ...fmt, year: 'numeric' })} - ${end.toLocaleDateString('en-US', { ...fmt, year: 'numeric' })}`;
  }
  return `${start.toLocaleDateString('en-US', fmt)} - ${end.toLocaleDateString('en-US', { ...fmt, year: 'numeric' })}`;
}

function toDate(value: unknown): Date | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function buildComponentActivities(
  component: SharedComponent,
  versions: Record<string, unknown>[]
): ActivityEntry[] {
  const entries: ActivityEntry[] = [];
  const created = toDate(component.createdAt);
  if (created) {
    entries.push({
      id: `${component.id}-created`,
      type: 'create',
      description: `Created ${component.name}`,
      user: displayOwnerName(component.createdBy),
      timestamp: created,
    });
  }
  const updated = toDate(component.updatedAt);
  if (updated && (!created || updated.getTime() !== created.getTime())) {
    entries.push({
      id: `${component.id}-updated`,
      type: component.status === 'published' ? 'publish' : 'edit',
      description:
        component.status === 'published'
          ? `Published v${component.version}`
          : `Updated ${component.name}`,
      user: displayOwnerName(component.createdBy),
      timestamp: updated,
    });
  }
  versions.forEach((v, i) => {
    const at = toDate(v.version_created_at ?? v.created_at);
    if (!at) return;
    entries.push({
      id: `${component.id}-v${String(v.version_number ?? i)}`,
      type: 'edit',
      description: `Saved version ${String(v.version_number ?? i + 1)} of ${component.name}`,
      user: displayOwnerName(component.createdBy),
      timestamp: at,
    });
  });
  return entries.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
}

function buildGlobalActivities(components: SharedComponent[]): ActivityEntry[] {
  const entries: ActivityEntry[] = [];
  components.forEach((c) => {
    const created = toDate(c.createdAt);
    if (created) {
      entries.push({
        id: `${c.id}-created`,
        type: 'create',
        description: `Created ${c.name}`,
        user: displayOwnerName(c.createdBy),
        timestamp: created,
      });
    }
    const updated = toDate(c.updatedAt);
    if (updated && created && updated.getTime() !== created.getTime()) {
      entries.push({
        id: `${c.id}-updated`,
        type: c.status === 'published' ? 'publish' : c.status === 'archived' ? 'archive' : 'edit',
        description:
          c.status === 'published'
            ? `Published ${c.name}`
            : c.status === 'archived'
              ? `Archived ${c.name}`
              : `Updated ${c.name}`,
        user: displayOwnerName(c.createdBy),
        timestamp: updated,
      });
    }
  });
  return entries
    .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
    .slice(0, 30);
}

interface ActivityTimelineProps {
  isOpen: boolean;
  onClose: () => void;
  componentName?: string;
}

export function ActivityTimeline({ isOpen, onClose, componentName }: ActivityTimelineProps) {
  const { state, selectedComponent, previewComponent } = useSharedComponents();
  const component = selectedComponent || previewComponent;
  const displayName = componentName || component?.name || 'All Components';
  const [filter, setFilter] = useState<ActivityType | 'all'>('all');
  const [versionRows, setVersionRows] = useState<Record<string, unknown>[]>([]);

  useEffect(() => {
    if (!isOpen || !component) {
      setVersionRows([]);
      return;
    }
    let cancelled = false;
    sharedComponentsService
      .versions(component.id)
      .then((rows) => {
        if (!cancelled) setVersionRows(Array.isArray(rows) ? (rows as Record<string, unknown>[]) : []);
      })
      .catch(() => {
        if (!cancelled) setVersionRows([]);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, component?.id]);

  const activities = useMemo(
    () =>
      component
        ? buildComponentActivities(component, versionRows)
        : buildGlobalActivities(state.components),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [component?.id, component?.updatedAt, versionRows, state.components]
  );

  const filteredActivities = useMemo(
    () => filter === 'all' ? activities : activities.filter(a => a.type === filter),
    [activities, filter]
  );

  const dateRange = useMemo(
    () => getDateRangeLabel(activities.map(a => a.timestamp)),
    [activities]
  );

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />

      <div className="relative ml-auto w-[420px] h-full bg-[var(--db-surface)] border-l border-[var(--db-border)] shadow-2xl flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--db-border)]">
          <div>
            <h3 className="font-bold text-sm">Activity Timeline</h3>
            <p className="text-xs text-[var(--db-text2)]">{displayName}</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-md hover:bg-[var(--db-surface2)] text-[var(--db-text2)] hover:text-[var(--db-text)]"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex items-center justify-between px-5 py-3 border-b border-[var(--db-border)]">
          <div className="flex items-center gap-2">
            <Filter size={13} className="text-[var(--db-text2)]" />
            <select
              value={filter}
              onChange={e => setFilter(e.target.value as ActivityType | 'all')}
              className="text-xs bg-[var(--db-surface2)] border border-[var(--db-border)] rounded-md px-2 py-1.5 text-[var(--db-text)] outline-none focus:border-[var(--db-accent)]"
            >
              {FILTER_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
          {dateRange && (
            <span className="text-[10px] text-[var(--db-text2)]">{dateRange}</span>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {filteredActivities.length === 0 ? (
            <div className="text-center py-12">
              <Clock size={32} className="mx-auto mb-3 text-[var(--db-border2)]" />
              <p className="text-sm text-[var(--db-text2)]">No activity found</p>
              <p className="text-xs text-[var(--db-text2)] mt-1">
                {filter !== 'all' ? 'No entries match the selected filter.' : 'Activity will appear here over time.'}
              </p>
            </div>
          ) : (
            <div className="relative">
              <div className="absolute left-[17px] top-2 bottom-2 w-[2px] bg-[var(--db-border)]" />
              <div className="space-y-4">
                {filteredActivities.map(entry => (
                  <div key={entry.id} className="relative pl-10">
                    <div
                      className="absolute left-[11px] top-[3px] w-3 h-3 rounded-full border-2 border-[var(--db-surface)] flex items-center justify-center"
                      style={{ backgroundColor: ACTIVITY_COLORS[entry.type] }}
                    >
                      <span className="text-white" style={{ color: '#fff' }}>{ACTIVITY_ICONS[entry.type]}</span>
                    </div>
                    <div className="db-card p-4 hover:border-[var(--db-border2)] transition-colors">
                      <div className="flex items-center justify-between mb-1">
                        <span
                          className="text-[10px] px-1.5 py-0.5 rounded font-mono"
                          style={{ backgroundColor: `${ACTIVITY_COLORS[entry.type]}15`, color: ACTIVITY_COLORS[entry.type] }}
                        >
                          {ACTIVITY_LABELS[entry.type]}
                        </span>
                        <span className="text-[10px] text-[var(--db-text2)]">{getRelativeTime(entry.timestamp)}</span>
                      </div>
                      <p className="text-xs text-[var(--db-text)] mb-2">{entry.description}</p>
                      <div className="flex items-center gap-1 text-[10px] text-[var(--db-text2)]">
                        <User size={10} />
                        {entry.user}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
