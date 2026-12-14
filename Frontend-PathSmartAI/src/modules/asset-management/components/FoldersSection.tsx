import React, { useEffect } from 'react';
import { useAssetManagement } from '../store/assetManagementStore';
import { AssetFolder } from '../types/asset-management.types';
import { Folder, FolderOpen, Loader2, AlertCircle, RefreshCw, MoreVertical, Edit, Trash2 } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export const FoldersSection: React.FC = () => {
  const {
    rootFolders, rootFoldersLoading, rootFoldersError, fetchRootFolders,
    setUpdateTarget, toggleShowUpdateFolderModal,
    setDeleteTarget, toggleShowDeleteConfirmModal,
    setCurrentRootFolder,
  } = useAssetManagement();

  // Load root folders lazily when the section mounts; skip if already loading.
  useEffect(() => {
    if (rootFolders.length === 0 && !rootFoldersLoading) {
      fetchRootFolders();
    }
  }, [rootFolders.length, rootFoldersLoading, fetchRootFolders]);

  const handleEdit = (folder: AssetFolder) => {
    setUpdateTarget(folder);
    toggleShowUpdateFolderModal();
  };

  const handleDelete = (folder: AssetFolder) => {
    setDeleteTarget({ type: 'folder', id: folder.folder_id || folder.id, name: folder.folder_name || folder.name });
    toggleShowDeleteConfirmModal();
  };

  const formatDate = (d?: string): string => {
    if (!d) return '—';
    const date = new Date(d);
    if (isNaN(date.getTime())) return '—';
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  };

  if (rootFoldersLoading && rootFolders.length === 0) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-[var(--db-text3)]">
        <Loader2 size={16} className="animate-spin" />
        <span className="text-xs">Loading root folders...</span>
      </div>
    );
  }

  if (rootFoldersError && rootFolders.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center px-6">
        <div className="w-12 h-12 rounded-2xl bg-[var(--db-red)]/10 flex items-center justify-center mb-3">
          <AlertCircle size={22} className="text-[var(--db-red)]" />
        </div>
        <p className="text-sm font-semibold text-[var(--db-text)]">Couldn't load root folders</p>
        <p className="text-xs text-[var(--db-text3)] mt-1 max-w-xs">{rootFoldersError}</p>
        <button
          onClick={() => fetchRootFolders()}
          className="mt-4 flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-[var(--db-border)] text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)] transition-all"
        >
          <RefreshCw size={13} />
          Retry
        </button>
      </div>
    );
  }

  if (rootFolders.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center px-6">
        <div className="w-14 h-14 rounded-2xl bg-[var(--db-blue)]/10 flex items-center justify-center mb-3">
          <Folder size={24} className="text-[var(--db-blue)]" />
        </div>
        <p className="text-sm font-semibold text-[var(--db-text)]">No root folders yet</p>
        <p className="text-xs text-[var(--db-text3)] mt-1 max-w-xs">
          Create a folder at the workspace root to start organizing assets here.
        </p>
      </div>
    );
  }

  return (
    <div className="p-5 pt-2 space-y-4">
      <div className="flex items-center gap-2 mb-3">
        <FolderOpen size={15} className="text-[var(--db-blue)]" />
        <h3 className="text-xs font-bold text-[var(--db-text2)] uppercase tracking-wider">Root Folders</h3>
        <span className="text-[10px] text-[var(--db-text3)] font-semibold">({rootFolders.length})</span>
        <div className="flex-1 h-px bg-[var(--db-border)]/60" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
        {rootFolders.map((folder) => (
          <div
            key={folder.folder_id}
            onClick={() => setCurrentRootFolder(folder)}
            className="group relative bg-[var(--db-surface)] border border-[var(--db-border)] rounded-2xl p-4 flex flex-col justify-between h-44 hover:border-[var(--db-blue)] hover:bg-[var(--db-surface2)]/40 hover:shadow-md transition-all duration-300 cursor-pointer overflow-hidden"
          >
            <div className="absolute -right-10 -bottom-10 w-24 h-24 bg-[var(--db-blue)]/5 rounded-full filter blur-xl group-hover:bg-[var(--db-blue)]/10 transition-all duration-300" />

            <div className="space-y-3">
              <div className="flex justify-between items-start">
                <div className="p-2.5 bg-[var(--db-blue)]/10 text-[var(--db-blue)] rounded-xl border border-[var(--db-blue)]/10">
                  <FolderOpen size={18} className="fill-[var(--db-blue)]/10" />
                </div>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                    <button className="p-1 hover:bg-[var(--db-surface3)] rounded-lg text-[var(--db-text2)] opacity-0 group-hover:opacity-100 transition-opacity">
                      <MoreVertical size={15} />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="bg-[var(--db-surface)] border-[var(--db-border)] text-[var(--db-text)]">
                    <DropdownMenuItem
                      onClick={(e) => { e.stopPropagation(); handleEdit(folder); }}
                      className="hover:bg-[var(--db-surface2)] text-xs"
                    >
                      <Edit size={12} className="mr-2 text-[var(--db-blue)]" />
                      Edit Folder
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={(e) => { e.stopPropagation(); handleDelete(folder); }}
                      className="text-[var(--db-red)] hover:bg-[var(--db-surface2)] text-xs"
                    >
                      <Trash2 size={12} className="mr-2" />
                      Delete Folder
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              <div className="min-w-0">
                <h4 className="text-sm font-bold text-[var(--db-text)] tracking-wide truncate group-hover:text-[var(--db-blue)] transition-colors" title={folder.folder_name || folder.name}>
                  {folder.folder_name || folder.name}
                </h4>
                <p className="text-[11px] text-[var(--db-text2)] line-clamp-2 mt-0.5" title={folder.folder_description || ''}>
                  {folder.folder_description || 'No description provided.'}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-[var(--db-border)]/40 pt-2.5 shrink-0 text-[10px] text-[var(--db-text3)] font-semibold">
              <span>{(folder.asset_count ?? 0)} Assets</span>
              <span>{(folder.child_folder_count ?? 0)} Subfolders</span>
              <span>{formatDate(folder.created_date)}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};