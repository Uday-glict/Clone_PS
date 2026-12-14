import React from 'react';
import { ShieldCheck, CheckCircle2, AlertTriangle } from 'lucide-react';
import { DocBaseData } from './types';

export function ComplianceModule({ data }: { data: DocBaseData['products'] }) {
  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div>
        <h2 className="text-xl font-bold flex items-center gap-2" style={{ fontFamily: 'Sora' }}><ShieldCheck className="text-[var(--db-green)]" /> Mandatory Docs Compliance</h2>
        <p className="text-sm text-[var(--db-text2)]">Ensure all products meet organizational documentation standards before release.</p>
      </div>

      <div className="db-card p-8 bg-gradient-to-r from-[var(--db-surface2)] to-[var(--db-surface)] border-[var(--db-border2)]">
        <div className="flex items-center justify-between mb-4">
          <div className="text-5xl font-bold text-[var(--db-green)]" style={{ fontFamily: 'Sora' }}>75%</div>
          <div className="text-right">
            <div className="font-bold">Overall Workspace Compliance</div>
            <div className="text-sm text-[var(--db-text2)]">36 of 48 mandatory documents are approved.</div>
          </div>
        </div>
        <div className="h-2 bg-[var(--db-surface3)] rounded-full overflow-hidden w-full">
          <div className="h-full bg-[var(--db-green)] rounded-full" style={{ width: '75%' }}></div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-6">
        {data.map((p) => (
          <div key={p.id} className={`db-card p-5 border ${p.compliance < 60 ? 'border-[var(--db-red)]' : p.compliance < 100 ? 'border-[var(--db-yellow)]' : 'border-[var(--db-green)]'}`}>
             <div className="font-bold mb-4">{p.name}</div>
             <div className="space-y-3">
               <div className="flex justify-between items-center text-sm">
                 <span className="flex items-center gap-2"><CheckCircle2 size={16} className="text-[var(--db-green)]"/> SLA Definitions</span>
                 <span className="text-[10px] bg-[var(--db-surface2)] px-2 py-0.5 rounded text-[var(--db-green)]">Approved</span>
               </div>
               <div className="flex justify-between items-center text-sm">
                 <span className="flex items-center gap-2"><CheckCircle2 size={16} className="text-[var(--db-green)]"/> Security Model</span>
                 <span className="text-[10px] bg-[var(--db-surface2)] px-2 py-0.5 rounded text-[var(--db-green)]">Approved</span>
               </div>
               <div className="flex justify-between items-center text-sm">
                 <span className="flex items-center gap-2">
                   {p.id === 3 ? <CheckCircle2 size={16} className="text-[var(--db-green)]"/> : <AlertTriangle size={16} className="text-[var(--db-red)]"/>}
                   Disaster Recovery
                 </span>
                 {p.id === 3 ? (
                   <span className="text-[10px] bg-[var(--db-surface2)] px-2 py-0.5 rounded text-[var(--db-green)]">Approved</span>
                 ) : (
                   <button className="text-[10px] bg-[var(--db-red)] text-white px-2 py-0.5 rounded hover:bg-red-600 transition-colors">Missing - Create</button>
                 )}
               </div>
             </div>
          </div>
        ))}
      </div>
    </div>
  );
}
