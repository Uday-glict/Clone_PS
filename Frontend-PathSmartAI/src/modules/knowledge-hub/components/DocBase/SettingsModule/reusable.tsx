import React, { useEffect, useRef, useState } from 'react';
import { X, ChevronRight, HelpCircle, ExternalLink, AlertTriangle, Check, Search } from 'lucide-react';
import { useSettings } from './SettingsStore';

export function ConfirmModal({ open, title, message, confirmLabel = 'Confirm', cancelLabel = 'Cancel', variant = 'danger', onConfirm, onCancel }: {
  open: boolean; title: string; message: string; confirmLabel?: string; cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'info'; onConfirm: () => void; onCancel: () => void;
}) {
  if (!open) return null;
  const color = variant === 'danger' ? 'var(--db-red)' : variant === 'warning' ? 'var(--db-yellow)' : 'var(--db-accent)';
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative bg-[var(--db-surface)] border border-[var(--db-border)] rounded-xl shadow-2xl p-6 w-full max-w-sm mx-4 db-fade-in">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ backgroundColor: `${color}18` }}>
            <AlertTriangle size={20} style={{ color }} />
          </div>
          <div>
            <h3 className="font-bold text-sm" style={{ fontFamily: 'Sora' }}>{title}</h3>
            <p className="text-xs text-[var(--db-text2)]">{message}</p>
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <button onClick={onCancel} className="px-4 py-2 rounded-lg text-sm text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)] transition-all">{cancelLabel}</button>
          <button onClick={onConfirm} className="px-4 py-2 rounded-lg text-sm font-bold text-white transition-all" style={{ backgroundColor: color }}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}

export function ToastContainer() {
  const { state, dispatch } = useSettings();
  return (
    <div className="fixed bottom-6 right-6 z-[200] flex flex-col gap-2">
      {state.toasts.map((t) => (
        <div key={t.id} className={`flex items-center gap-3 px-4 py-3 rounded-xl border shadow-2xl db-fade-in min-w-[300px] ${
          t.type === 'success' ? 'bg-[var(--db-green)]/10 border-[var(--db-green)]/30 text-[var(--db-green)]' :
          t.type === 'error' ? 'bg-[var(--db-red)]/10 border-[var(--db-red)]/30 text-[var(--db-red)]' :
          'bg-[var(--db-accent)]/10 border-[var(--db-accent)]/30 text-[var(--db-accent)]'
        }`}>
          <div className={`w-6 h-6 rounded-full flex items-center justify-center ${
            t.type === 'success' ? 'bg-[var(--db-green)]/20' :
            t.type === 'error' ? 'bg-[var(--db-red)]/20' :
            'bg-[var(--db-accent)]/20'
          }`}>
            {t.type === 'success' ? <Check size={12} /> : t.type === 'error' ? <X size={12} /> : <AlertTriangle size={12} />}
          </div>
          <span className="text-sm flex-1">{t.message}</span>
          <button onClick={() => dispatch({ type: 'REMOVE_TOAST', payload: t.id })} className="p-0.5 rounded hover:bg-black/10"><X size={12} /></button>
        </div>
      ))}
    </div>
  );
}

export function CrudModal({ open, title, children, onClose }: {
  open: boolean; title: string; children: React.ReactNode; onClose: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-[var(--db-surface)] border border-[var(--db-border)] rounded-xl shadow-2xl w-full max-w-lg mx-4 db-fade-in max-h-[80vh] overflow-y-auto">
        <div className="flex items-center justify-between p-5 border-b border-[var(--db-border)] sticky top-0 bg-[var(--db-surface)] z-10">
          <h3 className="font-bold text-base" style={{ fontFamily: 'Sora' }}>{title}</h3>
          <button onClick={onClose} className="p-1 rounded-md hover:bg-[var(--db-surface2)] text-[var(--db-text3)]"><X size={16} /></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

const NAV_ICONS: Record<string, string> = {
  overview: '📊', workspace: '🌐', languages: '🌍', workflow: '🔀', statuses: '⭕',
  tags: '🏷️', labels: '🔖', site: '🌐', customization: '🎨', themes: '🖥️',
  seo: '🔍', users: '👥', roles: '🔑', sso: '🔐', policies: '🛡️',
  'api-tokens': '🔑', audit: '📋', 'system-health': '❤️', backup: '💾',
  migration: '📦', branding: '🎯', notifications: '🔔', ai: '🤖',
};

const SECTION_LABELS: Record<string, string> = {
  overview: 'Overview', workspace: 'Workspace Management', languages: 'Language Management',
  workflow: 'Workflow Designer', statuses: 'Status Management', tags: 'Tags Management',
  labels: 'Labels Management', site: 'Site Settings', customization: 'Site Customization',
  themes: 'Theme Management', seo: 'SEO Settings', users: 'User Management',
  roles: 'Roles & Permissions', sso: 'SSO & Authentication', policies: 'Security Policies',
  'api-tokens': 'API Tokens', audit: 'Audit Logs', 'system-health': 'System Health',
  backup: 'Backup & Restore', migration: 'Content Migration', branding: 'Branding',
  notifications: 'Notifications', ai: 'AI Settings',
};

export function SettingsBreadcrumb() {
  const { state, navigate, goBack } = useSettings();
  const path = [...new Set(state.navHistory)];
  return (
    <div className="flex items-center gap-1.5 text-xs text-[var(--db-text3)] mb-4">
      <button onClick={() => navigate('overview')} className="hover:text-[var(--db-accent)] transition-colors">Settings</button>
      {path.slice(1).map((s, i) => (
        <React.Fragment key={s}>
          <ChevronRight size={10} />
          <button onClick={i < path.slice(1).length - 1 ? () => navigate(s) : undefined}
            className={`${i < path.slice(1).length - 1 ? 'hover:text-[var(--db-accent)]' : 'text-[var(--db-text)]'} transition-colors`}>
            {NAV_ICONS[s] || '•'} {SECTION_LABELS[s] || s}
          </button>
        </React.Fragment>
      ))}
    </div>
  );
}

export function SettingsSearch() {
  const { state, dispatch } = useSettings();
  const [results, setResults] = useState<{ id: string; label: string; desc: string }[]>([]);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { navigate } = useSettings();

  useEffect(() => {
    const handler = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const searchData = Object.entries(SECTION_LABELS).map(([id, label]) => ({ id, label, desc: `${label} settings configuration` }));

  const handleSearch = (q: string) => {
    dispatch({ type: 'SET_SEARCH', payload: q });
    if (!q.trim()) { setResults([]); setOpen(false); return; }
    const filtered = searchData.filter(s => s.label.toLowerCase().includes(q.toLowerCase()) || s.desc.toLowerCase().includes(q.toLowerCase()));
    setResults(filtered);
    setOpen(true);
  };

  return (
    <div className="relative" ref={ref}>
      <div className="relative">
        <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--db-text3)]" />
        <input type="text" value={state.searchQuery} onChange={(e) => handleSearch(e.target.value)}
          placeholder="Search settings..." className="w-full h-9 pl-9 pr-3 bg-[var(--db-surface2)] border border-[var(--db-border)] text-xs text-[var(--db-text)] rounded-lg focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)]" />
        {state.searchQuery && <button onClick={() => { dispatch({ type: 'SET_SEARCH', payload: '' }); setOpen(false); setResults([]); }} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--db-text3)] hover:text-[var(--db-text)]"><X size={12} /></button>}
      </div>
      {open && results.length > 0 && (
        <div className="absolute top-full mt-1 left-0 right-0 bg-[var(--db-surface)] border border-[var(--db-border)] rounded-xl shadow-2xl z-[1000] p-1.5 max-h-60 overflow-y-auto">
          {results.map((r) => (
            <button key={r.id} onClick={() => { navigate(r.id); setOpen(false); dispatch({ type: 'SET_SEARCH', payload: '' }); setResults([]); }}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-[var(--db-text)] hover:bg-[var(--db-surface2)] transition-all">
              <span>{NAV_ICONS[r.id] || '•'}</span>
              <div className="text-left"><div className="text-xs font-medium">{r.label}</div><div className="text-[10px] text-[var(--db-text3)]">{r.desc}</div></div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function HelpPanel({ activeSection }: { activeSection: string }) {
  const tips: Record<string, { title: string; desc: string }> = {
    overview: { title: 'Settings Overview', desc: 'Your Knowledge Hub administration center. View workspace stats, system health, and quick actions.' },
    workspace: { title: 'Workspace Management', desc: 'Create and manage multiple workspaces with independent settings, branding, and access policies.' },
    languages: { title: 'Language Management', desc: 'Add languages, set defaults, configure fallbacks, and manage translation coverage.' },
    workflow: { title: 'Workflow Designer', desc: 'Design custom content workflows with visual status transitions and approval stages.' },
    statuses: { title: 'Status Management', desc: 'Create custom statuses with colors and icons to control the content lifecycle.' },
    tags: { title: 'Tags Management', desc: 'Organize content with hierarchical tag groups. Track usage across all content.' },
    labels: { title: 'Labels', desc: 'Create colored labels to categorize and filter content across your knowledge base.' },
    site: { title: 'Site Settings', desc: 'Configure domain, navigation, homepage, footer, and announcement bar.' },
    customization: { title: 'Customization', desc: 'Upload logo, favicon, set brand colors, typography, and inject custom CSS/JS.' },
    themes: { title: 'Theme Management', desc: 'Create and assign light/dark/custom themes to workspaces.' },
    seo: { title: 'SEO Settings', desc: 'Configure meta tags, sitemap, redirects, OG images, and structured data for search engines.' },
    users: { title: 'User Management', desc: 'Manage users, roles, and workspace access. Invite, edit, or deactivate users.' },
    roles: { title: 'Roles & Permissions', desc: 'Define custom roles with granular permission matrix for modules and content.' },
    sso: { title: 'SSO & Authentication', desc: 'Configure Single Sign-On providers, JWT settings, and API access control.' },
    policies: { title: 'Security Policies', desc: 'Set password policies, session timeouts, IP restrictions, and MFA.' },
    'api-tokens': { title: 'API Tokens', desc: 'Create scoped API tokens for integrations. Monitor usage and set expiry dates.' },
    audit: { title: 'Audit Logs', desc: 'Track all configuration changes, user actions, and system events with full history.' },
    'system-health': { title: 'System Health', desc: 'Monitor service status, latency, uptime, storage, and error rates.' },
    backup: { title: 'Backup & Restore', desc: 'Configure automated backups with retention policies. Restore from any backup point.' },
    migration: { title: 'Content Migration', desc: 'Import/export content across workspaces or from external sources.' },
    branding: { title: 'Branding', desc: 'Manage logos, brand colors, and email branding across all touchpoints.' },
    notifications: { title: 'Notifications', desc: 'Configure email and in-app notifications for content, workflow, and system events.' },
    ai: { title: 'AI Settings', desc: 'Configure AI providers, models, and content generation policies (coming soon).' },
  };
  const info = tips[activeSection] || tips.overview;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2.5 px-1"><HelpCircle size={16} className="text-[var(--db-accent)]" /><h3 className="font-bold text-xs" style={{ fontFamily: 'Sora' }}>Help</h3></div>
      <div className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] p-4 space-y-3">
        <div className="w-10 h-10 rounded-xl bg-[var(--db-accent)]/10 flex items-center justify-center"><HelpCircle size={20} className="text-[var(--db-accent)]" /></div>
        <h4 className="font-bold text-sm" style={{ fontFamily: 'Sora' }}>{info.title}</h4>
        <p className="text-xs text-[var(--db-text2)] leading-relaxed">{info.desc}</p>
        <button className="flex items-center gap-1.5 text-xs text-[var(--db-accent)] hover:underline font-medium"><ExternalLink size={12} /> View Documentation</button>
      </div>
    </div>
  );
}

export function SettingsActionBar({ children }: { children: React.ReactNode }) {
  return <div className="flex items-center justify-between mb-4">{children}</div>;
}

export function SettingsHeader({ title, desc, action }: { title: string; desc: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between mb-6">
      <div><h2 className="text-lg font-bold" style={{ fontFamily: 'Sora' }}>{title}</h2><p className="text-sm text-[var(--db-text2)]">{desc}</p></div>
      {action}
    </div>
  );
}

export function EmptyState({ icon, title, desc, action }: { icon: React.ReactNode; title: string; desc: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="w-16 h-16 rounded-2xl bg-[var(--db-surface2)] flex items-center justify-center mb-4">{icon}</div>
      <h3 className="font-bold text-base mb-1">{title}</h3>
      <p className="text-sm text-[var(--db-text2)] max-w-sm mb-6">{desc}</p>
      {action}
    </div>
  );
}

export function AddButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button onClick={onClick} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold bg-[var(--db-accent)] text-[var(--db-bg)] hover:opacity-90 transition-all">
      <svg width="14" height="14" viewBox="0 0 15 15" fill="none"><path d="M8 2.75a.5.5 0 00-1 0v4H3a.5.5 0 000 1h4v4a.5.5 0 001 0v-4h4a.5.5 0 000-1H8v-4z" fill="currentColor"/></svg>
      {label}
    </button>
  );
}

export function FormField({ label, children, required }: { label: string; children: React.ReactNode; required?: boolean }) {
  return (
    <div>
      <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
        {label} {required && <span className="text-[var(--db-red)]">*</span>}
      </label>
      {children}
    </div>
  );
}

export function Input({ value, onChange, placeholder, className = '', type = 'text', ...props }: React.InputHTMLAttributes<HTMLInputElement> & { value: string; onChange: (v: string) => void }) {
  return (
    <input type={type} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
      className={`w-full px-4 py-2.5 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)] ${className}`} {...props} />
  );
}

export function Select({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}
      className="w-full px-4 py-2.5 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50">
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

export function Textarea({ value, onChange, placeholder, rows = 3, className = '' }: { value: string; onChange: (v: string) => void; placeholder?: string; rows?: number; className?: string }) {
  return (
    <textarea value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} rows={rows}
      className={`w-full px-4 py-2.5 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)] resize-none ${className}`} />
  );
}

export function Toggle({ enabled, onChange }: { enabled: boolean; onChange: () => void }) {
  return (
    <button onClick={onChange} className={`relative w-9 h-5 rounded-full transition-all shrink-0 ${enabled ? 'bg-[var(--db-accent)]' : 'bg-[var(--db-surface3)]'}`}>
      <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow-sm transition-all ${enabled ? 'left-4' : 'left-0.5'}`} />
    </button>
  );
}

export function Badge({ children, color }: { children: React.ReactNode; color?: string }) {
  return (
    <span className="text-[10px] px-2 py-0.5 rounded font-mono uppercase border border-[var(--db-border2)] text-[var(--db-text2)]" style={color ? { backgroundColor: `${color}18`, color, borderColor: `${color}40` } : {}}>
      {children}
    </span>
  );
}

export function SaveBar({ onSave, onCancel, saving = false, label = 'Save Changes' }: {
  onSave: () => void; onCancel?: () => void; saving?: boolean; label?: string;
}) {
  return (
    <div className="flex items-center justify-end gap-3 mt-6 pt-4 border-t border-[var(--db-border)]">
      {onCancel && <button onClick={onCancel} className="px-4 py-2 rounded-lg text-sm text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)] transition-all">Cancel</button>}
      <button onClick={onSave} disabled={saving}
        className="flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-bold bg-[var(--db-accent)] text-[var(--db-bg)] hover:opacity-90 transition-all disabled:opacity-40 disabled:cursor-not-allowed">
        {saving ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Check size={14} />}
        {label}
      </button>
    </div>
  );
}

export function ColorPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const colors = ['#5eead4', '#60a5fa', '#a78bfa', '#f472b6', '#f87171', '#fbbf24', '#34d399', '#22c55e', '#8888a8', '#eaeaf5'];
  return (
    <div className="flex gap-2 flex-wrap">
      {colors.map((c) => (
        <button key={c} onClick={() => onChange(c)}
          className={`w-7 h-7 rounded-full border-2 transition-all ${value === c ? 'border-white scale-110' : 'border-transparent'}`}
          style={{ backgroundColor: c }} />
      ))}
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)}
        className="w-7 h-7 rounded-full border-2 border-[var(--db-border)] cursor-pointer bg-transparent" />
    </div>
  );
}
