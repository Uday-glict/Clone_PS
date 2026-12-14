import React from 'react';
import { useAssetManagement } from '../store/assetManagementStore';
import { ChevronRight, Home } from 'lucide-react';

export const BreadcrumbNavigation: React.FC = () => {
  const { breadcrumbs, drives, folders, setCurrentDrive, setCurrentFolder, setSelectedSidebarSection } = useAssetManagement();

  const handleBreadcrumbClick = (id: string) => {
    if (id === 'root') {
      setCurrentDrive(null);
      setCurrentFolder(null);
      setSelectedSidebarSection('root');
      return;
    }
    if (id.startsWith('drive-')) {
      const driveId = id.replace('drive-', '');
      const drive = drives.find(d => d.id === driveId) || null;
      setCurrentDrive(drive);
      setCurrentFolder(null);
      return;
    }
    const folder = folders.find(f => f.id === id) || null;
    if (folder) setCurrentFolder(folder);
  };

  if (breadcrumbs.length === 0) return null;

  return (
    <nav className="flex items-center gap-1 text-xs text-[var(--db-text2)] overflow-x-auto py-1 shrink-0 scrollbar-none">
      <button
        onClick={() => handleBreadcrumbClick('root')}
        className="flex items-center gap-1 hover:text-[var(--db-text)] transition-colors whitespace-nowrap px-1.5 py-0.5 rounded hover:bg-[var(--db-surface2)]"
      >
        <Home size={13} />
        <span>Root</span>
      </button>
      {breadcrumbs.map((crumb, idx) => (
        <React.Fragment key={crumb.id}>
          <ChevronRight size={10} className="text-[var(--db-text3)] shrink-0" />
          <button
            onClick={() => handleBreadcrumbClick(crumb.id)}
            className={`whitespace-nowrap px-1.5 py-0.5 rounded transition-all ${
              idx === breadcrumbs.length - 1
                ? 'text-[var(--db-text)] font-semibold cursor-default'
                : 'hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)]'
            }`}
          >
            {crumb.name}
          </button>
        </React.Fragment>
      ))}
    </nav>
  );
};
