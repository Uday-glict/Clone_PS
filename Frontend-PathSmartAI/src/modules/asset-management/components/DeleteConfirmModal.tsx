import React, { useState } from 'react';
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
import { useAssetManagement } from '../store/assetManagementStore';
import { Trash2, AlertTriangle } from 'lucide-react';

export const DeleteConfirmModal: React.FC = () => {
  const {
    showDeleteConfirmModal, toggleShowDeleteConfirmModal,
    deleteTarget, setDeleteTarget,
    deleteDrive, deleteFolder, deleteAsset,
    loading,
  } = useAssetManagement();

  const [confirmText, setConfirmText] = useState('');

  if (!deleteTarget) return null;

  const handleDelete = async () => {
    try {
      if (deleteTarget.type === 'drive') await deleteDrive(deleteTarget.id);
      else if (deleteTarget.type === 'folder') await deleteFolder(deleteTarget.id);
      else await deleteAsset(deleteTarget.id);
    } catch (err) {
      console.error('Delete failed', err);
    } finally {
      toggleShowDeleteConfirmModal();
      setDeleteTarget(null);
      setConfirmText('');
    }
  };

  const handleClose = () => {
    toggleShowDeleteConfirmModal();
    setDeleteTarget(null);
    setConfirmText('');
  };

  const driveWarning = deleteTarget.type === 'drive'
    ? 'This will also delete all folders and assets inside this drive.'
    : null;

  return (
    <Dialog open={showDeleteConfirmModal} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[425px] bg-[var(--db-surface)] border-[var(--db-border)] text-[var(--db-text)]">
        <DialogHeader>
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-xl bg-red-500/10 flex items-center justify-center">
              <Trash2 size={20} className="text-[var(--db-red)]" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold text-[var(--db-text)]">Delete {deleteTarget.type}</DialogTitle>
              <DialogDescription className="text-xs text-[var(--db-text2)]">
                {driveWarning || 'This action cannot be undone.'}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4">
          <div className="p-3 bg-[var(--db-red)]/5 rounded-xl border border-[var(--db-red)]/10 flex items-start gap-2">
            <AlertTriangle size={14} className="text-[var(--db-red)] mt-0.5 shrink-0" />
            <p className="text-xs text-[var(--db-text2)]">
              You are about to permanently delete <strong className="text-[var(--db-text)]">{deleteTarget.name}</strong>.
              {driveWarning && <span className="block mt-1">{driveWarning}</span>}
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="confirmText" className="text-xs font-semibold text-[var(--db-text2)]">
              Type <strong className="text-[var(--db-red)]">DELETE</strong> to confirm
            </Label>
            <Input
              id="confirmText"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="Type DELETE to confirm"
              className="bg-[var(--db-surface2)] border-[var(--db-border)] text-[var(--db-text)] text-xs h-9"
            />
          </div>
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
          <Button
            type="button"
            disabled={confirmText !== 'DELETE' || loading}
            onClick={handleDelete}
            className="bg-[var(--db-red)] text-white hover:opacity-90 text-xs h-9 disabled:opacity-50"
          >
            {loading ? 'Deleting...' : `Delete ${deleteTarget.type}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
