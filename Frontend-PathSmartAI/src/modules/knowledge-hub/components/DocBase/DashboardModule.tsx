import React, { useEffect, useState } from 'react';
import { Package, FileText, FolderOpen, ShieldCheck, History, Pin, Folder } from 'lucide-react';
import { DocBaseData } from './types';

import { useKnowledgeHubStore } from '../../store/knowledgeHubStore';
import { knowledgeHubService } from '@/services/knowledgeHubService';
import { handleApiError } from '@/utils/errorHandler';

interface PinnedItem {
  id: string;
  name: string;
  category_id?: string | null;
  parent_id?: string | null;
  slug?: string | null;
  category_name?: string | null;
  category_type?: string | null;
  modified_date?: string | null;
  updated_at?: string | null;
}

export function DashboardModule({ data, setTab }: { data: DocBaseData, setTab: (id: string) => void }) {
  const { setSelectedArticleId, setSelectedCategoryId, productId } = useKnowledgeHubStore();
  const [pinnedArticles, setPinnedArticles] = useState<PinnedItem[]>([]);
  const [pinnedCategories, setPinnedCategories] = useState<PinnedItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res: any = await knowledgeHubService.getPinned(productId || undefined);
        if (cancelled) return;
        setPinnedArticles(Array.isArray(res?.articles) ? res.articles : []);
        setPinnedCategories(Array.isArray(res?.categories) ? res.categories : []);
      } catch (error) {
        if (!cancelled) handleApiError(error);
      }
    })();
    return () => { cancelled = true; };
  }, [productId]);

  const hasFeatured = pinnedArticles.length > 0 || pinnedCategories.length > 0;

  const fmtDate = (d?: string | null) => {
    if (!d) return '';
    try {
      return new Date(d).toLocaleDateString();
    } catch {
      return '';
    }
  };

  const chartData = [
    { name: 'Core Platform', value: 24, color: 'var(--db-accent)' },
    { name: 'Mobile SDK', value: 12, color: 'var(--db-blue)' },
    { name: 'API Gateway', value: 6, color: 'var(--db-purple)' }
  ];

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Featured (pinned) — articles + categories */}
      {hasFeatured && (
        <div className="db-card p-6" data-testid="featured-section">
          <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
            <Pin size={20} className="text-[var(--db-accent)]" /> Featured
          </h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {pinnedArticles.map((a) => (
              <button
                key={`art-${a.id}`}
                onClick={() => { setSelectedArticleId(String(a.id)); setTab('manage-docs'); }}
                className="text-left p-4 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] hover:border-[var(--db-accent)]/50 transition-colors group"
                data-testid="featured-card"
              >
                <div className="flex items-start gap-2">
                  <FileText size={16} className="text-yellow-500 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="font-semibold text-sm truncate group-hover:text-[var(--db-accent)]">{a.name}</div>
                    <div className="text-xs text-[var(--db-text3)] truncate mt-1">
                      {a.category_name || 'Root'} · {fmtDate(a.modified_date)}
                    </div>
                  </div>
                </div>
                <span className="inline-block mt-2 text-[9px] uppercase tracking-widest text-[var(--db-text3)] border border-[var(--db-border2)] rounded px-1.5 py-0.5">Article</span>
              </button>
            ))}
            {pinnedCategories.map((c) => (
              <button
                key={`cat-${c.id}`}
                onClick={() => { setSelectedCategoryId(String(c.id)); setTab('manage-docs'); }}
                className="text-left p-4 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] hover:border-[var(--db-green, #22c55e)]/50 transition-colors group"
                data-testid="featured-card"
              >
                <div className="flex items-start gap-2">
                  <Folder size={16} className="text-green-500 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="font-semibold text-sm truncate group-hover:text-[var(--db-accent)]">{c.name}</div>
                    <div className="text-xs text-[var(--db-text3)] truncate mt-1">
                      {c.category_type || 'category'} · {fmtDate(c.updated_at)}
                    </div>
                  </div>
                </div>
                <span className="inline-block mt-2 text-[9px] uppercase tracking-widest text-[var(--db-text3)] border border-[var(--db-border2)] rounded px-1.5 py-0.5">Category</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Stat Row */}
      <div className="grid grid-cols-4 gap-4">
        {[ 
          { label: "Total Products", val: data.stats.products, icon: Package },
          { label: "Total Articles", val: data.stats.articles, icon: FileText },
          { label: "Assets Configured", val: data.stats.assets, icon: FolderOpen },
          { label: "Workspace Compliance", val: data.stats.compliance + "%", icon: ShieldCheck, color: "var(--db-green)" }
        ].map((s, i) => (
          <div key={i} className="db-card p-5 relative overflow-hidden group">
            <div className="text-[var(--db-text2)] text-sm">{s.label}</div>
            <div className="text-3xl font-bold mt-2" style={{ fontFamily: 'Sora', color: s.color || 'white' }}>{s.val}</div>
            <s.icon className="absolute top-5 right-5 text-[var(--db-border2)] group-hover:text-[var(--db-text2)] transition-colors opacity-30" size={40} />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-6">
        <div className="col-span-2 db-card p-6">
          <h2 className="text-lg font-bold mb-4 flex items-center gap-2"><Package size={20} className="text-[var(--db-accent)]" /> Products Overview</h2>
          <div className="space-y-4">
            {data.products.map((p) => (
              <div key={p.id} className="flex items-center gap-4 p-4 rounded-lg bg-[var(--db-surface2)] border border border-[var(--db-border)]">
                <div className="w-10 h-10 rounded-full flex items-center justify-center text-xl shrink-0" style={{ backgroundColor: `${p.color}33` }}>📦</div>
                <div className="flex-1">
                  <div className="font-bold">{p.name}</div>
                  <div className="text-xs text-[var(--db-text2)]">{p.articles} articles • 3 categories</div>
                </div>
                <div className="w-32">
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-[var(--db-text2)]">Compliance</span>
                    <span style={{ color: p.compliance < 60 ? 'var(--db-red)' : p.compliance < 100 ? 'var(--db-yellow)' : 'var(--db-green)' }}>{p.compliance}%</span>
                  </div>
                  <div className="h-1.5 bg-[var(--db-surface3)] rounded-full overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${p.compliance}%`, backgroundColor: p.compliance < 60 ? 'var(--db-red)' : p.compliance < 100 ? 'var(--db-yellow)' : 'var(--db-green)' }}></div>
                  </div>
                </div>
                <button 
                  onClick={() => {
                    setSelectedCategoryId(String(p.id));
                    setTab('manage-docs');
                  }} 
                  className="db-btn-ghost text-sm ml-4 border border-[var(--db-border2)]"
                >
                  Open &rarr;
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="db-card p-6">
          <h2 className="text-lg font-bold mb-4 flex items-center gap-2"><History size={20} className="text-[var(--db-blue)]" /> Recent Articles</h2>
          <div className="space-y-3">
            {data.recentArticles.map((a) => (
              <div 
                key={a.id} 
                className="p-3 rounded-lg bg-[var(--db-surface2)] text-sm cursor-pointer hover:bg-[var(--db-surface3)] transition-colors border border-transparent hover:border-[var(--db-border2)]"
                onClick={() => {
                  setSelectedArticleId(String(a.id));
                  setTab('products');
                }}
              >
                <div className="flex items-start justify-between mb-1">
                  <div className="font-medium truncate pr-2">{a.title}</div>
                  <div className="shrink-0 text-[10px] px-2 py-0.5 rounded-full border border-[var(--db-border2)]" style={{ color: a.color, backgroundColor: `${a.color}22` }}>
                    {a.status}
                  </div>
                </div>
                <div className="text-xs text-[var(--db-text2)] truncate">{a.path}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
