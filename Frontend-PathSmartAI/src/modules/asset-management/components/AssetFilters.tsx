import React, { useMemo } from 'react';
import { useAssetManagement } from '../store/assetManagementStore';
import { UI_ASSET_TYPES } from '../types/asset-management.types';
import { Filter, X } from 'lucide-react';

export const AssetFilters: React.FC = () => {
  const { filters, setFilters, assets, rootAssets, rootFolderAssets } = useAssetManagement();

  const handleFilterChange = (key: keyof typeof filters, value: string | null) => {
    setFilters(prev => ({
      ...prev,
      [key]: value === 'all' ? null : value
    }));
  };

  const hasActiveFilters = Object.values(filters).some(v => v !== null);

  const resetFilters = () => {
    setFilters({ productId: null, type: null, uploadedBy: null, dateRange: null });
  };

  // Dynamic owners derived from real assets (distinct created_by) — no mock names.
  const ownerOptions = useMemo(() => {
    const seen = new Set<string>();
    const owners: Array<{ value: string; label: string }> = [];
    [...assets,...rootAssets,...rootFolderAssets].forEach(a => {
      const by = a.created_by;
      if (!by || seen.has(by)) return;
      seen.add(by);
      owners.push({ value: by, label: 'You' });
    });
    return owners;
  }, [assets, rootAssets, rootFolderAssets]);

  const dateRanges = [
    { label: 'Today', value: 'today' },
    { label: 'Last 7 Days', value: '7days' },
    { label: 'Last 30 Days', value: '30days' },
  ];

  const FilterSelect = ({ label, value, onChange, options }: {
    label: string; value: string; onChange: (v: string) => void;
    options: { value: string; label: string }[];
  }) => (
    <div className="flex items-center gap-1.5 bg-[var(--db-surface2)] border border-[var(--db-border)] rounded-lg px-2.5 py-1.5 text-xs text-[var(--db-text2)] hover:border-[var(--db-border2)] transition-colors">
      <span className="font-semibold text-[var(--db-text3)] uppercase text-[9px] tracking-wider">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="bg-transparent border-none text-[var(--db-text)] outline-none cursor-pointer pr-1 text-xs appearance-none"
      >
        {options.map(o => (
          <option key={o.value} value={o.value} className="bg-[var(--db-surface)]">{o.label}</option>
        ))}
      </select>
    </div>
  );

  return (
    <div className="flex flex-wrap items-center gap-2">
      <FilterSelect
        label="Type"
        value={filters.type || 'all'}
        onChange={(v) => handleFilterChange('type', v)}
        options={[
          { value: 'all', label: 'All Types' },
          ...UI_ASSET_TYPES.map(t => ({ value: t, label: t.charAt(0).toUpperCase() + t.slice(1) })),
        ]}
      />
      <FilterSelect
        label="Owner"
        value={filters.uploadedBy || 'all'}
        onChange={(v) => handleFilterChange('uploadedBy', v)}
        options={[
          { value: 'all', label: ownerOptions.length ? 'All Owners' : 'No Owners' },
          ...ownerOptions,
        ]}
      />
      <FilterSelect
        label="Date"
        value={filters.dateRange || 'all'}
        onChange={(v) => handleFilterChange('dateRange', v)}
        options={[
          { value: 'all', label: 'All Time' },
          ...dateRanges.map(d => ({ value: d.value, label: d.label })),
        ]}
      />
      {hasActiveFilters && (
        <button
          onClick={resetFilters}
          className="flex items-center gap-1 text-xs text-[var(--db-red)] hover:text-red-400 font-medium py-1 px-2 rounded-lg hover:bg-[var(--db-surface2)] transition-colors"
        >
          <X size={12} />
          Reset
        </button>
      )}
    </div>
  );
};
