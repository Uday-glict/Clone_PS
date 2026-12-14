import React, { useCallback, useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { knowledgeHubService } from '@/services/knowledgeHubService';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { Check, Loader2, Plus, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';

const COLOURS = ['zinc', 'amber', 'emerald', 'blue', 'purple', 'red', 'orange', 'teal'];

export const STATUS_TONE: Record<string, string> = {
  green: 'border-green-500/30 bg-green-500/10 text-green-400',
  emerald: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  purple: 'border-purple-500/30 bg-purple-500/10 text-purple-300',
  zinc: 'border-zinc-500/30 bg-zinc-500/10 text-zinc-400',
  blue: 'border-blue-500/30 bg-blue-500/10 text-blue-300',
  amber: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  red: 'border-red-500/30 bg-red-500/10 text-red-300',
  cyan: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300',
  rose: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
  teal: 'border-teal-500/30 bg-teal-500/10 text-teal-300',
  indigo: 'border-indigo-500/30 bg-indigo-500/10 text-indigo-300',
  orange: 'border-orange-500/30 bg-orange-500/10 text-orange-300',
};

/**
 * Status vocabulary of one workspace.
 *
 * Every workspace owns its list: nothing is seeded and nothing is built in, so
 * a new workspace starts empty. The user adds, renames (Save) and deletes the
 * statuses they want. A status flagged "Reader Site" is the one publishing and
 * the Reader Site serve; a status still used by articles cannot be deleted.
 */
export function ArticleStatusManagerDialog({
  open,
  workspaceId,
  workspaceName,
  onClose,
  onChanged,
}: {
  open: boolean;
  workspaceId?: string | null;
  workspaceName?: string | null;
  onClose: () => void;
  onChanged?: () => void;
}) {
  const { user } = useAuth();
  const userId = user?.id || '';
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [form, setForm] = useState({
    statusCode: '',
    displayName: '',
    badgeColor: 'blue',
    isReaderVisible: false,
    isArchived: false,
  });

  const load = useCallback(async () => {
    if (!workspaceId) {
      setRows([]);
      return;
    }
    setLoading(true);
    try {
      const res: any = await knowledgeHubService.getArticleStatuses(workspaceId, true);
      setRows(Array.isArray(res) ? res : res?.data ?? []);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Could not load article statuses');
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  const resetForm = () =>
    setForm({
      statusCode: '',
      displayName: '',
      badgeColor: 'blue',
      isReaderVisible: false,
      isArchived: false,
    });

  const addStatus = async () => {
    if (busy || !userId || !workspaceId) return;
    const code = form.statusCode
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-');
    if (!/^[a-z][a-z0-9_-]{1,31}$/.test(code)) {
      toast.error('Code must start with a letter and use letters, numbers, _ or -');
      return;
    }
    if (!form.displayName.trim()) {
      toast.error('Display name is required');
      return;
    }
    setBusy(true);
    try {
      await knowledgeHubService.createArticleStatus(workspaceId, {
        statusCode: code,
        displayName: form.displayName.trim(),
        badgeColor: form.badgeColor,
        isReaderVisible: form.isReaderVisible,
        isArchived: form.isArchived,
        userId,
      });
      toast.success(`Status “${form.displayName.trim()}” added`);
      resetForm();
      await load();
      onChanged?.();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || error?.message || 'Could not add status');
    } finally {
      setBusy(false);
    }
  };

  const startEditing = (row: any) => {
    setEditingCode(row.statusCode);
    setEditName(row.displayName);
  };

  const saveName = async (row: any) => {
    if (busy || !userId || !workspaceId) return;
    if (!editName.trim()) {
      toast.error('Display name is required');
      return;
    }
    setBusy(true);
    try {
      await knowledgeHubService.updateArticleStatusDefinition(workspaceId, row.statusCode, {
        displayName: editName.trim(),
        userId,
      });
      toast.success('Status saved');
      setEditingCode(null);
      await load();
      onChanged?.();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || error?.message || 'Could not save status');
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (row: any) => {
    if (busy || !userId || !workspaceId) return;
    setBusy(true);
    try {
      await knowledgeHubService.updateArticleStatusDefinition(workspaceId, row.statusCode, {
        isActive: !row.isActive,
        userId,
      });
      await load();
      onChanged?.();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || error?.message || 'Could not update status');
    } finally {
      setBusy(false);
    }
  };

  const removeStatus = async (row: any) => {
    if (busy || !userId || !workspaceId) return;
    setBusy(true);
    try {
      await knowledgeHubService.deleteArticleStatusDefinition(
        workspaceId,
        row.statusCode,
        userId
      );
      toast.success(`Status “${row.displayName}” deleted`);
      await load();
      onChanged?.();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || error?.message || 'Could not delete status');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-2xl bg-[var(--db-surface)] border-[var(--db-border)] text-[var(--db-text)]">
        <DialogHeader>
          <DialogTitle className="text-base font-bold">
            Article statuses{workspaceName ? ` — ${workspaceName}` : ''}
          </DialogTitle>
        </DialogHeader>

        <p className="text-[11px] text-[var(--db-text3)]">
          This list belongs to the selected workspace only. Nothing is preset: add the statuses
          this workspace needs. A status marked “Reader Site” is what publishing and the Reader
          Site serve.
        </p>

        <div className="max-h-64 overflow-y-auto rounded-lg border border-[var(--db-border)]">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--db-border)] text-[10px] uppercase tracking-wider text-[var(--db-text3)]">
                <th className="px-3 py-2 font-bold">Status</th>
                <th className="px-3 py-2 font-bold">Code</th>
                <th className="px-3 py-2 font-bold">Articles</th>
                <th className="px-3 py-2 font-bold">Reader</th>
                <th className="px-3 py-2 text-right font-bold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {!workspaceId && (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-[var(--db-text3)]">
                    Select a workspace first.
                  </td>
                </tr>
              )}
              {workspaceId && loading && (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-[var(--db-text3)]">
                    <Loader2 size={16} className="mx-auto animate-spin" />
                  </td>
                </tr>
              )}
              {workspaceId && !loading && rows.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-[var(--db-text3)]">
                    No statuses in this workspace yet. Add the first one below.
                  </td>
                </tr>
              )}
              {!loading &&
                rows.map((row) => (
                  <tr key={row.statusCode} className="border-b border-[var(--db-border)] last:border-0">
                    <td className="px-3 py-2">
                      {editingCode === row.statusCode ? (
                        <div className="flex items-center gap-1">
                          <Input
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="h-7 w-36 bg-[var(--db-surface)] text-xs"
                            autoFocus
                          />
                          <button
                            onClick={() => void saveName(row)}
                            disabled={busy}
                            className="rounded p-1 text-emerald-400 hover:text-emerald-300"
                            title="Save"
                          >
                            <Check size={13} />
                          </button>
                          <button
                            onClick={() => setEditingCode(null)}
                            className="rounded px-1 text-[10px] font-semibold text-[var(--db-text3)] hover:text-[var(--db-text)]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider',
                              STATUS_TONE[row.badgeColor] ||
                                'border-[var(--db-border)] bg-[var(--db-surface2)] text-[var(--db-text3)]'
                            )}
                          >
                            <span className="h-1.5 w-1.5 rounded-full bg-current" />
                            {row.displayName}
                          </span>
                          {!row.isActive && (
                            <span className="ml-1 text-[9px] font-bold uppercase text-red-400">off</span>
                          )}
                        </>
                      )}
                    </td>
                    <td className="px-3 py-2 font-mono text-[10px] text-[var(--db-text3)]">{row.statusCode}</td>
                    <td className="px-3 py-2 text-[var(--db-text2)]">{row.articleCount ?? 0}</td>
                    <td className="px-3 py-2">
                      {row.isReaderVisible ? (
                        <Check size={12} className="text-emerald-400" />
                      ) : (
                        <span className="text-[var(--db-text3)]">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center justify-end gap-1">
                        {editingCode !== row.statusCode && (
                          <button
                            onClick={() => startEditing(row)}
                            className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-[var(--db-text3)] hover:text-[var(--db-accent)]"
                            title="Edit and save"
                          >
                            Edit
                          </button>
                        )}
                        <button
                          onClick={() => void toggleActive(row)}
                          className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-[var(--db-text3)] hover:text-[var(--db-accent)]"
                          title={row.isActive ? 'Disable status' : 'Enable status'}
                        >
                          {row.isActive ? 'Disable' : 'Enable'}
                        </button>
                        <button
                          onClick={() => void removeStatus(row)}
                          disabled={(row.articleCount ?? 0) > 0}
                          className="rounded p-1 text-[var(--db-text3)] hover:text-red-400 disabled:opacity-30"
                          title={
                            (row.articleCount ?? 0) > 0
                              ? 'Articles still use this status'
                              : 'Delete status'
                          }
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        <div className="rounded-lg border border-[var(--db-border)] bg-[var(--db-surface2)] p-3">
          <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-[var(--db-text3)]">
            Add status
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={form.displayName}
              onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))}
              placeholder="Display name (e.g. In review)"
              className="h-8 w-48 bg-[var(--db-surface)] text-xs"
            />
            <Input
              value={form.statusCode}
              onChange={(e) => setForm((f) => ({ ...f, statusCode: e.target.value }))}
              placeholder="code (e.g. review)"
              className="h-8 w-36 bg-[var(--db-surface)] font-mono text-xs"
            />
            <select
              value={form.badgeColor}
              onChange={(e) => setForm((f) => ({ ...f, badgeColor: e.target.value }))}
              className="h-8 rounded-md border border-[var(--db-border)] bg-[var(--db-surface)] px-2 text-xs text-[var(--db-text)]"
            >
              {COLOURS.map((colour) => (
                <option key={colour} value={colour}>
                  {colour}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1 text-[11px] text-[var(--db-text2)]">
              <input
                type="checkbox"
                checked={form.isReaderVisible}
                onChange={(e) => setForm((f) => ({ ...f, isReaderVisible: e.target.checked }))}
              />
              Reader Site
            </label>
            <label className="flex items-center gap-1 text-[11px] text-[var(--db-text2)]">
              <input
                type="checkbox"
                checked={form.isArchived}
                onChange={(e) => setForm((f) => ({ ...f, isArchived: e.target.checked }))}
              />
              Archived
            </label>
            <Button
              size="sm"
              onClick={() => void addStatus()}
              disabled={busy || !workspaceId}
              className="ml-auto h-8 gap-1 bg-[var(--db-accent)] text-[var(--db-bg)]"
            >
              <Plus size={13} /> Add status
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
