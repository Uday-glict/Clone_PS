import React from 'react';
import { useAssetManagement } from '../store/assetManagementStore';
import { HardDrive, FolderOpen, FileCheck, Database, Calendar } from 'lucide-react';

export const StorageSummaryCards: React.FC = () => {
  const { drives, folders, assets } = useAssetManagement();

  // Calculate storage used
  const totalSizeBytes = assets.reduce((acc, curr) => acc + (curr.isDeleted ? 0 : curr.size || 0), 0);
  const formatSize = (bytes: number): string => {
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    if (bytes === 0) return '0 B';
    return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
  };

  const formattedUsed = formatSize(totalSizeBytes);
  const totalLimitBytes = 10 * 1024 * 1024 * 1024; // 10 GB
  const percentUsed = Math.min(100, Math.round((totalSizeBytes / totalLimitBytes) * 100));

  // Recent uploads in last 7 days
  const recentUploadsCount = assets.filter(a => {
    if (a.isDeleted) return false;
    const uploadDate = new Date(a.createdAt);
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    return uploadDate >= sevenDaysAgo;
  }).length;

  const stats = [
    {
      label: 'Drives',
      value: drives.length,
      icon: HardDrive,
      color: 'text-[var(--db-accent)] bg-[var(--db-accent)]/10 border-[var(--db-accent)]/20',
    },
    {
      label: 'Folders',
      value: folders.length,
      icon: FolderOpen,
      color: 'text-[var(--db-blue)] bg-[var(--db-blue)]/10 border-[var(--db-blue)]/20',
    },
    {
      label: 'Assets',
      value: assets.filter(a => !a.isDeleted).length,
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
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
      {stats.map((item, index) => (
        <div key={index} className="db-card p-4 flex items-center justify-between hover:border-[var(--db-border2)] transition-all">
          <div className="space-y-1">
            <span className="text-xs text-[var(--db-text2)] font-medium uppercase tracking-wider">{item.label}</span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-bold text-[var(--db-text)]">{item.value}</span>
              {item.subtext && <span className="text-[10px] text-[var(--db-text2)]">({item.subtext})</span>}
            </div>
          </div>
          <div className={`p-2.5 rounded-lg border ${item.color}`}>
            <item.icon size={20} />
          </div>
        </div>
      ))}

      {/* Storage Card */}
      <div className="db-card p-4 flex flex-col justify-between col-span-1 sm:col-span-2 lg:col-span-1 hover:border-[var(--db-border2)] transition-all">
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs text-[var(--db-text2)] font-medium uppercase tracking-wider">Storage Used</span>
          <Database size={16} className="text-[var(--db-accent)]" />
        </div>
        <div className="space-y-2">
          <div className="flex items-baseline justify-between">
            <span className="text-lg font-bold text-[var(--db-text)]">{formattedUsed}</span>
            <span className="text-xs text-[var(--db-text2)]">of 10 GB</span>
          </div>
          <div className="w-full bg-[var(--db-surface2)] h-2 rounded-full overflow-hidden border border-[var(--db-border)]">
            <div
              className="bg-gradient-to-r from-[var(--db-accent)] to-[var(--db-accent2)] h-full rounded-full transition-all duration-500"
              style={{ width: `${percentUsed}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
