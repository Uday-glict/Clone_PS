import React from 'react';
import {
  Package, FileText, CheckCircle, DraftingCompass,
  BarChart3, Plus, Upload, FolderPlus, Library
} from 'lucide-react';
import { useSharedComponents } from '../store/sharedComponentsStore';

export function SharedComponentsDashboard() {
  const { state, openBuilder, setCategory } = useSharedComponents();
  const { dashboardStats } = state;

  const summaryCards = [
    {
      label: 'Total Components',
      value: dashboardStats.totalComponents,
      icon: Package,
      color: 'var(--db-accent)',
    },
    {
      label: 'Published',
      value: dashboardStats.publishedComponents,
      icon: CheckCircle,
      color: 'var(--db-green)',
    },
    {
      label: 'Drafts',
      value: dashboardStats.draftComponents,
      icon: DraftingCompass,
      color: 'var(--db-yellow)',
    },
    {
      label: 'Used Across Articles',
      value: dashboardStats.totalUsageCount,
      icon: BarChart3,
      color: 'var(--db-blue)',
    },
  ];

  return (
    <div className="max-w-6xl mx-auto space-y-8 db-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold" style={{ fontFamily: 'Sora' }}>Shared Components</h1>
          <p className="text-sm text-[var(--db-text2)] mt-1">
            Create reusable content blocks once and reuse them across multiple articles.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-4">
        {summaryCards.map((card, i) => (
          <div key={i} className="db-card p-5 relative overflow-hidden group hover:border-[var(--db-border2)] transition-all duration-200">
            <div className="text-[var(--db-text2)] text-sm font-medium">{card.label}</div>
            <div className="text-3xl font-bold mt-2" style={{ fontFamily: 'Sora', color: card.color }}>
              {card.value}
            </div>
            <card.icon
              className="absolute top-5 right-5 text-[var(--db-border2)] group-hover:text-[var(--db-text2)] transition-colors"
              size={36}
              style={{ opacity: 0.3 }}
            />
            {i === 0 && (
              <div className="mt-3 text-xs text-[var(--db-accent)]">
                {dashboardStats.mostUsedComponent
                  ? `Most used: ${dashboardStats.mostUsedComponent.name}`
                  : 'No components yet'}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-4 gap-4">
        <button
          onClick={openBuilder}
          className="db-card p-5 flex items-center gap-4 hover:border-[var(--db-accent)] hover:bg-[var(--db-surface2)] transition-all duration-200 group cursor-pointer"
        >
          <div className="w-12 h-12 rounded-xl bg-[var(--db-accent)]/10 flex items-center justify-center text-xl group-hover:scale-110 transition-transform">
            <Plus size={24} style={{ color: 'var(--db-accent)' }} />
          </div>
          <div className="text-left">
            <div className="font-semibold text-sm">Create Component</div>
            <div className="text-xs text-[var(--db-text2)]">Build a reusable block</div>
          </div>
        </button>

        <button
          className="db-card p-5 flex items-center gap-4 hover:border-[var(--db-border2)] hover:bg-[var(--db-surface2)] transition-all duration-200 group cursor-pointer"
        >
          <div className="w-12 h-12 rounded-xl bg-[var(--db-blue)]/10 flex items-center justify-center text-xl group-hover:scale-110 transition-transform">
            <Upload size={24} style={{ color: 'var(--db-blue)' }} />
          </div>
          <div className="text-left">
            <div className="font-semibold text-sm">Import Component</div>
            <div className="text-xs text-[var(--db-text2)]">Import from JSON file</div>
          </div>
        </button>

        <button
          className="db-card p-5 flex items-center gap-4 hover:border-[var(--db-border2)] hover:bg-[var(--db-surface2)] transition-all duration-200 group cursor-pointer"
        >
          <div className="w-12 h-12 rounded-xl bg-[var(--db-purple)]/10 flex items-center justify-center text-xl group-hover:scale-110 transition-transform">
            <FolderPlus size={24} style={{ color: 'var(--db-purple)' }} />
          </div>
          <div className="text-left">
            <div className="font-semibold text-sm">Create Folder</div>
            <div className="text-xs text-[var(--db-text2)]">Organize components</div>
          </div>
        </button>

        <button
          onClick={() => setCategory('all')}
          className="db-card p-5 flex items-center gap-4 hover:border-[var(--db-border2)] hover:bg-[var(--db-surface2)] transition-all duration-200 group cursor-pointer"
        >
          <div className="w-12 h-12 rounded-xl bg-[var(--db-green)]/10 flex items-center justify-center text-xl group-hover:scale-110 transition-transform">
            <Library size={24} style={{ color: 'var(--db-green)' }} />
          </div>
          <div className="text-left">
            <div className="font-semibold text-sm">Browse Library</div>
            <div className="text-xs text-[var(--db-text2)]">View all components</div>
          </div>
        </button>
      </div>

      <div className="db-card p-6">
        <h2 className="text-lg font-bold mb-4 flex items-center gap-2" style={{ fontFamily: 'Sora' }}>
          <BarChart3 size={20} style={{ color: 'var(--db-accent)' }} />
          Component Overview
        </h2>
        <div className="grid grid-cols-3 gap-6">
          <div className="p-4 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)]">
            <div className="text-xs text-[var(--db-text2)] uppercase tracking-wider mb-2">By Status</div>
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--db-green)' }} />
                  Published
                </span>
                <span className="font-bold">{dashboardStats.publishedComponents}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--db-yellow)' }} />
                  Draft
                </span>
                <span className="font-bold">{dashboardStats.draftComponents}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--db-red)' }} />
                  Archived
                </span>
                <span className="font-bold">{dashboardStats.totalComponents - dashboardStats.publishedComponents - dashboardStats.draftComponents}</span>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)]">
            <div className="text-xs text-[var(--db-text2)] uppercase tracking-wider mb-2">Component Types</div>
            <div className="flex flex-wrap gap-2">
              {['warning', 'info', 'tip', 'faq', 'code'].map(type => (
                <span key={type} className="text-[10px] px-2 py-1 rounded-full border border-[var(--db-border2)] text-[var(--db-text2)] capitalize">
                  {type}
                </span>
              ))}
            </div>
            <div className="mt-3 text-xs text-[var(--db-text2)]">
              {state.components.length} types available
            </div>
          </div>

          <div className="p-4 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)]">
            <div className="text-xs text-[var(--db-text2)] uppercase tracking-wider mb-2">Visibility</div>
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span>🌐 Global</span>
                <span className="font-bold">{state.components.filter(c => c.visibility === 'global').length}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span>📁 Product</span>
                <span className="font-bold">{state.components.filter(c => c.visibility === 'product').length}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span>👤 Team</span>
                <span className="font-bold">{state.components.filter(c => c.visibility === 'team').length}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
