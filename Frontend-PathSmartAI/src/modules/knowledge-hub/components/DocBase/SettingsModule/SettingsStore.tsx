import React, { createContext, useContext, useReducer, useCallback, useMemo } from 'react';
import type { SettingsState, SettingsAction, Toast, Workspace, Language, Status, TagGroup, Label, User, Role, ApiToken, AuditEntry, Backup } from './types';

const mockWorkspaces: Workspace[] = [
  { id: 'ws1', name: 'Production Docs', status: 'Active', languages: 2, members: 8, storage: '1.2 GB', createdAt: '2024-01-01', description: 'Main production workspace', defaultLanguage: 'en', visibility: 'Public' },
  { id: 'ws2', name: 'Staging Docs', status: 'Active', languages: 1, members: 4, storage: '0.6 GB', createdAt: '2024-02-01', description: 'Staging workspace', defaultLanguage: 'en', visibility: 'Private' },
  { id: 'ws3', name: 'Archived Docs', status: 'Archived', languages: 1, members: 2, storage: '0.6 GB', createdAt: '2023-06-01', description: 'Legacy workspace', defaultLanguage: 'en', visibility: 'Private' },
];

const mockLanguages: Language[] = [
  { id: 'lang1', code: 'en', name: 'English', native: 'English', dir: 'LTR', enabled: true, isDefault: true, coverage: 100, order: 1 },
  { id: 'lang2', code: 'fr', name: 'French', native: 'Français', dir: 'LTR', enabled: true, isDefault: false, coverage: 72, order: 2 },
  { id: 'lang3', code: 'de', name: 'German', native: 'Deutsch', dir: 'LTR', enabled: false, isDefault: false, coverage: 45, order: 3 },
  { id: 'lang4', code: 'es', name: 'Spanish', native: 'Español', dir: 'LTR', enabled: false, isDefault: false, coverage: 38, order: 4 },
  { id: 'lang5', code: 'ja', name: 'Japanese', native: '日本語', dir: 'LTR', enabled: false, isDefault: false, coverage: 0, order: 5 },
];

const mockStatuses: Status[] = [
  { id: 'st1', name: 'Draft', color: '#fbbf24', icon: '📝', description: 'Initial draft state', permissions: 'All Users', order: 1, archived: false, type: 'system' },
  { id: 'st2', name: 'In Review', color: '#60a5fa', icon: '👀', description: 'Awaiting review', permissions: 'Editors+', order: 2, archived: false, type: 'system' },
  { id: 'st3', name: 'Verified', color: '#a78bfa', icon: '✅', description: 'Content verified', permissions: 'Reviewers+', order: 3, archived: false, type: 'custom' },
  { id: 'st4', name: 'Approved', color: '#34d399', icon: '👍', description: 'Ready to publish', permissions: 'Approvers+', order: 4, archived: false, type: 'custom' },
  { id: 'st5', name: 'Published', color: '#22c55e', icon: '🚀', description: 'Published to site', permissions: 'Publishers+', order: 5, archived: false, type: 'system' },
  { id: 'st6', name: 'Rejected', color: '#f87171', icon: '❌', description: 'Changes requested', permissions: 'Reviewers+', order: 6, archived: false, type: 'custom' },
  { id: 'st7', name: 'Archived', color: '#8888a8', icon: '🗄️', description: 'No longer active', permissions: 'Admins', order: 7, archived: false, type: 'system' },
];

const mockTagGroups: TagGroup[] = [
  { id: 'tg1', name: 'Topic', color: '#60a5fa', tags: ['Authentication', 'API', 'Mobile', 'Web', 'Security'], count: 5 },
  { id: 'tg2', name: 'Audience', color: '#34d399', tags: ['Admin', 'Developer', 'End User', 'Partner'], count: 4 },
  { id: 'tg3', name: 'Priority', color: '#fbbf24', tags: ['Critical', 'High', 'Medium', 'Low'], count: 4 },
];

const mockLabels: Label[] = [
  { id: 'lb1', name: 'Bug', color: '#f87171', category: 'Issue', count: 12 },
  { id: 'lb2', name: 'Feature', color: '#34d399', category: 'Type', count: 8 },
  { id: 'lb3', name: 'Documentation', color: '#60a5fa', category: 'Type', count: 5 },
  { id: 'lb4', name: 'Urgent', color: '#fbbf24', category: 'Priority', count: 3 },
  { id: 'lb5', name: 'Beta', color: '#a78bfa', category: 'Release', count: 2 },
];

const mockUsers: User[] = [
  { id: 'u1', name: 'Alice Johnson', email: 'alice@pathsmart.ai', role: 'Admin', status: 'Active', lastActive: '2 min ago', workspaces: ['ws1', 'ws2'] },
  { id: 'u2', name: 'Bob Smith', email: 'bob@pathsmart.ai', role: 'Editor', status: 'Active', lastActive: '1 hr ago', workspaces: ['ws1'] },
  { id: 'u3', name: 'Carol Williams', email: 'carol@pathsmart.ai', role: 'Viewer', status: 'Active', lastActive: '3 hrs ago', workspaces: ['ws2'] },
  { id: 'u4', name: 'David Brown', email: 'david@pathsmart.ai', role: 'Editor', status: 'Inactive', lastActive: '2 days ago', workspaces: [] },
  { id: 'u5', name: 'Eve Davis', email: 'eve@pathsmart.ai', role: 'Admin', status: 'Active', lastActive: '30 min ago', workspaces: ['ws1', 'ws2', 'ws3'] },
];

const mockRoles: Role[] = [
  { id: 'r1', name: 'Admin', description: 'Full access to all modules and settings', users: 3, color: 'var(--db-accent)', permissions: ['all'], isSystem: true },
  { id: 'r2', name: 'Editor', description: 'Create and edit content, manage tags', users: 5, color: 'var(--db-blue)', permissions: ['content:create', 'content:edit', 'tags:manage'], isSystem: false },
  { id: 'r3', name: 'Reviewer', description: 'Review and approve content', users: 4, color: 'var(--db-purple)', permissions: ['content:review', 'content:approve'], isSystem: false },
  { id: 'r4', name: 'Viewer', description: 'Read-only access to published content', users: 2, color: 'var(--db-green)', permissions: ['content:read'], isSystem: true },
];

const mockApiTokens: ApiToken[] = [
  { id: 'at1', name: 'Production API Key', key: 'psk_live_••••••••••••••', scopes: 'read, write', expires: 'Never', lastUsed: '5 min ago', created: '2024-01-01', status: 'Active' },
  { id: 'at2', name: 'Staging API Key', key: 'psk_test_•••••••••••••••', scopes: 'read', expires: '30 days', lastUsed: '1 hr ago', created: '2024-02-01', status: 'Active' },
  { id: 'at3', name: 'CI/CD Token', key: 'psk_ci_•••••••••••••••••', scopes: 'read, write, delete', expires: '90 days', lastUsed: '2 days ago', created: '2024-03-01', status: 'Active' },
];

const mockAuditLogs: AuditEntry[] = [
  { id: 'a1', action: 'Settings updated', user: 'Admin User', module: 'SEO', timestamp: '2024-01-15 14:32', ip: '192.168.1.100', details: 'Updated meta title template' },
  { id: 'a2', action: 'User invited', user: 'Admin User', module: 'Users', timestamp: '2024-01-15 13:15', ip: '192.168.1.100', details: 'Invited alice@pathsmart.ai' },
  { id: 'a3', action: 'API token generated', user: 'Alice J.', module: 'API', timestamp: '2024-01-15 11:00', ip: '10.0.0.5', details: 'Generated Production API Key' },
  { id: 'a4', action: 'Role permissions modified', user: 'Admin User', module: 'Roles', timestamp: '2024-01-14 16:45', ip: '192.168.1.100', details: 'Editor role updated' },
  { id: 'a5', action: 'Workspace created', user: 'Admin User', module: 'Workspace', timestamp: '2024-01-14 10:30', ip: '192.168.1.100', details: 'Created Staging Docs workspace' },
  { id: 'a6', action: 'Backup completed', user: 'System', module: 'Backup', timestamp: '2024-01-14 03:00', ip: 'System', details: 'Auto-backup 450MB' },
  { id: 'a7', action: 'Language added', user: 'Carol W.', module: 'Languages', timestamp: '2024-01-13 09:20', ip: '10.0.0.8', details: 'Added French language' },
  { id: 'a8', action: 'SSO configuration changed', user: 'Admin User', module: 'Auth', timestamp: '2024-01-13 08:00', ip: '192.168.1.100', details: 'Updated JWT expiry' },
];

const mockBackups: Backup[] = [
  { id: 'b1', name: 'Auto-backup 2024-01-15', size: '450 MB', status: 'Completed', date: '2024-01-15 03:00 AM', type: 'auto' },
  { id: 'b2', name: 'Auto-backup 2024-01-14', size: '448 MB', status: 'Completed', date: '2024-01-14 03:00 AM', type: 'auto' },
  { id: 'b3', name: 'Manual backup pre-migration', size: '445 MB', status: 'Completed', date: '2024-01-13 10:30 AM', type: 'manual' },
  { id: 'b4', name: 'Auto-backup 2024-01-12', size: '440 MB', status: 'Failed', date: '2024-01-12 03:00 AM', type: 'auto' },
];

const mockNotifications = [
  { id: 'n1', label: 'Content Published', email: true, inApp: true, category: 'Content' },
  { id: 'n2', label: 'Approval Requested', email: true, inApp: true, category: 'Workflow' },
  { id: 'n3', label: 'Review Needed', email: true, inApp: true, category: 'Workflow' },
  { id: 'n4', label: 'Comment Added', email: false, inApp: false, category: 'Collaboration' },
  { id: 'n5', label: 'Weekly Digest', email: true, inApp: false, category: 'Reports' },
  { id: 'n6', label: 'Mentions', email: true, inApp: true, category: 'Collaboration' },
  { id: 'n7', label: 'System Announcements', email: true, inApp: true, category: 'System' },
  { id: 'n8', label: 'Workflow Updates', email: false, inApp: true, category: 'Workflow' },
  { id: 'n9', label: 'Publication Alerts', email: true, inApp: true, category: 'Content' },
  { id: 'n10', label: 'Approval Status', email: false, inApp: true, category: 'Workflow' },
];

const initialState: SettingsState = {
  activeSection: 'overview', navHistory: ['overview'], searchQuery: '',
  expandedGroups: { general: true, 'knowledge-base': false, access: false, security: false, monitoring: false, data: false },
  helpOpen: true, loading: {}, toasts: [],
  workspaces: mockWorkspaces, languages: mockLanguages, statuses: mockStatuses,
  tagGroups: mockTagGroups, labels: mockLabels, users: mockUsers, roles: mockRoles,
  apiTokens: mockApiTokens, auditLogs: mockAuditLogs, backups: mockBackups,
  notifications: mockNotifications as any,
  stats: {
    workspaces: 3, languages: 2, users: 14, teams: 5, roles: 4,
    publishedContent: 128, draftContent: 42, apiTokens: 6,
    storageUsed: '2.4 GB', storageTotal: '10 GB', systemHealth: 'Healthy', uptime: '99.97%', recentErrors: 0,
  },
};

function reducer(state: SettingsState, action: SettingsAction): SettingsState {
  switch (action.type) {
    case 'SET_ACTIVE_SECTION':
      return { ...state, activeSection: action.payload };
    case 'NAVIGATE_TO': {
      const history = [...state.navHistory, action.payload];
      return { ...state, activeSection: action.payload, navHistory: history };
    }
    case 'NAVIGATE_BACK': {
      if (state.navHistory.length <= 1) return state;
      const history = state.navHistory.slice(0, -1);
      return { ...state, activeSection: history[history.length - 1], navHistory: history };
    }
    case 'TOGGLE_GROUP':
      return { ...state, expandedGroups: { ...state.expandedGroups, [action.payload]: !state.expandedGroups[action.payload] } };
    case 'SET_HELP_OPEN':
      return { ...state, helpOpen: action.payload };
    case 'SET_SEARCH':
      return { ...state, searchQuery: action.payload };
    case 'SET_LOADING':
      return { ...state, loading: { ...state.loading, [action.payload.key]: action.payload.value } };
    case 'ADD_TOAST':
      return { ...state, toasts: [...state.toasts, action.payload] };
    case 'REMOVE_TOAST':
      return { ...state, toasts: state.toasts.filter(t => t.id !== action.payload) };
    case 'INIT_DATA':
      return { ...state, ...action.payload };

    case 'ADD_WORKSPACE':
      return { ...state, workspaces: [...state.workspaces, action.payload] };
    case 'UPDATE_WORKSPACE':
      return { ...state, workspaces: state.workspaces.map(w => w.id === action.payload.id ? action.payload : w) };
    case 'DELETE_WORKSPACE':
      return { ...state, workspaces: state.workspaces.filter(w => w.id !== action.payload) };

    case 'ADD_LANGUAGE':
      return { ...state, languages: [...state.languages, action.payload] };
    case 'UPDATE_LANGUAGE':
      return { ...state, languages: state.languages.map(l => l.id === action.payload.id ? action.payload : l) };
    case 'DELETE_LANGUAGE':
      return { ...state, languages: state.languages.filter(l => l.id !== action.payload) };
    case 'REORDER_LANGUAGES':
      return { ...state, languages: action.payload };

    case 'ADD_STATUS':
      return { ...state, statuses: [...state.statuses, action.payload] };
    case 'UPDATE_STATUS':
      return { ...state, statuses: state.statuses.map(s => s.id === action.payload.id ? action.payload : s) };
    case 'DELETE_STATUS':
      return { ...state, statuses: state.statuses.filter(s => s.id !== action.payload) };
    case 'REORDER_STATUSES':
      return { ...state, statuses: action.payload };

    case 'ADD_TAG_GROUP':
      return { ...state, tagGroups: [...state.tagGroups, action.payload] };
    case 'UPDATE_TAG_GROUP':
      return { ...state, tagGroups: state.tagGroups.map(g => g.id === action.payload.id ? action.payload : g) };
    case 'DELETE_TAG_GROUP':
      return { ...state, tagGroups: state.tagGroups.filter(g => g.id !== action.payload) };
    case 'ADD_TAG':
      return { ...state, tagGroups: state.tagGroups.map(g => g.id === action.payload.groupId ? { ...g, tags: [...g.tags, action.payload.tag], count: g.count + 1 } : g) };
    case 'REMOVE_TAG':
      return { ...state, tagGroups: state.tagGroups.map(g => g.id === action.payload.groupId ? { ...g, tags: g.tags.filter(t => t !== action.payload.tag), count: g.count - 1 } : g) };

    case 'ADD_LABEL':
      return { ...state, labels: [...state.labels, action.payload] };
    case 'UPDATE_LABEL':
      return { ...state, labels: state.labels.map(l => l.id === action.payload.id ? action.payload : l) };
    case 'DELETE_LABEL':
      return { ...state, labels: state.labels.filter(l => l.id !== action.payload) };

    case 'ADD_USER':
      return { ...state, users: [...state.users, action.payload] };
    case 'UPDATE_USER':
      return { ...state, users: state.users.map(u => u.id === action.payload.id ? action.payload : u) };
    case 'DELETE_USER':
      return { ...state, users: state.users.filter(u => u.id !== action.payload) };

    case 'ADD_ROLE':
      return { ...state, roles: [...state.roles, action.payload] };
    case 'UPDATE_ROLE':
      return { ...state, roles: state.roles.map(r => r.id === action.payload.id ? action.payload : r) };
    case 'DELETE_ROLE':
      return { ...state, roles: state.roles.filter(r => r.id !== action.payload) };

    case 'ADD_API_TOKEN':
      return { ...state, apiTokens: [...state.apiTokens, action.payload] };
    case 'UPDATE_API_TOKEN':
      return { ...state, apiTokens: state.apiTokens.map(t => t.id === action.payload.id ? action.payload : t) };
    case 'DELETE_API_TOKEN':
      return { ...state, apiTokens: state.apiTokens.filter(t => t.id !== action.payload) };

    case 'ADD_AUDIT_ENTRY':
      return { ...state, auditLogs: [action.payload, ...state.auditLogs] };
    case 'ADD_BACKUP':
      return { ...state, backups: [action.payload, ...state.backups] };
    case 'UPDATE_BACKUP':
      return { ...state, backups: state.backups.map(b => b.id === action.payload.id ? action.payload : b) };

    case 'TOGGLE_NOTIFICATION_EMAIL':
      return { ...state, notifications: state.notifications.map(n => n.id === action.payload ? { ...n, email: !n.email } : n) };
    case 'TOGGLE_NOTIFICATION_INAPP':
      return { ...state, notifications: state.notifications.map(n => n.id === action.payload ? { ...n, inApp: !n.inApp } : n) };
    case 'UPDATE_STATS':
      return { ...state, stats: { ...state.stats, ...action.payload } };

    default: return state;
  }
}

interface SettingsContextValue {
  state: SettingsState;
  dispatch: React.Dispatch<SettingsAction>;
  toast: (type: Toast['type'], message: string) => void;
  navigate: (section: string) => void;
  goBack: () => void;
  addAudit: (action: string, module: string, user?: string) => void;
  setField: (key: string, value: any) => void;
}

const SettingsCtx = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);

  const toast = useCallback((type: Toast['type'], message: string) => {
    const id = `toast-${Date.now()}`;
    dispatch({ type: 'ADD_TOAST', payload: { id, type, message } });
    setTimeout(() => dispatch({ type: 'REMOVE_TOAST', payload: id }), 4000);
  }, []);

  const navigate = useCallback((section: string) => {
    dispatch({ type: 'NAVIGATE_TO', payload: section });
  }, []);

  const goBack = useCallback(() => {
    dispatch({ type: 'NAVIGATE_BACK' });
  }, []);

  const addAudit = useCallback((action: string, module: string, user = 'Current User') => {
    const entry: AuditEntry = {
      id: `audit-${Date.now()}`, action, user, module,
      timestamp: new Date().toLocaleString(), ip: '192.168.1.1', details: '',
    };
    dispatch({ type: 'ADD_AUDIT_ENTRY', payload: entry });
  }, []);

  const setField = useCallback((key: string, value: any) => {
    dispatch({ type: 'INIT_DATA', payload: { [key]: value } as any });
  }, []);

  const value = useMemo(() => ({ state, dispatch, toast, navigate, goBack, addAudit, setField }), [state]);

  return <SettingsCtx.Provider value={value}>{children}</SettingsCtx.Provider>;
}

export function useSettings() {
  const ctx = useContext(SettingsCtx);
  if (!ctx) throw new Error('useSettings must be within SettingsProvider');
  return ctx;
}
