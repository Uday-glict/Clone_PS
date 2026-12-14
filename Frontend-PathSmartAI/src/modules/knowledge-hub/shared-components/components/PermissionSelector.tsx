import React from 'react';
import { Globe, Users, Briefcase, Lock, ChevronDown } from 'lucide-react';
import type { ComponentVisibility, ComponentRole } from '../types/shared-components.types';

const visibilityOptions: { value: ComponentVisibility; icon: React.ElementType; label: string; description: string }[] = [
  { value: 'global', icon: Globe, label: 'Global', description: 'Visible to everyone' },
  { value: 'product', icon: Briefcase, label: 'Product', description: 'Visible within product' },
  { value: 'team', icon: Users, label: 'Team', description: 'Visible to your team' },
  { value: 'private', icon: Lock, label: 'Private', description: 'Only visible to you' },
];

interface PermissionSelectorProps {
  visibility: ComponentVisibility;
  onChange: (visibility: ComponentVisibility) => void;
}

export function PermissionSelector({ visibility, onChange }: PermissionSelectorProps) {
  const [open, setOpen] = React.useState(false);
  const selected = visibilityOptions.find(o => o.value === visibility) || visibilityOptions[0];

  return (
    <div className="space-y-3">
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="w-full flex items-center gap-3 p-3 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] hover:border-[var(--db-border2)] transition-all text-left"
        >
          <selected.icon size={18} style={{ color: 'var(--db-accent)' }} />
          <div className="flex-1">
            <div className="text-sm font-medium">{selected.label}</div>
            <div className="text-xs text-[var(--db-text2)]">{selected.description}</div>
          </div>
          <ChevronDown size={14} className={`text-[var(--db-text2)] transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>

        {open && (
          <div className="absolute top-full left-0 right-0 mt-1 bg-[var(--db-surface)] border border-[var(--db-border)] rounded-xl shadow-2xl z-10 p-1">
            {visibilityOptions.map((option) => (
              <button
                key={option.value}
                onClick={() => { onChange(option.value); setOpen(false); }}
                className={`w-full flex items-center gap-3 p-3 rounded-lg transition-all text-left ${
                  visibility === option.value
                    ? 'bg-[var(--db-accent)]/10 border border-[var(--db-accent)]/30'
                    : 'hover:bg-[var(--db-surface2)]'
                }`}
              >
                <option.icon size={18} style={{ color: visibility === option.value ? 'var(--db-accent)' : 'var(--db-text2)' }} />
                <div className="flex-1">
                  <div className="text-sm font-medium">{option.label}</div>
                  <div className="text-xs text-[var(--db-text2)]">{option.description}</div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="p-3 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)]">
        <div className="text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-2">Role-Based Access</div>
        <div className="space-y-2">
          {(['admin', 'editor', 'viewer'] as ComponentRole[]).map((role) => (
            <div key={role} className="flex items-center justify-between text-sm">
              <span className="capitalize">{role}</span>
              <span className="text-xs text-[var(--db-text2)]">
                {role === 'admin' ? 'Full access' : role === 'editor' ? 'Edit & use' : 'View only'}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
