import React from 'react';
import { useAssetManagement } from '../store/assetManagementStore';
import { HardDrive, FolderOpen, FileCheck, Database, Calendar } from 'lucide-react';

export const StorageSummaryCards: React.FC = () => {
  const { overview, overviewError, refreshOverview } = useAssetManagement();
  if (!overview) return overviewError
    ? <button onClick={refreshOverview}>Couldn’t load library totals. Retry</button>
    : <div role="status">Loading library totals…</div>;
  const totalSizeBytes = overview.bytes;
  const formatSize = (bytes: number): string => {
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
    if (bytes === 0) return '0 B';
    return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
  };

  const formattedUsed = formatSize(totalSizeBytes);
  const recentUploadsCount = overview.recent;

  const stats = [
    {
      label: 'Drives',
      value: overview.drives,
      icon: HardDrive,
      color: 'text-[var(--db-accent)] bg-[var(--db-accent)]/10 border-[var(--db-accent)]/20',
    },
    {
      label: 'Folders',
      value: overview.folders,
      icon: FolderOpen,
      color: 'text-[var(--db-blue)] bg-[var(--db-blue)]/10 border-[var(--db-blue)]/20',
    },
    {
      label: 'Assets',
      value: overview.assets,
      icon: FileCheck,
      color: 'text-[var(--db-purple)] bg-[var(--db-purple)]/10 border-[var(--db-purple)]/20',
    },
    {
      label: 'Recent Uploads',
      value: recentUploadsCount,
      icon: Calendar,
      subtext: 'Last 7 days',
      color: 'text-[var(--db-yellow)] bg-[var(--db-yellow)]/10 border-[var(--db-yellow)]/20',
    },
  ];

  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-2">
      {stats.map((item, index) => (
        <div key={index} className="db-card p-3 flex items-center justify-between gap-1 hover:border-[var(--db-border2)] transition-all">
          <div className="space-y-1">
            <span className="text-xs text-[var(--db-text2)] font-medium uppercase tracking-wider">{item.label}</span>
            <div className="flex flex-wrap items-baseline gap-1">
              <span className="text-2xl font-bold text-[var(--db-text)]">{item.value}</span>
              {item.subtext && <span className="text-[10px] text-[var(--db-text2)]">({item.subtext})</span>}
            </div>
          </div>
          <div className={`p-1.5 rounded-lg border ${item.color}`}>
            <item.icon size={20} />
          </div>
        </div>
      ))}

      {/* Storage Card */}
      <div className="db-card p-4 flex flex-col justify-between min-w-0 hover:border-[var(--db-border2)] transition-all">
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs text-[var(--db-text2)] font-medium uppercase tracking-wider">Storage Used</span>
          <Database size={16} className="text-[var(--db-accent)]" />
        </div>
        <div className="space-y-2">
          <div className="flex items-baseline justify-between">
            <span className="text-lg font-bold text-[var(--db-text)]">{formattedUsed}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
