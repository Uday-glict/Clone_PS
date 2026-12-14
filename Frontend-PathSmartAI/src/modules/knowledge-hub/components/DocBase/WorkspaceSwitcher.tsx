import React, { useEffect, useState } from 'react';
import { Package, Search, X, ChevronRight, Plus, Pencil, Trash2, Loader2, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { useKnowledgeHubStore } from '../../store/knowledgeHubStore';
import { useAuth } from '@/contexts/AuthContext';
import { knowledgeHubService } from '@/services/knowledgeHubService';
import { handleApiError } from '@/utils/errorHandler';

interface Workspace {
  id: string;
  name: string;
  status?: string;
}

/** Hard cap per project, mirrored by the backend procedures. */
const WORKSPACE_LIMIT = 4;

export function WorkspaceSwitcher({
  children,
  workspaces,
  selectedWorkspaceId,
  onSelect,
  onChanged,
}: {
  children: React.ReactNode;
  workspaces: Workspace[];
  selectedWorkspaceId: string;
  onSelect: (workspaceId: string) => void;
  /** Called after a create/rename/delete so the parent can refetch the list. */
  onChanged?: (selectWorkspaceId?: string) => void;
}) {
  const { productId, projectId } = useKnowledgeHubStore();
  const { user } = useAuth();
  const userId = user?.id || '';

  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [manageOpen, setManageOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newStatus, setNewStatus] = useState('');
  // Status vocabulary is data; the picker below never hard-codes a status.
  const [statuses, setStatuses] = useState<
    { statusCode: string; displayName: string; isReaderVisible: boolean; allowsMain: boolean }[]
  >([]);
  const [creating, setCreating] = useState(false);
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filtered = workspaces.filter((w) =>
    (w.name || '').toLowerCase().includes(search.toLowerCase())
  );

  const atWorkspaceLimit = workspaces.length >= WORKSPACE_LIMIT;

  useEffect(() => {
    if (!manageOpen) {
      setRenameId(null);
      setConfirmDeleteId(null);
      setNewName('');
    }
  }, [manageOpen]);

  useEffect(() => {
    let cancelled = false;
    if (!projectId) {
      setStatuses([]);
      return;
    }
    (async () => {
      try {
        const res: any = await knowledgeHubService.getWorkspaceStatuses(projectId);
        const list = Array.isArray(res) ? res : res?.data ?? [];
        if (cancelled) return;
        setStatuses(list);
        // No status is preselected: the picker starts empty on every create.
        setNewStatus((current) =>
          current && list.some((s: any) => s.statusCode === current) ? current : ''
        );
      } catch (err) {
        handleApiError(err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const statusLabel = (code?: string) =>
    statuses.find((s) => s.statusCode === code)?.displayName || code || '—';

  const handleCreate = async () => {
    const name = newName.trim();
    if (!name || creating) return;
    if (!userId) {
      toast.error('A signed-in user is required');
      return;
    }
    if (!projectId) {
      toast.error('Select a documentation project first');
      return;
    }
    if (atWorkspaceLimit) {
      toast.error(
        `This project already has ${WORKSPACE_LIMIT} workspaces (the maximum). Delete an unused workspace first.`
      );
      return;
    }
    if (!newStatus) {
      toast.error('Choose a status for the workspace');
      return;
    }
    setCreating(true);
    try {
      // Workspaces belong to a documentation project. The legacy product-scoped
      // insert cannot satisfy the enforcement of project_id, so every new
      // workspace goes through the project endpoint.
      const res: any = await knowledgeHubService.createProjectWorkspace(projectId, {
        workspaceName: name,
        status: newStatus || undefined,
        userId,
      });
      const created = res?.data ?? res;
      toast.success(`Workspace "${name}" created`);
      setNewName('');
      setManageOpen(false);
      onChanged?.(created?.workspaceId || created?.id);
    } catch (err) {
      handleApiError(err);
    } finally {
      setCreating(false);
    }
  };

  const handleRename = async (workspaceId: string) => {
    const name = renameValue.trim();
    if (!name || savingId) return;
    setSavingId(workspaceId);
    try {
      await knowledgeHubService.updateWorkspace(workspaceId, { workspaceName: name, userId });
      toast.success('Workspace renamed');
      setRenameId(null);
      onChanged?.();
    } catch (err) {
      handleApiError(err);
    } finally {
      setSavingId(null);
    }
  };

  const handleDelete = async (workspaceId: string) => {
    if (deletingId) return;
    setDeletingId(workspaceId);
    try {
      await knowledgeHubService.deleteWorkspace(workspaceId, userId);
      toast.success('Workspace deleted');
      setConfirmDeleteId(null);
      onChanged?.();
    } catch (err) {
      handleApiError(err);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="relative">
      <div onClick={() => setOpen(!open)}>{children}</div>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute top-full left-0 mt-2 w-80 bg-[var(--db-surface)] border border-[var(--db-border)] rounded-xl shadow-2xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
            <div className="p-3 border-b border-[var(--db-border)]">
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--db-text3)]" />
                <Input
                  autoFocus
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search workspaces..."
                  className="h-8 pl-9 pr-8 text-xs bg-[var(--db-surface2)] border-[var(--db-border)] focus-visible:ring-[var(--db-accent)]/50"
                />
                {search && (
                  <button
                    onClick={() => setSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--db-text3)]"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            </div>

            <div className="max-h-64 overflow-y-auto custom-scrollbar p-1">
              {filtered.length === 0 && (
                <div className="p-6 text-center text-xs text-[var(--db-text3)]">No workspaces found</div>
              )}
              {filtered.map((w) => (
                <button
                  key={w.id}
                  onClick={() => {
                    onSelect(w.id);
                    setOpen(false);
                  }}
                  className="flex items-center gap-3 w-full px-3 py-2.5 rounded-lg hover:bg-[var(--db-surface2)] transition-all text-left group"
                >
                  <span className="text-lg">📚</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--db-text)] truncate">{w.name}</span>
                      {w.id === selectedWorkspaceId && (
                        <span className="text-[10px] text-[var(--db-accent)]">Selected</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-[var(--db-text3)]">
                      <span>{statusLabel(w.status)}</span>
                    </div>
                  </div>
                  <ChevronRight size={14} className="text-[var(--db-text3)] opacity-0 group-hover:opacity-100 transition-opacity" />
                </button>
              ))}
            </div>

            <div className="p-2 border-t border-[var(--db-border)]">
              <button
                onClick={() => {
                  setManageOpen(true);
                  setOpen(false);
                }}
                className="flex items-center gap-2 w-full px-3 py-2 rounded-lg text-xs text-[var(--db-blue)] hover:bg-[var(--db-surface2)] transition-all font-medium"
              >
                <Package size={14} /> Manage Workspaces
              </button>
            </div>
          </div>
        </>
      )}

      <Dialog open={manageOpen} onOpenChange={setManageOpen}>
        <DialogContent className="max-w-lg bg-[var(--db-surface)] border-[var(--db-border)]">
          <DialogHeader>
            <DialogTitle>Manage workspaces</DialogTitle>
            <DialogDescription className="text-xs text-[var(--db-text3)]">
              A workspace groups a product's categories and articles. Deleting one requires it to be empty.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 max-h-72 overflow-y-auto custom-scrollbar pr-1">
            {workspaces.length === 0 && (
              <p className="text-xs text-[var(--db-text3)] py-4 text-center">No workspaces yet.</p>
            )}
            {workspaces.map((w) => {
              const isRenaming = renameId === w.id;
              const isConfirming = confirmDeleteId === w.id;
              return (
                <div
                  key={w.id}
                  className="flex items-center gap-2 rounded-lg border border-[var(--db-border)] bg-[var(--db-surface2)]/40 px-3 py-2"
                >
                  {isRenaming ? (
                    <>
                      <Input
                        autoFocus
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        className="h-8 text-xs flex-1"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void handleRename(w.id);
                          if (e.key === 'Escape') setRenameId(null);
                        }}
                      />
                      <Button
                        size="sm"
                        className="h-8 px-2"
                        disabled={savingId === w.id || !renameValue.trim()}
                        onClick={() => void handleRename(w.id)}
                      >
                        {savingId === w.id ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                      </Button>
                      <Button size="sm" variant="ghost" className="h-8 px-2" onClick={() => setRenameId(null)}>
                        <X size={13} />
                      </Button>
                    </>
                  ) : (
                    <>
                      <span className="text-sm font-medium text-[var(--db-text)] truncate flex-1">
                        {w.name}
                        {w.id === selectedWorkspaceId && (
                          <span className="ml-2 text-[9px] uppercase tracking-widest text-[var(--db-accent)]">current</span>
                        )}
                      </span>
                      {isConfirming ? (
                        <>
                          <span className="text-[10px] text-[var(--db-text3)]">Delete?</span>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-8 px-2 text-red-500 hover:text-red-400"
                            disabled={deletingId === w.id}
                            onClick={() => void handleDelete(w.id)}
                          >
                            {deletingId === w.id ? <Loader2 size={13} className="animate-spin" /> : 'Yes'}
                          </Button>
                          <Button size="sm" variant="ghost" className="h-8 px-2" onClick={() => setConfirmDeleteId(null)}>
                            No
                          </Button>
                        </>
                      ) : (
                        <>
                          <button
                            title="Rename"
                            onClick={() => {
                              setRenameId(w.id);
                              setRenameValue(w.name);
                            }}
                            className="p-1.5 rounded-md text-[var(--db-text3)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)]"
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            title="Delete"
                            onClick={() => setConfirmDeleteId(w.id)}
                            className="p-1.5 rounded-md text-[var(--db-text3)] hover:text-red-400 hover:bg-red-500/10"
                          >
                            <Trash2 size={13} />
                          </button>
                        </>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>

          <div className="border-t border-[var(--db-border)] pt-3 space-y-2">
            <label className="text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)]">
              New workspace ({workspaces.length}/{WORKSPACE_LIMIT})
            </label>
            {atWorkspaceLimit && (
              <p className="text-[11px] text-[var(--db-text3)]">
                This project already has {WORKSPACE_LIMIT} workspaces, the maximum. Delete an unused
                workspace to create another.
              </p>
            )}
            <div className="flex items-center gap-2">
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Workspace name"
                className="h-9 text-sm flex-1"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleCreate();
                }}
              />
              <select
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value)}
                title="Workspace status"
                className="h-9 rounded-md border border-[var(--db-border)] bg-[var(--db-surface2)] px-2 text-xs text-[var(--db-text)]"
              >
                <option value="" disabled>
                  Select
                </option>
                {statuses.map((s) => (
                  <option key={s.statusCode} value={s.statusCode}>
                    {s.displayName}
                    {s.isReaderVisible ? ' · public' : ' · internal'}
                  </option>
                ))}
              </select>
              <Button
                className={cn(
                  'h-9 gap-1.5',
                  (!newName.trim() || !newStatus || atWorkspaceLimit) && 'opacity-60'
                )}
                disabled={creating || !newName.trim() || !newStatus || atWorkspaceLimit}
                onClick={() => void handleCreate()}
              >
                {creating ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                Create
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
