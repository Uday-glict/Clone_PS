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
import { Loader2 } from 'lucide-react';

export const UpdateFolderModal: React.FC = () => {
  const {
    showUpdateFolderModal, toggleShowUpdateFolderModal,
    updateTarget, setUpdateTarget,
    updateFolder, fetchFolderById, loading,
  } = useAssetManagement();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [formLoading, setFormLoading] = useState(false);

  // Load the latest folder details whenever the modal opens so we never edit stale state.
  useEffect(() => {
    if (!showUpdateFolderModal || !updateTarget || !('folder_id' in updateTarget)) return;
    let cancelled = false;
    setFormLoading(true);
    fetchFolderById(updateTarget.folder_id)
      .then(f => {
        if (cancelled) return;
        setName(f.name);
        setDescription(f.folder_description || '');
      })
      .catch(() => {
        if (cancelled) return;
        setName(updateTarget.folder_name || updateTarget.name || '');
        setDescription(updateTarget.folder_description || '');
      })
      .finally(() => { if (!cancelled) setFormLoading(false); });
    return () => { cancelled = true; };
  }, [showUpdateFolderModal, updateTarget, fetchFolderById]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !updateTarget || !('folder_id' in updateTarget)) return;

    await updateFolder(updateTarget.folder_id, {
      folderName: name.trim(),
      folderDescription: description.trim() || null,
    });

    toggleShowUpdateFolderModal();
    setUpdateTarget(null);
  };

  const handleClose = () => {
    toggleShowUpdateFolderModal();
    setUpdateTarget(null);
  };

  return (
    <Dialog open={showUpdateFolderModal} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[425px] bg-[var(--db-surface)] border-[var(--db-border)] text-[var(--db-text)]">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold text-[var(--db-text)]">Update Folder</DialogTitle>
          <DialogDescription className="text-xs text-[var(--db-text2)]">
            Rename or update the folder
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {formLoading && (
            <div className="flex items-center gap-2 text-xs text-[var(--db-text3)] px-1 py-1">
              <Loader2 size={13} className="animate-spin" />
              Loading latest folder details...
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="name" className="text-xs font-semibold text-[var(--db-text2)]">
              Folder Name
            </Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Logos, UI mockups"
              className="bg-[var(--db-surface2)] border-[var(--db-border)] text-[var(--db-text)] text-xs h-9"
              disabled={formLoading}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="description" className="text-xs font-semibold text-[var(--db-text2)]">
              Description
            </Label>
            <Textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief description"
              className="bg-[var(--db-surface2)] border-[var(--db-border)] text-[var(--db-text)] text-xs"
              disabled={formLoading}
              rows={2}
            />
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={handleClose}
              className="border-[var(--db-border)] text-[var(--db-text)] hover:bg-[var(--db-surface2)] text-xs h-9"
            >
              Cancel
            </Button>
            <Button type="submit" disabled={loading || formLoading} className="bg-[var(--db-accent)] text-[var(--db-bg)] hover:opacity-90 text-xs h-9">
              {loading ? 'Saving...' : 'Save Changes'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
