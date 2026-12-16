import React from 'react';
import { useAssetManagement } from '../store/assetManagementStore';
import { 
  Upload, 
  Edit, 
  FolderPlus, 
  Move, 
  Trash2, 
  HardDrive, 
  Star, 
  Pin,
  Clock
} from 'lucide-react';

export const RecentActivityPanel: React.FC<{ onClose: () => void }> = ({onClose}) => {
  const { recentActivities, overview, overviewError, refreshOverview } = useAssetManagement();

  const getActivityIcon = (type: string) => {
    switch (type) {
      case 'upload':
        return Upload;
      case 'update':
      case 'rename':
        return Edit;
      case 'create_folder':
        return FolderPlus;
      case 'move':
        return Move;
      case 'delete':
        return Trash2;
      case 'create_drive':
        return HardDrive;
      case 'favorite':
        return Star;
      case 'pin':
        return Pin;
      default:
        return Clock;
    }
  };

  const getActivityColor = (type: string) => {
    switch (type) {
      case 'upload':
        return 'text-[var(--db-accent)] bg-[var(--db-accent)]/10 border-[var(--db-accent)]/20';
      case 'rename':
        return 'text-[var(--db-blue)] bg-[var(--db-blue)]/10 border-[var(--db-blue)]/20';
      case 'create_folder':
        return 'text-[var(--db-blue)] bg-[var(--db-blue)]/10 border-[var(--db-blue)]/20';
      case 'delete':
        return 'text-[var(--db-red)] bg-[var(--db-red)]/10 border-[var(--db-red)]/20';
      case 'favorite':
        return 'text-[var(--db-yellow)] bg-[var(--db-yellow)]/10 border-[var(--db-yellow)]/20';
      case 'pin':
        return 'text-[var(--db-yellow)] bg-[var(--db-yellow)]/10 border-[var(--db-yellow)]/20';
      default:
        return 'text-[var(--db-text2)] bg-[var(--db-surface2)] border-[var(--db-border)]';
    }
  };

  const formatActivityText = (act: typeof recentActivities[0]) => {
    const boldUser = <span className="font-semibold text-[var(--db-text)]">{act.user}</span>;
    const boldAsset = <span className="font-medium text-[var(--db-text)] truncate max-w-full inline-block align-bottom">{act.assetName}</span>;
    
    switch (act.type) {
      case 'upload':
        return <>{boldUser} uploaded {boldAsset}</>;
      case 'rename':
        return <>{boldUser} renamed to {boldAsset}</>;
      case 'create_folder':
        return <>{boldUser} created folder {boldAsset}</>;
      case 'move':
        return <>{boldUser} moved {boldAsset}</>;
      case 'delete':
        return <>{boldUser} deleted {boldAsset}</>;
      case 'create_drive':
        return <>{boldUser} created drive {boldAsset}</>;
      case 'favorite':
        return <>{boldUser} favorited {boldAsset}</>;
      case 'pin':
        return <>{boldUser} pinned {boldAsset}</>;
      default:
        return <>{boldUser} modified {boldAsset}</>;
    }
  };

  const getRelativeTime = (timestamp: string) => {
    const diff = Date.now() - new Date(timestamp).getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    return `${days}d ago`;
  };

  return (
    <div className="w-72 max-w-full absolute inset-y-0 right-0 z-30 xl:static border-l border-[var(--db-border)] bg-[var(--db-surface)] p-4 flex flex-col shrink-0 overflow-y-auto h-full scrollbar-none">
      <div className="flex items-center gap-2 mb-4 shrink-0">
        <Clock size={16} className="text-[var(--db-accent)]" />
        <h3 className="text-sm font-bold text-[var(--db-text)] uppercase tracking-wider">
          Recent Activity
        </h3>
        <button aria-label="Close activity" className="ml-auto text-lg" onClick={onClose}>×</button>
      </div>

      {overviewError && <button className="text-xs text-[var(--db-accent)]" onClick={refreshOverview}>Couldn’t refresh activity. Retry</button>}
      <div className="flex-1 overflow-y-auto pr-0.5 space-y-3.5">
        {recentActivities.map((act) => {
          const Icon = getActivityIcon(act.type);
          const colorClass = getActivityColor(act.type);

          return (
            <div key={act.id} className="flex gap-3 text-xs">
              <div className={`p-1.5 rounded border h-fit shrink-0 ${colorClass}`}>
                <Icon size={14} />
              </div>
              <div className="flex-1 min-w-0 space-y-0.5">
                <p className="text-[var(--db-text2)] leading-relaxed">
                  {formatActivityText(act)}
                </p>
                <span title={new Date(act.timestamp).toLocaleString()} className="text-[10px] text-[var(--db-text2)] block">
                  {getRelativeTime(act.timestamp)}
                </span>
              </div>
            </div>
          );
        })}

        {!overview && !overviewError && <p role="status">Loading activity…</p>}
        {overview && recentActivities.length === 0 && (
          <div className="text-center py-10 text-[var(--db-text3)] italic">
            No recent activity
          </div>
        )}
      </div>
    </div>
  );
};
