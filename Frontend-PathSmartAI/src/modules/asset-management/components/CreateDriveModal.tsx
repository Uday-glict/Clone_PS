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
import { Textarea } from '@/components/ui/textarea';
import { useAssetManagement } from '../store/assetManagementStore';
import {
  HardDrive, FolderOpen, Briefcase, Image, Video, FileText, Music, Code2,
  Star, Rocket, BookOpen, Settings, Loader2, AlertCircle,
} from 'lucide-react';

const DRIVE_ICONS: Array<{ key: string; label: string; icon: React.ElementType }> = [
  { key: 'hard-drive', label: 'Drive', icon: HardDrive },
  { key: 'folder', label: 'Folder', icon: FolderOpen },
  { key: 'briefcase', label: 'Work', icon: Briefcase },
  { key: 'image', label: 'Images', icon: Image },
  { key: 'video', label: 'Video', icon: Video },
  { key: 'file-text', label: 'Docs', icon: FileText },
  { key: 'music', label: 'Audio', icon: Music },
  { key: 'code', label: 'Code', icon: Code2 },
  { key: 'star', label: 'Star', icon: Star },
  { key: 'rocket', label: 'Rocket', icon: Rocket },
  { key: 'book', label: 'Books', icon: BookOpen },
  { key: 'settings', label: 'Settings', icon: Settings },
];

export const CreateDriveModal: React.FC = () => {
  const { showCreateDriveModal, toggleShowCreateDriveModal, createDrive, drives, loading } = useAssetManagement();
  const [name, setName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [description, setDescription] = useState('');
  const [selectedIcon, setSelectedIcon] = useState(DRIVE_ICONS[0].key);
  const [error, setError] = useState('');

  // Validation
  const trimmedName = name.trim();
  const isDuplicateName = !!trimmedName && drives.some(d => (d.name || '').toLowerCase() === trimmedName.toLowerCase());
  const nameRequiredError = nameTouched && !trimmedName;
  const nameDuplicateError = !!trimmedName && isDuplicateName;
  const canSubmit = !!trimmedName && !isDuplicateName && !loading;

  const resetForm = () => {
    setName('');
    setNameTouched(false);
    setDescription('');
    setSelectedIcon(DRIVE_ICONS[0].key);
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setError('');
    try {
      await createDrive(trimmedName, description.trim(), selectedIcon);
      toggleShowCreateDriveModal();
      resetForm();
    } catch (err: any) {
      setError(err?.message || 'Failed to create drive');
    }
  };

  const handleClose = () => {
    if (loading) return;
    toggleShowCreateDriveModal();
    resetForm();
  };

  return (
    <Dialog open={showCreateDriveModal} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[460px] bg-[var(--db-surface)] border-[var(--db-border)] text-[var(--db-text)]">
        <DialogHeader>
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-xl bg-[var(--db-accent)]/10 flex items-center justify-center">
              <HardDrive size={20} className="text-[var(--db-accent)]" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold text-[var(--db-text)]">Create New Drive</DialogTitle>
              <DialogDescription className="text-xs text-[var(--db-text2)]">
                Create a drive workspace to organize your assets
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="name" className="text-xs font-semibold text-[var(--db-text2)]">
              Drive Name <span className="text-[var(--db-red)]">*</span>
            </Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => setNameTouched(true)}
              placeholder="e.g. Design Assets, Marketing Materials"
              className="bg-[var(--db-surface2)] border-[var(--db-border)] text-[var(--db-text)] text-xs h-9"
              autoFocus
            />
            {nameRequiredError && (
              <p className="text-[10px] text-[var(--db-red)] flex items-center gap-1">
                <AlertCircle size={10} /> Drive name is required.
              </p>
            )}
            {nameDuplicateError && (
              <p className="text-[10px] text-[var(--db-red)] flex items-center gap-1">
                <AlertCircle size={10} /> A drive with this name already exists. Use a unique name.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="description" className="text-xs font-semibold text-[var(--db-text2)]">
              Description
            </Label>
            <Textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What is this drive used for?"
              className="bg-[var(--db-surface2)] border-[var(--db-border)] text-[var(--db-text)] text-xs resize-none"
              rows={2}
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-[var(--db-text2)]">
              Drive Icon
            </Label>
            <div className="grid grid-cols-6 gap-1.5">
              {DRIVE_ICONS.map((opt) => {
                const isActive = selectedIcon === opt.key;
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setSelectedIcon(opt.key)}
                    title={opt.label}
                    className={`flex flex-col items-center gap-1 px-1 py-2 rounded-lg border text-[var(--db-text2)] transition-all ${
                      isActive
                        ? 'border-[var(--db-accent)] bg-[var(--db-accent)]/10 text-[var(--db-accent)]'
                        : 'border-[var(--db-border)] bg-[var(--db-surface2)] hover:border-[var(--db-border2)]'
                    }`}
                  >
                    <Icon size={15} />
                    <span className="text-[9px] font-medium">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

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
                'Create Drive'
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
