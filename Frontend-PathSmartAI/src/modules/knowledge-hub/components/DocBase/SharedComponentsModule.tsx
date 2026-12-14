import React from 'react';
import { Plus, Edit2, Trash2 } from 'lucide-react';
import { DocBaseData } from './types';

export function SharedComponentsModule({ data }: { data: DocBaseData['components'] }) {
  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex justify-between items-end">
        <div>
          <h2 className="text-xl font-bold" style={{ fontFamily: 'Sora' }}>Shared Components</h2>
          <p className="text-sm text-[var(--db-text2)]">Create rich content blocks once and reuse them everywhere.</p>
        </div>
        <button className="db-btn-primary"><Plus size={16}/> New Component</button>
      </div>

      <div className="grid grid-cols-3 gap-6">
        {data.map((c) => (
          <div key={c.id} className="db-card relative overflow-hidden group">
            <div className="h-1 w-full absolute top-0 left-0" style={{ backgroundColor: c.type === 'Warning' ? 'var(--db-red)' : c.type === 'Info' ? 'var(--db-blue)' : 'var(--db-green)' }}></div>
            <div className="p-5 pt-6">
              <div className="flex justify-between items-start mb-2">
                <div className="font-bold text-lg">{c.title}</div>
                <div className="text-[10px] px-2 py-0.5 border border-[var(--db-border2)] rounded font-mono uppercase tracking-widest text-[var(--db-text2)]">{c.type}</div>
              </div>
              <div className="text-sm text-[var(--db-text2)] mb-4">A standard {c.type.toLowerCase()} block used to highlight important {c.title.toLowerCase()} information.</div>
              <div className="flex justify-between items-end">
                <span className="text-xs text-[var(--db-text2)]">Used in <span className="text-[var(--db-text)] font-bold">{c.used}</span> articles</span>
                <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button className="db-btn-ghost p-1.5"><Edit2 size={14}/></button>
                  <button className="db-btn-ghost p-1.5"><Trash2 size={14}/></button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
