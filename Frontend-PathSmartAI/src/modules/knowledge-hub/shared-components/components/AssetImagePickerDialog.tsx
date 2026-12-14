import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  X, Search, Image as ImageIcon, Check, Loader2, ChevronRight, ChevronDown,
  Folder, HardDrive, ArrowLeft, Home, FolderOpen
} from 'lucide-react';
import { assetService } from '@/services/assetService';
import { getSharedContextIds } from '../services/sharedComponentsService';
import { cn } from '@/lib/utils';
import { API_BASE_URL } from '@/config/env';

interface AssetImagePickerDialogProps {
  open: boolean;
  onClose: () => void;
  onSelect: (url: string, alt?: string) => void;
}

const API_BASE = API_BASE_URL;
const WORKSPACE_ID = '00000000-0000-0000-0000-000000000000';

function mapAsset(a: any) {
  const rawUrl = a.fileUrl || a.file_url || a.url || '';
  const fullUrl = rawUrl && !rawUrl.startsWith('http') ? `${API_BASE}${rawUrl}` : rawUrl;
  const rawThumb = a.thumbnailPath || a.thumbnail_path || a.thumbnailUrl;
  const fullThumb = rawThumb && !rawThumb.startsWith('http') ? `${API_BASE}${rawThumb}` : rawThumb;
  return {
    id: a.assetId || a.asset_id || a.id,
    name: a.assetName || a.asset_name || a.name,
    url: fullUrl,
    thumbnailUrl: fullThumb || fullUrl,
    mimeType: a.mimeType || a.mime_type,
    size: a.fileSize || a.file_size || a.size,
  };
}

type ViewMode = 'root' | 'drive' | 'folder';

interface FolderItem {
  id: string;
  name: string;
  parentId: string | null;
}

export function AssetImagePickerDialog({ open, onClose, onSelect }: AssetImagePickerDialogProps) {
  // Data
  const [drives, setDrives] = useState<any[]>([]);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [assets, setAssets] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [folderLoading, setFolderLoading] = useState(false);

  // Navigation
  const [viewMode, setViewMode] = useState<ViewMode>('root');
  const [currentDriveId, setCurrentDriveId] = useState<string | null>(null);
  const [currentDriveName, setCurrentDriveName] = useState('');
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [expandedDrives, setExpandedDrives] = useState<Set<string>>(new Set());

  // Selection
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  // Resize
  const [resizeWidth, setResizeWidth] = useState(0);
  const [resizeHeight, setResizeHeight] = useState(0);
  const [quality, setQuality] = useState(85);
  const [maintainAspect, setMaintainAspect] = useState(true);
  const aspectRef = useRef(1);

  const { productId } = getSharedContextIds();

  // ── Load drives on open ──
  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setSearch('');
    setSelectedId(null);
    setViewMode('root');
    setCurrentDriveId(null);
    setCurrentDriveName('');
    setCurrentFolderId(null);
    setFolders([]);
    setExpandedDrives(new Set());

    assetService.getDrives({ workspaceId: WORKSPACE_ID, productId, page: 1, limit: 100 })
      .then((res: any) => setDrives(res?.items || []))
      .catch(() => setDrives([]))
      .finally(() => setLoading(false));
  }, [open, productId]);

  // ── Load root assets on open ──
  useEffect(() => {
    if (!open || viewMode !== 'root') return;
    setLoading(true);
    setSelectedId(null);
    assetService.getAssets({ workspaceId: WORKSPACE_ID, productId, assetType: 'image', rootOnly: true, page: 1, limit: 100 })
      .then((res: any) => {
        const data = res?.data || res || { items: [] };
        setAssets((data.items || []).map(mapAsset));
      })
      .catch(() => setAssets([]))
      .finally(() => setLoading(false));
  }, [open, productId, viewMode]);

  // ── Load folders when expanding a drive ──
  const loadDriveFolders = useCallback(async (driveId: string) => {
    setFolderLoading(true);
    try {
      const res = await assetService.getFolders(driveId, { workspaceId: WORKSPACE_ID, productId, page: 1, limit: 100 });
      const data = res?.data || res || { items: [] };
      const items = (data.items || []).map((f: any) => ({
        id: f.folderId || f.folder_id || f.id,
        name: f.folderName || f.folder_name || f.name,
        parentId: f.parentFolderId || f.parent_folder_id || null,
      }));
      setFolders(items);
    } catch {
      setFolders([]);
    } finally {
      setFolderLoading(false);
    }
  }, [productId]);

  // ── Load assets for current location ──
  const loadAssets = useCallback(async () => {
    if (viewMode === 'root') return;
    setLoading(true);
    setSelectedId(null);
    try {
      const params: any = { workspaceId: WORKSPACE_ID, productId, assetType: 'image', page: 1, limit: 100 };
      if (currentFolderId) params.folderId = currentFolderId;
      else if (currentDriveId) params.driveId = currentDriveId;
      if (search) params.search = search;

      const res = await assetService.getAssets(params);
      const data = res?.data || res || { items: [] };
      setAssets((data.items || []).map(mapAsset));
    } catch {
      setAssets([]);
    } finally {
      setLoading(false);
    }
  }, [viewMode, productId, currentDriveId, currentFolderId, search]);

  useEffect(() => { loadAssets(); }, [loadAssets]);

  // ── Navigation handlers ──
  const handleDriveClick = (driveId: string, driveName: string) => {
    const isExpanded = expandedDrives.has(driveId);
    if (isExpanded) {
      // Collapse: go back to root
      const next = new Set(expandedDrives);
      next.delete(driveId);
      setExpandedDrives(next);
      setViewMode('root');
      setCurrentDriveId(null);
      setCurrentDriveName('');
      setCurrentFolderId(null);
      setFolders([]);
    } else {
      // Expand: show drive assets + its folders
      const next = new Set(expandedDrives);
      next.add(driveId);
      setExpandedDrives(next);
      setCurrentDriveId(driveId);
      setCurrentDriveName(driveName);
      setCurrentFolderId(null);
      setViewMode('drive');
      loadDriveFolders(driveId);
    }
  };

  const handleFolderClick = (folderId: string, folderName: string) => {
    setCurrentFolderId(folderId);
    setViewMode('folder');
  };

  const handleBackToDrive = () => {
    setCurrentFolderId(null);
    setViewMode('drive');
  };

  const handleBackToRoot = () => {
    setCurrentDriveId(null);
    setCurrentDriveName('');
    setCurrentFolderId(null);
    setFolders([]);
    setExpandedDrives(new Set());
    setViewMode('root');
  };

  // ── Asset selection + resize ──
  const handleSelectAsset = (asset: any) => {
    setSelectedId(asset.id);
    const img = new Image();
    img.onload = () => {
      setResizeWidth(img.naturalWidth);
      setResizeHeight(img.naturalHeight);
      aspectRef.current = img.naturalWidth / img.naturalHeight;
    };
    img.src = asset.url || '';
  };

  const handleWidthChange = (w: number) => {
    setResizeWidth(w);
    if (maintainAspect && aspectRef.current) setResizeHeight(Math.round(w / aspectRef.current));
  };

  const handleHeightChange = (h: number) => {
    setResizeHeight(h);
    if (maintainAspect && aspectRef.current) setResizeWidth(Math.round(h * aspectRef.current));
  };

  const handleInsert = async () => {
    const asset = assets.find(a => a.id === selectedId);
    if (!asset) return;
    const url = asset.url || '';
    if (resizeWidth > 0 && resizeHeight > 0 && url && !url.startsWith('data:')) {
      try {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        await new Promise<void>((r, e) => { img.onload = () => r(); img.onerror = () => e(new Error('')); img.src = url; });
        const canvas = document.createElement('canvas');
        canvas.width = resizeWidth;
        canvas.height = resizeHeight;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, resizeWidth, resizeHeight);
          onSelect(canvas.toDataURL('image/jpeg', quality / 100), asset.name);
          onClose();
          return;
        }
      } catch { /* fallback */ }
    }
    onSelect(url, asset.name);
    onClose();
  };

  // ── Build sidebar folder tree for current drive ──
  const rootFolders = folders.filter(f => !f.parentId);
  const childFolders = (parentId: string) => folders.filter(f => f.parentId === parentId);

  if (!open) return null;

  const filteredAssets = assets.filter(a =>
    !search || a.name?.toLowerCase().includes(search.toLowerCase())
  );

  return createPortal(
    <div className="fixed inset-0 z-[2000] flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-[var(--db-surface)] border border-[var(--db-border)] rounded-2xl shadow-2xl w-[860px] h-[600px] flex flex-col overflow-hidden">

        {/* ── Header ── */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-[var(--db-border)] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[var(--db-accent)]/10 flex items-center justify-center">
              <ImageIcon size={16} className="text-[var(--db-accent)]" />
            </div>
            <div>
              <h2 className="font-bold text-sm" style={{ fontFamily: 'Sora' }}>Asset Library</h2>
              <p className="text-[11px] text-[var(--db-text3)]">
                {viewMode === 'root' ? 'Root assets' : viewMode === 'drive' ? currentDriveName : `Folder`}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-[var(--db-surface2)] transition-colors">
            <X size={15} />
          </button>
        </div>

        {/* ── Body: Sidebar + Content ── */}
        <div className="flex flex-1 min-h-0">

          {/* ── Left Sidebar: Drives + Folders ── */}
          <div className="w-[220px] border-r border-[var(--db-border)] flex flex-col shrink-0">
            {/* Root button */}
            <button
              onClick={handleBackToRoot}
              className={cn(
                "flex items-center gap-2 px-4 py-2.5 text-sm border-b border-[var(--db-border)] transition-colors",
                viewMode === 'root'
                  ? "bg-[var(--db-accent)]/10 text-[var(--db-accent)] font-medium"
                  : "text-[var(--db-text2)] hover:bg-[var(--db-surface2)]"
              )}
            >
              <Home size={14} />
              Root Assets
            </button>

            {/* Drive list */}
            <div className="flex-1 overflow-y-auto">
              {drives.map((drive: any) => {
                const driveId = drive.id || drive.drive_id;
                const driveName = drive.name || drive.drive_name;
                const isExpanded = expandedDrives.has(driveId);
                const isActive = currentDriveId === driveId && viewMode !== 'root';

                return (
                  <div key={driveId}>
                    <button
                      onClick={() => handleDriveClick(driveId, driveName)}
                      className={cn(
                        "w-full flex items-center gap-2 px-4 py-2.5 text-sm transition-colors",
                        isActive
                          ? "bg-[var(--db-accent)]/10 text-[var(--db-accent)] font-medium"
                          : "text-[var(--db-text2)] hover:bg-[var(--db-surface2)]"
                      )}
                    >
                      {isExpanded ? <ChevronDown size={14} className="shrink-0" /> : <ChevronRight size={14} className="shrink-0" />}
                      <HardDrive size={14} className="shrink-0" />
                      <span className="truncate">{driveName}</span>
                    </button>

                    {/* Subfolders when expanded */}
                    {isExpanded && (
                      <div className="ml-4">
                        {folderLoading && currentDriveId === driveId && (
                          <div className="px-4 py-2"><Loader2 size={12} className="animate-spin text-[var(--db-text3)]" /></div>
                        )}
                        {rootFolders.map((folder) => (
                          <React.Fragment key={folder.id}>
                            <button
                              onClick={() => handleFolderClick(folder.id, folder.name)}
                              className={cn(
                                "w-full flex items-center gap-2 px-4 py-2 text-xs transition-colors",
                                currentFolderId === folder.id
                                  ? "bg-[var(--db-accent)]/10 text-[var(--db-accent)] font-medium"
                                  : "text-[var(--db-text3)] hover:bg-[var(--db-surface2)] hover:text-[var(--db-text2)]"
                              )}
                            >
                              {currentFolderId === folder.id ? <FolderOpen size={12} /> : <Folder size={12} />}
                              <span className="truncate">{folder.name}</span>
                            </button>
                            {/* Sub-subfolders */}
                            {childFolders(folder.id).map((sub) => (
                              <button
                                key={sub.id}
                                onClick={() => handleFolderClick(sub.id, sub.name)}
                                className={cn(
                                  "w-full flex items-center gap-2 pl-8 pr-4 py-1.5 text-xs transition-colors",
                                  currentFolderId === sub.id
                                    ? "bg-[var(--db-accent)]/10 text-[var(--db-accent)] font-medium"
                                    : "text-[var(--db-text3)] hover:bg-[var(--db-surface2)] hover:text-[var(--db-text2)]"
                                )}
                              >
                                <Folder size={11} />
                                <span className="truncate">{sub.name}</span>
                              </button>
                            ))}
                          </React.Fragment>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              {drives.length === 0 && !loading && (
                <div className="flex flex-col items-center justify-center py-8 text-[var(--db-text3)]">
                  <HardDrive size={20} className="mb-2 opacity-50" />
                  <p className="text-xs">No drives</p>
                </div>
              )}
            </div>
          </div>

          {/* ── Right: Search + Image Grid ── */}
          <div className="flex-1 flex flex-col min-w-0">
            {/* Search bar + back button */}
            <div className="flex items-center gap-2 px-4 py-2.5 border-b border-[var(--db-border)] shrink-0">
              {viewMode === 'folder' && (
                <button onClick={handleBackToDrive} className="p-1 rounded hover:bg-[var(--db-surface2)] text-[var(--db-text3)]" title="Back to drive">
                  <ArrowLeft size={14} />
                </button>
              )}
              {viewMode === 'drive' && (
                <button onClick={handleBackToRoot} className="p-1 rounded hover:bg-[var(--db-surface2)] text-[var(--db-text3)]" title="Back to root">
                  <ArrowLeft size={14} />
                </button>
              )}
              <div className="relative flex-1">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--db-text3)]" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search images..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-[var(--db-surface2)] border border-[var(--db-border)] rounded-lg text-[var(--db-text)] placeholder:text-[var(--db-text3)] focus:outline-none focus:border-[var(--db-accent)]"
                />
              </div>
            </div>

            {/* Image grid */}
            <div className="flex-1 overflow-y-auto p-3">
              {loading ? (
                <div className="flex items-center justify-center h-full">
                  <Loader2 size={22} className="animate-spin text-[var(--db-accent)]" />
                </div>
              ) : filteredAssets.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-[var(--db-text3)]">
                  <ImageIcon size={28} className="mb-2 opacity-50" />
                  <p className="text-xs">No images found</p>
                  {viewMode !== 'root' && <p className="text-[10px] mt-1">Try a different location</p>}
                </div>
              ) : (
                <div className="grid grid-cols-4 gap-2">
                  {filteredAssets.map((asset) => (
                    <button
                      key={asset.id}
                      onClick={() => handleSelectAsset(asset)}
                      className={cn(
                        "relative aspect-square rounded-lg overflow-hidden border-2 transition-all group",
                        selectedId === asset.id
                          ? "border-[var(--db-accent)] ring-2 ring-[var(--db-accent)]/30"
                          : "border-transparent hover:border-[var(--db-border2)]"
                      )}
                    >
                      {asset.thumbnailUrl || asset.url ? (
                        <img
                          src={asset.thumbnailUrl || asset.url}
                          alt={asset.name}
                          className="w-full h-full object-cover"
                          crossOrigin="anonymous"
                        />
                      ) : (
                        <div className="w-full h-full bg-[var(--db-surface2)] flex items-center justify-center">
                          <ImageIcon size={18} className="text-[var(--db-text3)]" />
                        </div>
                      )}
                      {selectedId === asset.id && (
                        <div className="absolute inset-0 bg-[var(--db-accent)]/20 flex items-center justify-center">
                          <div className="w-5 h-5 rounded-full bg-[var(--db-accent)] flex items-center justify-center">
                            <Check size={12} className="text-white" />
                          </div>
                        </div>
                      )}
                      <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/60 to-transparent px-2 py-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <span className="text-[10px] text-white truncate block">{asset.name}</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* ── Resize panel ── */}
          {selectedId && (
            <div className="w-[180px] border-l border-[var(--db-border)] p-3 space-y-3 shrink-0">
              <h3 className="text-[10px] font-bold uppercase tracking-wider text-[var(--db-text3)]">Resize</h3>
              <div className="space-y-1.5">
                <label className="text-[10px] text-[var(--db-text3)]">Width</label>
                <input type="number" value={resizeWidth} onChange={(e) => handleWidthChange(Number(e.target.value))}
                  className="w-full px-2 py-1 text-xs bg-[var(--db-surface2)] border border-[var(--db-border)] rounded-md text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]" />
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] text-[var(--db-text3)]">Height</label>
                <input type="number" value={resizeHeight} onChange={(e) => handleHeightChange(Number(e.target.value))}
                  className="w-full px-2 py-1 text-xs bg-[var(--db-surface2)] border border-[var(--db-border)] rounded-md text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]" />
              </div>
              <label className="flex items-center gap-1.5 text-[10px] text-[var(--db-text3)]">
                <input type="checkbox" checked={maintainAspect} onChange={(e) => setMaintainAspect(e.target.checked)} className="rounded" />
                Lock ratio
              </label>
              <div className="space-y-1.5">
                <label className="text-[10px] text-[var(--db-text3)]">Quality: {quality}%</label>
                <input type="range" min={10} max={100} value={quality} onChange={(e) => setQuality(Number(e.target.value))} className="w-full" />
              </div>
            </div>
          )}
        </div>

        {/* ── Footer ── */}
        <div className="flex items-center justify-between px-5 py-3 border-t border-[var(--db-border)] shrink-0">
          <p className="text-[11px] text-[var(--db-text3)]">
            {selectedId ? `${filteredAssets.find(a => a.id === selectedId)?.name || 'Selected'}` : `${filteredAssets.length} images`}
          </p>
          <div className="flex items-center gap-2">
            <button onClick={onClose}
              className="px-3 py-1.5 text-xs rounded-lg bg-[var(--db-surface2)] text-[var(--db-text2)] hover:bg-[var(--db-surface3)] transition-colors">
              Cancel
            </button>
            <button disabled={!selectedId} onClick={handleInsert}
              className={cn(
                "px-3 py-1.5 text-xs rounded-lg font-semibold transition-all",
                selectedId ? "bg-[var(--db-accent)] text-white hover:opacity-90" : "bg-[var(--db-surface3)] text-[var(--db-text3)] cursor-not-allowed"
              )}>
              Insert Image
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
