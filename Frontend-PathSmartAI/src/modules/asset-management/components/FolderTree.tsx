import React, { useState } from 'react';
import { useAssetManagement } from '../store/assetManagementStore';
import { AssetFolder } from '../types/asset-management.types';
import { Folder, FolderOpen, ChevronRight, ChevronDown, Loader2 } from 'lucide-react';

interface FolderTreeProps {
  driveId: string;
  parentFolderId: string | null;
  level?: number;
}

export const FolderTree: React.FC<FolderTreeProps> = ({ driveId, parentFolderId, level = 0 }) => {
  const { folders, currentFolder, setCurrentFolder, setCurrentDrive, drives, fetchFolders, foldersLoading } = useAssetManagement();
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({});

  const toggleFolderExpand = (e: React.MouseEvent, folderId: string) => {
    e.stopPropagation();
    const nextExpanded = !expandedFolders[folderId];
    setExpandedFolders(prev => ({
      ...prev,
      [folderId]: nextExpanded
    }));
    if (nextExpanded) {
      fetchFolders(driveId, folderId);
    }
  };

  const handleFolderSelect = (folder: AssetFolder) => {
    const parentDrive = drives.find(d => d.id === folder.driveId) || null;
    setCurrentDrive(parentDrive);
    setCurrentFolder(folder);
  };

  // Find folders that belong to this drive and this parent folder
  const currentLevelFolders = folders.filter(f => f.driveId === driveId && f.parentFolderId === parentFolderId);

  if (currentLevelFolders.length === 0) return null;

  return (
    <div className="flex flex-col">
      {currentLevelFolders.map(folder => {
        const hasChildren = (folder.child_folder_count ?? 0) > 0
          || folders.some(f => f.driveId === driveId && f.parentFolderId === folder.id);
        const isExpanded = !!expandedFolders[folder.id];
        const isSelected = currentFolder?.id === folder.id;

        return (
          <div key={folder.id} className="flex flex-col">
            <div
              onClick={() => handleFolderSelect(folder)}
              className={`flex items-center gap-1.5 py-1.5 pr-2 rounded-lg cursor-pointer text-xs transition-colors ${
                isSelected
                  ? 'bg-[var(--db-accent)]/10 text-[var(--db-accent)] font-medium'
                  : 'text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)]'
              }`}
              style={{ paddingLeft: `${(level + 1) * 8 + 4}px` }}
            >
              <button
                onClick={(e) => hasChildren ? toggleFolderExpand(e, folder.id) : undefined}
                className={`p-0.5 rounded hover:bg-[var(--db-surface3)] text-[var(--db-text3)] ${!hasChildren ? 'opacity-0 cursor-default' : ''}`}
                disabled={!hasChildren}
              >
                {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
              </button>
              {isSelected ? (
                <FolderOpen size={14} className="text-[var(--db-accent)] shrink-0" />
              ) : (
                <Folder size={14} className="text-[var(--db-blue)] shrink-0" />
              )}
              <span className="truncate">{folder.name}</span>
            </div>

            {isExpanded && foldersLoading && (
              <div className="flex items-center gap-1.5 pl-2 py-1 text-[10px] text-[var(--db-text3)]" style={{ paddingLeft: `${(level + 1) * 8 + 8}px` }}>
                <Loader2 size={10} className="animate-spin" />
                Loading...
              </div>
            )}
            {isExpanded && !foldersLoading && (
              <FolderTree driveId={driveId} parentFolderId={folder.id} level={level + 1} />
            )}
          </div>
        );
      })}
    </div>
  );
};
