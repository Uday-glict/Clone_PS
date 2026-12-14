import React from 'react';
import { useAssetManagement } from '../store/assetManagementStore';
import {
  Folder, FileText, FileImage, FileVideo,
  Plus, Upload, HardDrive, Globe
} from 'lucide-react';
import type { Drive, SidebarSection } from '../store/assetManagementStore';

export const AssetSidebar: React.FC = () => {
  const {
    drives, selectedSidebarSection, setSelectedSidebarSection,
    toggleShowUploadModal, toggleShowCreateFolderModal,
    setCurrentDrive, currentDrive, setFilters, filters,
    setCurrentRootFolder,
  } = useAssetManagement();

  const quickFilters = [
    { id: 'image', label: 'Images', icon: FileImage, color: 'var(--db-green)' },
    { id: 'video', label: 'Videos', icon: FileVideo, color: 'var(--db-purple)' },
    { id: 'pdf', label: 'Documents', icon: FileText, color: 'var(--db-blue)' },
  ];

  const navItems: { id: SidebarSection; label: string; icon: React.ElementType; color: string }[] = [
    { id: 'root', label: 'Root', icon: Globe, color: 'var(--db-accent)' },
    { id: 'folders', label: 'Folders', icon: Folder, color: 'var(--db-blue)' },
  ];

  const handleQuickFilter = (type: string) => {
    setSelectedSidebarSection('root');
    setCurrentDrive(null);
    setCurrentRootFolder(null);
    setFilters(prev => ({
      ...prev,
      type: prev.type === type ? null : type,
    }));
  };

  const handleNavClick = (section: SidebarSection) => {
    setSelectedSidebarSection(section);
    setCurrentDrive(null);
    setCurrentRootFolder(null);
  };

  return (
    <div className="w-64 border-r border-[var(--db-border)] bg-[var(--db-surface)] flex flex-col shrink-0 h-full">
      {/* Header */}
      <div className="px-4 pt-4 pb-3 border-b border-[var(--db-border)]">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-9 h-9 rounded-xl bg-[var(--db-accent)]/10 flex items-center justify-center">
            <HardDrive size={18} className="text-[var(--db-accent)]" />
          </div>
          <div className="flex flex-col">
            <span className="font-bold text-sm text-[var(--db-text)]">Assets</span>
            <span className="text-[9px] text-[var(--db-text3)] uppercase tracking-widest">Management</span>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={toggleShowUploadModal}
            className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all"
            style={{ backgroundColor: 'var(--db-accent)', color: 'var(--db-bg)' }}
          >
            <Upload size={13} />
            Upload
          </button>
          <button
            onClick={toggleShowCreateFolderModal}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-all border border-[var(--db-border)] text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)]"
          >
            <Plus size={13} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto custom-scrollbar py-2">
        {/* Quick Filters */}
        <div className="px-3 mb-3">
          <div className="text-[10px] font-bold text-[var(--db-text3)] uppercase tracking-wider px-2 mb-2">
            Filter by Type
          </div>
          <div className="space-y-0.5">
            {quickFilters.map((item) => {
              const isActive = filters.type === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleQuickFilter(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs transition-all ${
                    isActive
                      ? 'bg-[var(--db-surface2)] text-[var(--db-text)] font-semibold'
                      : 'text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)]/50'
                  }`}
                >
                  <item.icon size={15} style={{ color: isActive ? item.color : 'var(--db-text3)' }} />
                  <span>{item.label}</span>
                  {isActive && (
                    <span className="ml-auto w-1.5 h-1.5 rounded-full" style={{ backgroundColor: item.color }} />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Root / Folders Navigation */}
        <div className="px-3 mb-3">
          <div className="text-[10px] font-bold text-[var(--db-text3)] uppercase tracking-wider px-2 mb-2">
            Sections
          </div>
          <div className="space-y-0.5">
            {navItems.map((item) => {
              const isActive = selectedSidebarSection === item.id && !currentDrive;
              return (
                <button
                  key={item.id}
                  onClick={() => handleNavClick(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs transition-all ${
                    isActive
                      ? 'bg-[var(--db-surface2)] text-[var(--db-text)] font-semibold border-l-2 border-[var(--db-accent)]'
                      : 'text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)]/50 border-l-2 border-transparent'
                  }`}
                >
                  <item.icon size={15} style={{ color: isActive ? item.color : 'var(--db-text3)' }} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Drives */}
        <div className="px-3">
          <div className="text-[10px] font-bold text-[var(--db-text3)] uppercase tracking-wider px-2 mb-2">
            Drives
          </div>
          <div className="space-y-0.5">
            {drives.map((drive) => {
              const isActive = currentDrive?.id === drive.id;
              return (
                <DriveItem
                  key={drive.id}
                  drive={drive}
                  isActive={isActive}
                  onSelect={() => {
                    setCurrentDrive(drive);
                    setSelectedSidebarSection('root');
                    setCurrentRootFolder(null);
                  }}
                />
              );
            })}
            {drives.length === 0 && (
              <div className="text-[11px] text-[var(--db-text3)] px-3 py-2 leading-relaxed">
                No drives yet. Create a drive to organize assets.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

interface DriveItemProps {
  drive: Drive;
  isActive: boolean;
  onSelect: () => void;
}

const DriveItem: React.FC<DriveItemProps> = ({ drive, isActive, onSelect }) => {
  return (
    <button
      onClick={onSelect}
      className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs transition-all ${
        isActive
          ? 'bg-[var(--db-surface2)] text-[var(--db-text)] font-semibold border-l-2 border-[var(--db-accent)]'
          : 'text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)]/50 border-l-2 border-transparent'
      }`}
    >
      <div className="p-1 rounded bg-[var(--db-accent)]/10 shrink-0">
        <HardDrive size={12} className="text-[var(--db-accent)]" />
      </div>
      <div className="flex-1 text-left truncate">{drive.name}</div>
      <span className={`text-[9px] px-1.5 py-0.5 rounded font-medium ${
        drive.type === 'product'
          ? 'bg-[var(--db-purple)]/10 text-[var(--db-purple)]'
          : 'bg-[var(--db-blue)]/10 text-[var(--db-blue)]'
      }`}>
        {drive.type === 'product' ? 'P' : 'M'}
      </span>
    </button>
  );
};
