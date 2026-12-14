import React from 'react';
import { COMPONENT_TYPE_CONFIG } from '../types/shared-components.types';
import type { ComponentType } from '../types/shared-components.types';

const categorizedTypes: { category: string; types: ComponentType[] }[] = [
  {
    category: 'Callouts & Alerts',
    types: ['warning', 'info', 'tip', 'note', 'success', 'error', 'callout', 'banner'],
  },
  {
    category: 'Content Blocks',
    types: ['faq', 'accordion', 'tabs', 'quote', 'table', 'checklist', 'timeline', 'steps'],
  },
  {
    category: 'Code & Examples',
    types: ['code-block', 'api-example'],
  },
  {
    category: 'Custom Components',
    types: ['snippet', 'html', 'rich-content', 'custom-block', 'custom-template', 'custom'],
  },
];

interface ComponentTypeSelectorProps {
  selected: ComponentType | null;
  onSelect: (type: ComponentType) => void;
}

export function ComponentTypeSelector({ selected, onSelect }: ComponentTypeSelectorProps) {
  return (
    <div className="space-y-6">
      <div>
        <h3 className="font-bold text-lg mb-1" style={{ fontFamily: 'Sora' }}>Choose Component Type</h3>
        <p className="text-sm text-[var(--db-text2)]">Select the type of reusable component you want to create.</p>
      </div>

      <div className="space-y-6">
        {categorizedTypes.map((group) => (
          <div key={group.category}>
            <h4 className="text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-3">
              {group.category}
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {group.types.map((type) => {
                const config = COMPONENT_TYPE_CONFIG[type];
                const isSelected = selected === type;
                return (
                  <button
                    key={type}
                    onClick={() => onSelect(type)}
                    className={`flex flex-col items-start gap-2 p-4 rounded-xl border transition-all text-left ${
                      isSelected
                        ? 'border-[var(--db-accent)] bg-[var(--db-accent)]/8 shadow-sm shadow-[var(--db-accent)]/5'
                        : 'border-[var(--db-border)] bg-[var(--db-surface2)] hover:border-[var(--db-border2)] hover:bg-[var(--db-surface3)]'
                    }`}
                  >
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-lg"
                      style={{ backgroundColor: `${config.color}18` }}
                    >
                      {config.icon}
                    </div>
                    <div>
                      <div className="text-sm font-semibold">{config.label}</div>
                      <div className="text-[10px] text-[var(--db-text2)] mt-0.5 leading-tight">{config.description}</div>
                    </div>
                    {isSelected && (
                      <div className="w-full mt-1">
                        <div className="h-0.5 rounded-full w-full" style={{ backgroundColor: 'var(--db-accent)' }} />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
