import React, { useEffect, useMemo } from 'react';
import { useAssetManagement } from '../store/assetManagementStore';
import { Asset } from '../types/asset-management.types';
import { AssetCard } from './AssetCard';
import { Image, Video, FileText, Loader2, AlertCircle, RefreshCw, UploadCloud } from 'lucide-react';

export const RootAssetsSection: React.FC = () => {
  const { rootAssets, rootAssetsLoading, rootAssetsError, fetchRootAssets, filters } = useAssetManagement();

  useEffect(() => {
    fetchRootAssets();
  }, [fetchRootAssets]);

  const groups = useMemo(() => {
    const images: Asset[] = [];
    const videos: Asset[] = [];
    const documents: Asset[] = [];
    rootAssets.forEach(a => {
      if (a.type === 'image') images.push(a);
      else if (a.type === 'video') videos.push(a);
      else documents.push(a);
    });
    return [
      { key: 'images', label: 'Images', icon: Image, items: images },
      { key: 'videos', label: 'Videos', icon: Video, items: videos },
      { key: 'documents', label: 'Documents', icon: FileText, items: documents },
    ].filter(g => g.items.length > 0);
  }, [rootAssets]);

  const visibleGroups = useMemo(() => {
    if (!filters.type) return groups;
    const keyMap: Record<string, string> = { image: 'images', video: 'videos', pdf: 'documents' };
    const target = keyMap[filters.type] || 'documents';
    return groups.filter(g => g.key === target);
  }, [groups, filters.type]);

  if (rootAssetsLoading && rootAssets.length === 0) {
    return (
      <div className="flex items-center justify-center gap-2 py-10 text-[var(--db-text3)]">
        <Loader2 size={16} className="animate-spin" />
        <span className="text-xs">Loading root assets...</span>
      </div>
    );
  }

  if (rootAssetsError && rootAssets.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center px-6">
        <div className="w-12 h-12 rounded-2xl bg-[var(--db-red)]/10 flex items-center justify-center mb-3">
          <AlertCircle size={22} className="text-[var(--db-red)]" />
        </div>
        <p className="text-sm font-semibold text-[var(--db-text)]">Couldn't load root assets</p>
        <p className="text-xs text-[var(--db-text3)] mt-1 max-w-xs">{rootAssetsError}</p>
        <button
          onClick={() => fetchRootAssets()}
          className="mt-4 flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-[var(--db-border)] text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)] transition-all"
        >
          <RefreshCw size={13} />
          Retry
        </button>
      </div>
    );
  }

  if (visibleGroups.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center px-6">
        <div className="w-14 h-14 rounded-2xl bg-[var(--db-accent)]/10 flex items-center justify-center mb-3">
          <UploadCloud size={26} className="text-[var(--db-accent)]" />
        </div>
        <p className="text-sm font-semibold text-[var(--db-text)]">
          {filters.type ? 'No matching root assets' : 'No root assets yet'}
        </p>
        <p className="text-xs text-[var(--db-text3)] mt-1 max-w-xs">
          {filters.type
            ? 'Try a different filter or clear the current one.'
            : 'Upload assets directly to the workspace root to see them here.'}
        </p>
      </div>
    );
  }

  return (
    <div className="p-5 pt-2 space-y-7">
      {visibleGroups.map(group => (
        <div key={group.key}>
          <div className="flex items-center gap-2 mb-3">
            <group.icon size={15} className="text-[var(--db-text3)]" />
            <h3 className="text-xs font-bold text-[var(--db-text2)] uppercase tracking-wider">
              {group.label}
            </h3>
            <span className="text-[10px] text-[var(--db-text3)] font-semibold">({group.items.length})</span>
            <div className="flex-1 h-px bg-[var(--db-border)]/60" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
            {group.items.map(a => (
              <AssetCard key={a.id} item={{ type: 'file', id: a.id, data: a }} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};
