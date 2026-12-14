import React, { useEffect } from 'react';
import { useAssetManagement } from '../store/assetManagementStore';
import { AssetGrid } from './AssetGrid';
import { FolderOpen, ArrowLeft, Loader2, AlertCircle, RefreshCw } from 'lucide-react';

export const RootFolderAssetsSection: React.FC = () => {
  const {
    currentRootFolder, setCurrentRootFolder,
    rootFolderAssets, rootFolderAssetsLoading, rootFolderAssetsError, fetchRootFolderAssets,
  } = useAssetManagement();

  const folderId = currentRootFolder?.folder_id;

  useEffect(() => {
    if (folderId) fetchRootFolderAssets(folderId);
  }, [folderId, fetchRootFolderAssets]);

  if (!currentRootFolder) return null;

  const folderName = currentRootFolder.folder_name || currentRootFolder.name;

  return (
    <div className="p-5 space-y-4">
      {/* Header / breadcrumb */}
      <div className="flex items-center gap-2 flex-wrap">
        <button
          onClick={() => setCurrentRootFolder(null)}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--db-border)] text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)] transition-all text-xs shrink-0"
        >
          <ArrowLeft size={13} />
          Folders
        </button>
        <div className="flex items-center gap-2 text-xs text-[var(--db-text2)] min-w-0">
          <span className="text-[var(--db-text2)] truncate font-medium">Root</span>
          <span className="text-[var(--db-text3)]">/</span>
          <div className="flex items-center gap-1.5 min-w-0">
            <FolderOpen size={13} className="text-[var(--db-blue)] shrink-0" />
            <span className="font-semibold text-[var(--db-text)] truncate" style={{ maxWidth: 260 }} title={folderName}>
              {folderName}
            </span>
          </div>
          <span className="text-[10px] text-[var(--db-text3)] font-semibold shrink-0">({rootFolderAssets.length})</span>
        </div>
      </div>

      {/* Loading */}
      {rootFolderAssetsLoading && rootFolderAssets.length === 0 && (
        <div className="flex items-center justify-center gap-2 py-16 text-[var(--db-text3)]">
          <Loader2 size={16} className="animate-spin" />
          <span className="text-xs">Loading assets...</span>
        </div>
      )}

      {/* Error */}
      {rootFolderAssetsError && rootFolderAssets.length === 0 && (
        <div className="flex flex-col items-center justify-center py-16 text-center px-6">
          <div className="w-12 h-12 rounded-2xl bg-[var(--db-red)]/10 flex items-center justify-center mb-3">
            <AlertCircle size={22} className="text-[var(--db-red)]" />
          </div>
          <p className="text-sm font-semibold text-[var(--db-text)]">Couldn't load folder assets</p>
          <p className="text-xs text-[var(--db-text3)] mt-1 max-w-xs">{rootFolderAssetsError}</p>
          <button
            onClick={() => folderId && fetchRootFolderAssets(folderId)}
            className="mt-4 flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-[var(--db-border)] text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)] transition-all"
          >
            <RefreshCw size={13} />
            Retry
          </button>
        </div>
      )}

      {/* Assets grid */}
      {!(rootFolderAssetsLoading && rootFolderAssets.length === 0) &&
        !(rootFolderAssetsError && rootFolderAssets.length === 0) && (
          <AssetGrid folders={[]} assets={rootFolderAssets} />
        )}
    </div>
  );
};