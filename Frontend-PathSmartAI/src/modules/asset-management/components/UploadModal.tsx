import React, { useState, useEffect, useRef } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Upload, X, FileText, CheckCircle2, AlertCircle, RefreshCw,
  HardDrive, FolderOpen, Loader2, File, Image, Video, FileArchive, FileAudio,
  Globe
} from 'lucide-react';
import { useAssetManagement } from '../store/assetManagementStore';
import { useFolderOptions } from './useFolderOptions';
import { toast } from 'sonner';

type UploadLocation = 'root' | 'drive' | 'folder';

interface UploadingFile {
  id: string;
  file: File;
  previewUrl?: string;
  assetName?: string;
  progress: number;
  status: 'uploading' | 'completed' | 'failed' | 'queued' | 'cancelled';
  error?: string;
}

const MB = 1024 * 1024;
const MAX_FILE_SIZE = 500 * MB;

const UNSUPPORTED_FORMATS = ['exe', 'bat', 'cmd', 'sh', 'msi', 'dll', 'so', 'dmg', 'apk', 'deb', 'rpm', 'scr'];

function getExt(fileName: string): string {
  return (fileName.split('.').pop() || '').toLowerCase();
}

function getFileIcon(fileName: string) {
  const ext = getExt(fileName);
  if (['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp'].includes(ext)) return Image;
  if (['mp4', 'mov', 'webm', 'avi', 'mkv'].includes(ext)) return Video;
  if (ext === 'pdf') return FileText;
  if (['docx', 'doc', 'xlsx', 'xls', 'csv'].includes(ext)) return FileText;
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) return FileArchive;
  if (['mp3', 'wav', 'aac', 'flac'].includes(ext)) return FileAudio;
  return File;
}

const LOCATIONS: Array<{ id: UploadLocation; label: string; icon: React.ElementType }> = [
  { id: 'root', label: 'Root', icon: Globe },
  { id: 'drive', label: 'Drive', icon: HardDrive },
  { id: 'folder', label: 'Folder', icon: FolderOpen },
];

export const UploadModal: React.FC = () => {
  const {
    showUploadModal, toggleShowUploadModal,
    currentDrive, drives, rootFolders, rootFoldersLoading,
    selectedProductId, uploadFiles, refreshAfterUpload,
    fetchDrives, fetchRootFolders, createFolder,
  } = useAssetManagement();

  const [files, setFiles] = useState<UploadingFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  // Upload location controls the visible fields
  const [location, setLocation] = useState<UploadLocation>('root');
  const [selectedDriveId, setSelectedDriveId] = useState('');
  const [selectedFolderId, setSelectedFolderId] = useState('');
  const [assetName, setAssetName] = useState('');
  const [description, setDescription] = useState('');

  // Per-field "touched" flags drive inline validation messages
  const [assetNameTouched, setAssetNameTouched] = useState(false);
  const [driveTouched, setDriveTouched] = useState(false);
  const [folderTouched, setFolderTouched] = useState(false);
  const [filesTouched, setFilesTouched] = useState(false);

  const filesRef = useRef<UploadingFile[]>([]);
  const [batchActive, setBatchActive] = useState(false);
  const [newFolder, setNewFolder] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);
  const replaceTargetRef = useRef<string | null>(null);
  const refreshTargetRef = useRef<{ location?: 'root' | 'drive' | 'folder'; driveId?: string | null; folderId?: string | null } | null>(null);

  useEffect(() => {
    filesRef.current = files;
  }, [files]);

  const uploading = batchActive || creatingFolder;

  // Reset everything when the modal is closed
  const resetState = () => {
    filesRef.current.forEach(f => f.previewUrl && URL.revokeObjectURL(f.previewUrl));
    setFiles([]);
    setNewFolder('');
    setLocation('root');
    setSelectedDriveId('');
    setSelectedFolderId('');
    setAssetName('');
    setDescription('');
    setAssetNameTouched(false);
    setDriveTouched(false);
    setFolderTouched(false);
    setFilesTouched(false);

    refreshTargetRef.current = null;
  };

  // Initialize drive selection from context (only until the user picks one)
  useEffect(() => {
    if (location === 'root') return;
    if (selectedDriveId) return; // preserve the user's selection
    if (currentDrive) {
      setSelectedDriveId(currentDrive.id);
    } else if (drives.length > 0) {
      setSelectedDriveId(drives[0].id);
    }
  }, [currentDrive, drives, showUploadModal, location, selectedDriveId]);

  // Lazily load drives when the modal opens so the Drive dropdown is populated.
  useEffect(() => {
    if (showUploadModal && drives.length === 0) {
      fetchDrives();
    }
  }, [showUploadModal, drives.length, fetchDrives]);

  // Lazily load root folders when the Folder location is active.
  useEffect(() => {
    if (showUploadModal && location === 'folder') void fetchRootFolders();
  }, [showUploadModal, location, fetchRootFolders]);

  // Drive that scopes the folder dropdown for the Drive location
  const folderDriveId = location === 'drive' ? selectedDriveId : '';

  // Load ALL folders for the selected drive (indented tree). Changing the drive
  // reloads the list; the selection is cleared in the effect below.
  const { options: folderOptions, tree: folderTree, loading: loadingFolders, loaded: folderLoaded, error: folderError, reload: reloadFolders } = useFolderOptions(
    location === 'drive' ? folderDriveId || undefined : undefined,
    location === 'drive' && !!folderDriveId
  );

  // Clear the folder selection whenever the drive changes (Drive location) so a
  // folder from a previous drive can't leak into the payload.
  useEffect(() => {
    if (location !== 'drive') return;
    setSelectedFolderId('');
  }, [location, selectedDriveId]);

  // Folder location lists only ROOT folders; drop any selection that no longer exists.
  useEffect(() => {
    if (location !== 'folder') return;
    if (selectedFolderId && !rootFolders.some(f => f.folder_id === selectedFolderId)) {
      setSelectedFolderId('');
    }
  }, [location, rootFolders, selectedFolderId]);

  // ── Validation ──
  const validationReason = (): string | null => {
    if (!assetName.trim()) return 'Asset name is required';
    if (location === 'drive') {
      if (!selectedDriveId) return 'Drive is required';
      if (!selectedFolderId) return 'Folder is required';
    }
    if (location === 'folder' && !selectedFolderId) return 'Folder is required';
    return null;
  };

  const queuedCount = files.filter(f => f.status === 'queued').length;
  const canUpload = queuedCount > 0 && !validationReason() && !uploading;

  // ── Path display ──
  const selectedDriveName = drives.find(d => d.id === selectedDriveId)?.name || '';
  const selectedFolderName = location === 'folder'
    ? (rootFolders.find(f => f.folder_id === selectedFolderId)?.folder_name || '')
    : (folderOptions.find(f => f.folder_id === selectedFolderId)?.folder_name || '');

  // Small side label showing where the upload will land.
  const targetLabel = location === 'root'
    ? 'Workspace Root'
    : location === 'drive'
      ? (selectedFolderName ? `${selectedDriveName} / ${selectedFolderName}` : selectedDriveName || 'Select drive')
      : (selectedFolderName ? `Root / ${selectedFolderName}` : 'Select folder');

  // ── File operations ──
  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); setIsDragging(true); };
  const handleDragLeave = () => setIsDragging(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files.length > 0) {
      addFiles(Array.from(e.dataTransfer.files));
    } else {
      setFilesTouched(true);
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.length) addFiles(Array.from(e.target.files));
    e.target.value = '';
  };

  const addFiles = (selectedFiles: File[]) => {
    if (uploading) return;
    setFilesTouched(true);
    const newFiles: UploadingFile[] = selectedFiles.map(file => {
      const ext = getExt(file.name);
      const isUnsupported = UNSUPPORTED_FORMATS.includes(ext);
      const isTooBig = file.size > MAX_FILE_SIZE;
      let reason = '';
      if (isUnsupported) reason = 'File type not supported';
      else if (isTooBig) reason = `File exceeds ${MAX_FILE_SIZE / MB}MB limit`;

      return {
        id: `file-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        file,
        previewUrl: /^image\//.test(file.type) ? URL.createObjectURL(file) : undefined,
        progress: 0,
        status: reason ? 'failed' as const : 'queued' as const,
        error: reason || undefined,
      };
    });

    setFiles(prev => [...prev, ...newFiles]);
    setAssetName(prev => {
      if (prev.trim()) return prev;
      const first = selectedFiles[0];
      return first ? first.name.replace(/\.[^/.]+$/, '') : prev;
    });
  };

  const removeFile = (id: string) => {
    setFiles(prev => {
      const target = prev.find(f => f.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter(f => f.id !== id);
    });
  };

  const handleReplaceInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetId = replaceTargetRef.current;
    e.target.value = '';
    replaceTargetRef.current = null;
    if (!file || !targetId) return;

    const ext = getExt(file.name);
    const isUnsupported = UNSUPPORTED_FORMATS.includes(ext);
    const isTooBig = file.size > MAX_FILE_SIZE;
    let reason = '';
    if (isUnsupported) reason = 'File type not supported';
    else if (isTooBig) reason = `File exceeds ${MAX_FILE_SIZE / MB}MB limit`;

    setFiles(prev => prev.map(f => {
      if (f.id !== targetId) return f;
      if (f.previewUrl) URL.revokeObjectURL(f.previewUrl);
      return {
        ...f,
        file,
        previewUrl: /^image\//.test(file.type) ? URL.createObjectURL(file) : undefined,
        progress: 0,
        status: reason ? 'failed' as const : 'queued' as const,
        error: reason || undefined,
      };
    }));
  };

  const replaceFile = (id: string) => {
    if (uploading) return;
    replaceTargetRef.current = id;
    document.getElementById('replaceFileInput')?.click();
  };

  // ── Upload ──
  const startUpload = async (fileItem: UploadingFile, index: number) => {

    // Asset Name maps to the backend's per-file assetName.
    // First file uses the field as-is; extras get a numeric suffix.
    const baseName = assetName.trim();
    const resolvedName = fileItem.assetName || (index === 0 ? baseName : `${baseName} (${index + 1})`);

    setFiles(prev => prev.map(f => f.id === fileItem.id ? { ...f, assetName: resolvedName, status: 'uploading', progress: 0 } : f));

    const formData = new FormData();
    formData.append('file', fileItem.file);
    if (selectedProductId) formData.append('productId', selectedProductId);
    formData.append('assetName', resolvedName);
    if (description.trim()) formData.append('assetDescription', description.trim());
    // workspaceId / createdBy are appended inside the store's uploadFiles.

    let refreshTarget: { location: 'root' | 'drive' | 'folder'; driveId?: string | null; folderId?: string | null };

    if (location === 'drive') {
      formData.append('driveId', selectedDriveId);
      formData.append('folderId', selectedFolderId);
      refreshTarget = { location: 'drive', driveId: selectedDriveId, folderId: selectedFolderId };
    } else if (location === 'folder') {
      // Folder location targets a ROOT folder (drive_id NULL): only folderId is sent.
      formData.append('folderId', selectedFolderId);
      refreshTarget = { location: 'folder', folderId: selectedFolderId };
    } else {
      // Root: no driveId / folderId appended → uploads directly to root.
      refreshTarget = { location: 'root' };
    }
    refreshTargetRef.current = refreshTarget;

    try {
      await uploadFiles(formData, (percent) => {
        setFiles(prev => prev.map(f => f.id === fileItem.id ? { ...f, progress: percent } : f));
      });
      setFiles(prev => prev.map(f => f.id === fileItem.id ? { ...f, progress: 100, status: 'completed' } : f));
      return true;
    } catch (err: any) {
      setFiles(prev => prev.map(f => f.id === fileItem.id ? { ...f, status: 'failed', error: err?.message || 'Upload failed' } : f));
      return false;
    }
  };

  const runBatch = async (batch: UploadingFile[]) => {
    if (uploading || !batch.length || validationReason()) return;
    setBatchActive(true);
    try {
      const results = await Promise.all(batch.map(startUpload));
      const completed = results.filter(Boolean).length;
      const failed = batch.length - completed;
      if (completed) await refreshAfterUpload(refreshTargetRef.current);
      if (failed) toast.error(failed + ' upload(s) failed. Retry from the queue.');
      else if (files.every(f => f.status === 'completed' || batch.includes(f))) {
        toast.success(completed + (completed === 1 ? ' file uploaded' : ' files uploaded'));
        resetState();
        toggleShowUploadModal();
      }
    } finally { setBatchActive(false); }
  };
  const uploadAll = () => runBatch(files.filter(f => f.status === 'queued'));
  const retryUpload = (id: string) => runBatch(files.filter(f => f.id === id && f.status === 'failed'));

  const addFolder = async () => {
    if (!newFolder.trim() || uploading) return;
    setCreatingFolder(true);
    try {
      const drive = location === 'drive' ? selectedDriveId : null;
      const id = await createFolder(newFolder.trim(), drive, null);
      if (!id) return;
      if (drive) await reloadFolders(drive);
      setSelectedFolderId(id);
      setFolderTouched(false);
      setNewFolder('');
    } finally { setCreatingFolder(false); }
  };

  return (
    <Dialog open={showUploadModal} onOpenChange={(open) => { if (!open && !uploading) { toggleShowUploadModal(); resetState(); } }}>
      <DialogContent className="w-[calc(100%_-_2rem)] sm:max-w-[560px] max-h-[92dvh] !flex flex-col overflow-hidden bg-[var(--db-surface)] border-[var(--db-border)] text-[var(--db-text)]">
        <DialogHeader>
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-xl bg-[var(--db-accent)]/10 flex items-center justify-center">
              <Upload size={20} className="text-[var(--db-accent)]" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold text-[var(--db-text)]">Upload Assets</DialogTitle>
              <DialogDescription className="text-xs text-[var(--db-text2)]">
                Choose where to upload, then add files to get started
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 min-h-0 overflow-y-auto overscroll-contain pr-2">
          {/* ── Upload Location ── */}
          <div className="p-3 bg-[var(--db-surface2)]/40 rounded-xl border border-[var(--db-border)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[10px] font-bold text-[var(--db-text3)] uppercase tracking-wider">
                <HardDrive size={12} />
                Upload Location <span className="text-[var(--db-red)]">*</span>
              </div>
              <span className="text-[10px] font-medium text-[var(--db-text2)] truncate">{targetLabel}</span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {LOCATIONS.map((opt) => {
                const isActive = location === opt.id;
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={uploading}
                    onClick={() => { setLocation(opt.id); setSelectedFolderId(''); setNewFolder(''); setFolderTouched(false); }}
                    className={`flex items-center justify-center gap-2 px-2 py-2.5 rounded-lg border text-xs font-medium transition-all disabled:opacity-50 ${
                      isActive
                        ? 'border-[var(--db-accent)] bg-[var(--db-accent)]/10 text-[var(--db-accent)]'
                        : 'border-[var(--db-border)] bg-[var(--db-surface2)] text-[var(--db-text2)] hover:border-[var(--db-border2)]'
                    }`}
                  >
                    <Icon size={13} />
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {/* Root hint */}
            {location === 'root' && (
              <p className="text-[11px] text-[var(--db-text3)] leading-relaxed">
                Files upload directly to the workspace root without a drive or folder.
              </p>
            )}

            {/* Drive selector — Drive location only */}
            {location === 'drive' && (
              <div className="space-y-1">
                <Label htmlFor="uploadDrive" className="text-xs font-semibold text-[var(--db-text2)]">
                  Drive <span className="text-[var(--db-red)]">*</span>
                </Label>
                <select
                  id="uploadDrive"
                  value={selectedDriveId}
                  onChange={(e) => setSelectedDriveId(e.target.value)}
                  onBlur={() => setDriveTouched(true)}
                  disabled={uploading}
                  className="w-full bg-[var(--db-surface2)] border border-[var(--db-border)] text-[var(--db-text)] text-xs h-9 rounded-md px-2 outline-none focus:border-[var(--db-accent)]/50 disabled:opacity-50"
                >
                  <option value="" disabled>-- Select Drive --</option>
                  {drives.map(d => (
                    <option key={d.id || d.drive_id} value={d.id || d.drive_id}>
                      {d.name}
                    </option>
                  ))}
                </select>
                {driveTouched && !selectedDriveId && (
                  <p className="text-[10px] text-[var(--db-red)] flex items-center gap-1">
                    <AlertCircle size={10} /> Drive is required.
                  </p>
                )}
                {drives.length === 0 && (
                  <p className="text-[10px] text-[var(--db-text3)]">No drives available. Create a drive first.</p>
                )}
              </div>
            )}

            {/* Folder selector — Drive (required, drive folders) & Folder (required, root folders only) */}
            {location !== 'root' && (location === 'drive' ? !!selectedDriveId : true) && (
              <div className="space-y-1">
                <Label htmlFor="uploadFolder" className="text-xs font-semibold text-[var(--db-text2)]">
                  Folder <span className="text-[var(--db-red)]">*</span>
                </Label>

                <div className="relative">
                  <select
                    id="uploadFolder"
                    value={selectedFolderId}
                    onChange={(e) => setSelectedFolderId(e.target.value)}
                    onBlur={() => setFolderTouched(true)}
                    disabled={uploading || (location === 'drive' ? !folderDriveId || loadingFolders : rootFoldersLoading)}
                    className="w-full bg-[var(--db-surface2)] border border-[var(--db-border)] text-[var(--db-text)] text-xs h-9 rounded-md px-2 outline-none focus:border-[var(--db-accent)]/50 disabled:opacity-50"
                  >
                    <option value="">
                      {(location === 'drive' ? loadingFolders : rootFoldersLoading) ? 'Loading folders...' : '-- Select Folder --'}
                    </option>
                    {location === 'drive'
                      ? folderTree.map(f => (
                          <option key={f.id} value={f.id}>
                            {'  '.repeat(f.indent)}📂 {f.name}
                          </option>
                        ))
                      : rootFolders.map(f => (
                          <option key={f.folder_id} value={f.folder_id}>
                            📂 {f.folder_name}
                          </option>
                        ))}
                  </select>
                  {(location === 'drive' ? loadingFolders : rootFoldersLoading) && (
                    <div className="absolute right-2 top-1/2 -translate-y-1/2">
                      <Loader2 size={12} className="animate-spin text-[var(--db-text3)]" />
                    </div>
                  )}
                </div>

                {location === 'drive' && folderError && !loadingFolders && (
                  <p className="text-[10px] text-[var(--db-red)] flex items-center gap-1">
                    <AlertCircle size={10} /> {folderError}
                  </p>
                )}
                {location === 'drive' && !folderError && folderLoaded && !loadingFolders && folderTree.length === 0 && (
                  <p className="text-[10px] text-[var(--db-text3)]">Create a folder below to upload to this drive.</p>
                )}
                {location === 'folder' && rootFolders.length === 0 && !rootFoldersLoading && (
                  <p className="text-[10px] text-[var(--db-text3)]">
                    Create a workspace folder below.
                  </p>
                )}
                <div className="flex gap-2 pt-1">
                  <Input aria-label="New folder name" placeholder="New folder name" value={newFolder}
                    maxLength={100} disabled={uploading} onChange={e=>setNewFolder(e.target.value)}
                    onKeyDown={e=>{ if (e.key === 'Enter') {e.preventDefault(); void addFolder();} }} />
                  <Button type="button" variant="outline" disabled={!newFolder.trim() || uploading} onClick={addFolder}>
                    {creatingFolder ? 'Creating…' : 'Create folder'}
                  </Button>
                </div>
                {folderTouched && !selectedFolderId && (location === 'drive' ? folderTree.length > 0 : rootFolders.length > 0) && (
                  <p className="text-[10px] text-[var(--db-red)] flex items-center gap-1">
                    <AlertCircle size={10} /> Folder is required.
                  </p>
                )}
              </div>
            )}

          </div>

          {/* ── Asset Name ── */}
          <div className="space-y-1">
            <Label htmlFor="assetName" className="text-xs font-semibold text-[var(--db-text2)]">
              Asset Name <span className="text-[var(--db-red)]">*</span>
            </Label>
            <Input
              id="assetName"
              value={assetName}
              onChange={(e) => setAssetName(e.target.value)}
              onBlur={() => setAssetNameTouched(true)}
              disabled={uploading}
              placeholder="e.g. Marketing Q3 Assets"
              className="bg-[var(--db-surface2)] border-[var(--db-border)] text-[var(--db-text)] text-xs h-9 px-2.5 rounded-md"
            />
            {assetNameTouched && !assetName.trim() && (
              <p className="text-[10px] text-[var(--db-red)] flex items-center gap-1">
                <AlertCircle size={10} /> Asset name is required.
              </p>
            )}
            {files.length > 1 && assetName.trim() && (
              <p className="text-[10px] text-[var(--db-text3)]">
                Multiple files will be saved as "{assetName.trim()}", "{assetName.trim()} (2)", etc.
              </p>
            )}
          </div>

          {/* ── Asset Description ── */}
          <div className="space-y-1">
            <Label htmlFor="assetDescription" className="text-xs font-semibold text-[var(--db-text2)]">
              Asset Description
            </Label>
            <Textarea
              id="assetDescription"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={uploading}
              placeholder="Optional description for the uploaded files"
              className="bg-[var(--db-surface2)] border-[var(--db-border)] text-[var(--db-text)] text-xs resize-none"
              rows={2}
            />
          </div>

          {/* ── Drop Zone ── */}
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => { if (!uploading) document.getElementById('fileInput')?.click(); }}
            className={`border-2 border-dashed rounded-xl p-8 text-center transition-all ${
              uploading ? 'opacity-50 pointer-events-none cursor-not-allowed' : 'cursor-pointer'
            } ${
              isDragging
                ? 'border-[var(--db-accent)] bg-[var(--db-accent)]/5'
                : 'border-[var(--db-border)] bg-[var(--db-surface2)] hover:border-[var(--db-accent)]/50'
            }`}
          >
            <input id="fileInput" type="file" multiple className="hidden" onChange={handleFileInput} />
            <input id="replaceFileInput" type="file" className="hidden" onChange={handleReplaceInput} />
            <Upload size={34} className="mx-auto mb-2.5 text-[var(--db-text3)]" />
            <p className="text-sm font-semibold text-[var(--db-text)]">
              {uploading ? 'Uploading...' : 'Drop files here or click to browse'}
            </p>
            <p className="text-[10px] text-[var(--db-text3)] mt-1">
              Max {MAX_FILE_SIZE / MB}MB per file. Supports images, videos, PDFs, documents, archives, audio.
            </p>
          </div>
          {filesTouched && files.length === 0 && (
            <p className="text-[10px] text-[var(--db-red)] flex items-center gap-1">
              <AlertCircle size={10} /> Add at least one file to upload.
            </p>
          )}

          {/* ── File Queue ── */}
          {files.length > 0 && (
            <div className="max-h-52 overflow-y-auto space-y-2 pr-1 scrollbar-thin">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider">
                  Upload Queue ({files.length})
                </p>
                {queuedCount > 0 && (
                  <span className="text-[10px] text-[var(--db-text3)]">{queuedCount} ready to upload</span>
                )}
              </div>
              {files.map((file) => {
                const FileIcon = getFileIcon(file.file.name);
                return (
                  <div
                    key={file.id}
                    className="flex flex-col gap-1.5 p-2.5 bg-[var(--db-surface2)] rounded-lg border border-[var(--db-border)]"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        {file.previewUrl ? (
                          <img
                            src={file.previewUrl}
                            alt={file.file.name}
                            className="w-8 h-8 rounded-md object-cover border border-[var(--db-border)] shrink-0"
                          />
                        ) : (
                          <FileIcon size={16} className="text-[var(--db-text3)] shrink-0" />
                        )}
                        <span className="font-medium text-[var(--db-text)] truncate max-w-[180px]" title={file.file.name}>
                          {file.file.name}
                        </span>
                        <span className="text-[10px] text-[var(--db-text3)] shrink-0">
                          {file.file.size < 1048576 ? (file.file.size / 1024).toFixed(1) + ' KB' : (file.file.size / 1048576).toFixed(1) + ' MB'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {!uploading && file.status !== 'completed' && (
                          <button onClick={() => replaceFile(file.id)}
                            className="text-[10px] text-[var(--db-blue)] hover:text-blue-400 font-semibold uppercase">Replace</button>
                        )}
                        {file.status === 'uploading' && (
                          <button onClick={() => removeFile(file.id)}
                            className="text-[10px] text-[var(--db-red)] hover:text-red-400 font-semibold uppercase">Cancel</button>
                        )}
                        {file.status === 'failed' && (
                          <div className="flex items-center gap-1">
                            <button onClick={() => retryUpload(file.id)}
                              className="p-1 bg-[var(--db-blue)]/10 text-[var(--db-blue)] rounded hover:bg-[var(--db-blue)]/20" title="Retry">
                              <RefreshCw size={10} />
                            </button>
                            <button onClick={() => removeFile(file.id)}
                              className="p-1 hover:bg-[var(--db-surface3)] rounded text-[var(--db-text3)]"><X size={10} /></button>
                          </div>
                        )}
                        {file.status === 'completed' && <CheckCircle2 size={14} className="text-[var(--db-green)]" />}
                        {file.status === 'queued' && <span className="text-[10px] text-[var(--db-text2)]">Queued</span>}
                      </div>
                    </div>

                    {file.status === 'uploading' && (
                      <div className="flex items-center gap-2">
                        <Progress value={file.progress} className="h-1.5 flex-1 bg-[var(--db-surface3)]" />
                        <span className="text-[10px] text-[var(--db-text2)] font-semibold w-8 text-right">{file.progress}%</span>
                      </div>
                    )}
                    {file.status === 'failed' && file.error && (
                      <span className="text-[10px] text-[var(--db-red)] flex items-center gap-1">
                        <AlertCircle size={10} /> {file.error}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <DialogFooter className="mt-2 shrink-0 flex items-center gap-2">
          <Button
            onClick={uploadAll}
            disabled={!canUpload}
            className="bg-[var(--db-accent)] text-[var(--db-bg)] hover:opacity-90 text-xs h-9"
          >
            {uploading ? (
              <span className="flex items-center gap-1.5"><Loader2 size={13} className="animate-spin" /> Uploading...</span>
            ) : (
              `Upload${queuedCount > 0 ? ` ${queuedCount} file${queuedCount > 1 ? 's' : ''}` : ''}`
            )}
          </Button>
          <Button
            variant="outline"
            onClick={() => { toggleShowUploadModal(); resetState(); }}
            disabled={uploading}
            className="border-[var(--db-border)] text-[var(--db-text)] hover:bg-[var(--db-surface2)] text-xs h-9"
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
