import React from 'react';
import { AssetManagementProvider } from '@/modules/asset-management/store/assetManagementStore';
import { AssetDashboard } from '@/modules/asset-management/components/AssetDashboard';

export function AssetsModule() {
  return (
    <AssetManagementProvider>
      <div className="w-full h-full db-fade-in ">
        <AssetDashboard />
      </div>
    </AssetManagementProvider>
  );
}
export default AssetsModule;
