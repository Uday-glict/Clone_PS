export interface Workspace {
  id: string; name: string; status: 'Active' | 'Archived' | 'Maintenance';
  languages: number; members: number; storage: string; createdAt: string;
  description: string; defaultLanguage: string; visibility: 'Public' | 'Private';
}

export interface Language {
  id: string; code: string; name: string; native: string; dir: 'LTR' | 'RTL';
  enabled: boolean; isDefault: boolean; coverage: number; order: number;
}

export interface Status {
  id: string; name: string; color: string; icon: string;
  description: string; permissions: string; order: number; archived: boolean;
  type: 'system' | 'custom';
}

export interface TagGroup {
  id: string; name: string; color: string; tags: string[]; count: number;
}

export interface Label {
  id: string; name: string; color: string; category: string; count: number;
}

export interface User {
  id: string; name: string; email: string; role: string; status: 'Active' | 'Inactive' | 'Suspended';
  lastActive: string; avatar?: string; workspaces: string[];
}

export interface Role {
  id: string; name: string; description: string; users: number; color: string;
  permissions: string[]; isSystem: boolean;
}

export interface ApiToken {
  id: string; name: string; key: string; scopes: string; expires: string;
  lastUsed: string; created: string; status: 'Active' | 'Revoked' | 'Expired';
}

export interface AuditEntry {
  id: string; action: string; user: string; module: string;
  timestamp: string; ip: string; details: string;
}

export interface ServiceStatus {
  name: string; status: 'Healthy' | 'Degraded' | 'Down'; latency: string;
  uptime: string; icon: string;
}

export interface Backup {
  id: string; name: string; size: string; status: 'Completed' | 'Failed' | 'In Progress';
  date: string; type: 'auto' | 'manual';
}

export interface NotificationPref {
  id: string; label: string; email: boolean; inApp: boolean; category: string;
}

export interface NavSection {
  id: string; label: string; icon: string; children?: NavSection[];
}

export interface SettingsState {
  activeSection: string; navHistory: string[]; searchQuery: string;
  expandedGroups: Record<string, boolean>; helpOpen: boolean;
  loading: Record<string, boolean>; toasts: Toast[];

  workspaces: Workspace[]; languages: Language[]; statuses: Status[];
  tagGroups: TagGroup[]; labels: Label[]; users: User[]; roles: Role[];
  apiTokens: ApiToken[]; auditLogs: AuditEntry[]; backups: Backup[];
  notifications: NotificationPref[];

  stats: {
    workspaces: number; languages: number; users: number; teams: number;
    roles: number; publishedContent: number; draftContent: number;
    apiTokens: number; storageUsed: string; storageTotal: string;
    systemHealth: string; uptime: string; recentErrors: number;
  };
}

export interface Toast {
  id: string; type: 'success' | 'error' | 'info'; message: string;
}

export type SettingsAction =
  | { type: 'SET_ACTIVE_SECTION'; payload: string }
  | { type: 'NAVIGATE_TO'; payload: string }
  | { type: 'NAVIGATE_BACK' }
  | { type: 'TOGGLE_GROUP'; payload: string }
  | { type: 'SET_HELP_OPEN'; payload: boolean }
  | { type: 'SET_SEARCH'; payload: string }
  | { type: 'SET_LOADING'; payload: { key: string; value: boolean } }
  | { type: 'ADD_TOAST'; payload: Toast }
  | { type: 'REMOVE_TOAST'; payload: string }
  | { type: 'INIT_DATA'; payload: Partial<SettingsState> }

  | { type: 'ADD_WORKSPACE'; payload: Workspace }
  | { type: 'UPDATE_WORKSPACE'; payload: Workspace }
  | { type: 'DELETE_WORKSPACE'; payload: string }

  | { type: 'ADD_LANGUAGE'; payload: Language }
  | { type: 'UPDATE_LANGUAGE'; payload: Language }
  | { type: 'DELETE_LANGUAGE'; payload: string }
  | { type: 'REORDER_LANGUAGES'; payload: Language[] }

  | { type: 'ADD_STATUS'; payload: Status }
  | { type: 'UPDATE_STATUS'; payload: Status }
  | { type: 'DELETE_STATUS'; payload: string }
  | { type: 'REORDER_STATUSES'; payload: Status[] }

  | { type: 'ADD_TAG_GROUP'; payload: TagGroup }
  | { type: 'UPDATE_TAG_GROUP'; payload: TagGroup }
  | { type: 'DELETE_TAG_GROUP'; payload: string }
  | { type: 'ADD_TAG'; payload: { groupId: string; tag: string } }
  | { type: 'REMOVE_TAG'; payload: { groupId: string; tag: string } }

  | { type: 'ADD_LABEL'; payload: Label }
  | { type: 'UPDATE_LABEL'; payload: Label }
  | { type: 'DELETE_LABEL'; payload: string }

  | { type: 'ADD_USER'; payload: User }
  | { type: 'UPDATE_USER'; payload: User }
  | { type: 'DELETE_USER'; payload: string }

  | { type: 'ADD_ROLE'; payload: Role }
  | { type: 'UPDATE_ROLE'; payload: Role }
  | { type: 'DELETE_ROLE'; payload: string }

  | { type: 'ADD_API_TOKEN'; payload: ApiToken }
  | { type: 'UPDATE_API_TOKEN'; payload: ApiToken }
  | { type: 'DELETE_API_TOKEN'; payload: string }

  | { type: 'ADD_AUDIT_ENTRY'; payload: AuditEntry }
  | { type: 'ADD_BACKUP'; payload: Backup }
  | { type: 'UPDATE_BACKUP'; payload: Backup }

  | { type: 'TOGGLE_NOTIFICATION_EMAIL'; payload: string }
  | { type: 'TOGGLE_NOTIFICATION_INAPP'; payload: string }
  | { type: 'UPDATE_STATS'; payload: Partial<SettingsState['stats']> };
