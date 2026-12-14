import React, { useState } from 'react';
import { useSettings } from './SettingsStore';
import {
  ConfirmModal, ToastContainer, SettingsBreadcrumb, SettingsSearch, HelpPanel,
  SettingsHeader, AddButton, FormField, Input, Select, Textarea, Toggle, Badge, SaveBar, ColorPicker, CrudModal
} from './reusable';
import type { Workspace, Language, Status, TagGroup, Label, User, Role, ApiToken, Backup } from './types';
import {
  Settings, LayoutDashboard, Globe, Languages, GitBranch, CircleDot, Tags, Tag,
  BookOpen, Palette, Monitor, Search, Shield, Users, UserCog, Key,
  Activity, HardDrive, Download, Image, Bell, Bot,
  X, ChevronRight, ChevronDown, Plus, Check, Trash2, Edit3,
  Eye, ExternalLink, Clock, FileText, BarChart3, Zap, RefreshCw,
  Upload, Lock, Server, Wifi, Database, Cpu, AlertTriangle,
  ArrowLeft, ArrowRight, Save, Copy, Moon, Sun, HelpCircle,
  PanelRightOpen, PanelRightClose, Undo2,
} from 'lucide-react';

const NAV_ITEMS: ({ label: string; id: string; icon: any; children?: { id: string; label: string; icon: any }[] })[] = [
  { label: 'Overview', id: 'overview', icon: LayoutDashboard },
  {
    label: 'General', id: 'general', icon: Settings,
    children: [
      { id: 'workspace', label: 'Workspace', icon: Globe },
      { id: 'languages', label: 'Languages', icon: Languages },
      { id: 'workflow', label: 'Workflow Designer', icon: GitBranch },
      { id: 'statuses', label: 'Statuses', icon: CircleDot },
      { id: 'tags', label: 'Tags', icon: Tags },
      { id: 'labels', label: 'Labels', icon: Tag },
    ],
  },
  {
    label: 'Knowledge Base', id: 'knowledge-base', icon: BookOpen,
    children: [
      { id: 'site', label: 'Site Settings', icon: Globe },
      { id: 'customization', label: 'Customization', icon: Palette },
      { id: 'themes', label: 'Themes', icon: Monitor },
      { id: 'seo', label: 'SEO', icon: Search },
    ],
  },
  {
    label: 'Access', id: 'access', icon: Shield,
    children: [
      { id: 'users', label: 'Users', icon: Users },
      { id: 'roles', label: 'Roles & Permissions', icon: UserCog },
      { id: 'sso', label: 'SSO & Auth', icon: Key },
    ],
  },
  {
    label: 'Security', id: 'security', icon: Lock,
    children: [
      { id: 'policies', label: 'Security Policies', icon: Shield },
      { id: 'api-tokens', label: 'API Tokens', icon: Key },
    ],
  },
  {
    label: 'Monitoring', id: 'monitoring', icon: Activity,
    children: [
      { id: 'audit', label: 'Audit Logs', icon: FileText },
      { id: 'system-health', label: 'System Health', icon: Server },
    ],
  },
  {
    label: 'Data', id: 'data', icon: HardDrive,
    children: [
      { id: 'backup', label: 'Backup & Restore', icon: Download },
      { id: 'migration', label: 'Content Migration', icon: Upload },
    ],
  },
  { label: 'Branding', id: 'branding', icon: Image },
  { label: 'Notifications', id: 'notifications', icon: Bell },
  { label: 'AI Settings', id: 'ai', icon: Bot },
];

const NAV_ICONS: Record<string, string> = {
  overview: '📊', workspace: '🌐', languages: '🌍', workflow: '🔀', statuses: '⭕',
  tags: '🏷️', labels: '🔖', site: '🌐', customization: '🎨', themes: '🖥️',
  seo: '🔍', users: '👥', roles: '🔑', sso: '🔐', policies: '🛡️',
  'api-tokens': '🔑', audit: '📋', 'system-health': '❤️', backup: '💾',
  migration: '📦', branding: '🎯', notifications: '🔔', ai: '🤖',
};

function StatCard({ label, value, sub, color }: { label: string; value: string | number; sub?: string; color?: string }) {
  return (
    <div className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] p-4 hover:border-[var(--db-border2)] transition-all">
      <div className="text-[10px] text-[var(--db-text3)] uppercase tracking-wider mb-1 font-semibold">{label}</div>
      <div className="text-xl font-bold" style={{ fontFamily: 'Sora', color: color || 'var(--db-text)' }}>{value}</div>
      {sub && <div className="text-[10px] text-[var(--db-text2)] mt-0.5">{sub}</div>}
    </div>
  );
}

function OverviewDashboard() {
  const { state, navigate } = useSettings();
  const s = state.stats;
  return (
    <div className="space-y-6 max-w-4xl">
      <div><h2 className="text-lg font-bold" style={{ fontFamily: 'Sora' }}>Settings Overview</h2><p className="text-sm text-[var(--db-text2)]">Central configuration hub for your Knowledge Hub.</p></div>
      <div className="grid grid-cols-4 gap-3">
        <StatCard label="Workspaces" value={s.workspaces} />
        <StatCard label="Languages" value={s.languages} />
        <StatCard label="Users" value={s.users} />
        <StatCard label="Teams" value={s.teams} />
        <StatCard label="Roles" value={s.roles} />
        <StatCard label="Published" value={s.publishedContent} color="var(--db-green)" />
        <StatCard label="Drafts" value={s.draftContent} color="var(--db-yellow)" />
        <StatCard label="API Tokens" value={s.apiTokens} />
        <StatCard label="Storage" value={s.storageUsed} sub={`of ${s.storageTotal}`} />
        <StatCard label="System Health" value={s.systemHealth} color="var(--db-green)" sub={`${s.uptime} uptime`} />
        <StatCard label="Recent Errors" value={s.recentErrors} color="var(--db-green)" />
        <StatCard label="Uptime" value={s.uptime} color="var(--db-accent)" />
      </div>
      <div className="grid grid-cols-2 gap-6">
        <div className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] p-5 space-y-3">
          <h3 className="font-bold text-sm" style={{ fontFamily: 'Sora' }}>Quick Actions</h3>
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => navigate('workspace')} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-xs text-[var(--db-text)] hover:border-[var(--db-accent)]/30 transition-all"><Plus size={13} /> New Workspace</button>
            <button onClick={() => navigate('users')} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-xs text-[var(--db-text)] hover:border-[var(--db-accent)]/30 transition-all"><Users size={13} /> Invite Users</button>
            <button onClick={() => navigate('backup')} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-xs text-[var(--db-text)] hover:border-[var(--db-accent)]/30 transition-all"><RefreshCw size={13} /> Run Backup</button>
            <button onClick={() => navigate('policies')} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-xs text-[var(--db-text)] hover:border-[var(--db-accent)]/30 transition-all"><Shield size={13} /> Security Review</button>
          </div>
        </div>
        <div className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] p-5 space-y-3">
          <h3 className="font-bold text-sm" style={{ fontFamily: 'Sora' }}>Security Status</h3>
          <div className="space-y-2">
            {[{ label: 'MFA', status: 'Not Configured', ok: false }, { label: 'SSL', status: 'Active', ok: true }, { label: 'Password Policy', status: 'Strong', ok: true }, { label: 'API Security', status: 'Configured', ok: true }].map((item) => (
              <div key={item.label} className="flex items-center justify-between py-1.5">
                <span className="text-xs text-[var(--db-text2)]">{item.label}</span>
                <span className={`text-xs font-medium flex items-center gap-1.5 ${item.ok ? 'text-[var(--db-green)]' : 'text-[var(--db-yellow)]'}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${item.ok ? 'bg-[var(--db-green)]' : 'bg-[var(--db-yellow)]'}`} />{item.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-sm" style={{ fontFamily: 'Sora' }}>Recent Changes</h3>
          <span className="text-[10px] text-[var(--db-text3)]">Last 24 hours</span>
        </div>
        <div className="space-y-2">
          {state.auditLogs.slice(0, 6).map((act) => (
            <div key={act.id} className="flex items-center gap-3 py-2 border-b border-[var(--db-border)] last:border-0">
              <div className="w-7 h-7 rounded-lg bg-[var(--db-surface2)] flex items-center justify-center shrink-0">
                {act.module === 'SEO' && <Settings size={12} className="text-[var(--db-accent)]" />}
                {act.module === 'Workspace' && <Globe size={12} className="text-[var(--db-blue)]" />}
                {act.module === 'Roles' && <UserCog size={12} className="text-[var(--db-purple)]" />}
                {act.module === 'Backup' && <HardDrive size={12} className="text-[var(--db-green)]" />}
                {act.module === 'Languages' && <Languages size={12} className="text-[var(--db-yellow)]" />}
                {act.module === 'API' || act.module === 'Auth' ? <Key size={12} className="text-[var(--db-red)]" /> : null}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs text-[var(--db-text)] truncate">{act.user} - {act.action}</p>
                <span className="text-[10px] text-[var(--db-text3)]">{act.timestamp}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function WorkspacePanel() {
  const { state, dispatch, toast, addAudit } = useSettings();
  const [showModal, setShowModal] = useState(false);
  const [edit, setEdit] = useState<Workspace | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', description: '', defaultLanguage: '', visibility: 'Public' as const });
  const resetForm = () => setForm({ name: '', description: '', defaultLanguage: 'en', visibility: 'Public' });
  const openNew = () => { setEdit(null); resetForm(); setShowModal(true); };
  const openEdit = (w: Workspace) => { setEdit(w); setForm({ name: w.name, description: w.description, defaultLanguage: w.defaultLanguage, visibility: w.visibility }); setShowModal(true); };
  const save = () => {
    if (edit) {
      dispatch({ type: 'UPDATE_WORKSPACE', payload: { ...edit, ...form } });
      toast('success', 'Workspace updated');
      addAudit('Workspace updated', 'Workspace');
    } else {
      const ws: Workspace = { id: `ws-${Date.now()}`, name: form.name, status: 'Active', languages: 1, members: 0, storage: '0 GB', createdAt: new Date().toISOString().split('T')[0], description: form.description, defaultLanguage: form.defaultLanguage, visibility: form.visibility };
      dispatch({ type: 'ADD_WORKSPACE', payload: ws });
      toast('success', 'Workspace created');
      addAudit('Workspace created', 'Workspace');
    }
    setShowModal(false);
  };
  const del = () => { if (confirm) { dispatch({ type: 'DELETE_WORKSPACE', payload: confirm }); toast('success', 'Workspace deleted'); addAudit('Workspace deleted', 'Workspace'); setConfirm(null); } };
  return (
    <div className="space-y-6 max-w-4xl">
      <SettingsHeader title="Workspace Management" desc="Manage multiple workspaces with independent settings and branding." action={<AddButton onClick={openNew} label="New Workspace" />} />
      <SettingsBreadcrumb />
      <div className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] overflow-hidden">
        <table className="w-full">
          <thead><tr className="border-b border-[var(--db-border)] bg-[var(--db-surface2)]">
            <th className="text-left px-4 py-3 text-[10px] font-semibold text-[var(--db-text3)] uppercase tracking-wider">Name</th>
            <th className="text-left px-4 py-3 text-[10px] font-semibold text-[var(--db-text3)] uppercase tracking-wider">Status</th>
            <th className="text-left px-4 py-3 text-[10px] font-semibold text-[var(--db-text3)] uppercase tracking-wider">Languages</th>
            <th className="text-left px-4 py-3 text-[10px] font-semibold text-[var(--db-text3)] uppercase tracking-wider">Members</th>
            <th className="text-left px-4 py-3 text-[10px] font-semibold text-[var(--db-text3)] uppercase tracking-wider">Storage</th>
            <th className="text-right px-4 py-3 text-[10px] font-semibold text-[var(--db-text3)] uppercase tracking-wider">Actions</th>
          </tr></thead>
          <tbody>
            {state.workspaces.map((w) => (
              <tr key={w.id} className="border-b border-[var(--db-border)] last:border-0 hover:bg-[var(--db-surface2)]/50 transition-colors">
                <td className="px-4 py-3"><span className="text-sm font-medium">{w.name}</span></td>
                <td className="px-4 py-3"><span className={`text-[10px] px-2 py-0.5 rounded font-mono uppercase ${w.status === 'Active' ? 'bg-[var(--db-green)]/10 text-[var(--db-green)]' : 'bg-[var(--db-text3)]/10 text-[var(--db-text3)]'}`}>{w.status}</span></td>
                <td className="px-4 py-3 text-sm text-[var(--db-text2)]">{w.languages}</td>
                <td className="px-4 py-3 text-sm text-[var(--db-text2)]">{w.members}</td>
                <td className="px-4 py-3 text-sm text-[var(--db-text2)]">{w.storage}</td>
                <td className="px-4 py-3 text-right">
                  <div className="flex items-center justify-end gap-1">
                    <button onClick={() => openEdit(w)} className="p-1.5 rounded-md hover:bg-[var(--db-surface3)] text-[var(--db-text3)] hover:text-[var(--db-text)]"><Edit3 size={13} /></button>
                    <button onClick={() => setConfirm(w.id)} className="p-1.5 rounded-md hover:bg-[var(--db-surface3)] text-[var(--db-text3)] hover:text-[var(--db-red)]"><Trash2 size={13} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <CrudModal open={showModal} title={edit ? 'Edit Workspace' : 'New Workspace'} onClose={() => setShowModal(false)}>
        <div className="space-y-4">
          <FormField label="Name" required><Input value={form.name} onChange={(v) => setForm({ ...form, name: v })} placeholder="My Workspace" /></FormField>
          <FormField label="Description"><Textarea value={form.description} onChange={(v) => setForm({ ...form, description: v })} placeholder="Workspace description" rows={2} /></FormField>
          <FormField label="Default Language"><Select value={form.defaultLanguage} onChange={(v) => setForm({ ...form, defaultLanguage: v })} options={state.languages.filter(l => l.enabled).map(l => ({ value: l.code, label: l.name }))} /></FormField>
          <FormField label="Visibility"><Select value={form.visibility} onChange={(v) => setForm({ ...form, visibility: v as any })} options={[{ value: 'Public', label: 'Public' }, { value: 'Private', label: 'Private' }]} /></FormField>
          <SaveBar onSave={save} onCancel={() => setShowModal(false)} label={edit ? 'Update Workspace' : 'Create Workspace'} />
        </div>
      </CrudModal>
      <ConfirmModal open={!!confirm} title="Delete Workspace" message="This will permanently delete this workspace and all its content." onConfirm={del} onCancel={() => setConfirm(null)} />
    </div>
  );
}

function LanguagesPanel() {
  const { state, dispatch, toast, addAudit } = useSettings();
  const [showModal, setShowModal] = useState(false);
  const [edit, setEdit] = useState<Language | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [form, setForm] = useState({ code: '', name: '', native: '', dir: 'LTR' as 'LTR' | 'RTL' });
  const openNew = () => { setEdit(null); setForm({ code: '', name: '', native: '', dir: 'LTR' }); setShowModal(true); };
  const openEdit = (l: Language) => { setEdit(l); setForm({ code: l.code, name: l.name, native: l.native, dir: l.dir }); setShowModal(true); };
  const save = () => {
    if (edit) {
      dispatch({ type: 'UPDATE_LANGUAGE', payload: { ...edit, ...form } });
      toast('success', 'Language updated');
    } else {
      const lang: Language = { id: `lang-${Date.now()}`, code: form.code, name: form.name, native: form.native, dir: form.dir, enabled: true, isDefault: false, coverage: 0, order: state.languages.length + 1 };
      dispatch({ type: 'ADD_LANGUAGE', payload: lang });
      toast('success', 'Language added');
    }
    addAudit('Language updated', 'Languages');
    setShowModal(false);
  };
  const del = () => { if (confirm) { dispatch({ type: 'DELETE_LANGUAGE', payload: confirm }); toast('success', 'Language removed'); addAudit('Language removed', 'Languages'); setConfirm(null); } };
  const toggleLang = (id: string) => { const l = state.languages.find(x => x.id === id); if (l) dispatch({ type: 'UPDATE_LANGUAGE', payload: { ...l, enabled: !l.enabled } }); };
  return (
    <div className="space-y-6 max-w-4xl">
      <SettingsHeader title="Language Management" desc="Manage languages, set defaults, and configure translation coverage." action={<AddButton onClick={openNew} label="Add Language" />} />
      <SettingsBreadcrumb />
      <div className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] overflow-hidden">
        <table className="w-full">
          <thead><tr className="border-b border-[var(--db-border)] bg-[var(--db-surface2)]">
            <th className="text-left px-4 py-3 text-[10px] font-semibold text-[var(--db-text3)] uppercase tracking-wider">Language</th>
            <th className="text-left px-4 py-3 text-[10px] font-semibold text-[var(--db-text3)] uppercase tracking-wider">Code</th>
            <th className="text-left px-4 py-3 text-[10px] font-semibold text-[var(--db-text3)] uppercase tracking-wider">Direction</th>
            <th className="text-left px-4 py-3 text-[10px] font-semibold text-[var(--db-text3)] uppercase tracking-wider">Coverage</th>
            <th className="text-left px-4 py-3 text-[10px] font-semibold text-[var(--db-text3)] uppercase tracking-wider">Enabled</th>
            <th className="text-right px-4 py-3 text-[10px] font-semibold text-[var(--db-text3)] uppercase tracking-wider">Actions</th>
          </tr></thead>
          <tbody>
            {state.languages.map((l) => (
              <tr key={l.id} className="border-b border-[var(--db-border)] last:border-0 hover:bg-[var(--db-surface2)]/50 transition-colors">
                <td className="px-4 py-3"><div className="flex items-center gap-2"><span className="text-sm font-medium">{l.name}</span><span className="text-[11px] text-[var(--db-text3)]">{l.native}</span>{l.isDefault && <span className="text-[9px] px-1.5 py-0.5 rounded bg-[var(--db-accent)]/10 text-[var(--db-accent)] font-mono uppercase">Default</span>}</div></td>
                <td className="px-4 py-3 text-sm font-mono text-[var(--db-text2)]">{l.code}</td>
                <td className="px-4 py-3 text-sm text-[var(--db-text2)]">{l.dir}</td>
                <td className="px-4 py-3"><div className="flex items-center gap-2"><div className="w-20 h-1.5 rounded-full bg-[var(--db-surface3)] overflow-hidden"><div className="h-full rounded-full bg-[var(--db-accent)]" style={{ width: `${l.coverage}%` }} /></div><span className="text-[10px] text-[var(--db-text3)]">{l.coverage}%</span></div></td>
                <td className="px-4 py-3"><Toggle enabled={l.enabled} onChange={() => toggleLang(l.id)} /></td>
                <td className="px-4 py-3 text-right"><div className="flex items-center justify-end gap-1"><button onClick={() => openEdit(l)} className="p-1.5 rounded-md hover:bg-[var(--db-surface3)] text-[var(--db-text3)] hover:text-[var(--db-text)]"><Edit3 size={13} /></button><button onClick={() => setConfirm(l.id)} className="p-1.5 rounded-md hover:bg-[var(--db-surface3)] text-[var(--db-text3)] hover:text-[var(--db-red)]"><Trash2 size={13} /></button></div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <CrudModal open={showModal} title={edit ? 'Edit Language' : 'Add Language'} onClose={() => setShowModal(false)}>
        <div className="space-y-4">
          <FormField label="Name" required><Input value={form.name} onChange={(v) => setForm({ ...form, name: v })} placeholder="English" /></FormField>
          <FormField label="Native Name"><Input value={form.native} onChange={(v) => setForm({ ...form, native: v })} placeholder="English" /></FormField>
          <FormField label="Code" required><Input value={form.code} onChange={(v) => setForm({ ...form, code: v })} placeholder="en" /></FormField>
          <FormField label="Direction"><Select value={form.dir} onChange={(v) => setForm({ ...form, dir: v as any })} options={[{ value: 'LTR', label: 'Left to Right' }, { value: 'RTL', label: 'Right to Left' }]} /></FormField>
          <SaveBar onSave={save} onCancel={() => setShowModal(false)} label={edit ? 'Update Language' : 'Add Language'} />
        </div>
      </CrudModal>
      <ConfirmModal open={!!confirm} title="Remove Language" message="This will remove the language from all workspaces." onConfirm={del} onCancel={() => setConfirm(null)} />
    </div>
  );
}

function WorkflowPanel() {
  const { state } = useSettings();
  const statuses = state.statuses.filter(s => !s.archived).sort((a, b) => a.order - b.order);
  return (
    <div className="space-y-6 max-w-4xl">
      <SettingsBreadcrumb />
      <div><h2 className="text-lg font-bold" style={{ fontFamily: 'Sora' }}>Workflow Designer</h2><p className="text-sm text-[var(--db-text2)]">Visual workflow builder. Drag statuses to reorder and define transitions.</p></div>
      <div className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] p-6">
        <div className="flex items-center gap-3 overflow-x-auto pb-4">
          {statuses.map((s, i) => (
            <React.Fragment key={s.id}>
              <div className="flex flex-col items-center gap-2 shrink-0">
                <div className="w-16 h-16 rounded-xl flex items-center justify-center text-2xl border-2" style={{ borderColor: s.color, backgroundColor: `${s.color}15` }}>
                  {s.icon}
                </div>
                <span className="text-[10px] font-medium text-[var(--db-text2)]">{s.name}</span>
              </div>
              {i < statuses.length - 1 && <div className="flex items-center shrink-0"><div className="w-12 h-px bg-[var(--db-border)]" /><ArrowRight size={12} className="text-[var(--db-text3)] -ml-3" /></div>}
            </React.Fragment>
          ))}
          <button className="w-16 h-16 rounded-xl border-2 border-dashed border-[var(--db-border)] flex items-center justify-center text-[var(--db-text3)] hover:border-[var(--db-accent)]/50 hover:text-[var(--db-accent)] transition-all shrink-0"><Plus size={20} /></button>
        </div>
      </div>
    </div>
  );
}

function StatusesPanel() {
  const { state, dispatch, toast, addAudit } = useSettings();
  const [showModal, setShowModal] = useState(false);
  const [edit, setEdit] = useState<Status | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', color: '#60a5fa', icon: '📝', description: '', permissions: 'All Users' });
  const openNew = () => { setEdit(null); setForm({ name: '', color: '#60a5fa', icon: '📝', description: '', permissions: 'All Users' }); setShowModal(true); };
  const openEdit = (s: Status) => { setEdit(s); setForm({ name: s.name, color: s.color, icon: s.icon, description: s.description, permissions: s.permissions }); setShowModal(true); };
  const save = () => {
    if (edit) { dispatch({ type: 'UPDATE_STATUS', payload: { ...edit, ...form } }); toast('success', 'Status updated'); }
    else { const st: Status = { id: `st-${Date.now()}`, ...form, order: state.statuses.length + 1, archived: false, type: 'custom' }; dispatch({ type: 'ADD_STATUS', payload: st }); toast('success', 'Status created'); }
    addAudit('Status updated', 'Statuses'); setShowModal(false);
  };
  const del = () => { if (confirm) { dispatch({ type: 'DELETE_STATUS', payload: confirm }); toast('success', 'Status deleted'); addAudit('Status deleted', 'Statuses'); setConfirm(null); } };
  return (
    <div className="space-y-6 max-w-4xl">
      <SettingsHeader title="Status Management" desc="Create custom statuses with colors, icons, and descriptions." action={<AddButton onClick={openNew} label="New Status" />} />
      <SettingsBreadcrumb />
      <div className="grid grid-cols-2 gap-3">
        {state.statuses.map((s) => (
          <div key={s.id} className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] p-4 flex items-center gap-4 hover:border-[var(--db-border2)] transition-all">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center text-lg shrink-0" style={{ backgroundColor: `${s.color}18` }}>{s.icon}</div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2"><span className="font-semibold text-sm">{s.name}</span><Badge>{s.type}</Badge></div>
              <p className="text-[10px] text-[var(--db-text3)]">{s.description}</p>
              <span className="text-[9px] text-[var(--db-text2)]">{s.permissions}</span>
            </div>
            <div className="flex gap-1">
              <button onClick={() => openEdit(s)} className="p-1.5 rounded-md hover:bg-[var(--db-surface3)] text-[var(--db-text3)] hover:text-[var(--db-text)]"><Edit3 size={13} /></button>
              <button onClick={() => setConfirm(s.id)} className="p-1.5 rounded-md hover:bg-[var(--db-surface3)] text-[var(--db-text3)] hover:text-[var(--db-red)]"><Trash2 size={13} /></button>
            </div>
          </div>
        ))}
      </div>
      <CrudModal open={showModal} title={edit ? 'Edit Status' : 'New Status'} onClose={() => setShowModal(false)}>
        <div className="space-y-4">
          <FormField label="Name" required><Input value={form.name} onChange={(v) => setForm({ ...form, name: v })} placeholder="In Progress" /></FormField>
          <FormField label="Icon"><Input value={form.icon} onChange={(v) => setForm({ ...form, icon: v })} placeholder="📝" /></FormField>
          <FormField label="Color"><ColorPicker value={form.color} onChange={(v) => setForm({ ...form, color: v })} /></FormField>
          <FormField label="Description"><Textarea value={form.description} onChange={(v) => setForm({ ...form, description: v })} rows={2} /></FormField>
          <FormField label="Permissions"><Select value={form.permissions} onChange={(v) => setForm({ ...form, permissions: v })} options={[{ value: 'All Users', label: 'All Users' }, { value: 'Editors+', label: 'Editors+' }, { value: 'Reviewers+', label: 'Reviewers+' }, { value: 'Admins', label: 'Admins' }]} /></FormField>
          <SaveBar onSave={save} onCancel={() => setShowModal(false)} />
        </div>
      </CrudModal>
      <ConfirmModal open={!!confirm} title="Delete Status" message="This will permanently delete this status." onConfirm={del} onCancel={() => setConfirm(null)} />
    </div>
  );
}

function TagsPanel() {
  const { state, dispatch, toast, addAudit } = useSettings();
  const [showModal, setShowModal] = useState(false);
  const [edit, setEdit] = useState<TagGroup | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', color: '#60a5fa' });
  const [tagInput, setTagInput] = useState('');
  const openNew = () => { setEdit(null); setForm({ name: '', color: '#60a5fa' }); setShowModal(true); };
  const openEdit = (g: TagGroup) => { setEdit(g); setForm({ name: g.name, color: g.color }); setShowModal(true); };
  const save = () => {
    if (edit) { dispatch({ type: 'UPDATE_TAG_GROUP', payload: { ...edit, ...form } }); toast('success', 'Tag group updated'); }
    else { const tg: TagGroup = { id: `tg-${Date.now()}`, ...form, tags: [], count: 0 }; dispatch({ type: 'ADD_TAG_GROUP', payload: tg }); toast('success', 'Tag group created'); }
    addAudit('Tag group updated', 'Tags'); setShowModal(false);
  };
  const del = () => { if (confirm) { dispatch({ type: 'DELETE_TAG_GROUP', payload: confirm }); toast('success', 'Tag group deleted'); addAudit('Tag group deleted', 'Tags'); setConfirm(null); } };
  const addTag = (groupId: string, tag: string) => { if (tag.trim()) { dispatch({ type: 'ADD_TAG', payload: { groupId, tag: tag.trim() } }); setTagInput(''); } };
  const removeTag = (groupId: string, tag: string) => { dispatch({ type: 'REMOVE_TAG', payload: { groupId, tag } }); };
  return (
    <div className="space-y-6 max-w-4xl">
      <SettingsHeader title="Tags Management" desc="Organize content with hierarchical tags. Track usage across workspaces." action={<AddButton onClick={openNew} label="New Tag Group" />} />
      <SettingsBreadcrumb />
      <div className="space-y-4">
        {state.tagGroups.map((g) => (
          <div key={g.id} className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full" style={{ backgroundColor: g.color }} /><h3 className="font-semibold text-sm">{g.name}</h3><span className="text-[10px] text-[var(--db-text3)]">({g.count} tags)</span></div>
              <div className="flex gap-1">
                <button onClick={() => openEdit(g)} className="p-1 rounded-md hover:bg-[var(--db-surface3)] text-[var(--db-text3)]"><Edit3 size={12} /></button>
                <button onClick={() => setConfirm(g.id)} className="p-1 rounded-md hover:bg-[var(--db-surface3)] text-[var(--db-text3)]"><Trash2 size={12} /></button>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {g.tags.map((t) => (
                <span key={t} className="flex items-center gap-1 text-[10px] px-2 py-1 rounded-full border" style={{ borderColor: `${g.color}40`, color: g.color, backgroundColor: `${g.color}10` }}>
                  {t}<button onClick={() => removeTag(g.id, t)} className="hover:text-[var(--db-text)]"><X size={10} /></button>
                </span>
              ))}
            </div>
            <div className="flex items-center gap-2"><Input value={tagInput} onChange={setTagInput} placeholder="Add tag..." className="!py-1.5 !text-[11px]" /><button onClick={() => { addTag(g.id, tagInput); }} className="px-2 py-1.5 rounded-lg bg-[var(--db-accent)] text-xs font-bold text-[var(--db-bg)]"><Plus size={12} /></button></div>
          </div>
        ))}
      </div>
      <CrudModal open={showModal} title={edit ? 'Edit Tag Group' : 'New Tag Group'} onClose={() => setShowModal(false)}>
        <div className="space-y-4">
          <FormField label="Name" required><Input value={form.name} onChange={(v) => setForm({ ...form, name: v })} placeholder="Topic" /></FormField>
          <FormField label="Color"><ColorPicker value={form.color} onChange={(v) => setForm({ ...form, color: v })} /></FormField>
          <SaveBar onSave={save} onCancel={() => setShowModal(false)} />
        </div>
      </CrudModal>
      <ConfirmModal open={!!confirm} title="Delete Tag Group" message="This will permanently delete this tag group." onConfirm={del} onCancel={() => setConfirm(null)} />
    </div>
  );
}

function LabelsPanel() {
  const { state, dispatch, toast, addAudit } = useSettings();
  const [showModal, setShowModal] = useState(false);
  const [edit, setEdit] = useState<Label | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', color: '#60a5fa', category: 'Type' });
  const openNew = () => { setEdit(null); setForm({ name: '', color: '#60a5fa', category: 'Type' }); setShowModal(true); };
  const openEdit = (l: Label) => { setEdit(l); setForm({ name: l.name, color: l.color, category: l.category }); setShowModal(true); };
  const save = () => {
    if (edit) { dispatch({ type: 'UPDATE_LABEL', payload: { ...edit, ...form } }); toast('success', 'Label updated'); }
    else { const lb: Label = { id: `lb-${Date.now()}`, ...form, count: 0 }; dispatch({ type: 'ADD_LABEL', payload: lb }); toast('success', 'Label created'); }
    addAudit('Label updated', 'Labels'); setShowModal(false);
  };
  const del = () => { if (confirm) { dispatch({ type: 'DELETE_LABEL', payload: confirm }); toast('success', 'Label deleted'); addAudit('Label deleted', 'Labels'); setConfirm(null); } };
  return (
    <div className="space-y-6 max-w-4xl">
      <SettingsHeader title="Labels Management" desc="Create custom labels with colors for categorizing content." action={<AddButton onClick={openNew} label="New Label" />} />
      <SettingsBreadcrumb />
      <div className="grid grid-cols-2 gap-3">
        {state.labels.map((l) => (
          <div key={l.id} className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] p-4 flex items-center justify-between hover:border-[var(--db-border2)] transition-all">
            <div className="flex items-center gap-3"><div className="w-3 h-3 rounded-full" style={{ backgroundColor: l.color }} /><div><span className="text-sm font-medium">{l.name}</span><span className="text-[10px] text-[var(--db-text3)] ml-2">{l.category}</span></div></div>
            <div className="flex gap-1"><button onClick={() => openEdit(l)} className="p-1 rounded-md hover:bg-[var(--db-surface3)] text-[var(--db-text3)]"><Edit3 size={12} /></button><button onClick={() => setConfirm(l.id)} className="p-1 rounded-md hover:bg-[var(--db-surface3)] text-[var(--db-text3)]"><Trash2 size={12} /></button></div>
          </div>
        ))}
      </div>
      <CrudModal open={showModal} title={edit ? 'Edit Label' : 'New Label'} onClose={() => setShowModal(false)}>
        <div className="space-y-4">
          <FormField label="Name" required><Input value={form.name} onChange={(v) => setForm({ ...form, name: v })} placeholder="Bug" /></FormField>
          <FormField label="Color"><ColorPicker value={form.color} onChange={(v) => setForm({ ...form, color: v })} /></FormField>
          <FormField label="Category"><Input value={form.category} onChange={(v) => setForm({ ...form, category: v })} placeholder="Issue" /></FormField>
          <SaveBar onSave={save} onCancel={() => setShowModal(false)} />
        </div>
      </CrudModal>
      <ConfirmModal open={!!confirm} title="Delete Label" message="This will permanently delete this label." onConfirm={del} onCancel={() => setConfirm(null)} />
    </div>
  );
}

function SitePanel() {
  const { toast } = useSettings();
  const [form] = useState({ name: 'PathSmart Knowledge Hub', domain: 'docs.pathsmart.ai', homepage: '/dashboard', announcement: '' });
  return (
    <div className="space-y-6 max-w-4xl">
      <SettingsBreadcrumb />
      <div><h2 className="text-lg font-bold" style={{ fontFamily: 'Sora' }}>Site Settings</h2><p className="text-sm text-[var(--db-text2)]">Configure your knowledge base site, domain, navigation, and homepage.</p></div>
      <div className="grid grid-cols-2 gap-6">
        <div className="space-y-4">
          <FormField label="Site Name"><Input value={form.name} onChange={() => {}} /></FormField>
          <FormField label="Custom Domain"><Input value={form.domain} onChange={() => {}} /></FormField>
          <FormField label="Homepage URL"><Input value={form.homepage} onChange={() => {}} /></FormField>
          <FormField label="Announcement Bar"><Textarea value={form.announcement} onChange={() => {}} placeholder="Welcome to our documentation!" rows={2} /></FormField>
        </div>
        <div className="space-y-4">
          <FormField label="Footer Text"><Input value="© 2024 PathSmart AI. All rights reserved." onChange={() => {}} /></FormField>
          <FormField label="Navigation Layout"><Select value="sidebar" onChange={() => {}} options={[{ value: 'sidebar', label: 'Sidebar Navigation' }, { value: 'top', label: 'Top Navigation' }, { value: 'combined', label: 'Combined' }]} /></FormField>
          <FormField label="Login Page"><Select value="default" onChange={() => {}} options={[{ value: 'default', label: 'Default' }, { value: 'sso', label: 'Custom SSO' }, { value: 'magic', label: 'Magic Link' }]} /></FormField>
          <button onClick={() => toast('success', 'Site settings saved')} className="px-4 py-2 rounded-lg text-sm font-bold bg-[var(--db-accent)] text-[var(--db-bg)] hover:opacity-90"><Save size={14} className="inline mr-1.5" /> Save Settings</button>
        </div>
      </div>
    </div>
  );
}

function CustomizationPanel() {
  const { toast } = useSettings();
  return (
    <div className="space-y-6 max-w-4xl">
      <SettingsBreadcrumb />
      <div><h2 className="text-lg font-bold" style={{ fontFamily: 'Sora' }}>Site Customization</h2><p className="text-sm text-[var(--db-text2)]">Customize the look and feel of your knowledge base.</p></div>
      <div className="grid grid-cols-2 gap-6">
        <div className="space-y-4">
          <FormField label="Logo"><div className="border-2 border-dashed border-[var(--db-border)] rounded-xl p-6 text-center cursor-pointer hover:border-[var(--db-accent)]/50 transition-all"><Upload size={24} className="mx-auto mb-2 text-[var(--db-text3)]" /><p className="text-xs text-[var(--db-text2)]">Click to upload logo (SVG, PNG)</p></div></FormField>
          <FormField label="Favicon"><div className="border-2 border-dashed border-[var(--db-border)] rounded-xl p-4 text-center cursor-pointer hover:border-[var(--db-accent)]/50 transition-all"><Upload size={20} className="mx-auto mb-1 text-[var(--db-text3)]" /><p className="text-[10px] text-[var(--db-text2)]">32x32 PNG or ICO</p></div></FormField>
          <FormField label="Custom CSS"><Textarea value="" onChange={() => {}} placeholder="/* Custom CSS */" rows={4} className="font-mono" /></FormField>
        </div>
        <div className="space-y-4">
          <FormField label="Brand Colors"><div className="grid grid-cols-4 gap-3">{[{ name: 'Primary', color: '#5eead4' }, { name: 'Secondary', color: '#60a5fa' }, { name: 'Accent', color: '#a78bfa' }, { name: 'Surface', color: '#13131e' }].map((c) => (<div key={c.name} className="flex flex-col items-center gap-1"><div className="w-10 h-10 rounded-xl cursor-pointer border-2 border-[var(--db-border)]" style={{ backgroundColor: c.color }} /><span className="text-[9px] text-[var(--db-text2)] capitalize">{c.name}</span></div>))}</div></FormField>
          <FormField label="Typography"><Select value="dm" onChange={() => {}} options={[{ value: 'dm', label: 'DM Sans + Sora' }, { value: 'inter', label: 'Inter + Playfair' }, { value: 'system', label: 'System Default' }]} /></FormField>
          <FormField label="Social Links"><Input value="" onChange={() => {}} placeholder="https://twitter.com/yourhandle" /><div className="mt-2"><Input value="" onChange={() => {}} placeholder="https://github.com/yourorg" /></div></FormField>
          <button onClick={() => toast('success', 'Customization saved')} className="px-4 py-2 rounded-lg text-sm font-bold bg-[var(--db-accent)] text-[var(--db-bg)] hover:opacity-90"><Save size={14} className="inline mr-1.5" /> Save Changes</button>
        </div>
      </div>
    </div>
  );
}

function ThemesPanel() {
  const { toast } = useSettings();
  return (
    <div className="space-y-6 max-w-4xl">
      <SettingsBreadcrumb />
      <SettingsHeader title="Theme Management" desc="Manage themes and appearance. Create custom themes per workspace." action={<AddButton onClick={() => {}} label="New Theme" />} />
      <div className="grid grid-cols-3 gap-4">
        {[{ name: 'Dark', desc: 'Default dark theme', icon: Moon, active: true }, { name: 'Light', desc: 'Default light theme', icon: Sun, active: false }, { name: 'Ocean', desc: 'Blue-tinted dark', icon: Moon, active: false }].map((t) => (
          <div key={t.name} className={`rounded-xl border p-5 space-y-3 ${t.active ? 'border-[var(--db-accent)]/50 bg-[var(--db-accent)]/5' : 'border-[var(--db-border)] bg-[var(--db-surface)] hover:border-[var(--db-border2)]'} transition-all cursor-pointer`}>
            <div className="flex items-center justify-between"><t.icon size={24} className="text-[var(--db-accent)]" />{t.active && <Badge>Active</Badge>}</div>
            <h3 className="font-bold text-sm">{t.name}</h3><p className="text-[10px] text-[var(--db-text2)]">{t.desc}</p>
            <button onClick={() => toast('success', `${t.name} theme applied`)} className="w-full py-1.5 rounded-lg bg-[var(--db-surface2)] text-xs text-[var(--db-text2)] hover:text-[var(--db-text)]">Apply</button>
          </div>
        ))}
      </div>
    </div>
  );
}

function SEOPanel() {
  const { toast, addAudit } = useSettings();
  return (
    <div className="space-y-6 max-w-4xl">
      <SettingsBreadcrumb />
      <div><h2 className="text-lg font-bold" style={{ fontFamily: 'Sora' }}>SEO Settings</h2><p className="text-sm text-[var(--db-text2)]">Configure SEO meta tags, sitemap, redirects, and structured data.</p></div>
      <div className="grid grid-cols-2 gap-6">
        <div className="space-y-4">
          <FormField label="Meta Title Template"><Input value="{title} - PathSmart Docs" onChange={() => {}} /></FormField>
          <FormField label="Meta Description"><Textarea value="PathSmart AI documentation hub." onChange={() => {}} rows={2} /></FormField>
          <FormField label="Default OG Image"><div className="border-2 border-dashed border-[var(--db-border)] rounded-xl p-4 text-center cursor-pointer hover:border-[var(--db-accent)]/50"><Upload size={20} className="mx-auto mb-1 text-[var(--db-text3)]" /><p className="text-[10px] text-[var(--db-text2)]">1200x630 PNG</p></div></FormField>
        </div>
        <div className="space-y-4">
          <FormField label="Sitemap"><div className="flex items-center gap-2"><Input value="/sitemap.xml" onChange={() => {}} /><button className="px-3 py-2.5 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-xs text-[var(--db-text2)] hover:text-[var(--db-text)]"><Eye size={13} /></button></div></FormField>
          <FormField label="Robots.txt"><Textarea value="User-agent: *\nAllow: /\nSitemap: https://docs.pathsmart.ai/sitemap.xml" onChange={() => {}} rows={3} className="font-mono" /></FormField>
          <FormField label="Structured Data"><Select value="article" onChange={() => {}} options={[{ value: 'article', label: 'TechArticle' }, { value: 'article', label: 'Article' }, { value: 'product', label: 'Product' }, { value: 'faq', label: 'FAQPage' }]} /></FormField>
          <button onClick={() => { toast('success', 'SEO settings saved'); addAudit('Settings updated', 'SEO'); }} className="px-4 py-2 rounded-lg text-sm font-bold bg-[var(--db-accent)] text-[var(--db-bg)] hover:opacity-90"><Save size={14} className="inline mr-1.5" /> Save SEO</button>
        </div>
      </div>
    </div>
  );
}

function UsersPanel() {
  const { state, dispatch, toast, addAudit } = useSettings();
  const [showModal, setShowModal] = useState(false);
  const [edit, setEdit] = useState<User | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', email: '', role: 'Viewer' });
  const openNew = () => { setEdit(null); setForm({ name: '', email: '', role: 'Viewer' }); setShowModal(true); };
  const openEdit = (u: User) => { setEdit(u); setForm({ name: u.name, email: u.email, role: u.role }); setShowModal(true); };
  const save = () => {
    if (edit) { dispatch({ type: 'UPDATE_USER', payload: { ...edit, ...form } }); toast('success', 'User updated'); }
    else { const u: User = { id: `u-${Date.now()}`, ...form, status: 'Active', lastActive: 'Just now', workspaces: [] }; dispatch({ type: 'ADD_USER', payload: u }); toast('success', 'User added'); }
    addAudit('User updated', 'Users'); setShowModal(false);
  };
  const del = () => { if (confirm) { dispatch({ type: 'DELETE_USER', payload: confirm }); toast('success', 'User removed'); addAudit('User removed', 'Users'); setConfirm(null); } };
  return (
    <div className="space-y-6 max-w-4xl">
      <SettingsHeader title="User Management" desc="Manage users, roles, and workspace access." action={<AddButton onClick={openNew} label="Invite User" />} />
      <SettingsBreadcrumb />
      <div className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] overflow-hidden">
        <table className="w-full">
          <thead><tr className="border-b border-[var(--db-border)] bg-[var(--db-surface2)]">
            <th className="text-left px-4 py-3 text-[10px] font-semibold text-[var(--db-text3)] uppercase">User</th>
            <th className="text-left px-4 py-3 text-[10px] font-semibold text-[var(--db-text3)] uppercase">Role</th>
            <th className="text-left px-4 py-3 text-[10px] font-semibold text-[var(--db-text3)] uppercase">Status</th>
            <th className="text-left px-4 py-3 text-[10px] font-semibold text-[var(--db-text3)] uppercase">Last Active</th>
            <th className="text-right px-4 py-3 text-[10px] font-semibold text-[var(--db-text3)] uppercase">Actions</th>
          </tr></thead>
          <tbody>
            {state.users.map((u) => (
              <tr key={u.id} className="border-b border-[var(--db-border)] last:border-0 hover:bg-[var(--db-surface2)]/50 transition-colors">
                <td className="px-4 py-3"><div className="flex items-center gap-3"><div className="w-8 h-8 rounded-full bg-[var(--db-accent)]/20 flex items-center justify-center text-xs font-bold text-[var(--db-accent)]">{u.name.charAt(0)}</div><div><div className="text-sm font-medium">{u.name}</div><div className="text-[10px] text-[var(--db-text3)]">{u.email}</div></div></div></td>
                <td className="px-4 py-3"><Badge>{u.role}</Badge></td>
                <td className="px-4 py-3"><span className={`text-[10px] px-2 py-0.5 rounded font-mono uppercase ${u.status === 'Active' ? 'bg-[var(--db-green)]/10 text-[var(--db-green)]' : 'bg-[var(--db-text3)]/10 text-[var(--db-text3)]'}`}>{u.status}</span></td>
                <td className="px-4 py-3 text-sm text-[var(--db-text2)]">{u.lastActive}</td>
                <td className="px-4 py-3 text-right"><div className="flex items-center justify-end gap-1"><button onClick={() => openEdit(u)} className="p-1.5 rounded-md hover:bg-[var(--db-surface3)] text-[var(--db-text3)] hover:text-[var(--db-text)]"><Edit3 size={13} /></button><button onClick={() => setConfirm(u.id)} className="p-1.5 rounded-md hover:bg-[var(--db-surface3)] text-[var(--db-text3)] hover:text-[var(--db-red)]"><Trash2 size={13} /></button></div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <CrudModal open={showModal} title={edit ? 'Edit User' : 'Invite User'} onClose={() => setShowModal(false)}>
        <div className="space-y-4">
          <FormField label="Name" required><Input value={form.name} onChange={(v) => setForm({ ...form, name: v })} placeholder="Jane Doe" /></FormField>
          <FormField label="Email" required><Input value={form.email} onChange={(v) => setForm({ ...form, email: v })} placeholder="jane@company.com" /></FormField>
          <FormField label="Role"><Select value={form.role} onChange={(v) => setForm({ ...form, role: v })} options={state.roles.map(r => ({ value: r.name, label: r.name }))} /></FormField>
          <SaveBar onSave={save} onCancel={() => setShowModal(false)} label={edit ? 'Update User' : 'Send Invite'} />
        </div>
      </CrudModal>
      <ConfirmModal open={!!confirm} title="Remove User" message="This will revoke access for this user." onConfirm={del} onCancel={() => setConfirm(null)} />
    </div>
  );
}

function RolesPanel() {
  const { state, dispatch, toast, addAudit } = useSettings();
  const [showModal, setShowModal] = useState(false);
  const [edit, setEdit] = useState<Role | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', description: '', color: '#60a5fa' });
  const openNew = () => { setEdit(null); setForm({ name: '', description: '', color: '#60a5fa' }); setShowModal(true); };
  const openEdit = (r: Role) => { setEdit(r); setForm({ name: r.name, description: r.description, color: r.color }); setShowModal(true); };
  const save = () => {
    if (edit) { dispatch({ type: 'UPDATE_ROLE', payload: { ...edit, ...form } }); toast('success', 'Role updated'); }
    else { const rl: Role = { id: `r-${Date.now()}`, ...form, users: 0, permissions: [], isSystem: false }; dispatch({ type: 'ADD_ROLE', payload: rl }); toast('success', 'Role created'); }
    addAudit('Role updated', 'Roles'); setShowModal(false);
  };
  const del = () => { if (confirm) { dispatch({ type: 'DELETE_ROLE', payload: confirm }); toast('success', 'Role deleted'); addAudit('Role deleted', 'Roles'); setConfirm(null); } };
  return (
    <div className="space-y-6 max-w-4xl">
      <SettingsHeader title="Roles & Permissions" desc="Define custom roles with granular permissions for all modules." action={<AddButton onClick={openNew} label="New Role" />} />
      <SettingsBreadcrumb />
      <div className="grid grid-cols-2 gap-4">
        {state.roles.map((r) => (
          <div key={r.id} className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] p-5 hover:border-[var(--db-border2)] transition-all">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-3"><div className="w-10 h-10 rounded-xl flex items-center justify-center text-lg font-bold" style={{ backgroundColor: `${r.color}18`, color: r.color }}>{r.name.charAt(0)}</div><div><h3 className="font-bold text-sm">{r.name}</h3><span className="text-[10px] text-[var(--db-text3)]">{r.users} users</span></div></div>
              <div className="flex gap-1"><button onClick={() => openEdit(r)} className="p-1.5 rounded-md hover:bg-[var(--db-surface3)] text-[var(--db-text3)]"><Edit3 size={13} /></button>{!r.isSystem && <button onClick={() => setConfirm(r.id)} className="p-1.5 rounded-md hover:bg-[var(--db-surface3)] text-[var(--db-text3)]"><Trash2 size={13} /></button>}</div>
            </div>
            <p className="text-xs text-[var(--db-text2)]">{r.description}</p>
          </div>
        ))}
      </div>
      <CrudModal open={showModal} title={edit ? 'Edit Role' : 'New Role'} onClose={() => setShowModal(false)}>
        <div className="space-y-4">
          <FormField label="Name" required><Input value={form.name} onChange={(v) => setForm({ ...form, name: v })} placeholder="Editor" /></FormField>
          <FormField label="Description"><Textarea value={form.description} onChange={(v) => setForm({ ...form, description: v })} rows={2} placeholder="Role description" /></FormField>
          <FormField label="Color"><ColorPicker value={form.color} onChange={(v) => setForm({ ...form, color: v })} /></FormField>
          <SaveBar onSave={save} onCancel={() => setShowModal(false)} />
        </div>
      </CrudModal>
      <ConfirmModal open={!!confirm} title="Delete Role" message="This will permanently delete this role." onConfirm={del} onCancel={() => setConfirm(null)} />
    </div>
  );
}

function SSOPanel() {
  const { toast } = useSettings();
  return (
    <div className="space-y-6 max-w-4xl">
      <SettingsBreadcrumb />
      <div><h2 className="text-lg font-bold" style={{ fontFamily: 'Sora' }}>SSO & Authentication</h2><p className="text-sm text-[var(--db-text2)]">Configure Single Sign-On, JWT, and API access control.</p></div>
      <div className="grid grid-cols-2 gap-6">
        <div className="space-y-4">
          <FormField label="SSO Provider"><Select value="none" onChange={() => {}} options={[{ value: 'none', label: 'None' }, { value: 'google', label: 'Google Workspace' }, { value: 'entra', label: 'Microsoft Entra' }, { value: 'okta', label: 'Okta' }, { value: 'saml', label: 'SAML 2.0' }, { value: 'oidc', label: 'OpenID Connect' }]} /></FormField>
          <FormField label="JWT Secret"><Input value="••••••••••••••••" onChange={() => {}} type="password" className="font-mono" /></FormField>
          <FormField label="Token Expiry"><Select value="24h" onChange={() => {}} options={[{ value: '1h', label: '1 hour' }, { value: '24h', label: '24 hours' }, { value: '7d', label: '7 days' }, { value: '30d', label: '30 days' }]} /></FormField>
          <button onClick={() => toast('success', 'Auth settings saved')} className="px-4 py-2 rounded-lg text-sm font-bold bg-[var(--db-accent)] text-[var(--db-bg)] hover:opacity-90"><Save size={14} className="inline mr-1.5" /> Save Auth</button>
        </div>
        <div className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] p-5 space-y-3">
          <h3 className="font-bold text-sm">Connected Apps</h3>
          {[{ name: 'Google', status: 'Not Connected' }, { name: 'GitHub', status: 'Connected' }, { name: 'Slack', status: 'Connected' }].map((app) => (
            <div key={app.name} className="flex items-center justify-between py-2 border-b border-[var(--db-border)] last:border-0">
              <span className="text-sm">{app.name}</span>
              <span className={`text-[10px] px-2 py-0.5 rounded font-mono ${app.status === 'Connected' ? 'bg-[var(--db-green)]/10 text-[var(--db-green)]' : 'bg-[var(--db-text3)]/10 text-[var(--db-text3)]'}`}>{app.status}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function PoliciesPanel() {
  const { toast } = useSettings();
  return (
    <div className="space-y-6 max-w-4xl">
      <SettingsBreadcrumb />
      <div><h2 className="text-lg font-bold" style={{ fontFamily: 'Sora' }}>Security Policies</h2><p className="text-sm text-[var(--db-text2)]">Configure password policies, session management, and access restrictions.</p></div>
      <div className="grid grid-cols-2 gap-6">
        <div className="space-y-4">
          <FormField label="Password Min Length"><Select value="16" onChange={() => {}} options={[{ value: '8', label: '8 characters' }, { value: '12', label: '12 characters' }, { value: '16', label: '16 characters' }]} /></FormField>
          <FormField label="Session Timeout"><Select value="30" onChange={() => {}} options={[{ value: '15', label: '15 min' }, { value: '30', label: '30 min' }, { value: '60', label: '1 hour' }, { value: 'never', label: 'Never' }]} /></FormField>
          <FormField label="MFA Required"><div className="flex items-center gap-3"><Toggle enabled={true} onChange={() => {}} /><span className="text-xs text-[var(--db-text2)]">Enforce MFA for all users</span></div></FormField>
        </div>
        <div className="space-y-4">
          <FormField label="IP Restrictions"><Textarea value="" onChange={() => {}} placeholder="192.168.1.0/24&#10;10.0.0.0/8" rows={3} className="font-mono" /></FormField>
          <FormField label="Device Restrictions"><Select value="all" onChange={() => {}} options={[{ value: 'all', label: 'Allow all devices' }, { value: 'trusted', label: 'Trusted devices only' }, { value: 'registered', label: 'Require device registration' }]} /></FormField>
          <button onClick={() => toast('success', 'Policies saved')} className="px-4 py-2 rounded-lg text-sm font-bold bg-[var(--db-accent)] text-[var(--db-bg)] hover:opacity-90"><Save size={14} className="inline mr-1.5" /> Save Policies</button>
        </div>
      </div>
    </div>
  );
}

function APITokensPanel() {
  const { state, dispatch, toast, addAudit } = useSettings();
  const [confirm, setConfirm] = useState<string | null>(null);
  const del = () => { if (confirm) { dispatch({ type: 'DELETE_API_TOKEN', payload: confirm }); toast('success', 'Token revoked'); addAudit('API token revoked', 'API'); setConfirm(null); } };
  return (
    <div className="space-y-6 max-w-4xl">
      <SettingsHeader title="API Tokens" desc="Create and manage API tokens with scoped permissions." action={<AddButton onClick={() => {}} label="New Token" />} />
      <SettingsBreadcrumb />
      <div className="space-y-3">
        {state.apiTokens.map((t) => (
          <div key={t.id} className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] p-4 flex items-center gap-4 hover:border-[var(--db-border2)] transition-all">
            <div className="w-10 h-10 rounded-xl bg-[var(--db-surface2)] border border-[var(--db-border)] flex items-center justify-center"><Key size={16} className="text-[var(--db-yellow)]" /></div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2"><span className="font-semibold text-sm">{t.name}</span><span className="text-[10px] font-mono text-[var(--db-text3)]">{t.key}</span></div>
              <div className="flex items-center gap-3 text-[10px] text-[var(--db-text2)]"><span>Scopes: {t.scopes}</span><span>Expires: {t.expires}</span><span>Last used: {t.lastUsed}</span></div>
            </div>
            <div className="flex gap-1">
              <button className="p-1.5 rounded-md hover:bg-[var(--db-surface3)] text-[var(--db-text3)] hover:text-[var(--db-text)]"><RefreshCw size={13} /></button>
              <button onClick={() => setConfirm(t.id)} className="p-1.5 rounded-md hover:bg-[var(--db-surface3)] text-[var(--db-text3)] hover:text-[var(--db-red)]"><Trash2 size={13} /></button>
            </div>
          </div>
        ))}
      </div>
      <ConfirmModal open={!!confirm} title="Revoke Token" message="This will immediately revoke this API token. Applications using it will lose access." onConfirm={del} onCancel={() => setConfirm(null)} />
    </div>
  );
}

function AuditPanel() {
  const { state } = useSettings();
  return (
    <div className="space-y-6 max-w-4xl">
      <SettingsBreadcrumb />
      <div><h2 className="text-lg font-bold" style={{ fontFamily: 'Sora' }}>Audit Logs</h2><p className="text-sm text-[var(--db-text2)]">Track all configuration changes across your Knowledge Hub.</p></div>
      <div className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] overflow-hidden">
        <table className="w-full">
          <thead><tr className="border-b border-[var(--db-border)] bg-[var(--db-surface2)]">
            <th className="text-left px-4 py-3 text-[10px] font-semibold text-[var(--db-text3)] uppercase">Action</th>
            <th className="text-left px-4 py-3 text-[10px] font-semibold text-[var(--db-text3)] uppercase">User</th>
            <th className="text-left px-4 py-3 text-[10px] font-semibold text-[var(--db-text3)] uppercase">Module</th>
            <th className="text-left px-4 py-3 text-[10px] font-semibold text-[var(--db-text3)] uppercase">Timestamp</th>
            <th className="text-left px-4 py-3 text-[10px] font-semibold text-[var(--db-text3)] uppercase">IP</th>
          </tr></thead>
          <tbody>
            {state.auditLogs.map((l) => (
              <tr key={l.id} className="border-b border-[var(--db-border)] last:border-0 hover:bg-[var(--db-surface2)]/50 transition-colors">
                <td className="px-4 py-3 text-sm">{l.action}</td>
                <td className="px-4 py-3 text-sm text-[var(--db-text2)]">{l.user}</td>
                <td className="px-4 py-3"><Badge>{l.module}</Badge></td>
                <td className="px-4 py-3 text-sm text-[var(--db-text2)]">{l.timestamp}</td>
                <td className="px-4 py-3 text-sm font-mono text-[var(--db-text3)]">{l.ip}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SystemHealthPanel() {
  const services = [
    { name: 'API Server', status: 'Healthy', icon: Server, latency: '12ms', uptime: '99.99%' },
    { name: 'Database', status: 'Healthy', icon: Database, latency: '3ms', uptime: '99.99%' },
    { name: 'Storage', status: 'Healthy', icon: HardDrive, latency: '45ms', uptime: '99.97%' },
    { name: 'Cache', status: 'Healthy', icon: Zap, latency: '1ms', uptime: '100%' },
    { name: 'Queue', status: 'Healthy', icon: Cpu, latency: '8ms', uptime: '99.95%' },
    { name: 'AI Service', status: 'Degraded', icon: Bot, latency: '320ms', uptime: '98.50%' },
    { name: 'Search Index', status: 'Healthy', icon: Search, latency: '22ms', uptime: '99.90%' },
    { name: 'CDN', status: 'Healthy', icon: Wifi, latency: '5ms', uptime: '99.99%' },
  ];
  return (
    <div className="space-y-6 max-w-4xl">
      <SettingsBreadcrumb />
      <div><h2 className="text-lg font-bold" style={{ fontFamily: 'Sora' }}>System Health</h2><p className="text-sm text-[var(--db-text2)]">Monitor system health, performance, and service status.</p></div>
      <div className="grid grid-cols-4 gap-3 mb-6">
        {[{ label: 'Total Uptime', value: '99.97%', color: 'var(--db-green)' }, { label: 'Active Services', value: '7/8', color: 'var(--db-yellow)' }, { label: 'Avg Response', value: '52ms', color: 'var(--db-accent)' }, { label: 'Error Rate', value: '0.02%', color: 'var(--db-green)' }].map((s) => (
          <div key={s.label} className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] p-4"><div className="text-[10px] text-[var(--db-text3)] uppercase tracking-wider mb-1 font-semibold">{s.label}</div><div className="text-xl font-bold" style={{ fontFamily: 'Sora', color: s.color }}>{s.value}</div></div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {services.map((s) => (
          <div key={s.name} className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] p-4 flex items-center gap-4">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${s.status === 'Healthy' ? 'bg-[var(--db-green)]/10' : 'bg-[var(--db-yellow)]/10'}`}>
              <s.icon size={18} className={s.status === 'Healthy' ? 'text-[var(--db-green)]' : 'text-[var(--db-yellow)]'} />
            </div>
            <div className="flex-1">
              <div className="flex items-center justify-between"><span className="font-semibold text-sm">{s.name}</span><span className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${s.status === 'Healthy' ? 'bg-[var(--db-green)]/10 text-[var(--db-green)]' : 'bg-[var(--db-yellow)]/10 text-[var(--db-yellow)]'}`}>{s.status}</span></div>
              <div className="flex items-center gap-3 text-[10px] text-[var(--db-text2)] mt-0.5"><span>Latency: {s.latency}</span><span>Uptime: {s.uptime}</span></div>
            </div>
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] p-5">
        <div className="flex items-center justify-between mb-3"><h3 className="font-bold text-sm">Storage Usage</h3><span className="text-xs text-[var(--db-text2)]">2.4 GB / 10 GB</span></div>
        <div className="w-full h-2.5 rounded-full bg-[var(--db-surface3)] overflow-hidden"><div className="h-full rounded-full bg-gradient-to-r from-[var(--db-accent)] to-[var(--db-blue)]" style={{ width: '24%' }} /></div>
      </div>
    </div>
  );
}

function BackupPanel() {
  const { state, dispatch, toast, addAudit } = useSettings();
  const runBackup = () => {
    const b: Backup = { id: `b-${Date.now()}`, name: `Manual backup ${new Date().toISOString().split('T')[0]}`, size: '~450 MB', status: 'In Progress', date: new Date().toLocaleString(), type: 'manual' };
    dispatch({ type: 'ADD_BACKUP', payload: b });
    toast('success', 'Backup started');
    addAudit('Backup initiated', 'Backup');
    setTimeout(() => { dispatch({ type: 'UPDATE_BACKUP', payload: { ...b, status: 'Completed' as const } }); }, 2000);
  };
  return (
    <div className="space-y-6 max-w-4xl">
      <SettingsBreadcrumb />
      <SettingsHeader title="Backup & Restore" desc="Configure automated backups and restore from any point in time."
        action={<div className="flex items-center gap-2"><button onClick={runBackup} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm border border-[var(--db-border)] text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)] transition-all"><RefreshCw size={14} /> Run Backup</button><button className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold bg-[var(--db-accent)] text-[var(--db-bg)] hover:opacity-90"><Upload size={14} /> Restore</button></div>} />
      <div className="grid grid-cols-2 gap-6">
        <div className="space-y-4">
          <div className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] p-5 space-y-3">
            <h3 className="font-bold text-sm">Backup Schedule</h3>
            <FormField label="Frequency"><Select value="daily" onChange={() => {}} options={[{ value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }, { value: 'monthly', label: 'Monthly' }]} /></FormField>
            <FormField label="Retention"><Select value="30" onChange={() => {}} options={[{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }]} /></FormField>
            <button className="px-4 py-2 rounded-lg text-sm font-bold bg-[var(--db-accent)] text-[var(--db-bg)]"><Save size={14} className="inline mr-1.5" /> Save Schedule</button>
          </div>
        </div>
        <div className="space-y-2">
          {state.backups.map((b) => (
            <div key={b.id} className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] p-3 flex items-center justify-between hover:border-[var(--db-border2)] transition-all">
              <div><div className="text-sm font-medium">{b.name}</div><div className="text-[10px] text-[var(--db-text3)]">{b.size} · {b.date}</div></div>
              <span className={`text-[10px] px-2 py-0.5 rounded font-mono ${b.status === 'Completed' ? 'bg-[var(--db-green)]/10 text-[var(--db-green)]' : b.status === 'Failed' ? 'bg-[var(--db-red)]/10 text-[var(--db-red)]' : 'bg-[var(--db-yellow)]/10 text-[var(--db-yellow)]'}`}>{b.status}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function MigrationPanel() {
  const { toast } = useSettings();
  return (
    <div className="space-y-6 max-w-4xl">
      <SettingsBreadcrumb />
      <div><h2 className="text-lg font-bold" style={{ fontFamily: 'Sora' }}>Content Migration</h2><p className="text-sm text-[var(--db-text2)]">Import and export content across workspaces.</p></div>
      <div className="grid grid-cols-2 gap-6">
        <div className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] p-6 space-y-4">
          <div className="w-12 h-12 rounded-xl bg-[var(--db-accent)]/10 flex items-center justify-center"><Upload size={24} className="text-[var(--db-accent)]" /></div>
          <h3 className="font-bold text-lg">Import Content</h3>
          <p className="text-sm text-[var(--db-text2)]">Import articles, categories, and assets from external sources.</p>
          <div className="border-2 border-dashed border-[var(--db-border)] rounded-xl p-6 text-center cursor-pointer hover:border-[var(--db-accent)]/50 transition-all">
            <Upload size={28} className="mx-auto mb-2 text-[var(--db-text3)]" /><p className="text-sm text-[var(--db-text2)] font-medium">Choose file or drag & drop</p>
            <p className="text-[10px] text-[var(--db-text3)] mt-1">JSON, CSV, HTML (max 50MB)</p>
          </div>
        </div>
        <div className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] p-6 space-y-4">
          <div className="w-12 h-12 rounded-xl bg-[var(--db-blue)]/10 flex items-center justify-center"><Download size={24} className="text-[var(--db-blue)]" /></div>
          <h3 className="font-bold text-lg">Export Content</h3>
          <p className="text-sm text-[var(--db-text2)]">Export your knowledge base for backup or migration.</p>
          <div className="space-y-3">
            {[{ name: 'Full Export (JSON)', color: true }, { name: 'Articles Only (CSV)', color: false }, { name: 'Assets Download (ZIP)', color: false }].map((item) => (
              <div key={item.name} className="flex items-center justify-between p-3 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)]">
                <span className="text-sm">{item.name}</span>
                <button onClick={() => toast('success', `${item.name} export started`)} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${item.color ? 'bg-[var(--db-accent)] text-[var(--db-bg)]' : 'bg-[var(--db-surface3)] text-[var(--db-text2)]'}`}>Export</button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function BrandingPanel() {
  const { toast } = useSettings();
  return (
    <div className="space-y-6 max-w-4xl">
      <SettingsBreadcrumb />
      <div><h2 className="text-lg font-bold" style={{ fontFamily: 'Sora' }}>Branding</h2><p className="text-sm text-[var(--db-text2)]">Manage your brand identity across all touchpoints.</p></div>
      <div className="grid grid-cols-2 gap-6">
        <div className="space-y-4">
          <FormField label="Primary Logo"><div className="border-2 border-dashed border-[var(--db-border)] rounded-xl p-8 text-center cursor-pointer hover:border-[var(--db-accent)]/50 transition-all"><Upload size={32} className="mx-auto mb-2 text-[var(--db-text3)]" /><p className="text-sm text-[var(--db-text2)]">Upload Logo</p><p className="text-[10px] text-[var(--db-text3)]">SVG, PNG, max 2MB</p></div></FormField>
          <FormField label="Favicon"><div className="border-2 border-dashed border-[var(--db-border)] rounded-xl p-4 text-center cursor-pointer hover:border-[var(--db-accent)]/50 transition-all"><Upload size={20} className="mx-auto mb-1 text-[var(--db-text3)]" /><p className="text-[10px] text-[var(--db-text2)]">32x32 PNG</p></div></FormField>
        </div>
        <div className="space-y-4">
          <div className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] p-5 space-y-3">
            <h3 className="font-bold text-sm">Brand Colors</h3>
            <div className="grid grid-cols-3 gap-3">
              {[{ name: 'Primary', color: '#5eead4' }, { name: 'Secondary', color: '#60a5fa' }, { name: 'Tertiary', color: '#a78bfa' }].map((c) => (
                <div key={c.name} className="flex flex-col items-center gap-1"><div className="w-full h-12 rounded-xl border-2 border-[var(--db-border)]" style={{ backgroundColor: c.color }} /><span className="text-[9px] text-[var(--db-text2)]">{c.name}</span></div>
              ))}
            </div>
          </div>
          <FormField label="Email Branding"><Select value="default" onChange={() => {}} options={[{ value: 'default', label: 'Default Template' }, { value: 'custom', label: 'Custom Template' }]} /></FormField>
          <button onClick={() => toast('success', 'Branding saved')} className="px-4 py-2 rounded-lg text-sm font-bold bg-[var(--db-accent)] text-[var(--db-bg)] hover:opacity-90"><Save size={14} className="inline mr-1.5" /> Save Branding</button>
        </div>
      </div>
    </div>
  );
}

function NotificationsPanel() {
  const { state, dispatch, toast } = useSettings();
  return (
    <div className="space-y-6 max-w-4xl">
      <SettingsBreadcrumb />
      <div><h2 className="text-lg font-bold" style={{ fontFamily: 'Sora' }}>Notifications</h2><p className="text-sm text-[var(--db-text2)]">Configure email and in-app notifications across the system.</p></div>
      <div className="grid grid-cols-2 gap-6">
        <div className="space-y-4">
          <h3 className="font-bold text-sm">Email Notifications</h3>
          {state.notifications.map((n: any) => (
            <div key={n.id} className="flex items-center justify-between py-2 border-b border-[var(--db-border)] last:border-0">
              <div><span className="text-sm">{n.label}</span><span className="text-[10px] text-[var(--db-text3)] ml-2">{n.category}</span></div>
              <Toggle enabled={n.email} onChange={() => dispatch({ type: 'TOGGLE_NOTIFICATION_EMAIL', payload: n.id })} />
            </div>
          ))}
        </div>
        <div className="space-y-4">
          <h3 className="font-bold text-sm">In-App Notifications</h3>
          {state.notifications.map((n: any) => (
            <div key={n.id} className="flex items-center justify-between py-2 border-b border-[var(--db-border)] last:border-0">
              <div><span className="text-sm">{n.label}</span><span className="text-[10px] text-[var(--db-text3)] ml-2">{n.category}</span></div>
              <Toggle enabled={n.inApp} onChange={() => dispatch({ type: 'TOGGLE_NOTIFICATION_INAPP', payload: n.id })} />
            </div>
          ))}
          <button onClick={() => toast('success', 'Notification preferences saved')} className="mt-4 px-4 py-2 rounded-lg text-sm font-bold bg-[var(--db-accent)] text-[var(--db-bg)]"><Save size={14} className="inline mr-1.5" /> Save Preferences</button>
        </div>
      </div>
    </div>
  );
}

function AISettingsPanel() {
  return (
    <div className="space-y-6 max-w-4xl">
      <SettingsBreadcrumb />
      <div className="flex items-center gap-3">
        <div className="w-12 h-12 rounded-xl bg-purple-600/10 flex items-center justify-center"><Bot size={24} className="text-purple-400" /></div>
        <div><h2 className="text-lg font-bold" style={{ fontFamily: 'Sora' }}>AI Settings</h2><p className="text-sm text-[var(--db-text2)]">Configure AI providers, models, and content policies.</p></div>
      </div>
      <div className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] p-6">
        <div className="flex items-center gap-3 mb-4"><div className="w-3 h-3 rounded-full bg-[var(--db-yellow)]" /><span className="text-sm text-[var(--db-text2)]">AI features are coming soon. Configure providers and models here.</span></div>
        <div className="grid grid-cols-2 gap-6 opacity-50 pointer-events-none">
          <div className="space-y-4">
            <FormField label="AI Provider"><Select value="openai" onChange={() => {}} options={[{ value: 'openai', label: 'OpenAI' }, { value: 'anthropic', label: 'Anthropic' }, { value: 'azure', label: 'Azure OpenAI' }, { value: 'custom', label: 'Custom' }]} /></FormField>
            <FormField label="Model"><Select value="gpt4" onChange={() => {}} options={[{ value: 'gpt4', label: 'GPT-4' }, { value: 'gpt35', label: 'GPT-3.5' }, { value: 'claude3', label: 'Claude-3' }]} /></FormField>
            <FormField label="Usage Limits"><div className="flex items-center gap-2"><input type="range" className="flex-1" defaultValue={70} /><span className="text-xs text-[var(--db-text2)]">70%</span></div></FormField>
          </div>
          <div className="space-y-4">
            <FormField label="Content Policies"><Textarea value="" onChange={() => {}} placeholder="Define AI content generation policies..." rows={3} /></FormField>
            <FormField label="Prompt Templates"><Textarea value="" onChange={() => {}} placeholder="Default prompt templates for AI generation..." rows={3} className="font-mono" /></FormField>
          </div>
        </div>
        <div className="mt-4 flex items-center justify-between">
          <span className="text-xs text-[var(--db-text3)]">AI configuration will be available in a future update.</span>
          <span className="text-[10px] px-2 py-0.5 rounded bg-[var(--db-yellow)]/10 text-[var(--db-yellow)] font-mono">Coming Soon</span>
        </div>
      </div>
    </div>
  );
}

function NavItem({ item, depth = 0, active, onSelect, expanded, onToggle }: {
  item: any; depth?: number; active: string; onSelect: (id: string) => void;
  expanded: boolean; onToggle: () => void;
}) {
  const hasChildren = item.children?.length > 0;
  const isActive = item.id === active || item.children?.some((c: any) => c.id === active) || item.children?.some((c: any) => c.id === active.split('/')[0]);
  const isChildActive = item.children?.some((c: any) => c.id === active);
  return (
    <div>
      <button onClick={() => { if (hasChildren) onToggle(); onSelect(item.id); }}
        className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-lg transition-all ${isActive ? 'bg-[var(--db-accent)]/10 text-[var(--db-accent)] font-medium' : 'text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)]'}`}
        style={depth > 0 ? { paddingLeft: `${12 + depth * 16}px` } : {}}>
        <item.icon size={15} className="shrink-0" />
        <span className="flex-1 text-left truncate text-xs">{item.label}</span>
        {hasChildren && (expanded ? <ChevronDown size={12} className="shrink-0" /> : <ChevronRight size={12} className="shrink-0" />)}
      </button>
      {hasChildren && expanded && (
        <div className="mt-0.5">
          {item.children.map((child: any) => (
            <button key={child.id} onClick={() => onSelect(child.id)}
              className={`w-full flex items-center gap-2.5 px-3 py-1.5 text-sm rounded-lg transition-all ${active === child.id ? 'bg-[var(--db-accent)]/10 text-[var(--db-accent)] font-medium' : 'text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)]'}`}
              style={{ paddingLeft: `${12 + (depth + 1) * 16}px` }}>
              <child.icon size={13} className="shrink-0" />
              <span className="flex-1 text-left truncate text-xs">{child.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const PANELS: Record<string, React.FC> = {
  overview: OverviewDashboard, workspace: WorkspacePanel, languages: LanguagesPanel,
  workflow: WorkflowPanel, statuses: StatusesPanel, tags: TagsPanel, labels: LabelsPanel,
  site: SitePanel, customization: CustomizationPanel, themes: ThemesPanel, seo: SEOPanel,
  users: UsersPanel, roles: RolesPanel, sso: SSOPanel, policies: PoliciesPanel,
  'api-tokens': APITokensPanel, audit: AuditPanel, 'system-health': SystemHealthPanel,
  backup: BackupPanel, migration: MigrationPanel, branding: BrandingPanel,
  notifications: NotificationsPanel, ai: AISettingsPanel,
};

export function SettingsModule() {
  const { state, navigate, dispatch } = useSettings();
  const ActivePanel = PANELS[state.activeSection] || OverviewDashboard;
  const toggleGroup = (id: string) => dispatch({ type: 'TOGGLE_GROUP', payload: id });
  const filteredNav = state.searchQuery
    ? NAV_ITEMS.map(section => ({
        ...section,
        children: section.children?.filter(c => c.label.toLowerCase().includes(state.searchQuery.toLowerCase())),
      })).filter(s => s.label.toLowerCase().includes(state.searchQuery.toLowerCase()) || (s.children && s.children.length > 0))
    : NAV_ITEMS;
  return (
    <>
      <div className="flex h-[calc(100vh-140px)] gap-0 rounded-xl overflow-hidden" style={{ border: '1px solid var(--db-border)' }}>
        {/* LEFT SIDEBAR */}
        <div className="w-[220px] shrink-0 border-r border-[var(--db-border)] bg-[var(--db-surface)] flex flex-col overflow-hidden">
          <div className="p-3 border-b border-[var(--db-border)] shrink-0 space-y-2.5">
            <h2 className="font-bold text-sm flex items-center gap-2" style={{ fontFamily: 'Sora' }}>
              <Settings size={15} className="text-[var(--db-accent)]" /> Settings
            </h2>
            <SettingsSearch />
          </div>
          <div className="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-0.5">
            {filteredNav.map((item) => (
              <NavItem key={item.id} item={item} active={state.activeSection}
                onSelect={(id) => {
                  if (!item.children || item.children.some((c: any) => c.id === id)) navigate(id);
                  else navigate(item.children[0].id);
                }}
                expanded={state.expandedGroups[item.id] ?? false}
                onToggle={() => toggleGroup(item.id)} />
            ))}
          </div>
        </div>
        {/* CENTER CONTENT */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-6 bg-[var(--db-bg)]">
          <ActivePanel />
        </div>
        {/* RIGHT HELP PANEL */}
        {state.helpOpen && (
          <div className="w-[260px] shrink-0 border-l border-[var(--db-border)] bg-[var(--db-surface)] overflow-y-auto custom-scrollbar p-4">
            <div className="flex items-center justify-between mb-4">
              <span className="text-[10px] text-[var(--db-text3)] uppercase tracking-wider font-semibold">Resources</span>
              <button onClick={() => dispatch({ type: 'SET_HELP_OPEN', payload: false })} className="p-1 rounded-md hover:bg-[var(--db-surface2)] text-[var(--db-text3)] hover:text-[var(--db-text)]"><PanelRightClose size={14} /></button>
            </div>
            <HelpPanel activeSection={state.activeSection} />
          </div>
        )}
        {!state.helpOpen && (
          <button onClick={() => dispatch({ type: 'SET_HELP_OPEN', payload: true })} className="w-6 shrink-0 border-l border-[var(--db-border)] bg-[var(--db-surface)] flex items-center justify-center hover:bg-[var(--db-surface2)] transition-colors">
            <PanelRightOpen size={14} className="text-[var(--db-text3)]" />
          </button>
        )}
      </div>
      <ToastContainer />
    </>
  );
}
