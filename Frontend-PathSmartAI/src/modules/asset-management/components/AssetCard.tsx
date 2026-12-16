import { useProtectedPreview } from './useProtectedPreview';
import React from 'react';
import { 
  FileText, 
  FileImage, 
  FileVideo, 
  FileArchive, 
  FileAudio, 
  FileCode,
  Folder,
  MoreVertical, 
  Download, 
  Eye, 
  Edit,
  Trash2, 
  Pin, 
  Star,
  HardDrive,
  FolderOpen,
  ArrowRight
} from 'lucide-react';
import { Asset, AssetFolder } from '../types/asset-management.types';
import { useAssetManagement } from '../store/assetManagementStore';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

interface AssetCardProps {
  item: 
    | { type: 'drive'; data: any } 
    | { type: 'folder'; data: AssetFolder } 
    | { type: 'file'; data: Asset };
}

const getAssetIcon = (type: Asset['type']) => {
  switch (type) {
    case 'image':
      return FileImage;
    case 'video':
      return FileVideo;
    case 'pdf':
    case 'docx':
    case 'xlsx':
      return FileText;
    case 'zip':
      return FileArchive;
    case 'audio':
      return FileAudio;
    default:
      return FileCode;
  }
};

const getIconColor = (type: Asset['type']) => {
  switch (type) {
    case 'image':
      return 'text-[var(--db-green)]';
    case 'video':
      return 'text-[var(--db-purple)]';
    case 'pdf':
      return 'text-red-400';
    case 'docx':
    case 'xlsx':
      return 'text-blue-400';
    case 'zip':
      return 'text-[var(--db-yellow)]';
    case 'audio':
      return 'text-pink-400';
    default:
      return 'text-[var(--db-text3)]';
  }
};

const formatFileSize = (bytes?: number): string => {
  if (!bytes) return '';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
};

export const AssetCard: React.FC<AssetCardProps> = ({ item }) => {
  const preview = useProtectedPreview(item.type === 'file' && item.data.type === 'image' && item.data.size <= 5242880
    ? item.data.id : undefined);
  const {
    showPreviewPanel,
    selectedAssets, 
    toggleAssetSelection, 
    setPreviewAsset, 
    toggleShowPreviewPanel,
    setCurrentFolder,
    drives,
    folders,
    assets,
    setCurrentDrive,
    setDeleteTarget,
    toggleShowDeleteConfirmModal,
    setUpdateTarget,
    toggleShowUpdateFolderModal,
    toggleShowUpdateAssetModal,
    downloadAsset,
  } = useAssetManagement();

  // 1. DRIVE CARD RENDERING
  if (item.type === 'drive') {
    const pseudoDrive = item.data;
    const drive = drives.find(d => d.id === pseudoDrive.drive_id) || pseudoDrive;

    // Calculate folder and file count inside this drive
    const driveFolders = folders.filter(f => f.driveId === drive.id && !f.id.startsWith('d-'));
    const driveAssets = assets.filter(a => a.driveId === drive.id && !a.isDeleted);

    const handleDriveClick = () => {
      setCurrentDrive(drive);
      setCurrentFolder(null);
    };

    return (
      <div
        onClick={handleDriveClick}
        className="group relative bg-[var(--db-surface)] border border-[var(--db-border)] rounded-2xl p-5 flex flex-col justify-between h-48 hover:border-[var(--db-accent)] hover:bg-[var(--db-surface2)]/40 hover:shadow-lg transition-all duration-300 cursor-pointer overflow-hidden"
      >
        {/* Background gradient hint */}
        <div className="absolute -right-10 -bottom-10 w-28 h-28 bg-[var(--db-accent)]/5 rounded-full filter blur-xl group-hover:bg-[var(--db-accent)]/10 transition-all duration-300" />

        <div className="space-y-3">
          <div className="flex justify-between items-start">
            <div className="p-3 bg-[var(--db-accent)]/10 text-[var(--db-accent)] rounded-xl border border-[var(--db-accent)]/10">
              <HardDrive size={22} className="fill-[var(--db-accent)]/10" />
            </div>
            <span className={`text-[9px] uppercase font-bold px-2 py-0.5 rounded border ${
              drive.type === 'product'
                ? 'bg-[var(--db-purple)]/10 text-[var(--db-purple)] border-[var(--db-purple)]/15'
                : 'bg-[var(--db-blue)]/10 text-[var(--db-blue)] border-[var(--db-blue)]/15'
            }`}>
              {drive.type} Workspace
            </span>
          </div>

          <div className="space-y-0.5">
            <h4 className="text-sm font-bold text-[var(--db-text)] tracking-wide group-hover:text-[var(--db-accent)] transition-colors truncate max-w-[210px]" title={drive.name}>
              {drive.name}
            </h4>
            <p className="text-[11px] text-[var(--db-text2)] line-clamp-2 pr-2" title={drive.description}>
              {drive.description || 'No description provided.'}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[var(--db-border)]/50 pt-3 shrink-0">
          <div className="flex items-center gap-2 text-[10px] text-[var(--db-text3)] font-semibold">
            <span>Folders: {driveFolders.length}</span>
            <span className="text-[var(--db-border)]">•</span>
            <span>Files: {driveAssets.length}</span>
          </div>

          <span className="text-xs text-[var(--db-accent)] flex items-center gap-1 font-bold opacity-0 group-hover:opacity-100 transform translate-x-2 group-hover:translate-x-0 transition-all duration-300">
            Open
            <ArrowRight size={12} />
          </span>
        </div>
      </div>
    );
  }

  // 2. FOLDER CARD RENDERING
  if (item.type === 'folder') {
    const folder = item.data;
    
    // Calculate folders and files inside this parent folder
    const subfolders = folders.filter(f => f.parentFolderId === folder.id);
    const folderAssets = assets.filter(a => a.parentFolderId === folder.id && !a.isDeleted);

    return (
      <div
        onClick={() => setCurrentFolder(folder)}
        className="group relative bg-[var(--db-surface)] border border-[var(--db-border)] rounded-2xl p-4.5 flex flex-col justify-between h-40 hover:border-[var(--db-blue)] hover:bg-[var(--db-surface2)]/40 hover:shadow-md transition-all duration-300 cursor-pointer overflow-hidden"
      >
        <div className="space-y-3">
          <div className="flex justify-between items-start">
            <div className="p-3 bg-[var(--db-blue)]/10 text-[var(--db-blue)] rounded-xl border border-[var(--db-blue)]/10">
              <FolderOpen size={20} className="fill-[var(--db-blue)]/10" />
            </div>
            
            <DropdownMenu>
              <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                <button className="p-1 hover:bg-[var(--db-surface3)] rounded-lg text-[var(--db-text2)] opacity-0 group-hover:opacity-100 transition-opacity">
                  <MoreVertical size={15} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="bg-[var(--db-surface)] border-[var(--db-border)] text-[var(--db-text)]">
                <DropdownMenuItem 
                  onClick={(e) => {
                    e.stopPropagation();
                    setUpdateTarget(folder);
                    toggleShowUpdateFolderModal();
                  }}
                  className="hover:bg-[var(--db-surface2)] text-xs"
                >
                  <Edit size={12} className="mr-2 text-[var(--db-blue)]" />
                  Rename
                </DropdownMenuItem>
                <DropdownMenuItem 
                  onClick={(e) => {
                    e.stopPropagation();
                    setDeleteTarget({ type: 'folder', id: folder.folder_id || folder.id, name: folder.folder_name || folder.name });
                    toggleShowDeleteConfirmModal();
                  }}
                  className="text-[var(--db-red)] hover:bg-[var(--db-surface2)] text-xs"
                >
                  <Trash2 size={12} className="mr-2" />
                  Delete Folder
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <div>
            <h4 className="text-xs font-bold text-[var(--db-text)] tracking-wide truncate max-w-[190px] group-hover:text-[var(--db-blue)] transition-colors" title={folder.name}>
              {folder.name}
            </h4>
            <span className="text-[9px] font-bold text-[var(--db-text3)] uppercase tracking-wider block mt-0.5">Directory</span>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[var(--db-border)]/40 pt-2.5 shrink-0 text-[10px] text-[var(--db-text3)] font-semibold">
          <span>{subfolders.length} Subfolders</span>
          <span>{folderAssets.length} Assets</span>
        </div>
      </div>
    );
  }

  // 3. FILE CARD (ASSET CARD) RENDERING
  const asset = item.data;
  const Icon = getAssetIcon(asset.type);
  const iconColor = getIconColor(asset.type);
  const isSelected = selectedAssets.includes(asset.id);
  const formattedSize = formatFileSize(asset.size);

  const handleCardClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    toggleAssetSelection(asset.id);
    setPreviewAsset(asset);
    if (!showPreviewPanel) toggleShowPreviewPanel();
  };

  return (
    <div
      onClick={handleCardClick}
      className={`group relative bg-[var(--db-surface)] border rounded-2xl p-3.5 flex flex-col gap-3.5 hover:border-[var(--db-accent)] hover:bg-[var(--db-surface2)]/20 transition-all duration-300 cursor-pointer ${
        isSelected ? 'border-[var(--db-accent)] bg-[var(--db-accent)]/[0.03]' : 'border-[var(--db-border)]'
      }`}
    >
      {/* File Action Badges and Selection Checked */}
      <div className="absolute top-2.5 left-2.5 z-10 flex gap-1.5 items-center">
        <input
          type="checkbox"
          checked={isSelected}
          onChange={(e) => {
            e.stopPropagation();
            toggleAssetSelection(asset.id);
          }}
          onClick={(e) => e.stopPropagation()}
          className="w-3.5 h-3.5 accent-[var(--db-accent)] cursor-pointer rounded border-[var(--db-border)] bg-[var(--db-surface2)] opacity-0 group-hover:opacity-100 checked:opacity-100 transition-opacity"
        />
        {asset.isPinned && (
          <span className="p-0.5 bg-[var(--db-yellow)]/10 rounded-md text-[var(--db-yellow)] border border-[var(--db-yellow)]/15">
            <Pin size={10} className="fill-[var(--db-yellow)] rotate-45" />
          </span>
        )}
        {asset.isFavorite && (
          <span className="p-0.5 bg-[var(--db-yellow)]/10 rounded-md text-[var(--db-yellow)] border border-[var(--db-yellow)]/15">
            <Star size={10} className="fill-[var(--db-yellow)]" />
          </span>
        )}
      </div>

      {/* Menu controls dropdown */}
      <div className="absolute top-2.5 right-2.5 z-10">
        <DropdownMenu>
          <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
            <button className="p-1 hover:bg-[var(--db-surface3)] rounded-lg text-[var(--db-text2)] opacity-0 group-hover:opacity-100 transition-opacity">
              <MoreVertical size={15} />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="bg-[var(--db-surface)] border-[var(--db-border)] text-[var(--db-text)]">
            <DropdownMenuItem 
              onClick={(e) => {
                e.stopPropagation();
                setPreviewAsset(asset);
                if (!showPreviewPanel) toggleShowPreviewPanel();
              }}
              className="hover:bg-[var(--db-surface2)] text-xs"
            >
              <Eye size={12} className="mr-2 text-[var(--db-accent)]" />
              Preview Details
            </DropdownMenuItem>
            <DropdownMenuItem 
              onClick={(e) => {
                e.stopPropagation();
                downloadAsset(asset);
              }}
              className="hover:bg-[var(--db-surface2)] text-xs"
            >
              <Download size={12} className="mr-2 text-[var(--db-blue)]" />
              Download
            </DropdownMenuItem>
            <DropdownMenuItem 
              onClick={(e) => {
                e.stopPropagation();
                setDeleteTarget({ type: 'asset', id: asset.id, name: asset.name });
                toggleShowDeleteConfirmModal();
              }}
              className="text-[var(--db-red)] hover:bg-[var(--db-surface2)] text-xs"
            >
              <Trash2 size={12} className="mr-2" />
              {asset.isDeleted ? 'Delete Permanently' : 'Trash'}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Media frame */}
      <div className="aspect-video bg-[var(--db-surface2)] rounded-xl overflow-hidden flex items-center justify-center border border-[var(--db-border)] select-none">
        {preview?.url ? (
          <img src={preview.url} alt={asset.name} className="w-full h-full object-contain transition-transform group-hover:scale-105 duration-500" />
        ) : (
          <Icon size={34} className={iconColor} />
        )}
      </div>

      {/* Text label details */}
      <div className="min-w-0">
        <h4 className="text-xs font-bold text-[var(--db-text)] truncate mb-1" title={asset.name}>
          {asset.name}
        </h4>
        <div className="flex items-center justify-between text-[10px] text-[var(--db-text2)] font-semibold">
          <span className="uppercase text-[9px] tracking-wider text-[var(--db-text3)]">{asset.type}</span>
          <div className="flex items-center gap-2">
            <span>{formattedSize}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
