import { apiClient } from '@/services/apiClient';
import { useAuth } from '@/contexts/AuthContext';
import React, { createContext, useContext, useState, ReactNode, useCallback } from 'react';
import { Asset, AssetFolder, Drive, RecentActivity } from '../types/asset-management.types';
import { assetService } from '../../../services/assetService';
import { toast } from 'sonner';
import { handleApiError } from '../../../utils/errorHandler';

type LibraryOverview = {
  drives: number; folders: number; assets: number; bytes: number; recent: number;
  activity: RecentActivity[];
};

export type SidebarSection = 'root' | 'folders' | 'product-assets' | 'my-assets' | 'shared-assets' | 'recent-assets' | 'recycle-bin';

interface AssetFilters {
  productId: string | null;
  type: string | null;
  uploadedBy: string | null;
  dateRange: string | null;
}

interface AssetManagementContextType {
  drives: Drive[];
  folders: AssetFolder[];
  rootFolders: AssetFolder[];
  assets: Asset[];
  rootAssets: Asset[];
  overview?: LibraryOverview;
  overviewError: boolean;
  refreshOverview: () => void;
  recentActivities: RecentActivity[];
  currentDrive: Drive | null;
  currentFolder: AssetFolder | null;
  currentRootFolder: AssetFolder | null;
  rootFolderAssets: Asset[];
  rootFolderAssetsLoading: boolean;
  rootFolderAssetsError: string;
  selectedSidebarSection: SidebarSection;
  selectedProductId: string | null;
  breadcrumbs: Array<{ id: string; name: string }>;
  selectedAssets: string[];
  viewMode: 'grid' | 'list';
  showUploadModal: boolean;
  showCreateDriveModal: boolean;
  showCreateFolderModal: boolean;
  showPreviewPanel: boolean;
  showDeleteConfirmModal: boolean;
  showUpdateDriveModal: boolean;
  showUpdateFolderModal: boolean;
  showUpdateAssetModal: boolean;
  deleteTarget: { type: 'drive' | 'folder' | 'asset'; id: string; name: string } | null;
  updateTarget: Drive | AssetFolder | Asset | null;
  previewAsset: Asset | null;
  searchQuery: string;
  filters: AssetFilters;
  loading: boolean;
  foldersLoading: boolean;
  rootAssetsLoading: boolean;
  rootFoldersLoading: boolean;
  rootAssetsError: string;
  rootFoldersError: string;
  pagination: { page: number; limit: number; totalRecords: number; totalPages: number; };
  workspaceId: string;
  setDrives: (drives: Drive[]) => void;
  setFolders: (folders: AssetFolder[]) => void;
  setAssets: (assets: Asset[]) => void;
  setCurrentDrive: (drive: Drive | null) => void;
  setCurrentFolder: (folder: AssetFolder | null) => void;
  setCurrentRootFolder: (folder: AssetFolder | null) => void;
  fetchRootFolderAssets: (folderId: string) => Promise<void>;
  setSelectedSidebarSection: (section: SidebarSection) => void;
  setSelectedProductId: (productId: string | null) => void;
  toggleAssetSelection: (assetId: string) => void;
  clearSelection: () => void;
  setViewMode: (mode: 'grid' | 'list') => void;
  toggleShowUploadModal: () => void;
  toggleShowCreateDriveModal: () => void;
  toggleShowCreateFolderModal: () => void;
  toggleShowPreviewPanel: () => void;
  toggleShowDeleteConfirmModal: () => void;
  toggleShowUpdateDriveModal: () => void;
  toggleShowUpdateFolderModal: () => void;
  toggleShowUpdateAssetModal: () => void;
  setDeleteTarget: (target: { type: 'drive' | 'folder' | 'asset'; id: string; name: string } | null) => void;
  setUpdateTarget: (target: Drive | AssetFolder | Asset | null) => void;
  setPreviewAsset: (asset: Asset | null) => void;
  setSearchQuery: (query: string) => void;
  setFilters: React.Dispatch<React.SetStateAction<AssetFilters>>;
  setPagination: (p: { page: number; limit: number; totalRecords: number; totalPages: number }) => void;
  setLoading: (l: boolean) => void;
  sortBy: string;
  sortOrder: string;
  setSortBy: (s: string) => void;
  setSortOrder: (s: string) => void;
  toggleDriveExpansion: (driveId: string) => void;
  fetchDrives: () => Promise<void>;
  fetchFolders: (driveId: string, parentFolderId?: string | null) => Promise<void>;
  fetchAssets: (params?: { driveId?: string; folderId?: string; page?: number; limit?: number }) => Promise<void>;
  fetchRootAssets: () => Promise<void>;
  fetchRootFolders: () => Promise<void>;
  createDrive: (name: string, description: string, driveIcon?: string | null) => Promise<void>;
  createFolder: (name: string, targetDriveId?: string | null, targetFolderId?: string | null, folderDescription?: string | null) => Promise<string | undefined>;
  uploadFiles: (formData: FormData, onProgress?: (percent: number) => void) => Promise<any>;
  refreshAfterUpload: (target?: { location?: 'root' | 'drive' | 'folder'; driveId?: string | null; folderId?: string | null; parentFolderId?: string | null }) => Promise<void>;
  downloadAsset: (asset: Asset) => Promise<void>;
  fetchDriveById: (id: string) => Promise<Drive>;
  fetchFolderById: (id: string) => Promise<AssetFolder>;
  fetchAssetById: (id: string) => Promise<Asset>;
  deleteDrive: (id: string) => Promise<void>;
  deleteFolder: (id: string) => Promise<void>;
  deleteAsset: (id: string) => Promise<void>;
  updateDrive: (id: string, data: { driveName: string; driveDescription?: string | null }) => Promise<void>;
  updateFolder: (id: string, data: { folderName: string; folderDescription?: string | null }) => Promise<void>;
  updateAsset: (id: string, data: { assetName: string; assetDescription?: string | null }) => Promise<void>;
}

const AssetManagementContext = createContext<AssetManagementContextType | undefined>(undefined);

// Reads a field by either camelCase (live API) or snake_case (raw SP) key so
// mapped records stay correct no matter which shape the backend returns.
const pick = <T,>(obj: Record<string, unknown> | null | undefined, ...keys: string[]): T => {
  if (!obj) return undefined as unknown as T;
  for (const key of keys) {
    const value = obj[key];
    if (value !== undefined && value !== null) return value as T;
  }
  return undefined as unknown as T;
};

const mapDrive = (d: any): Drive => {
  const driveId = pick<string>(d, 'drive_id', 'driveId', 'id');
  const driveName = pick<string>(d, 'drive_name', 'driveName', 'name');
  const driveDescription = pick<string | null>(d, 'drive_description', 'driveDescription', 'description') ?? null;
  const driveIcon = pick<string | null>(d, 'drive_icon', 'driveIcon', 'icon') ?? null;
  const workspaceId = pick<string>(d, 'workspace_id', 'workspaceId');
  const productId = pick<string | null>(d, 'product_id', 'productId') ?? null;
  const createdBy = pick<string>(d, 'created_by', 'createdBy');
  const createdDate = pick<string>(d, 'created_date', 'createdDate', 'createdAt');
  const modifiedBy = pick<string | null>(d, 'modified_by', 'modifiedBy') ?? null;
  const modifiedDate = pick<string>(d, 'modified_date', 'modifiedDate', 'updatedAt');
  const orderNo = pick<number>(d, 'order_no', 'orderNo');
  const isActive = pick<boolean>(d, 'is_active', 'isActive');
  const assetCount = pick<number>(d, 'asset_count', 'assetCount');
  const folderCount = pick<number>(d, 'folder_count', 'folderCount');
  return {
    ...d,
    id: driveId,
    drive_id: driveId,
    name: driveName,
    drive_name: driveName,
    description: driveDescription,
    drive_description: driveDescription,
    drive_icon: driveIcon,
    workspace_id: workspaceId,
    product_id: productId,
    productId,
    created_by: createdBy,
    created_date: createdDate,
    createdAt: createdDate,
    modified_by: modifiedBy,
    modified_date: modifiedDate,
    updatedAt: modifiedDate || createdDate,
    order_no: orderNo,
    is_active: isActive,
    asset_count: assetCount,
    folder_count: folderCount,
    type: productId ? 'product' : 'personal',
    isExpanded: true,
  };
};

const mapFolder = (f: any): AssetFolder => {
  const folderId = pick<string>(f, 'folder_id', 'folderId', 'id');
  const folderName = pick<string>(f, 'folder_name', 'folderName', 'name');
  const folderDescription = pick<string | null>(f, 'folder_description', 'folderDescription', 'description') ?? null;
  const parentFolderId = pick<string | null>(f, 'parent_folder_id', 'parentFolderId') ?? null;
  const driveId = pick<string>(f, 'drive_id', 'driveId');
  const workspaceId = pick<string>(f, 'workspace_id', 'workspaceId');
  const productId = pick<string | null>(f, 'product_id', 'productId') ?? null;
  const folderLevel = pick<number>(f, 'folder_level', 'folderLevel') ?? 0;
  const orderNo = pick<number>(f, 'order_no', 'orderNo') ?? 0;
  const isActive = pick<boolean>(f, 'is_active', 'isActive');
  const createdBy = pick<string>(f, 'created_by', 'createdBy');
  const createdDate = pick<string>(f, 'created_date', 'createdDate', 'createdAt');
  const modifiedBy = pick<string | null>(f, 'modified_by', 'modifiedBy') ?? null;
  const modifiedDate = pick<string>(f, 'modified_date', 'modifiedDate', 'updatedAt');
  const childFolderCount = pick<number>(f, 'child_folder_count', 'childFolderCount');
  const assetCount = pick<number>(f, 'asset_count', 'assetCount');
  return {
    ...f,
    id: folderId,
    folder_id: folderId,
    name: folderName,
    folder_name: folderName,
    folder_description: folderDescription,
    parent_folder_id: parentFolderId,
    parentFolderId,
    drive_id: driveId,
    driveId,
    folderId,
    workspace_id: workspaceId,
    product_id: productId,
    productId,
    folder_level: folderLevel,
    order_no: orderNo,
    is_active: isActive,
    created_by: createdBy,
    created_date: createdDate,
    createdAt: createdDate,
    modified_by: modifiedBy,
    modified_date: modifiedDate,
    updatedAt: modifiedDate || createdDate,
    child_folder_count: childFolderCount,
    asset_count: assetCount,
  };
};

const BACKEND_TYPE_TO_UI: Record<string, Asset['type']> = {
  image: 'image',
  video: 'video',
  audio: 'audio',
  document: 'other',
  text: 'other',
  other: 'other',
};

const UI_TYPE_TO_BACKEND: Record<string, string> = {
  image: 'image',
  video: 'video',
  audio: 'audio',
  pdf: 'document',
  docx: 'document',
  xlsx: 'document',
  zip: 'other',
  other: 'other',
};

const mapAsset = (a: any): Asset => {
  const originalFileName = pick<string>(a, 'original_file_name', 'originalFileName', 'fileName') || '';
  const ext = originalFileName.split('.').pop()?.toLowerCase() || '';
  let assetType: Asset['type'] = 'other';
  if (['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'bmp', 'tiff'].includes(ext)) assetType = 'image';
  else if (['mp4', 'mov', 'webm', 'ogg', 'avi', 'mkv', 'wmv', 'flv'].includes(ext)) assetType = 'video';
  else if (ext === 'pdf') assetType = 'pdf';
  else if (['docx', 'doc'].includes(ext)) assetType = 'docx';
  else if (['xlsx', 'xls'].includes(ext)) assetType = 'xlsx';
  else if (ext === 'zip') assetType = 'zip';
  else if (['mp3', 'wav', 'aac', 'flac', 'ogg'].includes(ext)) assetType = 'audio';
  const assetId = pick<string>(a, 'asset_id', 'assetId', 'id');
  const assetName = pick<string>(a, 'asset_name', 'assetName', 'name');
  const assetDescription = pick<string | null>(a, 'asset_description', 'assetDescription', 'description') ?? null;
  const assetTypeBackend = pick<string>(a, 'asset_type', 'assetType');
  const mimeType = pick<string>(a, 'mime_type', 'mimeType');
  const fileExtension = pick<string | null>(a, 'file_extension', 'fileExtension', 'extension') ?? null;
  const fileSize = pick<number>(a, 'file_size', 'fileSize', 'size');
  const storagePath = pick<string>(a, 'storage_path', 'storagePath');
  const fileUrl = pick<string | null>(a, 'file_url', 'fileUrl', 'url') ?? null;
  const thumbnailPath = pick<string | null>(a, 'thumbnail_path', 'thumbnailPath', 'thumbnailUrl') ?? null;
  const workspaceId = pick<string>(a, 'workspace_id', 'workspaceId');
  const productId = pick<string | null>(a, 'product_id', 'productId') ?? null;
  const driveId = pick<string>(a, 'drive_id', 'driveId');
  const folderId = pick<string | null>(a, 'folder_id', 'folderId') ?? null;
  const isActive = pick<boolean>(a, 'is_active', 'isActive');
  const createdBy = pick<string>(a, 'created_by', 'createdBy');
  const createdDate = pick<string>(a, 'created_date', 'createdDate', 'createdAt');
  const modifiedBy = pick<string | null>(a, 'modified_by', 'modifiedBy') ?? null;
  const modifiedDate = pick<string>(a, 'modified_date', 'modifiedDate', 'updatedAt');
  const metadata = pick<{ tags?: string[] }>(a, 'metadata') || {};
  return {
    ...a,
    id: assetId,
    asset_id: assetId,
    name: assetName || originalFileName,
    asset_name: assetName || originalFileName,
    asset_description: assetDescription,
    type: BACKEND_TYPE_TO_UI[assetTypeBackend] || assetType,
    asset_type: assetTypeBackend || assetType,
    mime_type: mimeType,
    file_extension: fileExtension,
    size: fileSize,
    file_size: fileSize,
    storage_path: storagePath,
    url: fileUrl,
    file_url: fileUrl,
    thumbnailUrl: thumbnailPath,
    thumbnail_path: thumbnailPath,
    workspace_id: workspaceId,
    product_id: productId,
    drive_id: driveId,
    driveId,
    folder_id: folderId,
    folderId,
    parentFolderId: folderId,
    original_file_name: originalFileName,
    is_active: isActive,
    created_by: createdBy,
    created_date: createdDate,
    createdAt: createdDate,
    modified_by: modifiedBy,
    modified_date: modifiedDate,
    updatedAt: modifiedDate || createdDate,
    version: 1,
    tags: metadata.tags || [],
  };
};

export const AssetManagementProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  return user?.id ? <AccountLibrary key={user.id} loggedUserId={user.id}>{children}</AccountLibrary> : null;
};

function AccountLibrary({children, loggedUserId}: {children: ReactNode; loggedUserId: string}) {
  const selectionKey = "asset-product:" + loggedUserId;
  const [drives, setDrives] = useState<Drive[]>([]);
  const [folders, setFolders] = useState<AssetFolder[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [rootAssets, setRootAssets] = useState<Asset[]>([]);
  const [rootFolders, setRootFolders] = useState<AssetFolder[]>([]);


  const [currentDrive, setCurrentDriveInner] = useState<Drive | null>(null);
  const [currentFolder, setCurrentFolderInner] = useState<AssetFolder | null>(null);
  const [currentRootFolder, setCurrentRootFolderInner] = useState<AssetFolder | null>(null);
  const [rootFolderAssets, setRootFolderAssets] = useState<Asset[]>([]);
  const [rootFolderAssetsLoading, setRootFolderAssetsLoading] = useState(false);
  const [rootFolderAssetsError, setRootFolderAssetsError] = useState('');
  const [selectedSidebarSection, setSelectedSidebarSection] = useState<SidebarSection>('root');
  // Product ID is read dynamically from Local Storage (same key used by Manage Docs)
  // so assets, drives and folders inherit the currently selected product.
  const [selectedProductId, setSelectedProductIdState] = useState<string | null>(() =>
    localStorage.getItem(selectionKey)
  );

  const [selectedAssets, setSelectedAssets] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showCreateDriveModal, setShowCreateDriveModal] = useState(false);
  const [showCreateFolderModal, setShowCreateFolderModal] = useState(false);
  const [showPreviewPanel, setShowPreviewPanel] = useState(false);
  const [showDeleteConfirmModal, setShowDeleteConfirmModal] = useState(false);
  const [showUpdateDriveModal, setShowUpdateDriveModal] = useState(false);
  const [showUpdateFolderModal, setShowUpdateFolderModal] = useState(false);
  const [showUpdateAssetModal, setShowUpdateAssetModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ type: 'drive' | 'folder' | 'asset'; id: string; name: string } | null>(null);
  const [updateTarget, setUpdateTarget] = useState<Drive | AssetFolder | Asset | null>(null);
  const [previewAsset, setPreviewAsset] = useState<Asset | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filters, setFilters] = useState<AssetFilters>({ productId: null, type: null, uploadedBy: null, dateRange: null });
  const [loading, setLoading] = useState(false);
  const [foldersLoading, setFoldersLoading] = useState(false);
  const [rootAssetsLoading, setRootAssetsLoading] = useState(false);
  const [rootFoldersLoading, setRootFoldersLoading] = useState(false);
  const [rootAssetsError, setRootAssetsError] = useState('');
  const [rootFoldersError, setRootFoldersError] = useState('');
  const [pagination, setPagination] = useState({ page: 1, limit: 20, totalRecords: 0, totalPages: 0 });
  const [sortBy, setSortBy] = useState<string>('createdDate');
  const [sortOrder, setSortOrder] = useState<string>('desc');

  const workspaceId = localStorage.getItem('workspace_id') || '00000000-0000-0000-0000-000000000000';

  const [overview, setOverview] = useState<LibraryOverview>();
  const [overviewError, setOverviewError] = useState(false);
  const [revision, refreshOverview] = React.useReducer((value:number) => value + 1, 0);
  React.useEffect(() => {
    const controller = new AbortController();
    apiClient.get<unknown,LibraryOverview>('/assets/overview', { params: {workspaceId}, signal: controller.signal })
      .then(data => {
        if (!controller.signal.aborted) { setOverview(data); setOverviewError(false); }
      })
      .catch(() => { if (!controller.signal.aborted) setOverviewError(true); });
    return () => controller.abort();
  }, [loggedUserId, workspaceId, revision]);
  const recentActivities = overview?.activity ?? [];

  // Reset to page 1 whenever the active drive/folder scope changes so pagination
  // never carries a page number from a previous location.
  const setCurrentDrive = useCallback((drive: Drive | null) => {
    setCurrentDriveInner(drive);
    setCurrentFolderInner(null);
    setPagination(prev => ({ ...prev, page: 1 }));
  }, []);

  const setCurrentFolder = useCallback((folder: AssetFolder | null) => {
    setCurrentFolderInner(folder);
    setPagination(prev => ({ ...prev, page: 1 }));
  }, []);

  const setCurrentRootFolder = useCallback((folder: AssetFolder | null) => {
    setCurrentRootFolderInner(folder);
    setRootFolderAssets([]);
    setPagination(prev => ({ ...prev, page: 1 }));
  }, []);

  const setSelectedProductId = useCallback((productId: string | null) => {
    setSelectedProductIdState(productId);
    if (productId) {
      localStorage.setItem(selectionKey, productId);
    } else {
      localStorage.removeItem(selectionKey);
    }
  }, []);

  const toggleAssetSelection = useCallback((assetId: string) => {
    setSelectedAssets(prev => prev.includes(assetId) ? prev.filter(id => id !== assetId) : [...prev, assetId]);
  }, []);

  const clearSelection = useCallback(() => setSelectedAssets([]), []);

  const toggleShowUploadModal = useCallback(() => setShowUploadModal(p => !p), []);
  const toggleShowCreateDriveModal = useCallback(() => setShowCreateDriveModal(p => !p), []);
  const toggleShowCreateFolderModal = useCallback(() => setShowCreateFolderModal(p => !p), []);
  const toggleShowPreviewPanel = useCallback(() => setShowPreviewPanel(p => !p), []);
  const toggleShowDeleteConfirmModal = useCallback(() => setShowDeleteConfirmModal(p => !p), []);
  const toggleShowUpdateDriveModal = useCallback(() => setShowUpdateDriveModal(p => !p), []);
  const toggleShowUpdateFolderModal = useCallback(() => setShowUpdateFolderModal(p => !p), []);
  const toggleShowUpdateAssetModal = useCallback(() => setShowUpdateAssetModal(p => !p), []);

  const toggleDriveExpansion = useCallback((driveId: string) => {
    setDrives(prev => prev.map(d => d.id === driveId ? { ...d, isExpanded: !d.isExpanded } : d));
  }, []);

  const fetchDrives = useCallback(async () => {
    setLoading(true);
    try {
      const res: any = await assetService.getDrives({ workspaceId, page: 1, limit: 100 });
      const items = (res?.items || res?.data?.items || []);
      setDrives(items.map(mapDrive));
    } catch (err: any) {
      console.error('Failed to fetch drives', err);
      handleApiError(err);
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  const fetchFolders = useCallback(async (driveId: string, parentFolderId?: string | null) => {
    setFoldersLoading(true);
    try {
      const res: any = await assetService.getFolders(driveId, {
        workspaceId,
        parentFolderId: parentFolderId ?? null,
        page: 1,
        limit: 100,
      });
      const items = (res?.items || res?.data?.items || []);
      setFolders(prev => {
        const incoming = items.map(mapFolder);
        const merged = new Map<string, AssetFolder>();
        prev.forEach(f => merged.set(f.folder_id, f));
        incoming.forEach(f => merged.set(f.folder_id, f));
        return Array.from(merged.values());
      });
    } catch (err: any) {
      console.error('Failed to fetch folders', err);
      handleApiError(err);
    } finally {
      setFoldersLoading(false);
    }
  }, [workspaceId]);

  const fetchAssets = useCallback(async (params?: { driveId?: string; folderId?: string; page?: number; limit?: number }) => {
    setLoading(true);
    try {
      const queryParams: any = { workspaceId, page: params?.page || pagination.page, limit: params?.limit || pagination.limit };
      if (params?.driveId) queryParams.driveId = params.driveId;
      if (params?.folderId) queryParams.folderId = params.folderId;
      if (searchQuery) queryParams.search = searchQuery;
      if (filters.type) queryParams.assetType = UI_TYPE_TO_BACKEND[filters.type] || filters.type;
      queryParams.sortBy = sortBy;
      queryParams.sortOrder = sortOrder;
      const res: any = await assetService.getAssets(queryParams);
      const data = res?.data || res || { items: [], pagination: { page: 1, limit: 20, totalRecords: 0, totalPages: 0 } };
      setAssets((data.items || []).map(mapAsset));
      if (data.pagination) setPagination(data.pagination);
    } catch (err: any) {
      console.error('Failed to fetch assets', err);
      handleApiError(err);
    } finally {
      setLoading(false);
    }
  }, [workspaceId, searchQuery, filters, pagination.page, pagination.limit, sortBy, sortOrder]);

  const fetchRootAssets = useCallback(async () => {
    setRootAssetsLoading(true);
    setRootAssetsError('');
    try {
      const res: any = await assetService.getRootAssets({
        workspaceId,
        sortBy: 'createdDate',
        sortOrder: 'desc',
        page: 1,
        limit: 100,
      });
      const data = res?.data || res || { items: [] };
      setRootAssets((data.items || []).map(mapAsset));
    } catch (err: any) {
      console.error('Failed to fetch root assets', err);
      setRootAssetsError(handleApiError(err, false));
    } finally {
      setRootAssetsLoading(false);
    }
  }, [workspaceId]);

  const fetchRootFolders = useCallback(async () => {
    setRootFoldersLoading(true);
    setRootFoldersError('');
    try {
      const res: any = await assetService.getRootFolders({
        workspaceId,
        sortBy: 'folderName',
        sortOrder: 'asc',
        page: 1,
        limit: 100,
      });
      const data = res?.data || res || { items: [] };
      setRootFolders((data.items || []).map(mapFolder));
    } catch (err: any) {
      console.error('Failed to fetch root folders', err);
      setRootFoldersError(handleApiError(err, false));
    } finally {
      setRootFoldersLoading(false);
    }
  }, [workspaceId]);

  // Assets contained within a specific ROOT folder (drive_id NULL + folder_id).
  const fetchRootFolderAssets = useCallback(async (folderId: string) => {
    setRootFolderAssetsLoading(true);
    setRootFolderAssetsError('');
    try {
      const queryParams: any = { workspaceId, folderId, sortBy: 'createdDate', sortOrder: 'desc', page: 1, limit: 100 };
      const res: any = await assetService.getAssets(queryParams);
      const data = res?.data || res || { items: [] };
      setRootFolderAssets((data.items || []).map(mapAsset));
    } catch (err: any) {
      console.error('Failed to fetch root folder assets', err);
      setRootFolderAssetsError(handleApiError(err, false));
    } finally {
      setRootFolderAssetsLoading(false);
    }
  }, [workspaceId]);

  // ── Get by ID (load latest before editing / previewing) ──
  const fetchDriveById = useCallback(async (id: string) => {
    const res: any = await assetService.getDriveById(id);
    return mapDrive(res?.data || res);
  }, []);

  const fetchFolderById = useCallback(async (id: string) => {
    const res: any = await assetService.getFolderById(id);
    return mapFolder(res?.data || res);
  }, []);

  const fetchAssetById = useCallback(async (id: string) => {
    const res: any = await assetService.getAssetById(id);
    return mapAsset(res?.data || res);
  }, []);

  // ── Mutations ──
  // Logged-in user id is read dynamically from Local Storage (key set by AuthContext
  // on sign-in/sign-up, same one used across the app e.g. Manage Docs / Products).


  const createDrive = useCallback(async (name: string, description: string, driveIcon?: string | null) => {
    setLoading(true);
    try {
      await assetService.createDrive({
        workspaceId,
        productId: selectedProductId,
        driveName: name,
        driveDescription: description,
        driveIcon: driveIcon || null,
        createdBy: loggedUserId,
      });
      refreshOverview();
      toast.success('Drive created successfully');
      await fetchDrives();
    } catch (err: any) {
      console.error('Failed to create drive', err);
      handleApiError(err);
    } finally {
      setLoading(false);
    }
  }, [workspaceId, selectedProductId, loggedUserId, fetchDrives]);

  const createFolder = useCallback(async (name: string, targetDriveId?: string | null, targetFolderId?: string | null, folderDescription?: string | null) => {
    setLoading(true);
    try {
      const driveId = targetDriveId !== undefined ? targetDriveId : currentDrive?.id;
      const parentId = targetFolderId !== undefined ? targetFolderId : (currentFolder?.id || null);
      const created: any = await assetService.createFolder({
        workspaceId,
        productId: selectedProductId,
        driveId: driveId || null,
        parentFolderId: parentId,
        folderName: name,
        folderDescription: folderDescription || null,
        createdBy: loggedUserId,
      });
      refreshOverview();
      toast.success('Folder created successfully');
      if (driveId) {
        await fetchFolders(driveId, parentId);
      } else {
        await fetchRootFolders();
      }
      return created?.folder_id ?? created?.folderId ?? created?.id;
    } catch (err: any) {
      console.error('Failed to create folder', err);
      handleApiError(err);
    } finally {
      setLoading(false);
    }
  }, [workspaceId, selectedProductId, loggedUserId, currentDrive, currentFolder, fetchFolders, fetchRootFolders]);

  const uploadFiles = useCallback(async (
    formData: FormData,
    onProgress?: (percent: number) => void
  ) => {
    setLoading(true);
    try {
      formData.append('workspaceId', workspaceId);
      formData.append('createdBy', loggedUserId);
      return await assetService.uploadAsset(formData, onProgress);
    } catch (err: any) {
      console.error('Failed to upload', err);
      const message = handleApiError(err, false);
      throw new Error(message);
    } finally {
      setLoading(false);
    }
  }, [workspaceId, loggedUserId]);

  const refreshAfterUpload = useCallback(async (target?: {
    location?: 'root' | 'drive' | 'folder';
    driveId?: string | null;
    folderId?: string | null;
    parentFolderId?: string | null;
  }) => {
    refreshOverview();
    if (target?.location === 'drive' && target.driveId) {
      await fetchAssets({ driveId: target.driveId, folderId: target.folderId || undefined });
      await fetchDrives();
      await fetchFolders(target.driveId, target.parentFolderId || null);
      return;
    }
    if (target?.location === 'folder' && target.folderId) {
      await fetchAssets({ folderId: target.folderId });
      await fetchRootFolders();
      // Keep the open root-folder asset grid in sync when available.
      if (currentRootFolder?.folder_id === target.folderId) {
        await fetchRootFolderAssets(target.folderId);
      }
      return;
    }
    await fetchRootAssets();
  }, [fetchAssets, fetchDrives, fetchFolders, fetchRootAssets, fetchRootFolders, fetchRootFolderAssets, currentRootFolder]);

  const downloadAsset = useCallback(async (asset: Asset) => {
    try {
      const token = localStorage.getItem('auth_token');
      const res = await fetch(assetService.getDownloadUrl(asset.id), {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.message || 'Download failed');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = asset.original_file_name || asset.name || 'download';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success('Download started');
    } catch (err: any) {
      console.error('Failed to download asset', err);
      handleApiError(err);
      throw err;
    }
  }, []);

  const deleteDrive = useCallback(async (id: string) => {
    setLoading(true);
    try {
      await assetService.deleteDrive(id, { modifiedBy: loggedUserId });
      refreshOverview();
      toast.success('Drive deleted successfully');
      setCurrentDrive(null);
      setFolders(prev => prev.filter(f => f.drive_id !== id));
      await fetchDrives();
    } catch (err: any) {
      console.error('Failed to delete drive', err);
      handleApiError(err);
    } finally {
      setLoading(false);
    }
  }, [loggedUserId, fetchDrives, setCurrentDrive]);

  const deleteFolder = useCallback(async (id: string) => {
    setLoading(true);
    try {
      await assetService.deleteFolder(id, { modifiedBy: loggedUserId });
      refreshOverview();
      toast.success('Folder deleted successfully');
      setFolders(prev => prev.filter(f => f.folder_id !== id && f.parent_folder_id !== id));
      setRootFolders(prev => prev.filter(f => f.folder_id !== id && f.parent_folder_id !== id));
      if (currentDrive) await fetchFolders(currentDrive.id, currentFolder?.parent_folder_id || null);
    } catch (err: any) {
      console.error('Failed to delete folder', err);
      handleApiError(err);
    } finally {
      setLoading(false);
    }
  }, [loggedUserId, currentDrive, currentFolder, fetchFolders]);

  const deleteAsset = useCallback(async (id: string) => {
    setLoading(true);
    try {
      await assetService.deleteAsset(id, { modifiedBy: loggedUserId });
      refreshOverview();
      toast.success('Asset deleted successfully');
      setAssets(prev => prev.filter(a => a.id !== id));
      setRootAssets(prev => prev.filter(a => a.id !== id));
      setRootFolderAssets(prev => prev.filter(a => a.id !== id));
    } catch (err: any) {
      console.error('Failed to delete asset', err);
      handleApiError(err);
    } finally {
      setLoading(false);
    }
  }, [loggedUserId]);

  const updateDrive = useCallback(async (id: string, data: { driveName: string; driveDescription?: string | null }) => {
    setLoading(true);
    try {
      const res: any = await assetService.updateDrive(id, { ...data, modifiedBy: loggedUserId });
      const updated = mapDrive(res?.data || res);
      setDrives(prev => prev.map(d => d.id === id ? updated : d));
      setCurrentDrive(prev => prev && prev.id === id ? updated : prev);
      refreshOverview();
      toast.success('Drive updated successfully');
    } catch (err: any) {
      console.error('Failed to update drive', err);
      handleApiError(err);
    } finally {
      setLoading(false);
    }
  }, [loggedUserId, setCurrentDrive]);

  const updateFolder = useCallback(async (id: string, data: { folderName: string; folderDescription?: string | null }) => {
    setLoading(true);
    try {
      const res: any = await assetService.updateFolder(id, { ...data, modifiedBy: loggedUserId });
      const updated = mapFolder(res?.data || res);
      setFolders(prev => prev.map(f => f.folder_id === id ? updated : f));
      setRootFolders(prev => prev.map(f => f.folder_id === id ? updated : f));
      if (currentDrive) await fetchFolders(currentDrive.id, currentFolder?.parent_folder_id || null);
      refreshOverview();
      toast.success('Folder updated successfully');
    } catch (err: any) {
      console.error('Failed to update folder', err);
      handleApiError(err);
    } finally {
      setLoading(false);
    }
  }, [loggedUserId, currentDrive, currentFolder, fetchFolders]);

  const updateAsset = useCallback(async (id: string, data: { assetName: string; assetDescription?: string | null }) => {
    setLoading(true);
    try {
      const res: any = await assetService.updateAsset(id, { ...data, modifiedBy: loggedUserId });
      const updated = mapAsset(res?.data || res);
      setAssets(prev => prev.map(a => a.id === id ? updated : a));
      setRootAssets(prev => prev.map(a => a.id === id ? updated : a));
      setRootFolderAssets(prev => prev.map(a => a.id === id ? updated : a));
      refreshOverview();
      toast.success('Asset updated successfully');
    } catch (err: any) {
      console.error('Failed to update asset', err);
      handleApiError(err);
    } finally {
      setLoading(false);
    }
  }, [loggedUserId]);

  const breadcrumbs = React.useMemo(() => {
    const list: Array<{ id: string; name: string }> = [];
    if (!currentDrive) return list;
    list.push({ id: `drive-${currentDrive.id}`, name: currentDrive.name });
    if (currentFolder) {
      const trail: AssetFolder[] = [];
      let temp: AssetFolder | undefined = currentFolder;
      while (temp) {
        trail.push(temp);
        const pid = temp.parent_folder_id;
        temp = pid ? folders.find(f => f.folder_id === pid) : undefined;
      }
      trail.reverse().forEach(f => list.push({ id: f.id, name: f.name }));
    }
    return list;
  }, [currentDrive, currentFolder, folders]);

  return (
    <AssetManagementContext.Provider
      value={{
        drives, folders, rootFolders, assets, rootAssets, recentActivities, overview, overviewError, refreshOverview,
        currentDrive, currentFolder, currentRootFolder,
        rootFolderAssets, rootFolderAssetsLoading, rootFolderAssetsError,
        selectedSidebarSection, selectedProductId,
        breadcrumbs, selectedAssets, viewMode,
        showUploadModal, showCreateDriveModal, showCreateFolderModal,
        showPreviewPanel, showDeleteConfirmModal,
        showUpdateDriveModal, showUpdateFolderModal, showUpdateAssetModal,
        deleteTarget, updateTarget, previewAsset, searchQuery, filters,
        loading, pagination, workspaceId, foldersLoading, rootAssetsLoading, rootFoldersLoading,
        rootAssetsError, rootFoldersError,
        setDrives, setFolders, setAssets,
        setCurrentDrive, setCurrentFolder, setCurrentRootFolder, fetchRootFolderAssets,
        setSelectedSidebarSection, setSelectedProductId,
        toggleAssetSelection, clearSelection, setViewMode,
        toggleShowUploadModal, toggleShowCreateDriveModal, toggleShowCreateFolderModal,
        toggleShowPreviewPanel, toggleShowDeleteConfirmModal,
        toggleShowUpdateDriveModal, toggleShowUpdateFolderModal, toggleShowUpdateAssetModal,
        setDeleteTarget, setUpdateTarget, setPreviewAsset,
      setSearchQuery, setFilters, setPagination, setLoading,
      sortBy, sortOrder, setSortBy, setSortOrder,
      toggleDriveExpansion,
        fetchDrives, fetchFolders, fetchAssets, fetchRootAssets, fetchRootFolders,
        fetchDriveById, fetchFolderById, fetchAssetById,
        createDrive, createFolder, uploadFiles, refreshAfterUpload, downloadAsset,
        deleteDrive, deleteFolder, deleteAsset,
        updateDrive, updateFolder, updateAsset,
      }}
    >
      {children}
    </AssetManagementContext.Provider>
  );
};

export const useAssetManagement = () => {
  const context = useContext(AssetManagementContext);
  if (!context) throw new Error('useAssetManagement must be used within AssetManagementProvider');
  return context;
};
