import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search, Home, Package, FolderOpen, Puzzle, Download, ShieldCheck, Settings, Eye, ChevronLeft, PanelLeftClose, PanelLeftOpen, FolderKanban
} from 'lucide-react';
import { KnowledgeHubStoreProvider, useKnowledgeHubStore } from '../store/knowledgeHubStore';
import { KnowledgeHubDataProvider, useKnowledgeHub } from '@/hooks/useKnowledgeHub.tsx';

// Extracted Modules
import { DocBaseData } from '../components/DocBase/types';
import { DashboardModule } from '../components/DocBase/DashboardModule';
import { EditorModule } from '../components/DocBase/EditorModule';
import { AssetsModule } from '../components/DocBase/AssetsModule';
import { SharedComponentsPage } from '../shared-components';
import { ComplianceModule } from '../components/DocBase/ComplianceModule';
import { SettingsModule } from '../components/DocBase/SettingsModule';
import { ViewerMode } from '../components/DocBase/ViewerMode';
import { ProjectsModule } from '../components/DocBase/ProjectsModule';
import { useAuth } from '@/contexts/AuthContext';

export default function PathSmartDocBase() {
  const { user } = useAuth();
  const userId = user?.id || '';

  return (
    <KnowledgeHubStoreProvider productId="">
      <KnowledgeHubDataProvider userId={userId}>
        <PathSmartDocBaseInner />
      </KnowledgeHubDataProvider>
    </KnowledgeHubStoreProvider>
  );
}

function PathSmartDocBaseInner() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    selectedArticleId, setSelectedArticleId,
    selectedCategoryId, setSelectedCategoryId,
    productId,
    workspaceId,
    projectId,
    setProjectId,
    setWorkspaceId,
    languageCode,
    setLanguageCode
  } = useKnowledgeHubStore();
  const { selectedProduct, workspaces } = useKnowledgeHub();

  const tabMap: Record<string, string> = {
    'manage-docs': 'manage-docs',
    'asset-management': 'assets',
    'common-components': 'shared',
    'setting': 'settings'
  };

  // Knowledge Hub opens on Project Management; Manage Docs is a project scoped
  // destination reached by selecting a project or workspace.
  const rawTab = searchParams.get('tab') || 'projects';
  const activeTab = tabMap[rawTab] || rawTab;

  // Reader View is URL-driven (?viewer=1&viewerArt=<id> or &cat=<id>) so
  // refresh and shared links keep the same article/category state.
  const isViewerMode = searchParams.get('viewer') === '1';
  const viewerArt = searchParams.get('viewerArt');
  const rawViewerCat = searchParams.get('cat');
  // URL is the source of truth so a direct category link renders the landing
  // page on the very first paint, before the store hydration effect runs.
  const viewerCat =
    rawViewerCat && rawViewerCat !== 'undefined' && rawViewerCat !== 'null'
      ? rawViewerCat
      : null;
  const updateViewerParams = (mutate: (p: URLSearchParams) => void, replace = false) => {
    const next = new URLSearchParams(searchParams);
    mutate(next);
    setSearchParams(next, { replace });
  };
  const openViewer = () => updateViewerParams((p) => p.set('viewer', '1'));
  const closeViewer = () =>
    updateViewerParams((p) => {
      p.delete('viewer');
      p.delete('viewerArt');
      p.delete('viewerCat');
    });
  const setViewerArt = (id: string | null) =>
    updateViewerParams(
      (p) => {
        if (id) p.set('viewerArt', id);
        else p.delete('viewerArt');
      },
      true
    );
  const [sidebarOpen, setSidebarOpen] = useState(true);

  // Initialize store from URL and handle browser back/forward navigation
  const deepLinkPendingRef = useRef(false);
  useEffect(() => {
    const rawArt = searchParams.get('art');
    const rawCat = searchParams.get('cat');
    // Guard against invalid values (e.g. legacy "art=undefined" links)
    const art = rawArt && rawArt !== 'undefined' && rawArt !== 'null' ? rawArt : null;
    const cat = rawCat && rawCat !== 'undefined' && rawCat !== 'null' ? rawCat : null;

    // Deep-link hydration in progress: URL has an article the store hasn't
    // picked up yet — tell effect B not to delete it before this lands.
    if (art && art !== selectedArticleId) deepLinkPendingRef.current = true;

    // Only update if they differ to avoid unnecessary re-renders
    if (art !== selectedArticleId) setSelectedArticleId(art);
    if (cat !== selectedCategoryId) setSelectedCategoryId(cat);
  }, [searchParams]); // Now reactive to URL changes!

  // Reader links carry their scope: ?ws=<workspaceId>&lang=<code>&proj=<id>.
  // Applied only in viewer mode so an admin deep link never silently changes
  // the scope being edited. Selections are restored after a scope switch
  // because switching project/language clears them.
  useEffect(() => {
    if (searchParams.get('viewer') !== '1') return;
    const urlWorkspace = searchParams.get('ws');
    const urlLanguage = searchParams.get('lang');
    const urlProject = searchParams.get('proj');
    if (!urlWorkspace && !urlLanguage && !urlProject) return;
    const art = searchParams.get('art');
    const cat = searchParams.get('cat');
    const restore = () => {
      if (art) setSelectedArticleId(art);
      else if (cat) setSelectedCategoryId(cat);
    };
    if (urlProject && urlProject !== projectId) {
      setProjectId(urlProject);
      restore();
    }
    if (urlWorkspace && urlWorkspace !== workspaceId) setWorkspaceId(urlWorkspace);
    if (urlLanguage && urlLanguage !== languageCode) {
      setLanguageCode(urlLanguage);
      restore();
    }
  }, [
    searchParams,
    projectId,
    workspaceId,
    languageCode,
    setProjectId,
    setWorkspaceId,
    setLanguageCode,
    setSelectedArticleId,
    setSelectedCategoryId,
  ]);

  // Sync state back to URL
  useEffect(() => {
    // While a deep-link article is still hydrating into the store, the URL
    // wins — otherwise this effect deletes `art` and closes the editor.
    if (deepLinkPendingRef.current && !selectedArticleId) return;
    deepLinkPendingRef.current = false;

    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      if (selectedArticleId) next.set('art', selectedArticleId);
      else next.delete('art');

      if (selectedCategoryId) next.set('cat', selectedCategoryId);
      else next.delete('cat');

      // Project, workspace and language scope live in the URL too, so a shared
      // Reader link opens the exact scope it was created in.
      if (workspaceId) next.set('ws', workspaceId);
      else next.delete('ws');
      if (projectId) next.set('proj', projectId);
      else next.delete('proj');
      if (languageCode) next.set('lang', languageCode);
      else next.delete('lang');

      // Returning the SAME object when nothing changed is what stops the loop:
      // a fresh URLSearchParams on every run makes React Router emit a new
      // searchParams, which re-runs this effect forever.
      return next.toString() === prev.toString() ? prev : next;
    }, { replace: true });
    // `searchParams` is intentionally NOT a dependency — the functional updater
    // already reads the latest URL state.
  }, [selectedArticleId, selectedCategoryId, workspaceId, projectId, languageCode]);

  const setActiveTab = (newTab: string) => {
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      next.set('tab', newTab);
      return next;
    });
  };

  // Theme styles injection
  useEffect(() => {
    const styleId = "pathsmart-docbase-theme";
    if (!document.getElementById(styleId)) {
      const style = document.createElement("style");
      style.id = styleId;
      style.innerHTML = `
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&family=IBM+Plex+Mono:wght@400;500&family=Sora:wght@400;600;700&display=swap');
        .db-theme {
          --db-bg: #0c0c14; --db-surface: #13131e; --db-surface2: #1a1a28; --db-surface3: #21212f;
          --db-border: #252535; --db-border2: #2e2e45; --db-text: #eaeaf5; --db-text2: #8888a8; --db-text3: #5a5a7a;
          --db-accent: #5eead4; --db-accent2: #2dd4bf; --db-blue: #60a5fa; --db-purple: #a78bfa;
          --db-yellow: #fbbf24; --db-red: #f87171; --db-green: #34d399;
          background-color: var(--db-bg); color: var(--db-text); font-family: 'DM Sans', sans-serif; min-height: 100vh;
        }
        .db-theme h1, .db-theme h2, .db-theme h3 { font-family: 'Sora', sans-serif; }
        .db-theme code { font-family: 'IBM Plex Mono', monospace; }
        .db-card { background-color: var(--db-surface); border: 1px solid var(--db-border); border-radius: 10px; }
        .db-input { background-color: var(--db-surface2); border: 1px solid var(--db-border); color: var(--db-text); border-radius: 6px; padding: 8px 12px; outline: none; }
        .db-btn { transition: all 150ms ease; display: inline-flex; align-items: center; gap: 6px; font-weight: 500; cursor: pointer; }
        .db-btn-primary { background-color: var(--db-accent); color: var(--db-bg); border-radius: 6px; padding: 8px 16px; border: none; }
        .db-btn-ghost { background: transparent; color: var(--db-text2); border-radius: 6px; padding: 6px 12px; border: 1px solid transparent; }
        .db-btn-ghost:hover { background-color: var(--db-surface3); color: var(--db-text); }
        .db-fade-in { animation: dbFadeIn 150ms ease-in forwards; }
        @keyframes dbFadeIn { from { opacity: 0; } to { opacity: 1; } }

        /* === FIX OPACITY / CONTRAST === */
        .db-theme .opacity-40 { opacity: 0.6; }
        .db-theme .opacity-30 { opacity: 0.5; }
        .db-theme [class*="text-"][class$="/70"] { color: var(--db-text); }
        .db-theme [class*="text-"][class$="/60"] { color: var(--db-text2); }

        /* === FIX DROPDOWN / DIALOG Z-INDEX LAYERING === */
        .db-theme [data-radix-popper-content-wrapper] { z-index: 1001 !important; }
        .db-theme [data-radix-dialog-overlay] { background: rgba(0,0,0,0.65) !important; backdrop-filter: blur(4px); z-index: 50; }
        .db-theme [data-radix-dialog-content] { z-index: 51; }
        .db-theme [role="dialog"] { z-index: 51; }

        /* === FIX DROPDOWN VISIBILITY === */
        .db-theme [data-side="bottom"] { background: var(--db-surface) !important; border: 1px solid var(--db-border) !important; box-shadow: 0 8px 32px rgba(0,0,0,0.4) !important; }
        .db-theme [data-radix-menu-content] { background: var(--db-surface) !important; border: 1px solid var(--db-border) !important; }
        .db-theme [data-radix-menu-content] > * { background: var(--db-surface); }

        /* === FIX HOVER / FOCUS STATES === */
        .db-theme [role="menuitem"]:hover, .db-theme [role="menuitem"]:focus { background-color: var(--db-surface2) !important; outline: none; }
        .db-theme [role="menuitem"]:focus-visible { outline: 1px solid var(--db-accent); outline-offset: -1px; }
        .db-theme button:focus-visible { outline: 1px solid var(--db-accent); outline-offset: 2px; }
        .db-theme input:focus-visible { box-shadow: 0 0 0 1px var(--db-accent); }

        /* === FIX DIALOG / DRAWER BORDER VISIBILITY === */
        .db-theme [role="dialog"] { border: 1px solid var(--db-border2) !important; }

        /* === FIX TEXT SELECTION === */
        .db-theme ::selection { background: var(--db-accent); color: var(--db-bg); }

        /* === FIX SCROLLBAR CUSTOM === */
        .db-theme .custom-scrollbar::-webkit-scrollbar { width: 6px; height: 6px; }
        .db-theme .custom-scrollbar::-webkit-scrollbar-thumb { background: var(--db-border2); border-radius: 10px; }
        .db-theme .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: var(--db-text3); }
        .db-theme .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }

        /* === FIX ANIMATIONS === */
        .db-theme .animate-in { animation-duration: 200ms; }

        /* === POLISH: SMOOTH FONT === */
        .db-theme * { -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; }

        /* === POLISH: TABLE ROW BORDERS === */
        .db-theme table { border-spacing: 0; }
        .db-theme thead th { font-weight: 700; letter-spacing: 0.08em; }
        .db-theme tbody tr { transition: background-color 150ms ease; }
        .db-theme tbody tr:last-child td { border-bottom: none; }

        /* === POLISH: BUTTON TEXT === */
        .db-theme button { font-weight: 500; }
        .db-theme .font-heading { font-family: 'Sora', sans-serif; }

        /* === POLISH: AVATAR / ICON SMOOTHING === */
        .db-theme img, .db-theme svg { shape-rendering: crispEdges; }

        /* === POLISH: NO FOCUS OUTLINE OVERRIDE === */
        .db-theme *:focus { outline: none; }
        .db-theme *:focus-visible { outline: 1px solid var(--db-accent); outline-offset: 2px; border-radius: 4px; }
      `;
      document.head.appendChild(style);
    }
  }, []);

  const SECTIONS = [
    { id: 'dashboard', label: 'Dashboard', icon: Home },
    { id: 'projects', label: 'Projects', icon: FolderKanban },
    { id: 'manage-docs', label: 'Manage Docs', icon: Package },
    { id: 'assets', label: 'Assets Library', icon: FolderOpen },
    { id: 'shared', label: 'Shared Components', icon: Puzzle },
    { id: 'compliance', label: 'Mandatory Docs', icon: ShieldCheck, alert: true },
    { id: 'settings', label: 'Settings', icon: Settings }
  ];

  const MOCK_DATA = useMemo<DocBaseData>(() => ({
    stats: { products: 3, articles: 42, assets: 156, compliance: 75 },
    products: [
      { id: 1, name: "Core Platform", color: "var(--db-accent)", articles: 24, compliance: 75 },
      { id: 2, name: "Mobile SDK", color: "var(--db-blue)", articles: 12, compliance: 50 },
      { id: 3, name: "API Gateway", color: "var(--db-purple)", articles: 6, compliance: 100 }
    ],
    recentArticles: [
      { id: 1, title: "Authentication Flow", path: "Core Platform › Auth", status: "Published", color: "var(--db-green)" },
      { id: 2, title: "Push Notifications setup", path: "Mobile SDK › Setup", status: "Review", color: "var(--db-blue)" },
      { id: 3, title: "Rate Limiting Rules", path: "API Gateway › Concepts", status: "Draft", color: "var(--db-yellow)" },
    ],
    assets: [
      { id: 1, name: "brand-logo-light.svg", type: "image", size: "12KB", tags: ["brand"] },
      { id: 2, name: "architecture-v2.png", type: "image", size: "1.2MB", tags: ["diagram", "core"] },
      { id: 3, name: "soc2-report.pdf", type: "file", size: "450KB", tags: ["compliance"] },
    ],
    components: [
      { id: 1, title: "Deprecation Notice", type: "Warning", used: 14 },
      { id: 2, title: "Beta Callout", type: "Info", used: 8 },
      { id: 3, title: "Pro Tip: Shortcuts", type: "Tip", used: 22 }
    ]
  }), []);

  if (isViewerMode) {
    return (
      <ViewerMode
        productId={productId}
        workspaceId={workspaceId}
        productName={selectedProduct?.name || selectedProduct?.product_name || null}
        languageCode={languageCode || null}
        workspaceName={
          workspaces.find((w: any) => (w.id || w.workspaceId) === workspaceId)?.name || null
        }
        artId={viewerArt}
        catId={viewerCat}
        onArtChange={setViewerArt}
        onCatChange={(id) => {
          setViewerArt(null);
          setSelectedCategoryId(id);
          setSelectedArticleId(null);
        }}
        onBack={closeViewer}
        onEditArticle={(id) => {
          // Same SPA session: leave reader mode and open the article in the
          // editor (the store → URL effect writes `art` without a reload).
          closeViewer();
          setSelectedArticleId(id);
        }}
        onEditCategory={(id) => {
          closeViewer();
          setActiveTab('manage-docs');
          setSelectedCategoryId(id);
          setSelectedArticleId(null);
        }}
      />
    );
  }

  return (
    <div className="db-theme flex w-full h-screen overflow-hidden">
      {/* Sidebar */}
      <div className={`flex flex-col border-r border-[var(--db-border)] transition-all duration-300 ${sidebarOpen ? 'w-[220px]' : 'w-[60px]'} shrink-0`}>
        <div className="h-[52px] flex items-center px-4 border-b border-[var(--db-border)] shrink-0 justify-between">
          {sidebarOpen && (
            <div className="flex flex-col">
              <span className="font-bold text-lg" style={{ fontFamily: 'Sora' }}>📄 DocBase</span>
              <span className="text-[10px] text-[var(--db-accent)] tracking-widest uppercase mt-[-4px]">PathSmart</span>
            </div>
          )}
          {!sidebarOpen && <span className="text-xl">📄</span>}
          <button onClick={() => setSidebarOpen(!sidebarOpen)} className="db-btn-ghost p-1 ml-auto">
            {sidebarOpen ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto py-4 flex flex-col gap-1">
          {sidebarOpen && <div className="px-4 text-[10px] text-[var(--db-text2)] tracking-widest uppercase mb-2">Workspace</div>}
          {SECTIONS.map((sec) => (
            <button
              key={sec.id}
              onClick={() => setActiveTab(sec.id)}
              className={`flex items-center gap-3 px-4 py-2 text-sm text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)] relative ${activeTab === sec.id ? 'bg-[var(--db-surface2)] text-[var(--db-text)]' : ''}`}
              style={activeTab === sec.id ? { borderLeft: '2px solid var(--db-accent)' } : { borderLeft: '2px solid transparent' }}
            >
              <sec.icon size={18} className={`shrink-0 ${sec.alert ? 'text-[var(--db-red)]' : ''}`} />
              {sidebarOpen && <span>{sec.label}</span>}
              {sidebarOpen && sec.alert && <span className="ml-auto w-2 h-2 rounded-full bg-[var(--db-red)]"></span>}
            </button>
          ))}
        </div>

        <div className="p-4 border-t border-[var(--db-border)] shrink-0">
          <button onClick={() => navigate('/')} className="flex items-center gap-3 w-full px-4 py-2 text-sm text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)] rounded transition-colors">
            <ChevronLeft size={18} className="shrink-0" />
            {sidebarOpen && <span>Back to PathSmart</span>}
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col h-full overflow-hidden">
        <div className="h-[52px] border-b border-[var(--db-border)] shrink-0 flex items-center justify-between px-6 bg-[var(--db-surface)]">
          <div className="font-bold text-lg" style={{ fontFamily: 'Sora' }}>
            {SECTIONS.find(s => s.id === activeTab)?.label || 'Products'}
          </div>
          <div className="flex items-center gap-4">
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--db-text2)]" />
              <input type="text" className="db-input pl-9 w-[300px] text-sm" placeholder="Global search..." />
            </div>
            <button onClick={openViewer} className="db-btn db-btn-ghost text-sm text-[var(--db-accent)] border-[var(--db-accent)]">
              <Eye size={16} /> Reader View
            </button>
          </div>
        </div>

        <div
          className="flex-1 overflow-y-auto db-fade-in bg-[var(--db-bg)]"
          key={activeTab}
        >
          {activeTab === 'dashboard' && (
            <DashboardModule
              data={MOCK_DATA}
              setTab={setActiveTab}
            />
          )}

          {activeTab === 'projects' && <ProjectsModule />}

          {activeTab === 'manage-docs' && (
            projectId ? <EditorModule className="px-6" /> : <ProjectsModule />
          )}

          {activeTab === 'assets' && (
            <AssetsModule />
          )}

          {activeTab === 'shared' && (
            <SharedComponentsPage />
          )}

          {activeTab === 'compliance' && (
            <ComplianceModule data={MOCK_DATA.products} />
          )}

          {activeTab === 'settings' && (
            <SettingsModule />
          )}
        </div>
      </div>
    </div>
  );
}
