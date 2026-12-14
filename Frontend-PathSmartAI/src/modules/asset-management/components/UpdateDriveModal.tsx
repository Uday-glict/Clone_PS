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

export const UpdateDriveModal: React.FC = () => {
  const {
    showUpdateDriveModal, toggleShowUpdateDriveModal,
    updateTarget, setUpdateTarget,
    updateDrive, fetchDriveById, loading,
  } = useAssetManagement();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [formLoading, setFormLoading] = useState(false);

  // Load the latest drive details whenever the modal opens so we never edit stale state.
  useEffect(() => {
    if (!showUpdateDriveModal || !updateTarget || !('drive_id' in updateTarget)) return;
    let cancelled = false;
    setFormLoading(true);
    fetchDriveById(updateTarget.drive_id)
      .then(d => {
        if (cancelled) return;
        setName(d.name);
        setDescription(d.description || '');
      })
      .catch(() => {
        if (cancelled) return;
        setName(updateTarget.drive_name || updateTarget.name || '');
        setDescription(updateTarget.drive_description || '');
      })
      .finally(() => { if (!cancelled) setFormLoading(false); });
    return () => { cancelled = true; };
  }, [showUpdateDriveModal, updateTarget, fetchDriveById]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !updateTarget || !('drive_id' in updateTarget)) return;

    await updateDrive(updateTarget.drive_id, {
      driveName: name.trim(),
      driveDescription: description.trim() || null,
    });

    toggleShowUpdateDriveModal();
    setUpdateTarget(null);
  };

  const handleClose = () => {
    toggleShowUpdateDriveModal();
    setUpdateTarget(null);
  };

  return (
    <Dialog open={showUpdateDriveModal} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[425px] bg-[var(--db-surface)] border-[var(--db-border)] text-[var(--db-text)]">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold text-[var(--db-text)]">Update Drive</DialogTitle>
          <DialogDescription className="text-xs text-[var(--db-text2)]">
            Rename or update the drive workspace
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {formLoading && (
            <div className="flex items-center gap-2 text-xs text-[var(--db-text3)] px-1 py-1">
              <Loader2 size={13} className="animate-spin" />
              Loading latest drive details...
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="name" className="text-xs font-semibold text-[var(--db-text2)]">
              Drive Name
            </Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Design Assets, API Docs"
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
              placeholder="Brief summary of this drive workspace"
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
