import React from 'react';
import { useAssetManagement } from '../store/assetManagementStore';
import { Drive } from '../types/asset-management.types';
import { FolderTree } from './FolderTree';
import { HardDrive, ChevronRight, ChevronDown } from 'lucide-react';

interface DriveTreeProps {
  type: Drive['type'];
  productId?: string | null;
}

export const DriveTree: React.FC<DriveTreeProps> = ({ type, productId = null }) => {
  const { drives, currentDrive, setCurrentDrive, setCurrentFolder, toggleDriveExpansion, fetchFolders } = useAssetManagement();

  // Filter drives by type and optionally product ID
  const filteredDrives = drives.filter(d => {
    if (d.type !== type) return false;
    if (productId && d.productId !== productId) return false;
    return true;
  });

  const handleDriveClick = (drive: Drive) => {
    setCurrentDrive(drive);
    setCurrentFolder(null);
  };

  const handleToggleDrive = (drive: Drive) => {
    const nextExpanded = !drive.isExpanded;
    toggleDriveExpansion(drive.id);
    if (nextExpanded) {
      fetchFolders(drive.id, null);
    }
  };

  if (filteredDrives.length === 0) {
    return (
      <div className="pl-4 text-xs text-[var(--db-text3)] italic py-1">
        No drives available
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      {filteredDrives.map(drive => {
        const isSelected = currentDrive?.id === drive.id;
        const isExpanded = !!drive.isExpanded;

        return (
          <div key={drive.id} className="flex flex-col">
            <div
              onClick={() => handleDriveClick(drive)}
              className={`flex items-center gap-2 py-1.5 px-2 rounded-lg cursor-pointer text-xs transition-colors ${
                isSelected
                  ? 'bg-[var(--db-accent)]/10 text-[var(--db-accent)] font-medium'
                  : 'text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)]'
              }`}
            >
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleToggleDrive(drive);
                }}
                className="p-0.5 rounded hover:bg-[var(--db-surface3)] text-[var(--db-text3)]"
              >
                {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
              </button>
              <HardDrive size={14} className="text-[var(--db-accent)] shrink-0" />
              <span className="truncate" title={drive.name}>{drive.name}</span>
            </div>

            {isExpanded && (
              <div className="border-l border-[var(--db-border)] ml-3.5 pl-0.5 mt-0.5">
                <FolderTree driveId={drive.id} parentFolderId={null} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
