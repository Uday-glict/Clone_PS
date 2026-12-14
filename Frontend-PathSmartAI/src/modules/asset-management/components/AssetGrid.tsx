import React from 'react';
import { AssetCard } from './AssetCard';
import { Asset, AssetFolder } from '../types/asset-management.types';
import { LayoutGrid, FolderOpen } from 'lucide-react';

interface AssetGridProps {
  folders: AssetFolder[];
  assets: Asset[];
}

export const AssetGrid: React.FC<AssetGridProps> = ({ folders, assets }) => {
  const driveItems = folders
    .filter(f => f.id.startsWith('d-'))
    .map(d => ({ type: 'drive' as const, id: d.id, data: d }));

  const folderItems = folders
    .filter(f => !f.id.startsWith('d-'))
    .map(f => ({ type: 'folder' as const, id: f.id, data: f }));

  const fileItems = assets.map(a => ({ type: 'file' as const, id: a.id, data: a }));

  const combinedItems = [...driveItems, ...folderItems, ...fileItems];

  if (combinedItems.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-[var(--db-text3)] mx-6 my-6 rounded-xl border border-dashed border-[var(--db-border)] bg-[var(--db-surface)]/5">
        <div className="w-16 h-16 rounded-2xl bg-[var(--db-surface2)] flex items-center justify-center mb-4">
          <FolderOpen size={32} className="text-[var(--db-text3)]" />
        </div>
        <h3 className="text-sm font-bold mb-1 text-[var(--db-text)]">This location is empty</h3>
        <p className="text-xs text-[var(--db-text2)]">Create folders or upload assets to get started.</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 p-5">
      {combinedItems.map((item) => (
        <AssetCard key={`${item.type}-${item.id}`} item={item} />
      ))}
    </div>
  );
};
