import React from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import {
  MoreHorizontal,
  FileText,
  FileImage,
  FileVideo,
  File,
  FileArchive,
  Download,
  Eye,
  Edit,
  Trash2,
  MoveRight,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Asset } from '../types/asset-management.types';
import { useAssetManagement } from '../store/assetManagementStore';
import { cn } from '@/lib/utils';

interface AssetTableProps {
  assets: Asset[];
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
    case 'folder':
      return FileText;
    default:
      return File;
  }
};

const formatFileSize = (bytes?: number): string => {
  if (!bytes) return '';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`;
};

export const AssetTable: React.FC<AssetTableProps> = ({ assets }) => {
  const { toggleAssetSelection, selectedAssets, setPreviewAsset, toggleShowPreviewPanel } = useAssetManagement();

  return (
    <div className="p-4">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>File Name</TableHead>
            <TableHead>Type</TableHead>
            <TableHead>Size</TableHead>
            <TableHead>Modified Date</TableHead>
            <TableHead>Created By</TableHead>
            <TableHead>Version</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {assets.map((asset) => {
            const Icon = getAssetIcon(asset.type);
            const isSelected = selectedAssets.includes(asset.id);
            return (
              <TableRow
                key={asset.id}
                className={cn(
                  "cursor-pointer hover:bg-[var(--db-surface2)]",
                  isSelected && "bg-[var(--db-accent)]/5"
                )}
                onClick={() => {
                  toggleAssetSelection(asset.id);
                  setPreviewAsset(asset);
                  toggleShowPreviewPanel();
                }}
              >
                <TableCell className="font-medium">
                  <div className="flex items-center gap-2">
                    <Icon size={16} className="text-[var(--db-text3)]" />
                    <span>{asset.name}</span>
                  </div>
                </TableCell>
                <TableCell className="text-[var(--db-text2)]">{asset.type}</TableCell>
                <TableCell className="text-[var(--db-text2)]">{formatFileSize(asset.size)}</TableCell>
                <TableCell className="text-[var(--db-text2)]">
                  {new Date(asset.updatedAt).toLocaleDateString()}
                </TableCell>
                <TableCell className="text-[var(--db-text2)]">{asset.createdBy}</TableCell>
                <TableCell className="text-[var(--db-text2)]">v{asset.version || 1}</TableCell>
                <TableCell className="text-right">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <MoreHorizontal size={14} />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      <DropdownMenuItem onClick={(e) => e.stopPropagation()}>
                        <Eye size={14} className="mr-2" />
                        Preview
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={(e) => e.stopPropagation()}>
                        <Download size={14} className="mr-2" />
                        Download
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={(e) => e.stopPropagation()}>
                        <Edit size={14} className="mr-2" />
                        Rename
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={(e) => e.stopPropagation()}>
                        <MoveRight size={14} className="mr-2" />
                        Move
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={(e) => e.stopPropagation()} className="text-red-500">
                        <Trash2 size={14} className="mr-2" />
                        Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            );
          })}
          {assets.length === 0 && (
            <TableRow>
              <TableCell colSpan={7} className="h-48 text-center text-[var(--db-text3)]">
                No assets found
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
};
