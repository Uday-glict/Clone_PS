import React, { useMemo, useCallback, useEffect } from 'react';
import { useAssetManagement } from '../store/assetManagementStore';
import { AssetSidebar } from './AssetSidebar';
import { StorageSummaryCards } from './StorageSummaryCards';
import { BreadcrumbNavigation } from './BreadcrumbNavigation';
import { AssetSearchBar } from './AssetSearchBar';
import { AssetFilters } from './AssetFilters';
import { RootAssetsSection } from './RootAssetsSection';
import { FoldersSection } from './FoldersSection';
import { RootFolderAssetsSection } from './RootFolderAssetsSection';
import { AssetGrid } from './AssetGrid';
import { AssetList } from './AssetList';
import { RecentActivityPanel } from './RecentActivityPanel';
import { AssetPreviewDrawer } from './AssetPreviewDrawer';
import { CreateDriveModal } from './CreateDriveModal';
import { CreateFolderModal } from './CreateFolderModal';
import { UploadModal } from './UploadModal';
import { UpdateDriveModal } from './UpdateDriveModal';
import { UpdateFolderModal } from './UpdateFolderModal';
import { UpdateAssetModal } from './UpdateAssetModal';
import { DeleteConfirmModal } from './DeleteConfirmModal';
import {
  Plus, FolderPlus, Upload, Activity, ArrowLeft,
  LayoutGrid, List, ChevronLeft, ChevronRight, Loader2
} from 'lucide-react';

export const AssetDashboard: React.FC = () => {
  const {
    assets, folders, drives, currentDrive, currentFolder, currentRootFolder,
    selectedSidebarSection, selectedProductId, viewMode, setViewMode,
    searchQuery, filters, fetchAssetById, setPreviewAsset, showPreviewPanel, toggleShowPreviewPanel, refreshOverview,
    toggleShowCreateDriveModal, toggleShowCreateFolderModal,
    toggleShowUploadModal, setCurrentDrive, setCurrentFolder, setCurrentRootFolder,
    pagination, setPagination, fetchAssets, loading,
    fetchDrives, fetchFolders, sortBy, sortOrder, setSortBy, setSortOrder,
  } = useAssetManagement();

  const [showActivities, setShowActivities] = React.useState(false);
  const linkedId = React.useRef(new URLSearchParams(window.location.search).get('asset'));
  useEffect(() => {
    if (!linkedId.current || !/^[0-9a-f-]{36}$/i.test(linkedId.current)) return;
    let active = true;
    fetchAssetById(linkedId.current).then(asset => {
      if (!active) return;
      linkedId.current = null;
      setPreviewAsset(asset);
      if (!showPreviewPanel) toggleShowPreviewPanel();
    }).catch(() => { if (active) linkedId.current = null; });
    return () => { active = false; };
  }, [fetchAssetById, setPreviewAsset, showPreviewPanel, toggleShowPreviewPanel]);
  useEffect(() => { if (showPreviewPanel) setShowActivities(false); }, [showPreviewPanel]);

  useEffect(() => {
    fetchDrives();
  }, [fetchDrives]);

  useEffect(() => {
    if (currentDrive) {
      fetchFolders(currentDrive.id, currentFolder?.folder_id || null);
    }
  }, [currentDrive, currentFolder, fetchFolders]);

  useEffect(() => {
    if (currentDrive) {
      fetchAssets({
        driveId: currentDrive.id,
        folderId: currentFolder?.folder_id || undefined,
        page: pagination.page,
        limit: pagination.limit,
      });
    }
  }, [currentDrive, currentFolder, pagination.page, pagination.limit, searchQuery, filters, sortBy, sortOrder]);

  const filteredAssets = useMemo(() => {
    let result = assets;

    if (selectedSidebarSection === 'recycle-bin') {
      result = result.filter(a => a.isDeleted);
    } else {
      result = result.filter(a => !a.isDeleted);
      if (currentDrive) {
        result = result.filter(a => a.drive_id === currentDrive.id && a.folder_id === (currentFolder ? currentFolder.folder_id : null));
      } else if (selectedSidebarSection === 'product-assets') {
        if (selectedProductId) {
          const prodDrives = drives.filter(d => d.product_id === selectedProductId).map(d => d.id);
          result = result.filter(a => prodDrives.includes(a.drive_id));
        } else {
          const prodDrives = drives.filter(d => d.type === 'product').map(d => d.id);
          result = result.filter(a => prodDrives.includes(a.drive_id));
        }
      } else if (selectedSidebarSection === 'my-assets') {
        const personalDrives = drives.filter(d => d.type === 'personal').map(d => d.id);
        result = result.filter(a => personalDrives.includes(a.drive_id));
      }
    }

    if (filters.uploadedBy) {
      result = result.filter(a => a.created_by === filters.uploadedBy);
    }
    if (filters.dateRange) {
      const cutoffs: Record<string, number> = {
        today: 24 * 60 * 60 * 1000,
        '7days': 7 * 24 * 60 * 60 * 1000,
        '30days': 30 * 24 * 60 * 60 * 1000,
      };
      const cutoff = cutoffs[filters.dateRange];
      if (cutoff) {
        const now = Date.now();
        result = result.filter(a => now - new Date(a.created_date).getTime() <= cutoff);
      }
    }

    return result;
  }, [assets, selectedSidebarSection, currentDrive, currentFolder, selectedProductId, drives, filters]);

  const displayedAssets = useMemo(() => {
    if (currentDrive) return filteredAssets;
    if (['recent-assets', 'recycle-bin', 'shared-assets'].includes(selectedSidebarSection)) return filteredAssets;
    if (searchQuery.trim() || Object.values(filters).some(v => v !== null)) return filteredAssets;
    return [];
  }, [filteredAssets, currentDrive, selectedSidebarSection, searchQuery, filters]);

  const displayedFoldersAndDrives = useMemo(() => {
    if (currentDrive) {
      return folders.filter(f => f.drive_id === currentDrive.id && f.parent_folder_id === (currentFolder ? currentFolder.folder_id : null));
    }
    const toPseudoDrive = (d: Drive): any => ({
      folder_id: d.id, folder_name: d.name, name: d.name, drive_id: d.id, parent_folder_id: null,
      created_date: d.createdAt, modified_date: d.updatedAt, created_by: d.created_by,
      folder_description: d.description, folder_level: 0, order_no: 0, is_active: true,
      workspace_id: d.workspace_id, product_id: d.product_id || null, modified_by: null, id: `d-${d.id}`,
      parentFolderId: null, createdAt: d.createdAt, updatedAt: d.updatedAt, productId: d.productId,
    });
    if (selectedSidebarSection === 'product-assets') {
      const filteredDrives = selectedProductId
        ? drives.filter(d => d.type === 'product' && d.product_id === selectedProductId)
        : drives.filter(d => d.type === 'product');
      return filteredDrives.map(toPseudoDrive);
    }
    if (selectedSidebarSection === 'my-assets') {
      return drives.filter(d => d.type === 'personal').map(toPseudoDrive);
    }
    return [];
  }, [folders, drives, currentDrive, currentFolder, selectedSidebarSection, selectedProductId]);

  const handleBackToDashboard = () => {
    setCurrentDrive(null);
    setCurrentFolder(null);
    setCurrentRootFolder(null);
  };

  const hasSelectedWorkspace = !!currentDrive;

  const isRootView = !currentDrive &&
    selectedSidebarSection === 'root';

  const isFoldersView = !currentDrive &&
    selectedSidebarSection === 'folders' &&
    !currentRootFolder;

  const isRootFolderView = !currentDrive && !!currentRootFolder;

  const totalPages = pagination.totalPages;
  const currentPage = pagination.page;

  const goToPage = (page: number) => {
    setPagination({ ...pagination, page });
  };

  return (
    <div className="flex h-full w-full overflow-hidden bg-[var(--db-bg)] text-[var(--db-text)] rounded-xl border border-[var(--db-border)] shadow-2xl relative select-none">
      <AssetSidebar />

      <div className="flex-1 flex flex-col min-w-0 bg-[var(--db-bg)]">
        <div className="px-4 pt-3 pb-3 border-b border-[var(--db-border)] bg-[var(--db-surface)]/60 backdrop-blur-md shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-3 min-w-0">
              {hasSelectedWorkspace && (
                <button onClick={handleBackToDashboard}
                  className="p-1.5 rounded-lg border border-[var(--db-border)] text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)] transition-all flex items-center gap-1.5 text-xs shrink-0">
                  <ArrowLeft size={14} />
                  <span className="hidden sm:inline">Dashboard</span>
                </button>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg font-bold tracking-tight text-[var(--db-text)] truncate" style={{ fontFamily: 'Sora' }}>
                    {currentDrive ? currentDrive.name : 'Asset Library'}
                  </h2>
                  {currentDrive && (
                    <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded border shrink-0"
                      style={{
                        backgroundColor: currentDrive.type === 'product' ? 'var(--db-purple)/10' : 'var(--db-blue)/10',
                        color: currentDrive.type === 'product' ? 'var(--db-purple)' : 'var(--db-blue)',
                        borderColor: currentDrive.type === 'product' ? 'var(--db-purple)/15' : 'var(--db-blue)/15',
                      }}>
                      {currentDrive.type} drive
                    </span>
                  )}
                </div>
                <p className="text-xs text-[var(--db-text2)] mt-0.5 truncate">
                  {currentDrive
                    ? currentDrive.description || 'Browse and manage files in this drive.'
                    : 'Manage drives, organize folders, and upload assets.'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button onClick={toggleShowCreateDriveModal}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-[var(--db-border)] text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)] transition-all">
                <Plus size={13} />
                <span className="hidden sm:inline">Drive</span>
              </button>
              <button onClick={toggleShowCreateFolderModal}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-[var(--db-border)] text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)] transition-all">
                <FolderPlus size={13} />
                <span className="hidden sm:inline">Folder</span>
              </button>
              <button onClick={toggleShowUploadModal}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-all"
                style={{ backgroundColor: 'var(--db-accent)', color: 'var(--db-bg)' }}>
                <Upload size={13} />
                <span className="hidden sm:inline">Upload</span>
              </button>
            </div>
          </div>
          {isRootView && <StorageSummaryCards />}
        </div>

        <div className="px-6 py-3 border-b border-[var(--db-border)] bg-[var(--db-surface)]/30 flex flex-col md:flex-row md:items-center justify-between gap-3 shrink-0">
          <AssetSearchBar />
          <AssetFilters />
        </div>

        <div className="px-6 py-2 border-b border-[var(--db-border)] bg-[var(--db-surface)]/10 flex items-center justify-between gap-4 shrink-0">
          <BreadcrumbNavigation />
          <div className="flex items-center gap-2 shrink-0">
            {currentDrive && (
              <div className="flex items-center gap-1.5 bg-[var(--db-surface2)] border border-[var(--db-border)] rounded-lg px-2.5 py-1 text-xs text-[var(--db-text2)]">
                <span className="text-[var(--db-text3)] font-semibold uppercase text-[9px] tracking-wider">Sort</span>
                <select
                  value={`${sortBy}-${sortOrder}`}
                  onChange={(e) => {
                    const [by, order] = e.target.value.split('-');
                    setSortBy(by);
                    setSortOrder(order);
                  }}
                  className="bg-transparent border-none text-[var(--db-text)] outline-none cursor-pointer text-xs"
                >
                  <option value="createdDate-desc" className="bg-[var(--db-surface)]">Newest</option>
                  <option value="createdDate-asc" className="bg-[var(--db-surface)]">Oldest</option>
                  <option value="assetName-asc" className="bg-[var(--db-surface)]">Name A-Z</option>
                  <option value="assetName-desc" className="bg-[var(--db-surface)]">Name Z-A</option>
                  <option value="fileSize-desc" className="bg-[var(--db-surface)]">Largest</option>
                  <option value="fileSize-asc" className="bg-[var(--db-surface)]">Smallest</option>
                </select>
              </div>
            )}
            <button onClick={() => {
                if (showPreviewPanel) toggleShowPreviewPanel();
                if (!showActivities) refreshOverview();
                setShowActivities(!showActivities);
              }}
              className={`p-1.5 rounded-lg border transition-all text-xs flex items-center gap-1.5 ${
                showActivities
                  ? 'border-[var(--db-accent)] text-[var(--db-accent)] bg-[var(--db-accent)]/10'
                  : 'border-[var(--db-border)] text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)]'
              }`}
              title="Toggle activity log">
              <Activity size={14} />
              <span className="hidden sm:inline text-xs">Activity</span>
            </button>
            <div className="flex items-center gap-0.5 bg-[var(--db-surface2)] rounded-lg p-0.5 border border-[var(--db-border)]">
              <button onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-md transition-all ${
                  viewMode === 'grid' ? 'bg-[var(--db-accent)] text-[var(--db-bg)]' : 'text-[var(--db-text2)] hover:text-[var(--db-text)]'
                }`}>
                <LayoutGrid size={14} />
              </button>
              <button onClick={() => setViewMode('list')}
                className={`p-1.5 rounded-md transition-all ${
                  viewMode === 'list' ? 'bg-[var(--db-accent)] text-[var(--db-bg)]' : 'text-[var(--db-text2)] hover:text-[var(--db-text)]'
                }`}>
                <List size={14} />
              </button>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto bg-[var(--db-bg)]">
          {loading ? (
            <div className="flex items-center justify-center py-24 text-[var(--db-text3)]">
              <Loader2 size={24} className="animate-spin mr-2" />
              <span className="text-sm">Loading...</span>
            </div>
          ) : (
            <>
              {/* Root assets section (images / videos / documents) */}
              {isRootView && <RootAssetsSection />}

              {/* Root folders section */}
              {isFoldersView && <FoldersSection />}

              {/* Assets inside a selected root folder */}
              {isRootFolderView && <RootFolderAssetsSection />}

              {/* Drive / search / filter grid — only outside the root & folders sections */}
              {!isRootView && !isFoldersView && !isRootFolderView && (
                viewMode === 'grid' ? (
                  <AssetGrid folders={displayedFoldersAndDrives} assets={displayedAssets} />
                ) : (
                  <AssetList folders={displayedFoldersAndDrives} assets={displayedAssets} />
                )
              )}

              {/* Pagination */}
              {currentDrive && totalPages > 0 && (
                <div className="px-6 py-4 border-t border-[var(--db-border)] flex items-center justify-between text-xs">
                  <span className="text-[var(--db-text2)]">
                    Showing page {currentPage} of {totalPages} ({pagination.totalRecords} total)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => goToPage(currentPage - 1)}
                      disabled={currentPage <= 1}
                      className="p-1.5 rounded-lg border border-[var(--db-border)] text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)] disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                    >
                      <ChevronLeft size={14} />
                    </button>
                    <span className="font-semibold text-[var(--db-text)] px-1">{currentPage}</span>
                    <button
                      onClick={() => goToPage(currentPage + 1)}
                      disabled={currentPage >= totalPages}
                      className="p-1.5 rounded-lg border border-[var(--db-border)] text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)] disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                    >
                      <ChevronRight size={14} />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {showPreviewPanel && <AssetPreviewDrawer />}
      {showActivities && <RecentActivityPanel onClose={() => setShowActivities(false)} />}

      <CreateDriveModal />
      <CreateFolderModal />
      <UploadModal />
      <UpdateDriveModal />
      <UpdateFolderModal />
      <UpdateAssetModal />
      <DeleteConfirmModal />
    </div>
  );
};
