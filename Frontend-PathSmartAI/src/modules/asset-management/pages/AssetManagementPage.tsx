import React, { useEffect } from 'react';
import { AssetManagementProvider, useAssetManagement } from '../store/assetManagementStore';
import { AssetDashboard } from '../components/AssetDashboard';
import { ChevronLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

function AssetManagementContent() {
  const navigate = useNavigate();

  return (
    <div className="w-full h-full flex flex-col db-fade-in">
      {/* Top navigation bar */}
      <div className="flex items-center gap-4 px-6 py-3 border-b border-[var(--db-border)] bg-[var(--db-surface)] shrink-0">
        <button
          onClick={() => navigate('/guide/knowledge-hub')}
          className="flex items-center gap-1.5 text-xs text-[var(--db-text2)] hover:text-[var(--db-text)] transition-colors"
        >
          <ChevronLeft size={14} />
          Back to Knowledge Hub
        </button>
        <div className="h-4 w-px bg-[var(--db-border)]" />
        <span className="text-sm font-bold text-[var(--db-text)]">Asset Library</span>
      </div>

      {/* Dashboard - takes remaining space */}
      <div className="flex-1 overflow-hidden p-4">
        <AssetDashboard />
      </div>
    </div>
  );
}

export const AssetManagementPage: React.FC = () => {
  return (
    <AssetManagementProvider>
      <AssetManagementContent />
    </AssetManagementProvider>
  );
};
