import React, { useState, useEffect } from 'react';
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
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useAssetManagement } from '../store/assetManagementStore';
import { useFolderOptions } from './useFolderOptions';
import { FolderPlus, FolderOpen, HardDrive, Loader2, ChevronRight, AlertCircle, Globe } from 'lucide-react';

type FolderLocation = 'root' | 'drive';

export const CreateFolderModal: React.FC = () => {
  const {
    showCreateFolderModal, toggleShowCreateFolderModal,
    createFolder, currentDrive,
    drives, fetchDrives, loading,
  } = useAssetManagement();

  const [folderLocation, setFolderLocation] = useState<FolderLocation>('root');
  const [name, setName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [description, setDescription] = useState('');
  const [selectedDriveId, setSelectedDriveId] = useState('');
  const [selectedParentFolderId, setSelectedParentFolderId] = useState('root');
  const [driveTouched, setDriveTouched] = useState(false);
  const [error, setError] = useState('');
  const [drivesLoading, setDrivesLoading] = useState(false);

  // Reset form when modal opens; default location from context
  useEffect(() => {
    if (showCreateFolderModal) {
      setFolderLocation(currentDrive ? 'drive' : 'root');
      setSelectedParentFolderId('root');
      setDriveTouched(false);
      setError('');
    }
  }, [showCreateFolderModal, currentDrive]);

  // Initialize drive selection from context (drive folder mode)
  useEffect(() => {
    if (folderLocation !== 'drive' || !showCreateFolderModal) return;
    if (selectedDriveId) return; // preserve the user's selection
    if (currentDrive) {
      setSelectedDriveId(currentDrive.id);
    } else if (drives.length > 0) {
      setSelectedDriveId(drives[0].id);
    }
  }, [folderLocation, showCreateFolderModal, currentDrive, drives, selectedDriveId]);

  // Load drives when the modal opens into drive mode and none are loaded yet
  useEffect(() => {
    if (folderLocation !== 'drive' || !showCreateFolderModal) return;
    if (drives.length > 0) return;
    setDrivesLoading(true);
    fetchDrives().finally(() => setDrivesLoading(false));
  }, [folderLocation, showCreateFolderModal, drives.length, fetchDrives]);

  // Folder options for the selected drive (reloads automatically on drive change)
  const { options: folderOptions, tree: folderTree, loading: loadingFolders, error: folderError } = useFolderOptions(
    folderLocation === 'drive' ? selectedDriveId : undefined,
    folderLocation === 'drive' && !!selectedDriveId
  );

  // ── Validation ──
  const trimmedName = name.trim();
  const nameRequiredError = nameTouched && !trimmedName;
  const driveRequiredError = driveTouched && folderLocation === 'drive' && !selectedDriveId;

  const parentKey = folderLocation === 'drive'
    ? (selectedParentFolderId === 'root' ? null : selectedParentFolderId)
    : null;

  // Duplicate folder name within the same location (same parent in the selected drive)
  const isDuplicateFolder = folderLocation === 'drive'
    && !!trimmedName
    && !!selectedDriveId
    && folderOptions.some(f =>
        (f.parent_folder_id || null) === parentKey &&
        (f.folder_name || '').toLowerCase() === trimmedName.toLowerCase()
      );

  const canSubmit = !loading
    && !!trimmedName
    && !isDuplicateFolder
    && (folderLocation === 'root' || !!selectedDriveId);

  const resetForm = () => {
    setName('');
    setNameTouched(false);
    setDescription('');
    setSelectedDriveId('');
    setSelectedParentFolderId('root');
    setDriveTouched(false);
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setError('');

    try {
      if (folderLocation === 'root') {
        // Root folder: no drive, no parent → created directly under Root
        await createFolder(trimmedName, null, null, description.trim() || null);
      } else {
        if (!selectedDriveId) return;
        const parentId = selectedParentFolderId === 'root' ? null : selectedParentFolderId;
        await createFolder(trimmedName, selectedDriveId, parentId, description.trim() || null);
      }
      toggleShowCreateFolderModal();
      resetForm();
    } catch (err: any) {
      setError(err?.message || 'Failed to create folder');
    }
  };

  const handleClose = () => {
    if (loading) return;
    toggleShowCreateFolderModal();
    resetForm();
  };

  const selectedDriveName = drives.find(d => d.id === selectedDriveId || d.drive_id === selectedDriveId)?.name || '';
  const selectedFolderName = selectedParentFolderId === 'root'
    ? 'Drive Root'
    : folderOptions.find(f => f.folder_id === selectedParentFolderId)?.folder_name || '';

  return (
    <Dialog open={showCreateFolderModal} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[460px] bg-[var(--db-surface)] border-[var(--db-border)] text-[var(--db-text)]">
        <DialogHeader>
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-xl bg-[var(--db-blue)]/10 flex items-center justify-center">
              <FolderPlus size={20} className="text-[var(--db-blue)]" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold text-[var(--db-text)]">Create New Folder</DialogTitle>
              <DialogDescription className="text-xs text-[var(--db-text2)]">
                Create a folder to organize your assets
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Folder Location */}
          <div className="p-3 bg-[var(--db-surface2)]/40 rounded-xl border border-[var(--db-border)] space-y-3">
            <div className="flex items-center gap-1.5 text-[10px] font-bold text-[var(--db-text3)] uppercase tracking-wider">
              <FolderOpen size={12} />
              Folder Location <span className="text-[var(--db-red)]">*</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setFolderLocation('root')}
                className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border text-xs font-medium transition-all ${
                  folderLocation === 'root'
                    ? 'border-[var(--db-accent)] bg-[var(--db-accent)]/10 text-[var(--db-accent)]'
                    : 'border-[var(--db-border)] bg-[var(--db-surface2)] text-[var(--db-text2)] hover:border-[var(--db-border2)]'
                }`}
              >
                <Globe size={13} />
                Root Folder
              </button>
              <button
                type="button"
                onClick={() => setFolderLocation('drive')}
                className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border text-xs font-medium transition-all ${
                  folderLocation === 'drive'
                    ? 'border-[var(--db-accent)] bg-[var(--db-accent)]/10 text-[var(--db-accent)]'
                    : 'border-[var(--db-border)] bg-[var(--db-surface2)] text-[var(--db-text2)] hover:border-[var(--db-border2)]'
                }`}
              >
                <HardDrive size={13} />
                Drive Folder
              </button>
            </div>

            {/* Location Path Indicator */}
            <div className="flex items-center gap-1.5 text-[11px] px-2.5 py-1.5 bg-[var(--db-surface)]/60 rounded-lg border border-[var(--db-border)] text-[var(--db-text2)] flex-wrap">
              {folderLocation === 'root' ? (
                <>
                  <Globe size={11} className="text-[var(--db-accent)]" />
                  <span className="font-medium text-[var(--db-text)]">Root</span>
                </>
              ) : (
                <>
                  <HardDrive size={11} className="text-[var(--db-accent)]" />
                  <span className="font-medium text-[var(--db-text)]">{selectedDriveName || 'Select a drive'}</span>
                  {(selectedFolderName && selectedFolderName !== 'Drive Root') && (
                    <>
                      <ChevronRight size={9} className="text-[var(--db-text3)]" />
                      <FolderOpen size={11} className="text-[var(--db-blue)]" />
                      <span className="font-medium text-[var(--db-text)]">{selectedFolderName}</span>
                    </>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Drive Selector - Drive Folder only */}
          {folderLocation === 'drive' && (
            <div className="space-y-1.5">
              <Label htmlFor="driveSelect" className="text-xs font-semibold text-[var(--db-text2)]">
                Drive <span className="text-[var(--db-red)]">*</span>
              </Label>

              {drivesLoading ? (
                <div className="flex items-center gap-2 text-xs text-[var(--db-text3)] px-1 py-2">
                  <Loader2 size={13} className="animate-spin" />
                  Loading drives...
                </div>
              ) : drives.length === 0 ? (
                <div className="text-xs text-[var(--db-text3)] px-1 py-2">
                  No drives available. Create a drive first.
                </div>
              ) : (
                <select
                  id="driveSelect"
                  value={selectedDriveId}
                  onChange={(e) => { setSelectedDriveId(e.target.value); setSelectedParentFolderId('root'); }}
                  onBlur={() => setDriveTouched(true)}
                  className="w-full bg-[var(--db-surface2)] border border-[var(--db-border)] text-[var(--db-text)] text-xs h-9 rounded-md px-2 outline-none focus:border-[var(--db-accent)]/50"
                >
                  <option value="" disabled>-- Select a drive --</option>
                  {drives.map(d => (
                    <option key={d.id || d.drive_id} value={d.id || d.drive_id}>
                      {d.name} ({d.type === 'product' ? 'Product' : 'Personal'})
                    </option>
                  ))}
                </select>
              )}
              {driveRequiredError && (
                <p className="text-[10px] text-[var(--db-red)] flex items-center gap-1">
                  <AlertCircle size={10} /> Drive is required.
                </p>
              )}
            </div>
          )}

          {/* Folder Name */}
          <div className="space-y-1.5">
            <Label htmlFor="folderName" className="text-xs font-semibold text-[var(--db-text2)]">
              Folder Name <span className="text-[var(--db-red)]">*</span>
            </Label>
            <Input
              id="folderName"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => setNameTouched(true)}
              placeholder="e.g. Logos, Marketing Materials, Screenshots"
              className="bg-[var(--db-surface2)] border-[var(--db-border)] text-[var(--db-text)] text-xs h-9"
              autoFocus
            />
            {nameRequiredError && (
              <p className="text-[10px] text-[var(--db-red)] flex items-center gap-1">
                <AlertCircle size={10} /> Folder name is required.
              </p>
            )}
            {isDuplicateFolder && (
              <p className="text-[10px] text-[var(--db-red)] flex items-center gap-1">
                <AlertCircle size={10} /> A folder with this name already exists in this location. Use a unique name.
              </p>
            )}
          </div>

          {/* Folder Description */}
          <div className="space-y-1.5">
            <Label htmlFor="folderDescription" className="text-xs font-semibold text-[var(--db-text2)]">
              Description
            </Label>
            <Textarea
              id="folderDescription"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional description for this folder"
              className="bg-[var(--db-surface2)] border-[var(--db-border)] text-[var(--db-text)] text-xs resize-none"
              rows={2}
            />
          </div>

          {/* Parent Folder Selector - Drive Folder only */}
          {folderLocation === 'drive' && selectedDriveId && (
            <div className="space-y-1.5">
              <Label htmlFor="parentFolderSelect" className="text-xs font-semibold text-[var(--db-text2)]">
                Parent Folder
              </Label>
              <div className="relative">
                <select
                  id="parentFolderSelect"
                  value={selectedParentFolderId}
                  onChange={(e) => setSelectedParentFolderId(e.target.value)}
                  disabled={loadingFolders}
                  className="w-full bg-[var(--db-surface2)] border border-[var(--db-border)] text-[var(--db-text)] text-xs h-9 rounded-md px-2 outline-none focus:border-[var(--db-accent)]/50 disabled:opacity-50"
                >
                  <option value="root">📁 Drive Root (no parent)</option>
                  {folderTree.map(f => (
                    <option key={f.id} value={f.id}>
                      {'  '.repeat(f.indent)}📂 {f.name}
                    </option>
                  ))}
                </select>
                {loadingFolders && (
                  <div className="absolute right-2.5 top-1/2 -translate-y-1/2">
                    <Loader2 size={12} className="animate-spin text-[var(--db-text3)]" />
                  </div>
                )}
              </div>
              <p className="text-[10px] text-[var(--db-text3)]">
                Choose where to create this folder. Select "Drive Root" to create at the top level, or pick a parent folder to create a subfolder.
              </p>
              {!selectedDriveId && (
                <p className="text-[10px] text-[var(--db-red)]">Select a drive first to see available folders</p>
              )}
              {folderError && !loadingFolders && (
                <p className="text-[10px] text-[var(--db-red)] flex items-center gap-1">
                  <AlertCircle size={10} /> {folderError}
                </p>
              )}
              {!folderError && !loadingFolders && folderTree.length === 0 && (
                <p className="text-[10px] text-[var(--db-text3)]">No folders in this drive yet. This folder will be created at the drive root.</p>
              )}
            </div>
          )}

          {error && (
            <div className="p-2.5 bg-red-500/10 border border-red-500/20 rounded-lg text-xs text-[var(--db-red)]">
              {error}
            </div>
          )}

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={handleClose}
              disabled={loading}
              className="border-[var(--db-border)] text-[var(--db-text)] hover:bg-[var(--db-surface2)] text-xs h-9"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!canSubmit}
              className="bg-[var(--db-accent)] text-[var(--db-bg)] hover:opacity-90 text-xs h-9 min-w-[120px]"
            >
              {loading ? (
                <span className="flex items-center gap-1.5"><Loader2 size={13} className="animate-spin" /> Creating...</span>
              ) : (
                'Create Folder'
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
