import React, { useState, useEffect } from 'react';
import { useAssetManagement } from '../store/assetManagementStore';
import { Search, X } from 'lucide-react';

export const AssetSearchBar: React.FC = () => {
  const { searchQuery, setSearchQuery } = useAssetManagement();
  const [localQuery, setLocalQuery] = useState(searchQuery);

  useEffect(() => {
    const handler = setTimeout(() => setSearchQuery(localQuery), 300);
    return () => clearTimeout(handler);
  }, [localQuery, setSearchQuery]);

  useEffect(() => {
    setLocalQuery(searchQuery);
  }, [searchQuery]);

  return (
    <div className="relative flex-1 min-w-[200px] max-w-md">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--db-text2)]" size={15} />
      <input
        type="text"
        className="w-full bg-[var(--db-surface2)] border border-[var(--db-border)] text-[var(--db-text)] placeholder:text-[var(--db-text3)] rounded-lg pl-9 pr-8 py-2 text-xs outline-none focus:border-[var(--db-accent)]/50 focus:ring-1 focus:ring-[var(--db-accent)]/20 transition-all"
        placeholder="Search assets by name, type, tags..."
        value={localQuery}
        onChange={(e) => setLocalQuery(e.target.value)}
      />
      {localQuery && (
        <button
          onClick={() => setLocalQuery('')}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--db-text2)] hover:text-[var(--db-text)] transition-colors p-0.5 rounded-full hover:bg-[var(--db-surface3)]"
        >
          <X size={14} />
        </button>
      )}
    </div>
  );
};
