import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronRight,
  Copy,
  FolderKanban,
  Globe,
  Languages,
  Loader2,
  Pencil,
  Plus,
  Settings2,
  Star,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useKnowledgeHub } from '@/hooks/useKnowledgeHub.tsx';
import { knowledgeHubService } from '@/services/knowledgeHubService';
import { handleApiError } from '@/utils/errorHandler';
import { cn } from '@/lib/utils';
import { useKnowledgeHubStore } from '../../store/knowledgeHubStore';
import { ConfirmDialog } from './ConfirmDialog';

type ProjectStatus = 'active' | 'draft' | 'archived';
/** Workspace status codes are a managed vocabulary (tbl_workspace_statuses). */
type WorkspaceStatus = string;

/** Hard cap per project, mirroring the stored-procedure guard. */
const WORKSPACE_LIMIT = 4;

const PROJECT_STATUS_STYLE: Record<string, string> = {
  active: 'border-green-500/30 bg-green-500/10 text-green-400',
  draft: 'border-yellow-500/30 bg-yellow-500/10 text-yellow-400',
  archived: 'border-zinc-500/30 bg-zinc-500/10 text-zinc-400',
};

/** Badge palette keyed by the `badgeColor` token of a status definition. */
const STATUS_BADGE_STYLE: Record<string, string> = {
  green: 'border-green-500/30 bg-green-500/10 text-green-400',
  purple: 'border-purple-500/30 bg-purple-500/10 text-purple-300',
  zinc: 'border-zinc-500/30 bg-zinc-500/10 text-zinc-400',
  blue: 'border-blue-500/30 bg-blue-500/10 text-blue-300',
  amber: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  red: 'border-red-500/30 bg-red-500/10 text-red-300',
  cyan: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300',
  emerald: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  rose: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
  teal: 'border-teal-500/30 bg-teal-500/10 text-teal-300',
  indigo: 'border-indigo-500/30 bg-indigo-500/10 text-indigo-300',
  orange: 'border-orange-500/30 bg-orange-500/10 text-orange-300',
};
const STATUS_BADGE_COLORS = Object.keys(STATUS_BADGE_STYLE);
const statusBadgeStyle = (token?: string) =>
  STATUS_BADGE_STYLE[token || ''] || STATUS_BADGE_STYLE.zinc;

const StatusBadge = ({
  status,
  label,
  styles,
}: {
  status: string;
  label?: string;
  styles: Record<string, string>;
}) => (
  <span
    className={cn(
      'inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider',
      styles[status] || 'border-[var(--db-border)] bg-[var(--db-surface2)] text-[var(--db-text3)]'
    )}
  >
    {label || status}
  </span>
);

/**
 * Project Management / Workspace Management.
 *
 * Projects own workspaces, languages and the Reader Site. Workspace invariants
 * (one Main, Main is always Public, Deprecated can never be Main, a project
 * always keeps one Main, clone never mutates its source) are enforced by the
 * stored procedures; this screen surfaces the server's refusal instead of
 * re-implementing the rules.
 */
export function ProjectsModule() {
  const { user } = useAuth();
  const userId = user?.id || '';
  const [, setSearchParams] = useSearchParams();
  const {
    projectId,
    setProjectId,
    workspaceId,
    setWorkspaceId,
    setLanguageCode,
  } = useKnowledgeHubStore();
  const { projects, products, fetchProjects, selectProject, refreshProjectScope } = useKnowledgeHub();

  const [organizationId, setOrganizationId] = useState('');
  const [selectedId, setSelectedId] = useState(projectId || '');
  const [workspaces, setWorkspaces] = useState<any[]>([]);
  const [workspacesLoading, setWorkspacesLoading] = useState(false);
  const [projectLanguages, setProjectLanguages] = useState<any[]>([]);
  // Workspace statuses are data: this list drives every badge and picker.
  const [workspaceStatuses, setWorkspaceStatuses] = useState<any[]>([]);
  const [statusDialog, setStatusDialog] = useState(false);
  const [statusForm, setStatusForm] = useState({
    statusCode: '',
    displayName: '',
    badgeColor: 'blue',
    isReaderVisible: false,
    allowsMain: false,
  });
  const [statusEdits, setStatusEdits] = useState<
    Record<
      string,
      {
        displayName: string;
        badgeColor: string;
        isReaderVisible: boolean;
        allowsMain: boolean;
        isActive: boolean;
      }
    >
  >({});
  const [projectSearch, setProjectSearch] = useState('');
  const [view, setView] = useState<'list' | 'detail'>('list');
  const [busy, setBusy] = useState(false);

  // Project create/edit
  const [projectDialog, setProjectDialog] = useState<'create' | 'edit' | null>(null);
  const [projectForm, setProjectForm] = useState({
    projectName: '',
    description: '',
    productId: '',
    defaultLanguageCode: 'en',
  });

  // Workspace create/edit/clone
  const [workspaceDialog, setWorkspaceDialog] = useState<'create' | 'edit' | 'clone' | null>(null);
  const [workspaceForm, setWorkspaceForm] = useState({
    workspaceName: '',
    description: '',
    status: '' as WorkspaceStatus,
  });
  const [cloneSource, setCloneSource] = useState<any>(null);
  const [cloneMode, setCloneMode] = useState<'full' | 'selection'>('full');
  const [cloneCategories, setCloneCategories] = useState<any[]>([]);
  const [cloneSelection, setCloneSelection] = useState<string[]>([]);
  const [cloneLoading, setCloneLoading] = useState(false);
  const [editingWorkspace, setEditingWorkspace] = useState<any>(null);

  // Languages
  const [languageDialog, setLanguageDialog] = useState(false);
  const [languageForm, setLanguageForm] = useState({ code: '', name: '' });

  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [projectDeleteTarget, setProjectDeleteTarget] = useState<any>(null);

  const selectedProject = useMemo(
    () => (projects || []).find((p: any) => p.id === selectedId) || null,
    [projects, selectedId]
  );

  const filteredProjects = useMemo(() => {
    const term = projectSearch.trim().toLowerCase();
    if (!term) return projects || [];
    return (projects || []).filter(
      (p: any) =>
        String(p.projectName || '').toLowerCase().includes(term) ||
        String(p.description || '').toLowerCase().includes(term)
    );
  }, [projects, projectSearch]);

  const atWorkspaceLimit = workspaces.length >= WORKSPACE_LIMIT;

  const loadWorkspaces = useCallback(async (id: string) => {
    if (!id) {
      setWorkspaces([]);
      return [];
    }
    setWorkspacesLoading(true);
    try {
      const rows: any = await knowledgeHubService.getProjectWorkspaces(id);
      const list = Array.isArray(rows) ? rows : rows?.data ?? [];
      setWorkspaces(list);
      return list;
    } catch (error) {
      handleApiError(error);
      return [];
    } finally {
      setWorkspacesLoading(false);
    }
  }, []);

  const loadStatuses = useCallback(async (id: string = selectedId) => {
    if (!id) {
      setWorkspaceStatuses([]);
      return [] as any[];
    }
    try {
      const rows: any = await knowledgeHubService.getWorkspaceStatuses(id, true);
      const list = Array.isArray(rows) ? rows : rows?.data ?? [];
      setWorkspaceStatuses(list);
      return list as any[];
    } catch (error) {
      handleApiError(error);
      return [] as any[];
    }
  }, [selectedId]);

  const statusMeta = useCallback(
    (code: string) => workspaceStatuses.find((s: any) => s.statusCode === code) || null,
    [workspaceStatuses]
  );

  /** Styles object for StatusBadge, resolved through the live definition. */
  const statusStyles = (code: string) => ({
    [code]: statusBadgeStyle(statusMeta(code)?.badgeColor),
  });

  const statusLabel = (code: string) => statusMeta(code)?.displayName || code;

  const loadLanguages = useCallback(async (id: string) => {
    if (!id) {
      setProjectLanguages([]);
      return;
    }
    try {
      const rows: any = await knowledgeHubService.getProjectLanguages(id);
      setProjectLanguages(Array.isArray(rows) ? rows : rows?.data ?? []);
    } catch (error) {
      handleApiError(error);
    }
  }, []);

  useEffect(() => {
    if (!userId) return;
    (async () => {
      try {
        const org: any = await knowledgeHubService.getOrganization(userId);
        const organizations = Array.isArray(org)
          ? org
          : Array.isArray(org?.data)
            ? org.data
            : org?.data?.id || org?.id
              ? [org?.data?.id ? org.data : org]
              : [];
        const resolved = organizations[0]?.id ?? '';
        setOrganizationId(resolved);
      } catch (error) {
        handleApiError(error);
      }
    })();
  }, [userId]);

  // Follow the hub's project scope only when the scope itself changes. Without
  // the ref this effect would fire on every selection and snap the panel back
  // to the previously scoped project.
  const syncedProjectRef = useRef<string | null>(null);
  useEffect(() => {
    if (projectId && projectId !== syncedProjectRef.current) {
      syncedProjectRef.current = projectId;
      setSelectedId(projectId);
    }
  }, [projectId]);

  useEffect(() => {
    if (selectedId) return;
    const first = (projects || [])[0];
    if (first) setSelectedId(first.id);
  }, [projects, selectedId]);

  useEffect(() => {
    void loadWorkspaces(selectedId);
    void loadLanguages(selectedId);
  }, [selectedId, loadWorkspaces, loadLanguages]);

  useEffect(() => {
    void loadStatuses(selectedId);
  }, [selectedId, loadStatuses]);

  // Selecting a project opens its workspace management, not the article editor.
  const openProject = (id: string) => {
    setSelectedId(id);
    selectProject(id);
    setView('detail');
  };

  // --- project actions ----------------------------------------------------

  const openCreateProject = () => {
    setProjectForm({
      projectName: '',
      description: '',
      productId: products?.[0]?.id || '',
      defaultLanguageCode: 'en',
    });
    setProjectDialog('create');
  };

  const openEditProject = () => {
    if (!selectedProject) return;
    setProjectForm({
      projectName: selectedProject.projectName || '',
      description: selectedProject.description || '',
      productId: selectedProject.productId || '',
      defaultLanguageCode: selectedProject.defaultLanguageCode || 'en',
    });
    setProjectDialog('edit');
  };

  const submitProject = async () => {
    const name = projectForm.projectName.trim();
    const normalize = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();
    const product = products?.find((item: any) => item.id === projectForm.productId);
    if (name && (projectDialog === 'create' || name !== selectedProject?.projectName)) {
      if (normalize(name) === normalize(product?.name || product?.product_name || '')) {
        toast.error('Choose a project name different from the product name');
        return;
      }
      if (projects?.some((p: any) => p.createdBy === userId &&
          (projectDialog === 'create' || p.id !== selectedId) && normalize(p.projectName || '') === normalize(name))) {
        toast.error('You already have a project with this name');
        return;
      }
    }
    if (!name || busy) return;
    if (projectDialog === 'create' && !projectForm.productId) {
      toast.error('Select at least one product for this project');
      return;
    }
    if (projectDialog === 'create' && !organizationId) {
      toast.error('No organization is available for this account');
      return;
    }
    setBusy(true);
    try {
      if (projectDialog === 'create') {
        const res: any = await knowledgeHubService.createProject({
          organizationId,
          projectName: name,
          description: projectForm.description || null,
          productIds: [projectForm.productId],
          defaultLanguageCode: projectForm.defaultLanguageCode || 'en',
          userId,
        });
        const created = res?.data ?? res;
        await fetchProjects();
        if (created?.id) {
          setSelectedId(created.id);
          setProjectId(created.id);
        }
        toast.success(`Project "${name}" created with its default V1 workspace`);
      } else if (projectDialog === 'edit' && selectedId) {
        await knowledgeHubService.updateProject(selectedId, {
          projectName: name,
          description: projectForm.description || null,
          userId,
        });
        await fetchProjects();
        toast.success('Project updated');
      }
      setProjectDialog(null);
    } catch (error: any) {
      handleApiError(error);
    } finally {
      setBusy(false);
    }
  };

  const changeProjectStatus = async (status: ProjectStatus) => {
    if (!selectedId || busy) return;
    setBusy(true);
    try {
      await knowledgeHubService.setProjectStatus(selectedId, status, userId);
      await fetchProjects();
      toast.success(`Project marked ${status}`);
    } catch (error: any) {
      handleApiError(error);
    } finally {
      setBusy(false);
    }
  };

  // --- workspace actions --------------------------------------------------

  const openCreateWorkspace = () => {
    if (atWorkspaceLimit) {
      toast.error(
        `This project already has ${WORKSPACE_LIMIT} workspaces (the maximum). Delete an unused workspace first.`
      );
      return;
    }
    setWorkspaceForm({ workspaceName: '', description: '', status: '' as WorkspaceStatus });
    setWorkspaceDialog('create');
  };

  const openEditWorkspace = (row: any) => {
    setEditingWorkspace(row);
    setWorkspaceForm({
      workspaceName: row.workspaceName || row.name || '',
      description: row.description || '',
      status: (row.workspaceStatus ||
        workspaceStatuses.find((s: any) => s.isActive)?.statusCode ||
        '') as WorkspaceStatus,
    });
    setWorkspaceDialog('edit');
  };

  const openCloneWorkspace = async (row: any) => {
    if (atWorkspaceLimit) {
      toast.error(
        `This project already has ${WORKSPACE_LIMIT} workspaces (the maximum). Delete an unused workspace first.`
      );
      return;
    }
    setCloneSource(row);
    setCloneMode('full');
    setCloneSelection([]);
    setCloneCategories([]);
    setWorkspaceForm({
      workspaceName: `${row.workspaceName || row.name} copy`,
      description: '',
      status: '' as WorkspaceStatus,
    });
    setWorkspaceDialog('clone');
    if (!row?.productId) return;
    setCloneLoading(true);
    try {
      const nodes: any = await knowledgeHubService.getFullHierarchy(
        row.productId,
        row.id,
        undefined
      );
      const flat = Array.isArray(nodes) ? nodes : nodes?.data ?? [];
      setCloneCategories(
        flat
          .filter((n: any) => n.type === 'category' || n.categoryName)
          .map((n: any) => ({
            id: String(n.id),
            name: n.name || n.categoryName || 'Category',
            parentId: n.parentId ?? n.parent_id ?? null,
          }))
      );
    } catch (error) {
      // Selection just stays empty; a full clone remains available.
      console.warn('Could not load categories for selective clone', error);
    } finally {
      setCloneLoading(false);
    }
  };

  const submitWorkspace = async () => {
    const name = workspaceForm.workspaceName.trim();
    if (!selectedId || !name || busy) return;
    if (workspaceDialog !== 'edit' && !workspaceForm.status) {
      toast.error('Choose a visibility status for the workspace');
      return;
    }
    setBusy(true);
    try {
      if (workspaceDialog === 'create') {
        await knowledgeHubService.createProjectWorkspace(selectedId, {
          mode: 'scratch',
          workspaceName: name,
          description: workspaceForm.description || null,
          status: workspaceForm.status,
          userId,
        });
        toast.success(`Workspace "${name}" created`);
      } else if (workspaceDialog === 'edit' && editingWorkspace) {
        await knowledgeHubService.updateProjectWorkspace(editingWorkspace.id, {
          workspaceName: name,
          description: workspaceForm.description || null,
          status: workspaceForm.status,
          userId,
        });
        toast.success('Workspace updated');
      } else if (workspaceDialog === 'clone' && cloneSource) {
        if (cloneMode === 'selection' && cloneSelection.length === 0) {
          toast.error('Select at least one category to clone');
          return;
        }
        const res: any = await knowledgeHubService.createProjectWorkspace(selectedId, {
          mode: 'clone',
          workspaceName: name,
          status: workspaceForm.status,
          sourceWorkspaceId: cloneSource.id,
          cloneMode,
          selectedCategoryIds: cloneMode === 'selection' ? cloneSelection : [],
          idempotencyKey:
            typeof crypto !== 'undefined' && 'randomUUID' in crypto
              ? crypto.randomUUID()
              : `clone-${Date.now()}`,
          userId,
        });
        const created = res?.data ?? res;
        if (created?.workspaceId && created?.replayed) {
          toast.info('This clone was already applied; showing the existing workspace');
        } else {
          toast.success(`Workspace cloned from "${cloneSource.workspaceName || cloneSource.name}"`);
        }
      }
      setWorkspaceDialog(null);
      setEditingWorkspace(null);
      setCloneSource(null);
      await loadWorkspaces(selectedId);
      await fetchProjects();
      await refreshProjectScope();
    } catch (error: any) {
      handleApiError(error);
    } finally {
      setBusy(false);
    }
  };

  const setMain = async (row: any) => {
    if (busy || row.isMain) return;
    setBusy(true);
    try {
      await knowledgeHubService.setMainWorkspace(row.id, userId);
      toast.success(`"${row.workspaceName}" is now the Main workspace`);
      await loadWorkspaces(selectedId);
      await refreshProjectScope();
    } catch (error: any) {
      handleApiError(error);
    } finally {
      setBusy(false);
    }
  };

  const changeWorkspaceStatus = async (row: any, status: WorkspaceStatus) => {
    if (busy) return;
    setBusy(true);
    try {
      await knowledgeHubService.setWorkspaceStatus(row.id, status, userId);
      toast.success(`Workspace marked ${statusLabel(status)}`);
      await loadWorkspaces(selectedId);
      await loadStatuses();
      await refreshProjectScope();
    } catch (error: any) {
      handleApiError(error);
    } finally {
      setBusy(false);
    }
  };

  // --- dynamic workspace statuses -----------------------------------------

  const openStatusManager = async () => {
    const list = await loadStatuses();
    setStatusEdits(
      Object.fromEntries(
        list.map((s: any) => [
          s.statusCode,
          {
            displayName: s.displayName,
            badgeColor: s.badgeColor || 'zinc',
            isReaderVisible: !!s.isReaderVisible,
            allowsMain: !!s.allowsMain,
            isActive: !!s.isActive,
          },
        ])
      )
    );
    setStatusForm({
      statusCode: '',
      displayName: '',
      badgeColor: 'blue',
      isReaderVisible: false,
      allowsMain: false,
    });
    setStatusDialog(true);
  };

  const patchStatusEdit = (code: string, patch: Record<string, unknown>) => {
    setStatusEdits((prev) => ({ ...prev, [code]: { ...prev[code], ...patch } }));
  };

  const saveStatusDefinition = async (statusCode: string) => {
    const edit = statusEdits[statusCode];
    if (!edit) return;
    setBusy(true);
    try {
      await knowledgeHubService.updateWorkspaceStatusDefinition(selectedId, statusCode, {
        displayName: edit.displayName,
        badgeColor: edit.badgeColor,
        isReaderVisible: edit.isReaderVisible,
        allowsMain: edit.allowsMain,
        isActive: edit.isActive,
        userId,
      });
      toast.success(`Status "${edit.displayName}" saved`);
      await openStatusManager();
      await loadWorkspaces(selectedId);
    } catch (error: any) {
      handleApiError(error);
    } finally {
      setBusy(false);
    }
  };

  const addStatusDefinition = async () => {
    setBusy(true);
    try {
      await knowledgeHubService.createWorkspaceStatus(selectedId, { ...statusForm, userId });
      toast.success(`Status "${statusForm.displayName}" added`);
      await openStatusManager();
    } catch (error: any) {
      handleApiError(error);
    } finally {
      setBusy(false);
    }
  };

  const removeStatusDefinition = async (statusCode: string) => {
    setBusy(true);
    try {
      await knowledgeHubService.deleteWorkspaceStatusDefinition(selectedId, statusCode, userId);
      toast.success('Status removed');
      await openStatusManager();
    } catch (error: any) {
      handleApiError(error);
    } finally {
      setBusy(false);
    }
  };

  const moveWorkspace = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (busy || target < 0 || target >= workspaces.length) return;
    const ids = workspaces.map((w: any) => w.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    setBusy(true);
    try {
      await knowledgeHubService.reorderProjectWorkspaces(selectedId, ids, userId);
      await loadWorkspaces(selectedId);
    } catch (error: any) {
      handleApiError(error);
    } finally {
      setBusy(false);
    }
  };

  const deleteWorkspace = async () => {
    if (!deleteTarget || busy) return;
    setBusy(true);
    try {
      await knowledgeHubService.deleteProjectWorkspace(deleteTarget.id, userId);
      toast.success('Workspace deleted');
      setDeleteTarget(null);
      await loadWorkspaces(selectedId);
      await fetchProjects();
      await refreshProjectScope();
    } catch (error: any) {
      handleApiError(error);
    } finally {
      setBusy(false);
    }
  };

  const deleteProject = async () => {
    if (!projectDeleteTarget || busy) return;
    setBusy(true);
    const target = projectDeleteTarget;
    try {
      await knowledgeHubService.deleteProject(target.id, userId);
      toast.success(`Project "${target.projectName}" deleted`);
      setProjectDeleteTarget(null);
      if (selectedId === target.id) {
        setSelectedId('');
        setProjectId('');
        setView('list');
      }
      await fetchProjects();
    } catch (error: any) {
      handleApiError(error);
    } finally {
      setBusy(false);
    }
  };

  // --- language actions ---------------------------------------------------

  const submitLanguage = async () => {
    const code = languageForm.code.trim().toLowerCase();
    const name = languageForm.name.trim() || code.toUpperCase();
    if (!selectedId || !/^[a-z]{2}(-[a-z0-9]{2,8})*$/.test(code)) {
      toast.error('Use a language code like en, de or pt-BR');
      return;
    }
    setBusy(true);
    try {
      await knowledgeHubService.createProjectLanguage(selectedId, {
        languageCode: code,
        languageName: name,
        userId,
      });
      toast.success(`Language ${code.toUpperCase()} added`);
      setLanguageDialog(false);
      setLanguageForm({ code: '', name: '' });
      await loadLanguages(selectedId);
      await refreshProjectScope();
    } catch (error: any) {
      handleApiError(error);
    } finally {
      setBusy(false);
    }
  };

  const setDefaultLanguage = async (code: string) => {
    if (!selectedId || busy) return;
    setBusy(true);
    try {
      await knowledgeHubService.setDefaultProjectLanguage(selectedId, code, userId);
      toast.success(`${code.toUpperCase()} is now the default language`);
      await loadLanguages(selectedId);
      await refreshProjectScope();
    } catch (error: any) {
      handleApiError(error);
    } finally {
      setBusy(false);
    }
  };

  const toggleLanguage = async (row: any) => {
    if (!selectedId || busy) return;
    setBusy(true);
    try {
      await knowledgeHubService.updateProjectLanguage(selectedId, row.languageCode, {
        status: row.status === 'inactive' ? 'active' : 'inactive',
      });
      await loadLanguages(selectedId);
      await refreshProjectScope();
    } catch (error: any) {
      handleApiError(error);
    } finally {
      setBusy(false);
    }
  };

  const openInEditor = (workspace: any) => {
    setWorkspaceId(workspace.id);
    setLanguageCode(workspace.defaultLanguageCode || '');
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('tab', 'manage-docs');
        return next;
      },
      { replace: true }
    );
  };

  return (
    <div className="p-6 space-y-6" data-testid="projects-module">
      {view === 'list' && (
        <>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h2 className="text-xl font-bold text-[var(--db-text)]" style={{ fontFamily: 'Sora' }}>
            Documentation Projects
          </h2>
          <p className="mt-1 text-xs text-[var(--db-text3)]">
            A project owns its workspaces, language set and Reader Site. Every project keeps
            exactly one Main workspace, and Main is always Public.
          </p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto">
          <Input
            value={projectSearch}
            onChange={(e) => setProjectSearch(e.target.value)}
            placeholder="Search projects…"
            className="h-9 w-full bg-[var(--db-surface)] sm:w-56"
          />
          <Button onClick={openCreateProject} className="gap-2 bg-[var(--db-accent)] text-[var(--db-bg)]">
            <Plus size={15} /> New project
          </Button>
        </div>
      </div>

      {/* Project cards */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {(projects || []).length === 0 && (
          <div className="col-span-full rounded-xl border border-dashed border-[var(--db-border)] p-8 text-center text-sm text-[var(--db-text3)]">
            No documentation projects yet. Create one to get a Main V1 workspace automatically.
          </div>
        )}
        {(projects || []).length > 0 && filteredProjects.length === 0 && (
          <div className="col-span-full rounded-xl border border-dashed border-[var(--db-border)] p-8 text-center text-sm text-[var(--db-text3)]">
            No projects match “{projectSearch}”.
          </div>
        )}
        {filteredProjects.map((project: any) => (
          <div
            key={project.id}
            className={cn(
              'rounded-xl border bg-[var(--db-surface)] p-4 transition-all',
              project.id === selectedId
                ? 'border-[var(--db-accent)]/50 shadow-[0_0_0_1px_var(--db-accent)]/10'
                : 'border-[var(--db-border)] hover:border-[var(--db-border2)]'
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <FolderKanban size={16} className="text-[var(--db-purple)] shrink-0" />
                <button
                  onClick={() => openProject(project.id)}
                  className="truncate text-sm font-bold text-[var(--db-text)] hover:text-[var(--db-accent)] text-left"
                >
                  {project.projectName}
                </button>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <StatusBadge status={project.projectStatus} styles={PROJECT_STATUS_STYLE} />
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setProjectDeleteTarget(project);
                  }}
                  className="rounded p-1 text-[var(--db-text3)] hover:bg-red-500/10 hover:text-red-400"
                  title="Delete project"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
            <p className="mt-2 line-clamp-2 min-h-[32px] text-[11px] text-[var(--db-text3)]">
              {project.description || 'No description'}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {(project.products || []).slice(0, 3).map((product: any) => (
                <span
                  key={product.id}
                  className="rounded-md border border-[var(--db-border)] bg-[var(--db-surface2)] px-2 py-0.5 text-[10px] text-[var(--db-text2)]"
                >
                  {product.name}
                </span>
              ))}
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-[var(--db-border)] pt-3 text-[10px] text-[var(--db-text3)]">
              <span>
                {project.workspaceCount ?? 0}/{WORKSPACE_LIMIT} workspaces · {(project.defaultLanguageCode || 'en').toUpperCase()}
              </span>
              <button
                onClick={() => openProject(project.id)}
                className="inline-flex items-center gap-1 font-semibold text-[var(--db-blue)] hover:text-[var(--db-accent)]"
              >
                Open <ChevronRight size={12} />
              </button>
            </div>
          </div>
        ))}
      </div>
        </>
      )}

      {view === 'detail' && (
        <button
          onClick={() => setView('list')}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--db-text2)] hover:text-[var(--db-accent)]"
        >
          <ChevronRight size={13} className="rotate-180" /> All projects
        </button>
      )}

      {view === 'detail' && selectedProject && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_360px]">
          {/* Workspaces */}
          <div className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--db-border)] px-4 py-3">
              <div>
                <h3 className="text-sm font-bold text-[var(--db-text)]">
                  Workspaces · {selectedProject.projectName}
                </h3>
                <p className="text-[10px] text-[var(--db-text3)]">
                  {workspaces.length}/{WORKSPACE_LIMIT} workspaces ·{' '}
                  {workspaceStatuses.filter((s: any) => s.isActive).length} active status(es); Reader
                  Site visibility and Main eligibility follow each status.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="sm" className="gap-1 text-xs">
                      Project status
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-40">
                    {(['active', 'draft', 'archived'] as ProjectStatus[]).map((status) => (
                      <DropdownMenuItem
                        key={status}
                        onClick={() => void changeProjectStatus(status)}
                        className="gap-2 capitalize"
                      >
                        {selectedProject.projectStatus === status ? <Check size={12} /> : <span className="w-3" />}
                        {status}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
                <Button variant="ghost" size="sm" onClick={openEditProject} className="gap-1 text-xs">
                  <Pencil size={12} /> Edit
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void openStatusManager()}
                  className="gap-1 text-xs"
                  title="Manage workspace statuses"
                >
                  <Settings2 size={12} /> Statuses
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setProjectDeleteTarget(selectedProject)}
                  className="gap-1 text-xs text-red-400 hover:text-red-300"
                  title="Delete this project"
                >
                  <Trash2 size={12} /> Delete
                </Button>
                <Button
                  size="sm"
                  onClick={openCreateWorkspace}
                  disabled={atWorkspaceLimit}
                  title={
                    atWorkspaceLimit
                      ? `Maximum of ${WORKSPACE_LIMIT} workspaces reached`
                      : 'Create workspace'
                  }
                  className="gap-1 bg-[var(--db-accent)] text-[var(--db-bg)]"
                >
                  <Plus size={13} /> Workspace
                </Button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--db-border)] text-[10px] uppercase tracking-wider text-[var(--db-text3)]">
                    <th className="px-4 py-2 font-bold">Workspace</th>
                    <th className="px-3 py-2 font-bold">Status</th>
                    <th className="px-3 py-2 font-bold">Main</th>
                    <th className="px-3 py-2 font-bold">Content</th>
                    <th className="px-3 py-2 font-bold">Language</th>
                    <th className="px-3 py-2 text-right font-bold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {workspacesLoading && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-[var(--db-text3)]">
                        <Loader2 size={16} className="mx-auto animate-spin" />
                      </td>
                    </tr>
                  )}
                  {!workspacesLoading && workspaces.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-[var(--db-text3)]">
                        No workspaces in this project yet.
                      </td>
                    </tr>
                  )}
                  {!workspacesLoading &&
                    workspaces.map((row: any, index: number) => (
                      <tr
                        key={row.id}
                        className={cn(
                          'border-b border-[var(--db-border)] last:border-0',
                          row.id === workspaceId && 'bg-[var(--db-surface2)]/50'
                        )}
                      >
                        <td className="px-4 py-2.5">
                          <button
                            onClick={() => openInEditor(row)}
                            className="text-left font-semibold text-[var(--db-text)] hover:text-[var(--db-accent)]"
                            title="Open in Manage Docs"
                          >
                            {row.workspaceName}
                          </button>
                          <div className="text-[10px] text-[var(--db-text3)]">
                            {row.workspaceSlug || row.id.slice(0, 8)}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button>
                                <StatusBadge
                                  status={row.workspaceStatus}
                                  label={statusLabel(row.workspaceStatus)}
                                  styles={statusStyles(row.workspaceStatus)}
                                />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start" className="w-44">
                              <DropdownMenuLabel className="text-[10px] uppercase tracking-wider text-[var(--db-text3)]">
                                Visibility
                              </DropdownMenuLabel>
                              {workspaceStatuses
                                .filter(
                                  (s: any) => s.isActive || s.statusCode === row.workspaceStatus
                                )
                                .map((s: any) => (
                                  <DropdownMenuItem
                                    key={s.statusCode}
                                    onClick={() => void changeWorkspaceStatus(row, s.statusCode)}
                                    disabled={!!row.isMain && !s.allowsMain}
                                    className="gap-2"
                                    title={
                                      row.isMain && !s.allowsMain
                                        ? 'The Main workspace needs a status that allows Main'
                                        : s.isReaderVisible
                                          ? 'Served by the Reader Site'
                                          : 'Internal only'
                                    }
                                  >
                                    {row.workspaceStatus === s.statusCode ? (
                                      <Check size={12} />
                                    ) : (
                                      <span className="w-3" />
                                    )}
                                    <span className="flex-1">{s.displayName}</span>
                                    {s.isReaderVisible && (
                                      <Globe size={10} className="text-[var(--db-text3)]" />
                                    )}
                                  </DropdownMenuItem>
                                ))}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                        <td className="px-3 py-2.5">
                          <button
                            onClick={() => void setMain(row)}
                            title={row.isMain ? 'Main workspace' : 'Make this the Main workspace'}
                            className={cn(
                              'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold',
                              row.isMain
                                ? 'border-[var(--db-accent)]/40 bg-[var(--db-accent)]/10 text-[var(--db-accent)]'
                                : 'border-[var(--db-border)] text-[var(--db-text3)] hover:text-[var(--db-text)]'
                            )}
                          >
                            <Star size={11} className={row.isMain ? 'fill-current' : ''} />
                            {row.isMain ? 'Main' : 'Set'}
                          </button>
                        </td>
                        <td className="px-3 py-2.5 text-[11px] text-[var(--db-text2)]">
                          {row.categoryCount ?? 0} cat · {row.articleCount ?? 0} art
                        </td>
                        <td className="px-3 py-2.5 text-[11px] text-[var(--db-text2)]">
                          {(row.defaultLanguageCode || selectedProject.defaultLanguageCode || 'en').toUpperCase()}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => setDeleteTarget(row)}
                              disabled={
                                busy ||
                                !!row.isMain ||
                                (row.categoryCount ?? 0) + (row.articleCount ?? 0) > 0
                              }
                              className="rounded p-1 text-[var(--db-text3)] hover:text-red-400 disabled:opacity-30"
                              title={
                                row.isMain
                                  ? 'The Main workspace cannot be deleted'
                                  : (row.categoryCount ?? 0) + (row.articleCount ?? 0) > 0
                                    ? "Move or delete this workspace's content first"
                                    : 'Delete workspace'
                              }
                            >
                              <Trash2 size={13} />
                            </button>
                            <button
                              onClick={() => void moveWorkspace(index, -1)}
                              disabled={index === 0 || busy}
                              className="rounded p-1 text-[var(--db-text3)] hover:text-[var(--db-text)] disabled:opacity-30"
                              title="Move up"
                            >
                              <ArrowUp size={13} />
                            </button>
                            <button
                              onClick={() => void moveWorkspace(index, 1)}
                              disabled={index === workspaces.length - 1 || busy}
                              className="rounded p-1 text-[var(--db-text3)] hover:text-[var(--db-text)] disabled:opacity-30"
                              title="Move down"
                            >
                              <ArrowDown size={13} />
                            </button>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <button
                                  className="rounded px-1.5 py-1 text-[var(--db-text3)] hover:text-[var(--db-text)]"
                                  title="More actions"
                                >
                                  ···
                                </button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-48">
                                <DropdownMenuItem
                                  onClick={() => openEditWorkspace(row)}
                                  className="gap-2"
                                >
                                  <Pencil size={13} /> Rename / edit
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => void openCloneWorkspace(row)}
                                  disabled={atWorkspaceLimit}
                                  className="gap-2"
                                >
                                  <Copy size={13} /> Clone workspace
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => setWorkspaceId(row.id)}
                                  className="gap-2"
                                >
                                  <FolderKanban size={13} /> Set as active
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  onClick={() => setDeleteTarget(row)}
                                  className="gap-2 text-red-400"
                                >
                                  <Trash2 size={13} /> Delete
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Languages */}
          <div className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)]">
            <div className="flex items-center justify-between border-b border-[var(--db-border)] px-4 py-3">
              <div className="flex items-center gap-2">
                <Languages size={15} className="text-[var(--db-blue)]" />
                <h3 className="text-sm font-bold text-[var(--db-text)]">Languages</h3>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setLanguageForm({ code: '', name: '' });
                  setLanguageDialog(true);
                }}
                className="gap-1 text-xs"
              >
                <Plus size={12} /> Add
              </Button>
            </div>
            <div className="divide-y divide-[var(--db-border)]">
              {projectLanguages.length === 0 && (
                <p className="px-4 py-6 text-center text-[11px] text-[var(--db-text3)]">
                  No languages configured.
                </p>
              )}
              {projectLanguages.map((language: any) => (
                <div key={language.languageCode} className="flex items-center gap-2 px-4 py-2.5">
                  <Globe size={13} className="text-[var(--db-text3)] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-bold text-[var(--db-blue)]">
                        {String(language.languageCode).toUpperCase()}
                      </span>
                      {language.isDefault && (
                        <span className="rounded border border-[var(--db-accent)]/30 bg-[var(--db-accent)]/10 px-1.5 text-[9px] font-bold text-[var(--db-accent)]">
                          DEFAULT
                        </span>
                      )}
                      {language.status === 'inactive' && (
                        <span className="text-[9px] uppercase text-[var(--db-text3)]">inactive</span>
                      )}
                    </div>
                    <div className="truncate text-[11px] text-[var(--db-text2)]">
                      {language.languageName}
                    </div>
                    <div className="text-[10px] text-[var(--db-text3)]">
                      {language.categoryCount ?? 0} categories · {language.articleCount ?? 0} articles
                    </div>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button className="rounded px-1.5 py-1 text-[var(--db-text3)] hover:text-[var(--db-text)]">
                        ···
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-44">
                      <DropdownMenuItem
                        onClick={() => void setDefaultLanguage(language.languageCode)}
                        disabled={language.isDefault}
                        className="gap-2"
                      >
                        <Star size={13} /> Make default
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => void toggleLanguage(language)}
                        className="gap-2"
                      >
                        {language.status === 'inactive' ? 'Activate' : 'Deactivate'}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              ))}
            </div>
            <div className="flex items-start gap-2 border-t border-[var(--db-border)] px-4 py-2.5 text-[10px] leading-relaxed text-[var(--db-text3)]">
              <AlertTriangle size={12} className="mt-0.5 shrink-0" />
              <span>
                Adding a language starts empty: it never copies or overwrites another language's
                content.
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Project dialog */}
      <Dialog open={!!projectDialog} onOpenChange={(open) => !open && setProjectDialog(null)}>
        <DialogContent className="max-w-md bg-[var(--db-surface)] border-[var(--db-border)]">
          <DialogHeader>
            <DialogTitle>{projectDialog === 'create' ? 'New documentation project' : 'Edit project'}</DialogTitle>
            <DialogDescription className="text-xs text-[var(--db-text3)]">
              A new project starts with a Main "V1" workspace and its default language.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)]">
                Project name
              </label>
              <Input
                autoFocus
                value={projectForm.projectName}
                onChange={(e) => setProjectForm((f) => ({ ...f, projectName: e.target.value }))}
                placeholder="Product documentation"
                className="mt-1 h-9"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)]">
                Description
              </label>
              <Input
                value={projectForm.description}
                onChange={(e) => setProjectForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="What this documentation covers"
                className="mt-1 h-9"
              />
            </div>
            {projectDialog === 'create' && (
              <>
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)]">
                    Product
                  </label>
                  <select
                    value={projectForm.productId}
                    onChange={(e) => setProjectForm((f) => ({ ...f, productId: e.target.value }))}
                    className="mt-1 h-9 w-full rounded-md border border-[var(--db-border)] bg-[var(--db-surface2)] px-2 text-sm text-[var(--db-text)]"
                  >
                    <option value="">Select a product…</option>
                    {(products || []).map((product: any) => (
                      <option key={product.id} value={product.id}>
                        {product.name || product.product_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)]">
                    Default language code
                  </label>
                  <Input
                    value={projectForm.defaultLanguageCode}
                    onChange={(e) =>
                      setProjectForm((f) => ({ ...f, defaultLanguageCode: e.target.value }))
                    }
                    placeholder="en"
                    className="mt-1 h-9"
                  />
                </div>
              </>
            )}
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setProjectDialog(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => void submitProject()}
              disabled={busy || !projectForm.projectName.trim()}
              className="gap-2 bg-[var(--db-accent)] text-[var(--db-bg)]"
            >
              {busy && <Loader2 size={14} className="animate-spin" />}
              {projectDialog === 'create' ? 'Create project' : 'Save'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Workspace dialog (create / edit / clone) */}
      <Dialog open={!!workspaceDialog} onOpenChange={(open) => !open && setWorkspaceDialog(null)}>
        <DialogContent className="max-w-lg bg-[var(--db-surface)] border-[var(--db-border)]">
          <DialogHeader>
            <DialogTitle>
              {workspaceDialog === 'create'
                ? 'New workspace'
                : workspaceDialog === 'edit'
                  ? 'Edit workspace'
                  : `Clone "${cloneSource?.workspaceName || ''}"`}
            </DialogTitle>
            <DialogDescription className="text-xs text-[var(--db-text3)]">
              {workspaceDialog === 'clone'
                ? 'Cloning copies content into an independent draft workspace. The source is never modified.'
                : 'Workspaces group categories and articles inside a project.'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div>
              <label className="text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)]">
                Name
              </label>
              <Input
                autoFocus
                value={workspaceForm.workspaceName}
                onChange={(e) =>
                  setWorkspaceForm((f) => ({ ...f, workspaceName: e.target.value }))
                }
                className="mt-1 h-9"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)]">
                Description
              </label>
              <Input
                value={workspaceForm.description}
                onChange={(e) =>
                  setWorkspaceForm((f) => ({ ...f, description: e.target.value }))
                }
                className="mt-1 h-9"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)]">
                Visibility
              </label>
              <select
                value={workspaceForm.status}
                onChange={(e) => setWorkspaceForm((f) => ({ ...f, status: e.target.value }))}
                className="mt-1 h-9 w-full rounded-md border border-[var(--db-border)] bg-[var(--db-surface2)] px-2 text-sm text-[var(--db-text)]"
              >
                <option value="" disabled>
                  Select status
                </option>
                {workspaceStatuses
                  .filter(
                    (s: any) => s.isActive || s.statusCode === workspaceForm.status
                  )
                  .map((s: any) => (
                    <option
                      key={s.statusCode}
                      value={s.statusCode}
                      disabled={!!editingWorkspace?.isMain && !s.allowsMain}
                    >
                      {s.displayName}
                      {s.isReaderVisible ? ' — served by the Reader Site' : ' — internal only'}
                      {s.allowsMain ? ' — Main eligible' : ''}
                    </option>
                  ))}
              </select>
              <p className="mt-1 text-[10px] text-[var(--db-text3)]">
                The list is managed in <span className="font-semibold">Statuses</span>. Reader Site
                visibility and Main eligibility follow the selected status.
              </p>
            </div>

            {workspaceDialog === 'clone' && (
              <div className="space-y-2 rounded-lg border border-[var(--db-border)] p-3">
                <div className="flex items-center gap-4 text-xs">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="radio"
                      checked={cloneMode === 'full'}
                      onChange={() => setCloneMode('full')}
                    />
                    Full clone
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="radio"
                      checked={cloneMode === 'selection'}
                      onChange={() => setCloneMode('selection')}
                    />
                    Selected categories
                  </label>
                </div>
                {cloneMode === 'selection' && (
                  <div className="max-h-44 space-y-1 overflow-y-auto custom-scrollbar pr-1">
                    {cloneLoading && (
                      <div className="py-4 text-center">
                        <Loader2 size={14} className="mx-auto animate-spin" />
                      </div>
                    )}
                    {!cloneLoading && cloneCategories.length === 0 && (
                      <p className="py-2 text-[11px] text-[var(--db-text3)]">
                        This workspace has no categories to select.
                      </p>
                    )}
                    {cloneCategories.map((category) => (
                      <label
                        key={category.id}
                        className="flex items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-[var(--db-surface2)]"
                      >
                        <input
                          type="checkbox"
                          checked={cloneSelection.includes(category.id)}
                          onChange={(e) =>
                            setCloneSelection((prev) =>
                              e.target.checked
                                ? [...prev, category.id]
                                : prev.filter((id) => id !== category.id)
                            )
                          }
                        />
                        <span className="truncate">{category.name}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="mt-4 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setWorkspaceDialog(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => void submitWorkspace()}
              disabled={busy || !workspaceForm.workspaceName.trim()}
              className="gap-2 bg-[var(--db-accent)] text-[var(--db-bg)]"
            >
              {busy && <Loader2 size={14} className="animate-spin" />}
              {workspaceDialog === 'clone' ? 'Clone workspace' : 'Save'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Language dialog */}
      <Dialog open={languageDialog} onOpenChange={setLanguageDialog}>
        <DialogContent className="max-w-sm bg-[var(--db-surface)] border-[var(--db-border)]">
          <DialogHeader>
            <DialogTitle>Add language</DialogTitle>
            <DialogDescription className="text-xs text-[var(--db-text3)]">
              The language starts empty. Existing content is never copied into it.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)]">
                Code
              </label>
              <Input
                autoFocus
                value={languageForm.code}
                onChange={(e) => setLanguageForm((f) => ({ ...f, code: e.target.value }))}
                placeholder="de"
                className="mt-1 h-9"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)]">
                Display name
              </label>
              <Input
                value={languageForm.name}
                onChange={(e) => setLanguageForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="German"
                className="mt-1 h-9"
              />
            </div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setLanguageDialog(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => void submitLanguage()}
              disabled={busy || !languageForm.code.trim()}
              className="gap-2 bg-[var(--db-accent)] text-[var(--db-bg)]"
            >
              {busy && <Loader2 size={14} className="animate-spin" />}
              Add language
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Workspace status vocabulary (dynamic) */}
      <Dialog open={statusDialog} onOpenChange={setStatusDialog}>
        <DialogContent className="max-w-lg bg-[var(--db-surface)] border-[var(--db-border)]">
          <DialogHeader>
            <DialogTitle>Workspace statuses</DialogTitle>
            <DialogDescription className="text-xs text-[var(--db-text3)]">
              Manage the status list here; it drives every workspace badge, picker and the Reader
              Site. Reader-visible statuses can be served; Main-eligible statuses can back the
              project's Main workspace.
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-72 space-y-2 overflow-y-auto custom-scrollbar pr-1">
            {workspaceStatuses.map((s: any) => {
              const edit = statusEdits[s.statusCode];
              if (!edit) return null;
              return (
                <div
                  key={s.statusCode}
                  className="rounded-lg border border-[var(--db-border)] p-2.5"
                >
                  <div className="flex items-center gap-2">
                    <StatusBadge
                      status={s.statusCode}
                      label={edit.displayName || s.displayName}
                      styles={statusStyles(s.statusCode)}
                    />
                    <code className="text-[10px] text-[var(--db-text3)]">{s.statusCode}</code>
                    <span className="ml-auto text-[10px] text-[var(--db-text3)]">
                      {s.workspaceCount ?? 0} workspace(s)
                    </span>

                  </div>
                  <div className="mt-2 grid grid-cols-[1fr_auto] gap-2">
                    <Input
                      value={edit.displayName}
                      onChange={(e) =>
                        patchStatusEdit(s.statusCode, { displayName: e.target.value })
                      }
                      className="h-8"
                    />
                    <select
                      value={edit.badgeColor}
                      onChange={(e) =>
                        patchStatusEdit(s.statusCode, { badgeColor: e.target.value })
                      }
                      className="h-8 rounded-md border border-[var(--db-border)] bg-[var(--db-surface2)] px-2 text-xs text-[var(--db-text)]"
                    >
                      {STATUS_BADGE_COLORS.map((color) => (
                        <option key={color} value={color}>
                          {color}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-[var(--db-text2)]">
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={edit.isReaderVisible}
                        disabled={edit.allowsMain}
                        onChange={(e) =>
                          patchStatusEdit(s.statusCode, { isReaderVisible: e.target.checked })
                        }
                      />
                      Reader Site
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={edit.allowsMain}
                        onChange={(e) =>
                          patchStatusEdit(s.statusCode, {
                            allowsMain: e.target.checked,
                            ...(e.target.checked ? { isReaderVisible: true } : {}),
                          })
                        }
                      />
                      Main eligible
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={edit.isActive}
                        onChange={(e) =>
                          patchStatusEdit(s.statusCode, { isActive: e.target.checked })
                        }
                      />
                      Active
                    </label>
                    <div className="ml-auto flex items-center gap-1">
                      {!s.workspaceCount && (
                        <button
                          onClick={() => void removeStatusDefinition(s.statusCode)}
                          className="rounded p-1 text-[var(--db-text3)] hover:text-red-400"
                          title="Delete status"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => void saveStatusDefinition(s.statusCode)}
                        disabled={busy || !edit.displayName.trim()}
                        className="h-7 text-xs"
                      >
                        Save
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="rounded-lg border border-dashed border-[var(--db-border)] p-2.5">
            <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--db-text3)]">
              Add status
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Input
                placeholder="code (staging)"
                value={statusForm.statusCode}
                onChange={(e) =>
                  setStatusForm((f) => ({ ...f, statusCode: e.target.value }))
                }
                className="h-8"
              />
              <Input
                placeholder="Display name"
                value={statusForm.displayName}
                onChange={(e) =>
                  setStatusForm((f) => ({ ...f, displayName: e.target.value }))
                }
                className="h-8"
              />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-[var(--db-text2)]">
              <select
                value={statusForm.badgeColor}
                onChange={(e) =>
                  setStatusForm((f) => ({ ...f, badgeColor: e.target.value }))
                }
                className="h-8 rounded-md border border-[var(--db-border)] bg-[var(--db-surface2)] px-2 text-xs text-[var(--db-text)]"
              >
                {STATUS_BADGE_COLORS.map((color) => (
                  <option key={color} value={color}>
                    {color}
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={statusForm.isReaderVisible}
                  disabled={statusForm.allowsMain}
                  onChange={(e) =>
                    setStatusForm((f) => ({ ...f, isReaderVisible: e.target.checked }))
                  }
                />
                Reader Site
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={statusForm.allowsMain}
                  onChange={(e) =>
                    setStatusForm((f) => ({
                      ...f,
                      allowsMain: e.target.checked,
                      ...(e.target.checked ? { isReaderVisible: true } : {}),
                    }))
                  }
                />
                Main eligible
              </label>
              <Button
                size="sm"
                onClick={() => void addStatusDefinition()}
                disabled={
                  busy ||
                  statusForm.statusCode.trim().length < 2 ||
                  !statusForm.displayName.trim()
                }
                className="ml-auto h-7 gap-1 text-xs"
              >
                <Plus size={12} /> Add
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!projectDeleteTarget}
        title={`Delete project "${projectDeleteTarget?.projectName || ''}"?`}
        description="Only empty projects can be deleted: every workspace in it must have no categories or articles. Its workspaces, languages, members and clone history are removed with it. This cannot be undone."
        confirmLabel="Delete project"
        destructive
        busy={busy}
        onConfirm={() => void deleteProject()}
        onClose={() => setProjectDeleteTarget(null)}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title={`Delete workspace "${deleteTarget?.workspaceName || ''}"?`}
        description="The workspace must be empty and can never be the Main workspace. This cannot be undone."
        confirmLabel="Delete workspace"
        destructive
        busy={busy}
        onConfirm={() => void deleteWorkspace()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
