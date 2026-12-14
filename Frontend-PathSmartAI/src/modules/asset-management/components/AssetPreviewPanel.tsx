import React from 'react';
import { Button } from '@/components/ui/button';
import { X, FileText, FileImage, FileVideo, File, FileArchive, Download } from 'lucide-react';
import { useAssetManagement } from '../store/assetManagementStore';
import { Asset } from '../types/asset-management.types';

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

export const AssetPreviewPanel: React.FC = () => {
  const { previewAsset, toggleShowPreviewPanel } = useAssetManagement();

  if (!previewAsset) return null;

  const Icon = getAssetIcon(previewAsset.type);

  return (
    <div className="w-80 border-l border-[var(--db-border)] bg-[var(--db-surface)] p-4 flex flex-col shrink-0 overflow-y-auto">
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-lg font-bold text-[var(--db-text)]">Asset Details</h3>
        <Button variant="ghost" size="icon" onClick={toggleShowPreviewPanel}>
          <X size={18} />
        </Button>
      </div>

      <div className="flex flex-col gap-6 flex-1">
        {/* Preview Area */}
        <div className="aspect-video bg-[var(--db-surface2)] rounded-xl flex items-center justify-center overflow-hidden">
          {previewAsset.url && previewAsset.type === 'image' ? (
            <img src={previewAsset.url} alt={previewAsset.name} className="max-w-full max-h-full object-contain" />
          ) : previewAsset.url && previewAsset.type === 'video' ? (
            <video src={previewAsset.url} controls className="max-w-full max-h-full" />
          ) : (
            <Icon size={64} className="text-[var(--db-text3)]" />
          )}
        </div>

        {/* Metadata */}
        <div className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-[var(--db-text3)] uppercase tracking-wider">
              File Name
            </label>
            <p className="text-sm text-[var(--db-text)] mt-1">{previewAsset.name}</p>
          </div>
          <div>
            <label className="text-xs font-semibold text-[var(--db-text3)] uppercase tracking-wider">
              Type
            </label>
            <p className="text-sm text-[var(--db-text)] mt-1 capitalize">{previewAsset.type}</p>
          </div>
          <div>
            <label className="text-xs font-semibold text-[var(--db-text3)] uppercase tracking-wider">
              Size
            </label>
            <p className="text-sm text-[var(--db-text)] mt-1">{formatFileSize(previewAsset.size)}</p>
          </div>
          <div>
            <label className="text-xs font-semibold text-[var(--db-text3)] uppercase tracking-wider">
              Version
            </label>
            <p className="text-sm text-[var(--db-text)] mt-1">v{previewAsset.version || 1}</p>
          </div>
          <div>
            <label className="text-xs font-semibold text-[var(--db-text3)] uppercase tracking-wider">
              Created By
            </label>
            <p className="text-sm text-[var(--db-text)] mt-1">{previewAsset.createdBy}</p>
          </div>
          <div>
            <label className="text-xs font-semibold text-[var(--db-text3)] uppercase tracking-wider">
              Created Date
            </label>
            <p className="text-sm text-[var(--db-text)] mt-1">{new Date(previewAsset.createdAt).toLocaleDateString()}</p>
          </div>
        </div>

        {/* Actions */}
        <div className="mt-auto">
          <Button className="w-full bg-[var(--db-accent)] text-[var(--db-bg)]">
            <Download size={16} className="mr-2" />
            Download
          </Button>
        </div>
      </div>
    </div>
  );
};
