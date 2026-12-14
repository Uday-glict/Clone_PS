import { NavLink } from "@/components/NavLink";
import { useLocation, useNavigate } from "react-router-dom";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Video,
  MousePointer2,
  Flame,
  TrendingDown,
  Route,
  FileText,
  FolderKanban,
  FlaskConical,
  Target,
  LayoutDashboard,
  FileBarChart,
  Repeat,
  Users,
  CreditCard,
  Key,
  Shield,
  ChevronLeft,
  ChevronRight,
  Settings,
  Layers,
} from "lucide-react";
import { Boxes } from "lucide-react";

const sidebarSections = {
  observe: [
    { label: "360 View", path: "/", icon: LayoutDashboard },
    { label: "Sessions", path: "/observe/sessions", icon: Video },
    { label: "Replays", path: "/observe/replays", icon: MousePointer2 },
    { label: "Heatmaps", path: "/observe/heatmaps", icon: Flame },
    { label: "Funnels", path: "/observe/funnels", icon: TrendingDown },
  ],
  guide: [
    { label: "Products", path: "/guide/products", icon: Boxes },
    { label: "Knowledge Hub", path: "/guide/knowledge-hub", icon: FileText },
    { label: "Tours", path: "/guide/tours", icon: Route },
    { label: "Onscreen Guide Builder", path: "/guide/onscreen-builder", icon: Video },
    { label: "Templates", path: "/guide/templates", icon: FileText },
    { label: "Experiments", path: "/guide/experiments", icon: FlaskConical },
    { label: "Targeting", path: "/guide/targeting", icon: Target },
  ],
  analyse: [
    { label: "Dashboards", path: "/analyse/dashboards", icon: LayoutDashboard },
    { label: "Reports", path: "/analyse/reports", icon: FileBarChart },
    { label: "Retention", path: "/analyse/retention", icon: Repeat },
  ],
  admin: [
    { label: "Team", path: "/admin/team", icon: Users },
    { label: "Billing", path: "/admin/billing", icon: CreditCard },
    { label: "API Keys", path: "/admin/api-keys", icon: Key },
    { label: "Compliance", path: "/admin/compliance", icon: Shield },
  ],
};

export const Sidebar = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const currentSection = location.pathname.split("/")[1] as keyof typeof sidebarSections;
  const isKnowledgeHubMode = currentSection === "guide" && location.pathname.startsWith("/guide/knowledge-hub");
  const items = isKnowledgeHubMode ? [] : sidebarSections[currentSection] || [];
  const [isCollapsed, setIsCollapsed] = useState(false);

  const knowledgeHubItems = [
    { label: "Projects", path: "/guide/knowledge-hub?tab=projects", icon: FolderKanban },
    { label: "Dashboards", path: "/guide/knowledge-hub?tab=dashboard", icon: LayoutDashboard },
    { label: "Products", path: "/guide/knowledge-hub?tab=products", icon: FileText },
    { label: "Assets Library", path: "/guide/knowledge-hub?tab=assets", icon: Boxes },
    { label: "Shared Components", path: "/guide/knowledge-hub?tab=shared", icon: Layers },
    { label: "Settings", path: "/guide/knowledge-hub?tab=settings", icon: Settings },
  ];

  if (!items.length && !isKnowledgeHubMode) return null;

  return (
    <aside className={`border-r border-border bg-card h-[calc(100vh-73px)] sticky top-[73px] transition-all duration-300 ${isCollapsed ? 'w-16' : 'w-64'}`}>
      <div className="p-4 flex justify-end">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="hover:bg-muted"
        >
          {isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </Button>
      </div>
      <nav className="px-4 pb-4 space-y-1 overflow-auto max-h-[calc(100vh-73px-72px)]">
        {isKnowledgeHubMode
          ? (() => {
              const tab = String(new URLSearchParams(location.search).get("tab") || "projects");
              return knowledgeHubItems.map((item) => {
                const Icon = item.icon;
                const itemTab = String(new URL(item.path, window.location.origin).searchParams.get("tab") || "");
                const isActive = tab === itemTab;
                return (
                  <button
                    key={item.path}
                    type="button"
                    onClick={() => navigate(item.path)}
                    className={`w-full flex items-center gap-3 px-4 py-3 text-sm font-medium rounded-lg transition-colors ${
                      isActive ? "text-primary bg-muted" : "text-muted-foreground hover:text-foreground hover:bg-muted"
                    } ${isCollapsed ? "justify-center" : ""}`}
                    title={isCollapsed ? item.label : undefined}
                    aria-current={isActive ? "page" : undefined}
                  >
                    <Icon className="h-4 w-4" />
                    {!isCollapsed ? <span className="flex-1 text-left">{item.label}</span> : null}
                  </button>
                );
              });
            })()
          : items.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={`flex items-center gap-3 px-4 py-3 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors ${
                    isCollapsed ? "justify-center" : ""
                  }`}
                  activeClassName="text-primary bg-muted"
                  title={isCollapsed ? item.label : undefined}
                >
                  <Icon className="h-4 w-4" />
                  {!isCollapsed && item.label}
                </NavLink>
              );
            })}
      </nav>
    </aside>
  );
};
