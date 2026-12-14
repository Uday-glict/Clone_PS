export type ComponentType =
  | 'warning' | 'info' | 'tip' | 'note' | 'success' | 'error'
  | 'faq' | 'table' | 'api-example' | 'code-block'
  | 'banner' | 'callout' | 'accordion' | 'tabs' | 'quote'
  | 'snippet' | 'html' | 'rich-content' | 'custom-block' | 'custom-template'
  | 'variable' | 'glossary' | 'custom-page'
  | 'checklist' | 'timeline' | 'steps'
  | 'custom';

export type ComponentStatus = 'draft' | 'published' | 'archived';
export type ComponentVisibility = 'private' | 'team' | 'product' | 'global';
export type ComponentRole = 'admin' | 'editor' | 'viewer';
export type LibraryCategory = 'all' | 'system' | 'product' | 'my-components' | 'draft' | 'recently-used' | 'favorites';
export type ViewMode = 'grid' | 'list' | 'table';
export type NavSection = 'all' | 'templates' | 'snippets' | 'variables' | 'glossary' | 'custom-pages';
export type ContentType = 'template' | 'snippet' | 'variable' | 'glossary' | 'custom-page' | 'custom-component';
export type AiWizardStep = 'type-select' | 'prompt' | 'questions' | 'preview' | 'edit' | 'save';
export type BuilderStep = 'select-type' | 'configure' | 'edit' | 'preview';
export type PreviewDevice = 'desktop' | 'tablet' | 'mobile';

export interface ComponentVersion {
  id: string;
  versionNumber: number;
  content: string;
  createdBy: string;
  createdAt: string;
  status: ComponentStatus;
  changeNote: string;
}

export interface SharedComponent {
  id: string;
  name: string;
  slug?: string;
  description: string;
  type: ComponentType;
  status: ComponentStatus;
  visibility: ComponentVisibility;
  category: LibraryCategory;
  content: string;
  tags: string[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  version: number;
  usageCount: number;
  usedIn: { articleId: string; articleName: string }[];
  isFavorite: boolean;
  permissions: { role: ComponentRole; users: string[] }[];
  versions: ComponentVersion[];
  metadata?: Record<string, string>;
}

export interface DashboardStats {
  totalComponents: number;
  publishedComponents: number;
  draftComponents: number;
  totalUsageCount: number;
  mostUsedComponent: { name: string; count: number } | null;
}

export interface BuilderState {
  step: BuilderStep;
  selectedType: ComponentType | null;
  name: string;
  description: string;
  tags: string[];
  category: LibraryCategory;
  visibility: ComponentVisibility;
  content: string;
  permissions: { role: ComponentRole; users: string[] }[];
}

export interface FilterState {
  search: string;
  types: ComponentType[];
  status: ComponentStatus[];
  visibility: ComponentVisibility[];
  categories: LibraryCategory[];
  sortBy: 'name' | 'usage' | 'updated' | 'created';
  sortOrder: 'asc' | 'desc';
}

export const COMPONENT_TYPE_CONFIG: Record<ComponentType, { label: string; icon: string; color: string; description: string }> = {
  warning: { label: 'Warning', icon: '⚠️', color: '#f87171', description: 'A warning callout for important cautions' },
  info: { label: 'Info', icon: 'ℹ️', color: '#60a5fa', description: 'An informational callout' },
  tip: { label: 'Tip', icon: '💡', color: '#34d399', description: 'A helpful tip or suggestion' },
  note: { label: 'Note', icon: '📝', color: '#fbbf24', description: 'An important note' },
  success: { label: 'Success', icon: '✅', color: '#34d399', description: 'A success message callout' },
  error: { label: 'Error', icon: '❌', color: '#f87171', description: 'An error message callout' },
  faq: { label: 'FAQ', icon: '❓', color: '#a78bfa', description: 'Frequently asked questions block' },
  table: { label: 'Table', icon: '📊', color: '#60a5fa', description: 'A structured data table' },
  'api-example': { label: 'API Example', icon: '🔌', color: '#5eead4', description: 'API request/response example' },
  'code-block': { label: 'Code Block', icon: '💻', color: '#a78bfa', description: 'Syntax highlighted code' },
  banner: { label: 'Banner', icon: '📢', color: '#fbbf24', description: 'A prominent announcement banner' },
  callout: { label: 'Callout', icon: '💬', color: '#5eead4', description: 'A styled callout box' },
  accordion: { label: 'Accordion', icon: '🔽', color: '#60a5fa', description: 'Collapsible accordion group' },
  tabs: { label: 'Tabs', icon: '📑', color: '#a78bfa', description: 'Tabbed content container' },
  quote: { label: 'Quote', icon: '💬', color: '#34d399', description: 'A styled quotation' },
  snippet: { label: 'Snippet', icon: '✂️', color: '#fbbf24', description: 'Reusable content snippet' },
  html: { label: 'HTML Component', icon: '🌐', color: '#60a5fa', description: 'Custom HTML block' },
  'rich-content': { label: 'Rich Content', icon: '🎨', color: '#a78bfa', description: 'Rich formatted content block' },
  'custom-block': { label: 'Custom Block', icon: '🧩', color: '#5eead4', description: 'A custom designed block' },
  'custom-template': { label: 'Custom Template', icon: '📋', color: '#fbbf24', description: 'A reusable template' },
  variable: { label: 'Variable', icon: '🔤', color: '#60a5fa', description: 'A reusable short value or image' },
  glossary: { label: 'Glossary', icon: '📖', color: '#a78bfa', description: 'A glossary term with definition' },
  'custom-page': { label: 'Custom Page', icon: '📄', color: '#5eead4', description: 'A composed custom page' },
  checklist: { label: 'Checklist', icon: '✅', color: '#34d399', description: 'A checkbox list for tracking items' },
  timeline: { label: 'Timeline', icon: '📅', color: '#f472b6', description: 'A chronological timeline display' },
  steps: { label: 'Steps', icon: '📋', color: '#60a5fa', description: 'Step-by-step instruction guide' },
  custom: { label: 'Custom Component', icon: '✨', color: '#34d399', description: 'A fully custom component' },
};

export const LIBRARY_CATEGORIES: { id: LibraryCategory; label: string; icon: string }[] = [
  { id: 'all', label: 'All Components', icon: '📦' },
  { id: 'system', label: 'System Components', icon: '⚙️' },
  { id: 'product', label: 'Product Components', icon: '📁' },
  { id: 'my-components', label: 'My Components', icon: '👤' },
  { id: 'draft', label: 'Draft Components', icon: '📝' },
  { id: 'recently-used', label: 'Recently Used', icon: '🕐' },
  { id: 'favorites', label: 'Favorites', icon: '⭐' },
];

export const NAV_SECTIONS: { id: NavSection; label: string; icon: string; types?: ComponentType[] }[] = [
  { id: 'all', label: 'All Components', icon: '📦' },
  { id: 'templates', label: 'Templates', icon: '📋', types: ['custom-template'] },
  { id: 'snippets', label: 'Snippets', icon: '✂️', types: ['snippet'] },
  { id: 'variables', label: 'Variables', icon: '🔤', types: ['variable'] },
  { id: 'glossary', label: 'Glossary', icon: '📖', types: ['glossary'] },
  { id: 'custom-pages', label: 'Custom Pages', icon: '📄', types: ['custom-page'] },
];

export const STATUS_SECTIONS: { id: string; label: string; icon: string }[] = [
  { id: 'favorites', label: 'Favorites', icon: '⭐' },
  { id: 'recent', label: 'Recent', icon: '🕐' },
  { id: 'draft', label: 'Draft', icon: '📝' },
  { id: 'published', label: 'Published', icon: '✅' },
  { id: 'archived', label: 'Archived', icon: '🗄️' },
];

export const BUILDER_STEPS: { id: BuilderStep; label: string }[] = [
  { id: 'select-type', label: 'Select Type' },
  { id: 'configure', label: 'Configure' },
  { id: 'edit', label: 'Edit Content' },
  { id: 'preview', label: 'Preview' },
];
