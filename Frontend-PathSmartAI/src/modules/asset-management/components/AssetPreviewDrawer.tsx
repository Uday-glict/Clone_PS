import React, { useEffect, useState } from 'react';
import { useAssetManagement } from '../store/assetManagementStore';
import { Asset } from '../types/asset-management.types';
import {
  X,
  FileText,
  FileImage,
  FileVideo,
  FileAudio,
  FileArchive,
  FileCode,
  Download,
  Share2,
  Globe,
  Tag,
  Layers,
  Cpu,
  Sparkles,
  Link2,
  Check,
  Loader2
} from 'lucide-react';
import { useProtectedPreview } from './useProtectedPreview';

const getAssetIcon = (type: Asset['type']) => {
  switch (type) {
    case 'image': return FileImage;
    case 'video': return FileVideo;
    case 'audio': return FileAudio;
    case 'pdf': case 'docx': case 'xlsx': return FileText;
    case 'zip': return FileArchive;
    default: return FileCode;
  }
};

const PREVIEWABLE_TYPES: Asset['type'][] = ['image', 'video', 'audio', 'pdf'];

const formatFileSize = (bytes?: number): string => {
  if (!bytes) return '';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`;
};

export const AssetPreviewDrawer: React.FC = () => {
  const { previewAsset, toggleShowPreviewPanel, setPreviewAsset, updateAsset, toggleShowUpdateAssetModal, setUpdateTarget, downloadAsset, fetchAssetById } = useAssetManagement();
  const [copiedLink, setCopiedLink] = useState(false);
  const [isEditingName, setIsEditingName] = useState(false);
  const [editedName, setEditedName] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [previewStatus, setPreviewStatus] = useState<'loading' | 'loaded' | 'error'>('loading');

  const isPreviewable = previewAsset ? PREVIEWABLE_TYPES.includes(previewAsset.type) : false;

  const preview = useProtectedPreview(isPreviewable ? previewAsset?.id : undefined);
  const previewUrl = preview?.url;

  // Load the latest asset details via Get By Id whenever the drawer opens so no
  // stale data is ever displayed.
  const previewAssetId = previewAsset?.asset_id;
  useEffect(() => {
    if (!previewAssetId) return;
    let cancelled = false;
    fetchAssetById(previewAssetId)
      .then(a => { if (!cancelled) setPreviewAsset(a); })
      .catch(() => { /* keep current snapshot on failure */ });
    return () => { cancelled = true; };
  }, [previewAssetId, fetchAssetById, setPreviewAsset]);

  // Reset loading state whenever a new asset is opened in the preview.
  useEffect(() => {
    setPreviewStatus('loading');
  }, [previewAsset?.id]);

  if (!previewAsset) return null;

  const Icon = getAssetIcon(previewAsset.type);
  const formattedSize = formatFileSize(previewAsset.size);

  const assetLink = new URL(import.meta.env.BASE_URL + 'guide/knowledge-hub', window.location.origin);
  assetLink.searchParams.set('tab', 'assets');
  assetLink.searchParams.set('asset', previewAsset.id);
  const handleCopyLink = async () => {
    await navigator.clipboard.writeText(assetLink.href);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleRename = (e: React.FormEvent) => {
    e.preventDefault();
    if (editedName.trim()) {
      updateAsset(previewAsset.id, { assetName: editedName.trim() });
      setPreviewAsset({ ...previewAsset, name: editedName.trim() } as Asset);
      setIsEditingName(false);
    }
  };

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadAsset(previewAsset);
    } finally {
      setDownloading(false);
    }
  };

  const handleOpenUpdateModal = () => {
    setUpdateTarget(previewAsset);
    toggleShowUpdateAssetModal();
  };

  const renderPreviewContent = () => {
    if (previewAsset.type === 'image') {
      return (
        <img src={previewUrl} alt={previewAsset.name}
          className="max-w-full max-h-full object-contain"
          onLoad={() => setPreviewStatus('loaded')}
          onError={() => setPreviewStatus('error')} />
      );
    }
    if (previewAsset.type === 'video') {
      return (
        <video src={previewUrl} controls className="max-w-full max-h-full"
          onLoadedData={() => setPreviewStatus('loaded')}
          onError={() => setPreviewStatus('error')} />
      );
    }
    if (previewAsset.type === 'audio') {
      return (
        <audio src={previewUrl} controls className="w-full px-2"
          onLoadedData={() => setPreviewStatus('loaded')}
          onError={() => setPreviewStatus('error')} />
      );
    }
    if (previewAsset.type === 'pdf') {
      return (
        <iframe sandbox="" src={previewUrl} title={previewAsset.name} className="w-full h-full"
          onLoad={() => setPreviewStatus('loaded')}
          onError={() => setPreviewStatus('error')} />
      );
    }
    // docx / xlsx / zip / other — not natively renderable in the browser.
    return (
      <div className="flex flex-col items-center gap-3 p-4 text-center">
        <Icon size={44} className="text-[var(--db-text3)]" />
        <p className="text-xs text-[var(--db-text2)] leading-relaxed">
          Preview not available for this file type.
          <br />
          Use Download to get the original file.
        </p>
      </div>
    );
  };

  return (
    <div className="w-80 max-w-full absolute inset-y-0 right-0 z-30 2xl:static border-l border-[var(--db-border)] bg-[var(--db-surface)] p-4 flex flex-col shrink-0 overflow-y-auto h-full scrollbar-none">
      <div className="flex items-center justify-between mb-4 shrink-0">
        <h3 className="text-sm font-bold text-[var(--db-text)] uppercase tracking-wider">Asset Preview</h3>
        <button onClick={toggleShowPreviewPanel}
          className="text-[var(--db-text2)] hover:text-[var(--db-text)] p-1 rounded-lg hover:bg-[var(--db-surface2)] transition-colors">
          <X size={16} />
        </button>
      </div>

      <div className="flex-1 flex flex-col gap-5 min-h-0">
        <div className="aspect-video shrink-0 bg-[var(--db-surface2)] rounded-xl flex items-center justify-center overflow-hidden border border-[var(--db-border)] relative">
          {(!isPreviewable || previewUrl) && renderPreviewContent()}
          {isPreviewable && previewStatus === 'loading' && (
            <div className="absolute inset-0 flex items-center justify-center bg-[var(--db-surface2)]">
              <Loader2 size={22} className="animate-spin text-[var(--db-accent)]" />
            </div>
          )}
          {isPreviewable && (previewStatus === 'error' || (preview && !previewUrl)) && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[var(--db-surface2)] px-4 text-center">
              <Icon size={38} className="text-[var(--db-text3)]" />
              <p className="text-xs text-[var(--db-text3)]">Preview unavailable. Use Download to get the original file.</p>
            </div>
          )}
        </div>

        <div>
          {isEditingName ? (
            <form onSubmit={handleRename} className="flex gap-2">
              <input type="text" value={editedName} onChange={(e) => setEditedName(e.target.value)}
                className="db-input py-1 px-2 text-xs flex-1" autoFocus />
              <button type="submit" className="db-btn db-btn-primary py-1 px-2 text-xs">Save</button>
            </form>
          ) : (
            <div className="flex items-start justify-between gap-2">
              <h4 className="text-sm font-bold text-[var(--db-text)] truncate max-w-[200px] cursor-pointer hover:text-[var(--db-accent)]"
                title="Click to rename"
                onClick={() => { setEditedName(previewAsset.name); setIsEditingName(true); }}>
                {previewAsset.name}
              </h4>
              <button onClick={handleOpenUpdateModal}
                className="text-xs text-[var(--db-text3)] hover:text-[var(--db-text)]">✎</button>
            </div>
          )}
        </div>

        <div className="bg-[var(--db-surface2)] rounded-xl p-3 border border-[var(--db-border)] space-y-2.5 text-xs">
          {previewAsset.asset_description && (
            <div>
              <span className="text-[var(--db-text2)]">Description</span>
              <p className="font-semibold text-[var(--db-text)] mt-0.5 break-words">{previewAsset.asset_description}</p>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-[var(--db-text2)]">Type</span>
            <span className="font-semibold capitalize text-[var(--db-text)]">{previewAsset.asset_type || previewAsset.type}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--db-text2)]">Size</span>
            <span className="font-semibold text-[var(--db-text)]">{formattedSize}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--db-text2)]">Created By</span>
            <span className="font-semibold text-[var(--db-text)]">You</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--db-text2)]">Date Uploaded</span>
            <span className="font-semibold text-[var(--db-text)]">{new Date(previewAsset.created_date || previewAsset.createdAt).toLocaleDateString()}</span>
          </div>
          {previewAsset.updatedAt && (
            <div className="flex justify-between">
              <span className="text-[var(--db-text2)]">Last Modified</span>
              <span className="font-semibold text-[var(--db-text)]">{new Date(previewAsset.updatedAt).toLocaleDateString()}</span>
            </div>
          )}
          {previewAsset.modified_by && (
            <div className="flex justify-between">
              <span className="text-[var(--db-text2)]">Modified By</span>
              <span className="font-semibold text-[var(--db-text)]">{previewAsset.modified_by === previewAsset.created_by ? 'You' : 'Another user'}</span>
            </div>
          )}
        </div>

        <div className="border-t border-[var(--db-border)] pt-4 space-y-3">
          <h5 className="text-[10px] font-bold text-[var(--db-accent)] uppercase tracking-wider flex items-center gap-1">
            <Share2 size={12} /> Private link · Sign-in required
          </h5>
          <div className="flex items-center gap-1.5 bg-[var(--db-surface2)] border border-[var(--db-border)] rounded-lg p-1.5 text-xs">
            <input type="text" readOnly
              value={assetLink.href}
              className="bg-transparent text-[var(--db-text2)] outline-none flex-1 truncate pr-1" />
            <button onClick={handleCopyLink}
              className="p-1 text-[var(--db-text2)] hover:text-[var(--db-text)] bg-[var(--db-surface3)] rounded hover:bg-[var(--db-border)] transition-colors">
              {copiedLink ? <Check size={12} className="text-[var(--db-green)]" /> : <Link2 size={12} />}
            </button>
          </div>
        </div>

        <div className="mt-auto pt-4 shrink-0">
          <button
            onClick={handleDownload}
            disabled={downloading}
            className="w-full db-btn db-btn-primary py-2 justify-center text-xs text-center"
          >
            <Download size={14} className="mr-1.5" />
            {downloading ? 'Downloading...' : 'Download Original File'}
          </button>
        </div>
      </div>
    </div>
  );
};
