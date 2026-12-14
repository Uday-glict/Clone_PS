import React from 'react';
import DOMPurify from 'dompurify';
import { Monitor, Tablet, Smartphone, Maximize2 } from 'lucide-react';
import { useSharedComponents } from '../store/sharedComponentsStore';
import type { PreviewDevice } from '../types/shared-components.types';

const devices: { id: PreviewDevice; icon: React.ElementType; label: string; width: string }[] = [
  { id: 'desktop', icon: Monitor, label: 'Desktop', width: '100%' },
  { id: 'tablet', icon: Tablet, label: 'Tablet', width: '768px' },
  { id: 'mobile', icon: Smartphone, label: 'Mobile', width: '375px' },
];

export function PreviewTabs() {
  const { state, setPreviewDevice } = useSharedComponents();

  return (
    <div className="flex items-center gap-1 bg-[var(--db-surface2)] rounded-lg p-1 border border-[var(--db-border)]">
      {devices.map((device) => (
        <button
          key={device.id}
          onClick={() => setPreviewDevice(device.id)}
          className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
            state.previewDevice === device.id
              ? 'bg-[var(--db-accent)] text-[var(--db-bg)] shadow-sm'
              : 'text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface3)]'
          }`}
        >
          <device.icon size={14} />
          <span className="hidden sm:inline">{device.label}</span>
        </button>
      ))}
    </div>
  );
}

export function PreviewFrame({ children, device }: { children: React.ReactNode; device: PreviewDevice }) {
  const widths: Record<PreviewDevice, string> = {
    desktop: '100%',
    tablet: 'min(768px, 100%)',
    mobile: 'min(375px, 100%)',
  };

  return (
    <div className="flex justify-center w-full overflow-auto bg-[var(--db-bg)] rounded-lg border border-[var(--db-border)] p-4 min-h-[300px]">
      <div
        className="transition-all duration-300 ease-in-out"
        style={{
          width: widths[device],
          maxWidth: '100%',
        }}
      >
        <div
          className="bg-white text-black rounded-lg p-6 shadow-lg prose prose-sm max-w-none"
          dangerouslySetInnerHTML={{ __html: typeof children === 'string' ? children : '' }}
        />
      </div>
    </div>
  );
}

export function ComponentPreviewContent({ content }: { content: string }) {
  return (
    <div
      className="bg-white text-black rounded-lg p-6 shadow-lg prose prose-sm max-w-none"
      dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(content) }}
    />
  );
}
