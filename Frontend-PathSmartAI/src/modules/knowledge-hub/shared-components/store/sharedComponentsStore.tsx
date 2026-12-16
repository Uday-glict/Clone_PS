import React, { createContext, useContext, useReducer, useCallback, useMemo } from 'react';
import { sharedComponentsService, getSharedContextIds, mapApiToComponent } from '../services/sharedComponentsService';
import type { SharedDbType, SharedRef } from '../services/sharedComponentsService';
import type {
  SharedComponent, ComponentType, ComponentStatus, ComponentVisibility,
  ComponentRole, LibraryCategory, ViewMode, BuilderStep, PreviewDevice,
  FilterState, DashboardStats, BuilderState, NavSection, AiWizardStep, ContentType,
} from '../types/shared-components.types';

interface SharedComponentsState {
  components: SharedComponent[];
  selectedComponentId: string | null;
  libraryCategory: LibraryCategory;
  navSection: NavSection;
  viewMode: ViewMode;
  filters: FilterState;
  builderOpen: boolean;
  builderState: BuilderState;
  previewDevice: PreviewDevice;
  previewComponentId: string | null;
  versionDrawerOpen: boolean;
  usageDrawerOpen: boolean;
  templateEditId: string | null;
  builderEdit: { builder: 'snippet' | 'variable' | 'glossary' | 'custom-page' | 'custom-component'; id: string } | null;
  isLoading: boolean;
  dashboardStats: DashboardStats;
  aiWizardOpen: boolean;
  aiWizardType: ContentType;
  aiWizardStep: AiWizardStep;
}

type Action =
  | { type: 'SET_COMPONENTS'; payload: SharedComponent[] }
  | { type: 'SELECT_COMPONENT'; payload: string | null }
  | { type: 'SET_LIBRARY_CATEGORY'; payload: LibraryCategory }
  | { type: 'SET_VIEW_MODE'; payload: ViewMode }
  | { type: 'SET_FILTERS'; payload: Partial<FilterState> }
  | { type: 'RESET_FILTERS' }
  | { type: 'TOGGLE_FAVORITE'; payload: string }
  | { type: 'SET_BUILDER_OPEN'; payload: boolean }
  | { type: 'SET_BUILDER_STEP'; payload: BuilderStep }
  | { type: 'SET_BUILDER_STATE'; payload: Partial<BuilderState> }
  | { type: 'RESET_BUILDER' }
  | { type: 'SET_PREVIEW_DEVICE'; payload: PreviewDevice }
  | { type: 'SET_PREVIEW_COMPONENT'; payload: string | null }
  | { type: 'SET_VERSION_DRAWER'; payload: boolean }
  | { type: 'SET_USAGE_DRAWER'; payload: boolean }
  | { type: 'SET_TEMPLATE_EDIT_ID'; payload: string | null }
  | { type: 'SET_BUILDER_EDIT'; payload: SharedComponentsState['builderEdit'] }
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'UPDATE_COMPONENT'; payload: SharedComponent }
  | { type: 'ADD_COMPONENT'; payload: SharedComponent }
  | { type: 'DELETE_COMPONENT'; payload: string }
  | { type: 'DUPLICATE_COMPONENT'; payload: SharedComponent }
  | { type: 'SET_DASHBOARD_STATS'; payload: DashboardStats }
  | { type: 'SET_NAV_SECTION'; payload: NavSection }
  | { type: 'SET_AI_WIZARD_OPEN'; payload: boolean }
  | { type: 'SET_AI_WIZARD_TYPE'; payload: ContentType }
  | { type: 'SET_AI_WIZARD_STEP'; payload: AiWizardStep };

const defaultFilters: FilterState = {
  search: '',
  types: [],
  status: [],
  visibility: [],
  categories: [],
  sortBy: 'updated',
  sortOrder: 'desc',
};

const defaultBuilder: BuilderState = {
  step: 'select-type',
  selectedType: null,
  name: '',
  description: '',
  tags: [],
  category: 'my-components',
  visibility: 'team',
  content: '',
  permissions: [{ role: 'editor', users: [] }],
};

const initialState: SharedComponentsState = {
  components: [],
  selectedComponentId: null,
  libraryCategory: 'all',
  navSection: 'all',
  viewMode: 'table',
  filters: defaultFilters,
  builderOpen: false,
  builderState: defaultBuilder,
  previewDevice: 'desktop',
  previewComponentId: null,
  versionDrawerOpen: false,
  usageDrawerOpen: false,
  templateEditId: null,
  builderEdit: null,
  isLoading: true,
  dashboardStats: {
    totalComponents: 0,
    publishedComponents: 0,
    draftComponents: 0,
    totalUsageCount: 0,
    mostUsedComponent: null,
  },
  aiWizardOpen: false,
  aiWizardType: 'template',
  aiWizardStep: 'type-select',
};

function reducer(state: SharedComponentsState, action: Action): SharedComponentsState {
  switch (action.type) {
    case 'SET_COMPONENTS': {
      const comps = action.payload;
      const published = comps.filter(c => c.status === 'published').length;
      const drafts = comps.filter(c => c.status === 'draft').length;
      const totalUsage = comps.reduce((sum, c) => sum + c.usageCount, 0);
      const mostUsed = comps.reduce<{ name: string; count: number } | null>(
        (best, c) => (!best || c.usageCount > best.count) ? { name: c.name, count: c.usageCount } : best, null
      );
      return {
        ...state,
        components: comps,
        isLoading: false,
        dashboardStats: {
          totalComponents: comps.length,
          publishedComponents: published,
          draftComponents: drafts,
          totalUsageCount: totalUsage,
          mostUsedComponent: mostUsed,
        },
      };
    }
    case 'SELECT_COMPONENT':
      return { ...state, selectedComponentId: action.payload };
    case 'SET_LIBRARY_CATEGORY':
      return { ...state, libraryCategory: action.payload };
    case 'SET_VIEW_MODE':
      return { ...state, viewMode: action.payload };
    case 'SET_FILTERS':
      return { ...state, filters: { ...state.filters, ...action.payload } };
    case 'RESET_FILTERS':
      return { ...state, filters: defaultFilters };
    case 'TOGGLE_FAVORITE':
      return {
        ...state,
        components: state.components.map(c =>
          c.id === action.payload ? { ...c, isFavorite: !c.isFavorite } : c
        ),
      };
    case 'SET_BUILDER_OPEN':
      return { ...state, builderOpen: action.payload };
    case 'SET_BUILDER_STEP':
      return { ...state, builderState: { ...state.builderState, step: action.payload } };
    case 'SET_BUILDER_STATE':
      return { ...state, builderState: { ...state.builderState, ...action.payload } };
    case 'RESET_BUILDER':
      return { ...state, builderOpen: false, builderState: defaultBuilder };
    case 'SET_PREVIEW_DEVICE':
      return { ...state, previewDevice: action.payload };
    case 'SET_PREVIEW_COMPONENT':
      return { ...state, previewComponentId: action.payload };
    case 'SET_VERSION_DRAWER':
      return { ...state, versionDrawerOpen: action.payload };
    case 'SET_USAGE_DRAWER':
      return { ...state, usageDrawerOpen: action.payload };
    case 'SET_TEMPLATE_EDIT_ID':
      return { ...state, templateEditId: action.payload };
    case 'SET_BUILDER_EDIT':
      return { ...state, builderEdit: action.payload };
    case 'SET_LOADING':
      return { ...state, isLoading: action.payload };
    case 'UPDATE_COMPONENT':
      return {
        ...state,
        components: state.components.map(c =>
          c.id === action.payload.id ? action.payload : c
        ),
      };
    case 'ADD_COMPONENT':
      return { ...state, components: [action.payload, ...state.components] };
    case 'DELETE_COMPONENT':
      return {
        ...state,
        components: state.components.filter(c => c.id !== action.payload),
        selectedComponentId: state.selectedComponentId === action.payload ? null : state.selectedComponentId,
      };
    case 'DUPLICATE_COMPONENT':
      return { ...state, components: [action.payload, ...state.components] };
    case 'SET_DASHBOARD_STATS':
      return { ...state, dashboardStats: action.payload };
    case 'SET_NAV_SECTION':
      return { ...state, navSection: action.payload };
    case 'SET_AI_WIZARD_OPEN':
      return { ...state, aiWizardOpen: action.payload };
    case 'SET_AI_WIZARD_TYPE':
      return { ...state, aiWizardType: action.payload };
    case 'SET_AI_WIZARD_STEP':
      return { ...state, aiWizardStep: action.payload };
    default:
      return state;
  }
}

interface SharedComponentsContextValue {
  state: SharedComponentsState;
  dispatch: React.Dispatch<Action>;
  filteredComponents: SharedComponent[];
  selectedComponent: SharedComponent | null;
  previewComponent: SharedComponent | null;
  selectComponent: (id: string | null) => void;
  setCategory: (cat: LibraryCategory) => void;
  setNavSection: (section: NavSection) => void;
  setViewMode: (mode: ViewMode) => void;
  setFilters: (filters: Partial<FilterState>) => void;
  resetFilters: () => void;
  toggleFavorite: (id: string) => void;
  openBuilder: () => void;
  closeBuilder: () => void;
  setBuilderStep: (step: BuilderStep) => void;
  updateBuilderState: (partial: Partial<BuilderState>) => void;
  resetBuilder: () => void;
  setPreviewDevice: (device: PreviewDevice) => void;
  setPreviewComponent: (id: string | null) => void;
  setVersionDrawer: (open: boolean) => void;
  setUsageDrawer: (open: boolean) => void;
  updateComponent: (component: SharedComponent) => void;
  addComponent: (component: SharedComponent) => void;
  createTemplateComponent: (input: { name: string; category: string; language: string; editorMode: 'basic' | 'advanced'; contentHtml: string }) => Promise<SharedComponent>;
  publishTemplateComponent: (input: { name: string; category: string; language: string; editorMode: 'basic' | 'advanced'; contentHtml: string }) => Promise<SharedComponent>;
  refreshComponents: () => Promise<void>;
  deleteComponent: (id: string) => void;
  duplicateComponent: (component: SharedComponent) => void;
  openTemplateEditor: (id: string) => void;
  closeTemplateEditor: () => void;
  openBuilderEdit: (builder: 'snippet' | 'variable' | 'glossary' | 'custom-page' | 'custom-component', id: string) => void;
  closeBuilderEdit: () => void;
  archiveComponent: (id: string) => Promise<void>;
  removeComponent: (id: string) => Promise<void>;
  duplicateTemplateComponent: (id: string) => Promise<SharedComponent>;
  setAiWizardOpen: (open: boolean) => void;
  setAiWizardType: (type: ContentType) => void;
  setAiWizardStep: (step: AiWizardStep) => void;
}

const SharedComponentsContext = createContext<SharedComponentsContextValue | null>(null);

/** T5: normalize a get()/create() response to the raw snake_case row — the
 *  apiClient already unwraps the {success,message,data} envelope, but some
 *  paths still nest under `data` (same defensive shape TemplateBuilder uses). */
function unwrapApiRow(full: Record<string, any>): Record<string, any> {
  const raw = full as unknown as Record<string, unknown>;
  if (typeof raw.component_id === 'string') return raw as Record<string, any>;
  const nested = raw.data as Record<string, unknown> | undefined;
  if (nested && typeof nested === 'object') return nested as Record<string, any>;
  return raw as Record<string, any>;
}

export function SharedComponentsProvider({ children, initialComponents = [] }: {
  children: React.ReactNode;
  initialComponents?: SharedComponent[];
}) {
  const [state, dispatch] = useReducer(reducer, {
    ...initialState,
    components: initialComponents,
    isLoading: initialComponents.length === 0,
  });

  React.useEffect(() => {
    if (initialComponents.length > 0) {
      dispatch({ type: 'SET_COMPONENTS', payload: initialComponents });
    }
  }, [initialComponents]);

  const filteredComponents = useMemo(() => {
    let result = [...state.components];

    // T5: archived rows live only under the Archived sidebar filter or an
    // explicit archived status filter — they leave every active list. This
    // also keeps them gone after reload (list(status=all) still returns them).
    const showArchived =
      (state.libraryCategory as string) === 'archived' ||
      state.filters.status.includes('archived');
    if (!showArchived) {
      result = result.filter(c => c.status !== 'archived');
    }

    // Category filter
    if (state.libraryCategory !== 'all') {
      switch (state.libraryCategory as string) {
        case 'system':
          result = result.filter(c => c.category === 'system');
          break;
        case 'product':
          result = result.filter(c => c.category === 'product');
          break;
        case 'my-components':
          result = result.filter(c => c.category === 'my-components');
          break;
        case 'published':
          result = result.filter(c => c.status === 'published');
          break;
        case 'recent':
          result = result.filter(c => new Date(c.updatedAt).getTime() > Date.now() - 7 * 86400000);
          break;
        case 'draft':
          result = result.filter(c => c.status === 'draft' || c.category === 'draft');
          break;
        case 'archived':
          result = result.filter(c => c.status === 'archived');
          break;
        case 'recently-used':
          result = result.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()).slice(0, 20);
          break;
        case 'favorites':
          result = result.filter(c => c.isFavorite);
          break;
      }
    }

    // Nav section filter
    if (state.navSection !== 'all') {
      const navTypeMap: Record<string, ComponentType[]> = {
        templates: ['custom-template'],
        snippets: ['snippet'],
        variables: ['variable'],
        glossary: ['glossary'],
        'custom-pages': ['custom-page'],
        'custom-components': ['custom', 'html', 'rich-content', 'custom-block'],
      };
      const allowedTypes = navTypeMap[state.navSection];
      if (allowedTypes) {
        result = result.filter(c => allowedTypes.includes(c.type));
      }
    }

    // Search filter
    if (state.filters.search) {
      const q = state.filters.search.toLowerCase();
      result = result.filter(c =>
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.tags.some(t => t.toLowerCase().includes(q)) ||
        c.type.toLowerCase().includes(q)
      );
    }

    // Type filter
    if (state.filters.types.length > 0) {
      result = result.filter(c => state.filters.types.includes(c.type));
    }

    // Status filter
    if (state.filters.status.length > 0) {
      result = result.filter(c => state.filters.status.includes(c.status));
    }

    // Visibility filter
    if (state.filters.visibility.length > 0) {
      result = result.filter(c => state.filters.visibility.includes(c.visibility));
    }

    // Category filter (from filters)
    if (state.filters.categories.length > 0) {
      result = result.filter(c => state.filters.categories.includes(c.category));
    }

    // Sort
    result.sort((a, b) => {
      const dir = state.filters.sortOrder === 'asc' ? 1 : -1;
      switch (state.filters.sortBy) {
        case 'name': return dir * a.name.localeCompare(b.name);
        case 'usage': return dir * (a.usageCount - b.usageCount);
        case 'updated': return dir * (new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime());
        case 'created': return dir * (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
        default: return 0;
      }
    });

    return result;
  }, [state.components, state.libraryCategory, state.navSection, state.filters]);

  const selectedComponent = useMemo(
    () => state.components.find(c => c.id === state.selectedComponentId) || null,
    [state.components, state.selectedComponentId]
  );

  const previewComponent = useMemo(
    () => state.components.find(c => c.id === state.previewComponentId) || null,
    [state.components, state.previewComponentId]
  );

  const selectComponent = useCallback((id: string | null) => dispatch({ type: 'SELECT_COMPONENT', payload: id }), []);
  const setCategory = useCallback((cat: LibraryCategory) => dispatch({ type: 'SET_LIBRARY_CATEGORY', payload: cat }), []);
  const setNavSection = useCallback((section: NavSection) => dispatch({ type: 'SET_NAV_SECTION', payload: section }), []);
  const setViewMode = useCallback((mode: ViewMode) => dispatch({ type: 'SET_VIEW_MODE', payload: mode }), []);

  const value = useMemo(() => ({
    state,
    dispatch,
    filteredComponents,
    selectedComponent,
    previewComponent,
    selectComponent,
    setCategory,
    setNavSection,
    setViewMode,
    setFilters: (f: Partial<FilterState>) => dispatch({ type: 'SET_FILTERS', payload: f }),
    resetFilters: () => dispatch({ type: 'RESET_FILTERS' }),
    toggleFavorite: (id: string) => dispatch({ type: 'TOGGLE_FAVORITE', payload: id }),
    openBuilder: () => dispatch({ type: 'SET_BUILDER_OPEN', payload: true }),
    closeBuilder: () => dispatch({ type: 'SET_BUILDER_OPEN', payload: false }),
    setBuilderStep: (step: BuilderStep) => dispatch({ type: 'SET_BUILDER_STEP', payload: step }),
    updateBuilderState: (partial: Partial<BuilderState>) => dispatch({ type: 'SET_BUILDER_STATE', payload: partial }),
    resetBuilder: () => dispatch({ type: 'RESET_BUILDER' }),
    setPreviewDevice: (device: PreviewDevice) => dispatch({ type: 'SET_PREVIEW_DEVICE', payload: device }),
    setPreviewComponent: (id: string | null) => dispatch({ type: 'SET_PREVIEW_COMPONENT', payload: id }),
    setVersionDrawer: (open: boolean) => dispatch({ type: 'SET_VERSION_DRAWER', payload: open }),
    setUsageDrawer: (open: boolean) => dispatch({ type: 'SET_USAGE_DRAWER', payload: open }),
    updateComponent: (component: SharedComponent) => dispatch({ type: 'UPDATE_COMPONENT', payload: component }),
    addComponent: (component: SharedComponent) => dispatch({ type: 'ADD_COMPONENT', payload: component }),
    createTemplateComponent: async (input) => {
      const { productId, userId } = getSharedContextIds();
      const row = await sharedComponentsService.create({
        productId,
        userId,
        createdBy: userId,
        name: input.name.trim().slice(0, 50),
        category: input.category,
        language: input.language,
        editorMode: input.editorMode,
        contentHtml: input.contentHtml,
      });
      const mapped = mapApiToComponent(row);
      dispatch({ type: 'ADD_COMPONENT', payload: mapped });
      return mapped;
    },
    publishTemplateComponent: async (input) => {
      const { userId } = getSharedContextIds();
      const { productId } = getSharedContextIds();
      const row = await sharedComponentsService.create({
        productId,
        userId,
        createdBy: userId,
        name: input.name.trim().slice(0, 50),
        category: input.category,
        language: input.language,
        editorMode: input.editorMode,
        contentHtml: input.contentHtml,
      });
      const createdId = String((row as Record<string, unknown>).component_id ?? (row as Record<string, unknown>).id);
      await sharedComponentsService.publish(createdId, userId);
      const full = await sharedComponentsService.get(createdId);
      const mapped = mapApiToComponent(full);
      dispatch({ type: 'ADD_COMPONENT', payload: mapped });
      return mapped;
    },
    refreshComponents: async () => {
      const { productId } = getSharedContextIds();
      dispatch({ type: 'SET_LOADING', payload: true });
      const data = await sharedComponentsService.list({ productId, status: 'all', page: 1, limit: 100 });
      dispatch({ type: 'SET_COMPONENTS', payload: (data.items ?? []).map(mapApiToComponent) });
    },
    deleteComponent: (id: string) => dispatch({ type: 'DELETE_COMPONENT', payload: id }),
    duplicateComponent: (component: SharedComponent) => dispatch({ type: 'DUPLICATE_COMPONENT', payload: component }),
    // T5 row Edit: opens the T2 TemplateBuilder edit mode for this template.
    openTemplateEditor: (id: string) => dispatch({ type: 'SET_TEMPLATE_EDIT_ID', payload: id }),
    closeTemplateEditor: () => dispatch({ type: 'SET_TEMPLATE_EDIT_ID', payload: null }),
    openBuilderEdit: (builder: 'snippet' | 'variable' | 'glossary' | 'custom-page' | 'custom-component', id: string) =>
      dispatch({ type: 'SET_BUILDER_EDIT', payload: { builder, id } }),
    closeBuilderEdit: () => dispatch({ type: 'SET_BUILDER_EDIT', payload: null }),
    // T5 row Archive: service.archive, then re-fetch get() for the fresh row
    // (archive returns {success:true}, NOT a row — established pattern). The
    // archived-status filter above moves it out of every active list.
    archiveComponent: async (id: string) => {
      const { userId } = getSharedContextIds();
      await sharedComponentsService.archive(id, userId);
      const full = await sharedComponentsService.get(id);
      dispatch({ type: 'UPDATE_COMPONENT', payload: mapApiToComponent(unwrapApiRow(full)) });
    },
    // R7 row Delete: service.remove() (R3 DELETE endpoint), then drop the
    // row locally. Gone + reload-gone: DELETE_COMPONENT clears selection and
    // a later refreshComponents() re-fetch confirms absence server-side.
    removeComponent: async (id: string) => {
      const { userId } = getSharedContextIds();
      await sharedComponentsService.remove(id, userId);
      dispatch({ type: 'DELETE_COMPONENT', payload: id });
    },
    // T5 row Duplicate: service.get(id) → service.create({...same fields,
    // name + " copy"}) — fresh slug auto-generated, never reuse the slug.
    // NOTE: the plan's literal " (copy)" suffix cannot be used verbatim:
    // frozen-backend createSharedComponentSchema name regex
    // /^[A-Za-z0-9-_ ]+$/ rejects parentheses (verified 400), so the copy
    // suffix is " copy" (letters/spaces only, still slug-unique).
    duplicateTemplateComponent: async (id: string) => {
      const { productId, userId } = getSharedContextIds();
      const src = unwrapApiRow(await sharedComponentsService.get(id));
      const baseName = String(src.name ?? 'Untitled');
      const suffix = " copy " + crypto.randomUUID().slice(0, 6);
      const row = await sharedComponentsService.create({
        productId,
        userId,
        createdBy: userId,
        type: (typeof src.type === 'string' ? src.type : 'template') as SharedDbType,
        name: baseName.slice(0, 50 - suffix.length) + suffix,
        category: typeof src.category === 'string' ? src.category : undefined,
        language: typeof src.language === 'string' ? src.language : undefined,
        editorMode: src.editor_mode === 'advanced' ? 'advanced' : 'basic',
        ...(src.source_pdf_url ? {sourcePdfUrl: src.source_pdf_url, pageCount: src.page_count ?? undefined, pdfHeadings: src.pdf_headings ?? undefined} : {}),
        ...(src.content_html != null ? { contentHtml: String(src.content_html) } : {}),
        ...(src.content_text != null ? { contentText: String(src.content_text) } : {}),
        ...(src.value_text != null ? { valueText: String(src.value_text) } : {}),
        ...(src.file_url != null ? { fileUrl: String(src.file_url) } : {}),
        ...(src.storage_path != null ? { storagePath: String(src.storage_path) } : {}),
        ...(src.mime_type != null ? { mimeType: String(src.mime_type) } : {}),
        ...(src.term != null ? { term: String(src.term) } : {}),
        ...(src.definition != null ? { definition: String(src.definition) } : {}),
        ...(src.props_schema != null && typeof src.props_schema === 'object'
          ? { propsSchema: src.props_schema as Record<string, unknown> } : {}),
        ...(Array.isArray(src.refs) ? { refs: src.refs as SharedRef[] } : {}),
        tags: Array.isArray(src.tags) ? (src.tags as unknown[]).map(String) : [],
        visibility: typeof src.visibility === 'string' ? src.visibility : undefined,
      });
      const createdId = String((row as Record<string, unknown>).component_id ?? (row as Record<string, unknown>).id);
      const full = await sharedComponentsService.get(createdId);
      const mapped = mapApiToComponent(unwrapApiRow(full));
      dispatch({ type: 'ADD_COMPONENT', payload: mapped });
      return mapped;
    },
    setAiWizardOpen: (open: boolean) => dispatch({ type: 'SET_AI_WIZARD_OPEN', payload: open }),
    setAiWizardType: (type: ContentType) => dispatch({ type: 'SET_AI_WIZARD_TYPE', payload: type }),
    setAiWizardStep: (step: AiWizardStep) => dispatch({ type: 'SET_AI_WIZARD_STEP', payload: step }),
  }), [state, filteredComponents, selectedComponent, previewComponent, selectComponent, setCategory, setNavSection, setViewMode]);

  return (
    <SharedComponentsContext.Provider value={value}>
      {children}
    </SharedComponentsContext.Provider>
  );
}

export function useSharedComponents() {
  const ctx = useContext(SharedComponentsContext);
  if (!ctx) throw new Error('useSharedComponents must be used within SharedComponentsProvider');
  return ctx;
}
