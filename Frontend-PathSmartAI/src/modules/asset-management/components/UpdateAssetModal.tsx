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

export const UpdateAssetModal: React.FC = () => {
  const {
    showUpdateAssetModal, toggleShowUpdateAssetModal,
    updateTarget, setUpdateTarget,
    updateAsset, fetchAssetById, loading,
  } = useAssetManagement();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [formLoading, setFormLoading] = useState(false);

  // Load the latest asset details whenever the modal opens so we never edit stale state.
  useEffect(() => {
    if (!showUpdateAssetModal || !updateTarget || !('asset_id' in updateTarget)) return;
    let cancelled = false;
    setFormLoading(true);
    fetchAssetById(updateTarget.asset_id)
      .then(a => {
        if (cancelled) return;
        setName(a.name);
        setDescription(a.asset_description || '');
      })
      .catch(() => {
        if (cancelled) return;
        setName(updateTarget.asset_name || updateTarget.name || '');
        setDescription(updateTarget.asset_description || '');
      })
      .finally(() => { if (!cancelled) setFormLoading(false); });
    return () => { cancelled = true; };
  }, [showUpdateAssetModal, updateTarget, fetchAssetById]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !updateTarget || !('asset_id' in updateTarget)) return;

    await updateAsset(updateTarget.asset_id, {
      assetName: name.trim(),
      assetDescription: description.trim() || null,
    });

    toggleShowUpdateAssetModal();
    setUpdateTarget(null);
  };

  const handleClose = () => {
    toggleShowUpdateAssetModal();
    setUpdateTarget(null);
  };

  return (
    <Dialog open={showUpdateAssetModal} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[425px] bg-[var(--db-surface)] border-[var(--db-border)] text-[var(--db-text)]">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold text-[var(--db-text)]">Update Asset</DialogTitle>
          <DialogDescription className="text-xs text-[var(--db-text2)]">
            Rename or update the asset details
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {formLoading && (
            <div className="flex items-center gap-2 text-xs text-[var(--db-text3)] px-1 py-1">
              <Loader2 size={13} className="animate-spin" />
              Loading latest asset details...
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="name" className="text-xs font-semibold text-[var(--db-text2)]">
              Asset Name
            </Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Asset name"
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
