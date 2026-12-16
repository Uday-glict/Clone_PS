import React from 'react';
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from '@/components/ui/table';
import { 
  Folder, 
  FileText, 
  FileImage, 
  FileVideo, 
  FileArchive, 
  FileAudio, 
  FileCode,
  HardDrive,
  Download, 
  Eye, 
  Edit, 
  Trash2, 
  Pin, 
  Star,
  ChevronRight,
  MoreHorizontal
} from 'lucide-react';
import { Asset, AssetFolder } from '../types/asset-management.types';
import { useAssetManagement } from '../store/assetManagementStore';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

interface AssetListProps {
  folders: AssetFolder[];
  assets: Asset[];
}

const getAssetIcon = (type: string, id: string) => {
  if (id.startsWith('d-')) {
    return HardDrive;
  }
  switch (type) {
    case 'folder':
      return Folder;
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

const getIconColor = (type: string, id: string) => {
  if (id.startsWith('d-')) return 'text-[var(--db-accent)]';
  switch (type) {
    case 'folder':
      return 'text-[var(--db-blue)]';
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
  if (!bytes) return '--';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
};

export const AssetList: React.FC<AssetListProps> = ({ folders, assets }) => {
  const { 
    selectedAssets, 
    toggleAssetSelection, 
    showPreviewPanel, setPreviewAsset,
    toggleShowPreviewPanel,
    setCurrentFolder,
    setCurrentDrive,
    drives,
    folders: allFolders,
    setDeleteTarget,
    toggleShowDeleteConfirmModal,
    setUpdateTarget,
    toggleShowUpdateDriveModal,
    toggleShowUpdateFolderModal,
    toggleShowUpdateAssetModal,
    downloadAsset,
  } = useAssetManagement();

  const handleRowClick = (row: any) => {
    if (row.type === 'drive') {
      const drive = drives.find(d => d.id === row.data.drive_id) || drives.find(d => d.id === row.id) || null;
      setCurrentDrive(drive);
      setCurrentFolder(null);
    } else if (row.type === 'folder') {
      setCurrentFolder(row.data);
    } else {
      toggleAssetSelection(row.id);
      setPreviewAsset(row.data);
      // Ensure preview drawer opens
      if (!showPreviewPanel) toggleShowPreviewPanel();
    }
  };

  const getParentFolderName = (parentId: string | null | undefined, driveId: string) => {
    if (!parentId) {
      const drive = drives.find(d => d.id === driveId);
      return drive ? drive.name : 'Root';
    }
    const folder = allFolders.find(f => f.id === parentId);
    return folder ? folder.name : '--';
  };

  // Map everything to a unified row item
  const driveItems = folders
    .filter(f => f.id.startsWith('d-'))
    .map(d => ({
      type: 'drive' as const,
      id: d.id,
      name: d.name,
      displayType: 'Drive Workspace',
      size: undefined,
      version: undefined,
      date: d.updatedAt,
      data: d
    }));

  const folderItems = folders
    .filter(f => !f.id.startsWith('d-'))
    .map(f => ({
      type: 'folder' as const,
      id: f.id,
      name: f.name,
      displayType: 'Folder',
      size: undefined,
      version: undefined,
      date: f.updatedAt,
      data: f
    }));

  const fileItems = assets.map(a => ({
    type: 'file' as const,
    id: a.id,
    name: a.name,
    displayType: a.type,
    size: a.size,
    version: a.version || 1,
    date: a.updatedAt,
    data: a
  }));

  const combinedRows = [...driveItems, ...folderItems, ...fileItems];

  if (combinedRows.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-[var(--db-text3)] bg-[var(--db-surface)]/10 rounded-xl border border-[var(--db-border)] border-dashed m-6">
        <Folder size={44} className="opacity-40 mb-3 text-[var(--db-text3)] animate-pulse" />
        <h3 className="text-sm font-bold mb-1 text-[var(--db-text)]">No Workspace Contents</h3>
        <p className="text-xs text-[var(--db-text3)]">Upload files or create folders inside this directory.</p>
      </div>
    );
  }

  return (
    <div className="m-6 border border-[var(--db-border)] rounded-xl overflow-hidden bg-[var(--db-surface)]/40 backdrop-blur-md shadow-lg transition-all duration-300">
      <Table className="w-full text-left border-collapse">
        <TableHeader className="bg-[var(--db-surface2)]/80 border-b border-[var(--db-border)]">
          <TableRow className="hover:bg-transparent">
            <TableHead className="py-3.5 px-4 text-xs font-bold uppercase tracking-wider text-[var(--db-text2)]">Name</TableHead>
            <TableHead className="py-3.5 px-4 text-xs font-bold uppercase tracking-wider text-[var(--db-text2)]">Type</TableHead>
            <TableHead className="py-3.5 px-4 text-xs font-bold uppercase tracking-wider text-[var(--db-text2)]">Location</TableHead>
            <TableHead className="py-3.5 px-4 text-xs font-bold uppercase tracking-wider text-[var(--db-text2)]">Size</TableHead>
            <TableHead className="py-3.5 px-4 text-xs font-bold uppercase tracking-wider text-[var(--db-text2)]">Version</TableHead>
            <TableHead className="py-3.5 px-4 text-xs font-bold uppercase tracking-wider text-[var(--db-text2)]">Modified</TableHead>
            <TableHead className="py-3.5 px-4 text-xs font-bold uppercase tracking-wider text-[var(--db-text2)] text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {combinedRows.map((row) => {
            const Icon = getAssetIcon(row.displayType.toLowerCase(), row.id);
            const iconColor = getIconColor(row.displayType.toLowerCase(), row.id);
            const isSelected = row.type === 'file' && selectedAssets.includes(row.id);
            const locationName = getParentFolderName(row.data.parentFolderId, row.data.driveId);

            return (
              <TableRow
                key={`${row.type}-${row.id}`}
                onClick={() => handleRowClick(row)}
                className={`border-b border-[var(--db-border)]/60 hover:bg-[var(--db-surface2)]/50 transition-all duration-150 relative group ${
                  isSelected ? 'bg-[var(--db-accent)]/[0.04]' : ''
                }`}
              >
                {/* Name Column */}
                <TableCell className="py-3 px-4 font-medium text-xs">
                  <div className="flex items-center gap-3 max-w-[300px] truncate text-[var(--db-text)]">
                    <div className={`p-1.5 rounded-lg bg-[var(--db-surface3)] border border-[var(--db-border)] shrink-0 ${iconColor}`}>
                      <Icon size={15} />
                    </div>
                    <span className="truncate text-xs tracking-wide group-hover:text-[var(--db-accent)] transition-colors" title={row.name}>
                      {row.name}
                    </span>
                    {row.type === 'file' && row.data.isPinned && (
                      <Pin size={10} className="text-[var(--db-yellow)] shrink-0 fill-[var(--db-yellow)] rotate-45" />
                    )}
                    {row.type === 'file' && row.data.isFavorite && (
                      <Star size={10} className="text-[var(--db-yellow)] shrink-0 fill-[var(--db-yellow)]" />
                    )}
                  </div>
                </TableCell>

                {/* Type Column */}
                <TableCell className="py-3 px-4 text-[var(--db-text2)] text-xs capitalize font-medium">
                  <span className={`px-2 py-0.5 rounded text-[10px] ${
                    row.type === 'drive' 
                      ? 'bg-[var(--db-accent)]/10 text-[var(--db-accent)] border border-[var(--db-accent)]/10'
                      : row.type === 'folder'
                      ? 'bg-[var(--db-blue)]/10 text-[var(--db-blue)] border border-[var(--db-blue)]/10'
                      : 'bg-[var(--db-surface3)] text-[var(--db-text2)] border border-[var(--db-border)]'
                  }`}>
                    {row.displayType}
                  </span>
                </TableCell>

                {/* Location Column */}
                <TableCell className="py-3 px-4 text-[var(--db-text2)] text-xs truncate max-w-[140px] font-medium" title={locationName}>
                  {locationName}
                </TableCell>

                {/* Size Column */}
                <TableCell className="py-3 px-4 text-[var(--db-text2)] text-xs font-semibold">
                  {formatFileSize(row.size)}
                </TableCell>

                {/* Version Column */}
                <TableCell className="py-3 px-4 text-[var(--db-text2)] text-xs">
                  {row.version ? (
                    <span className="bg-[var(--db-surface3)] text-[var(--db-text2)] py-0.5 px-1.5 rounded border border-[var(--db-border)]">
                      v{row.version}
                    </span>
                  ) : '--'}
                </TableCell>

                {/* Modified Column */}
                <TableCell className="py-3 px-4 text-[var(--db-text3)] text-xs">
                  {new Date(row.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                </TableCell>

                {/* Actions Column (with inline Hover actions for clean UI) */}
                <TableCell className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center justify-end gap-1">
                    {/* Inline Quick Action (Pin/Favorite/Download) for clean desktop UX */}
                    {row.type === 'file' && (
                      <div className="hidden sm:flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity mr-2">
                        {row.data.isPinned && (
                          <span className="p-1 rounded text-[var(--db-yellow)]" title="Pinned">
                            <Pin size={12} className="fill-[var(--db-yellow)] rotate-45" />
                          </span>
                        )}
                        {row.data.isFavorite && (
                          <span className="p-1 rounded text-[var(--db-yellow)]" title="Favorite">
                            <Star size={12} className="fill-[var(--db-yellow)]" />
                          </span>
                        )}
                      </div>
                    )}

                    {/* Classic Dropdown */}
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button className="p-1 hover:bg-[var(--db-surface3)] rounded-lg text-[var(--db-text2)] hover:text-[var(--db-text)] transition-colors border border-transparent hover:border-[var(--db-border)]">
                          <MoreHorizontal size={14} />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="bg-[var(--db-surface)] border-[var(--db-border)] text-[var(--db-text)]">
                        {row.type === 'file' && (
                          <>
                            <DropdownMenuItem
                              onClick={() => {
                                setPreviewAsset(row.data);
                                if (!showPreviewPanel) toggleShowPreviewPanel();
                              }}
                              className="hover:bg-[var(--db-surface2)] text-xs"
                            >
                              <Eye size={12} className="mr-2 text-[var(--db-accent)]" />
                              Preview Details
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => {
                                setUpdateTarget(row.data);
                                toggleShowUpdateAssetModal();
                              }}
                              className="hover:bg-[var(--db-surface2)] text-xs"
                            >
                              <Edit size={12} className="mr-2 text-[var(--db-blue)]" />
                              Rename
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => downloadAsset(row.data)}
                              className="hover:bg-[var(--db-surface2)] text-xs"
                            >
                              <Download size={12} className="mr-2 text-[var(--db-blue)]" />
                              Download
                            </DropdownMenuItem>
                          </>
                        )}
                        {(row.type === 'drive' || row.type === 'folder') && (
                          <DropdownMenuItem
                            onClick={() => {
                              if (row.type === 'drive') {
                                setUpdateTarget(row.data);
                                toggleShowUpdateDriveModal();
                              } else {
                                setUpdateTarget(row.data);
                                toggleShowUpdateFolderModal();
                              }
                            }}
                            className="hover:bg-[var(--db-surface2)] text-xs"
                          >
                            <Edit size={12} className="mr-2 text-[var(--db-blue)]" />
                            Rename
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          onClick={() => {
                            const targetType = row.type === 'drive' ? 'drive' : row.type === 'folder' ? 'folder' : 'asset';
                            setDeleteTarget({ type: targetType, id: row.id, name: row.name });
                            toggleShowDeleteConfirmModal();
                          }}
                          className="text-[var(--db-red)] hover:bg-[var(--db-surface2)] text-xs"
                        >
                          <Trash2 size={12} className="mr-2 text-[var(--db-red)]" />
                          Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                    <ChevronRight size={14} className="text-[var(--db-text3)] opacity-0 group-hover:opacity-100 transition-opacity ml-1" />
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
};
