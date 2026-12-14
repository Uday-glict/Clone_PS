import { apiClient } from './apiClient';

export const assetService = {
  // ── Drives ──
  createDrive: async (payload: {
    workspaceId: string;
    productId?: string | null;
    driveName: string;
    driveDescription?: string | null;
    driveIcon?: string | null;
    orderNo?: number;
    createdBy: string;
  }) => {
    return await apiClient.post('/assets/drives', payload);
  },

  getDrives: async (params: {
    workspaceId?: string;
    productId?: string;
    search?: string;
    sortBy?: string;
    sortOrder?: string;
    page?: number;
    limit?: number;
  }) => {
    return await apiClient.get('/assets/drives', { params });
  },

  getDriveById: async (driveId: string) => {
    return await apiClient.get(`/assets/drives/${driveId}`);
  },

  updateDrive: async (driveId: string, payload: {
    driveName: string;
    driveDescription?: string | null;
    driveIcon?: string | null;
    orderNo?: number | null;
    modifiedBy: string;
  }) => {
    return await apiClient.put(`/assets/drives/${driveId}`, payload);
  },

  deleteDrive: async (driveId: string, payload: { modifiedBy: string }) => {
    return await apiClient.delete(`/assets/drives/${driveId}`, { data: payload });
  },

  // ── Folders ──
  createFolder: async (payload: {
    workspaceId: string;
    productId?: string | null;
    driveId?: string | null;
    parentFolderId?: string | null;
    folderName: string;
    folderDescription?: string | null;
    createdBy: string;
  }) => {
    return await apiClient.post('/assets/folders', payload);
  },

  getFolders: async (driveId: string, params: {
    workspaceId: string;
    productId?: string;
    parentFolderId?: string | null;
    search?: string;
    sortBy?: string;
    sortOrder?: string;
    page?: number;
    limit?: number;
  }) => {
    return await apiClient.get(`/assets/drives/${driveId}/folders`, { params });
  },

  /**
   * Fetch ALL folders for a drive (every level + every page) as a flat list.
   * The backend `getFolders` endpoint returns only one level per request, so we
   * BFS through each folder's children until nothing new is returned. Used to
   * build fully-nested folder trees in the Upload / Create Folder dropdowns.
   */
  getAllFolders: async (driveId: string, params: {
    workspaceId: string;
    productId?: string;
    search?: string;
  }) => {
    const all: any[] = [];
    const visited = new Set<string>();
    const queue: Array<string | null> = [null];

    let cursor = 0;
    while (cursor < queue.length) {
      const parent = queue[cursor++];
      const key = parent || '__root__';
      if (visited.has(key)) continue;
      visited.add(key);

      let page = 1;
      while (true) {
        const res: any = await apiClient.get(`/assets/drives/${driveId}/folders`, {
          params: {
            workspaceId: params.workspaceId,
            productId: params.productId,
            parentFolderId: parent,
            search: params.search,
            page,
            limit: 100,
          },
        });
        const data = res?.items ? res : (res?.data || res || {});
        const items = data.items || [];
        all.push(...items);
        for (const f of items) queue.push(f.folder_id ?? f.folderId ?? f.id);

        const pagination = data.pagination || {};
        const hasNext = pagination.hasNextPage ?? (items.length >= 100);
        if (!hasNext || items.length === 0) break;
        page += 1;
      }
    }

    return all;
  },

  getFolderById: async (folderId: string) => {
    return await apiClient.get(`/assets/folders/${folderId}`);
  },

  updateFolder: async (folderId: string, payload: {
    folderName: string;
    folderDescription?: string | null;
    orderNo?: number | null;
    modifiedBy: string;
  }) => {
    return await apiClient.put(`/assets/folders/${folderId}`, payload);
  },

  deleteFolder: async (folderId: string, payload: { modifiedBy: string }) => {
    return await apiClient.delete(`/assets/folders/${folderId}`, { data: payload });
  },

  // ── Assets ──
  uploadAsset: async (formData: FormData, onProgress?: (percent: number) => void) => {
    return await apiClient.post('/assets/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
      onUploadProgress: (e) => {
        if (onProgress && e.total) {
          onProgress(Math.round((e.loaded / e.total) * 100));
        }
      },
    });
  },

  getAssets: async (params: {
    workspaceId?: string;
    productId?: string;
    driveId?: string;
    folderId?: string;
    assetType?: string;
    mimeType?: string;
    search?: string;
    sortBy?: string;
    sortOrder?: string;
    page?: number;
    limit?: number;
    rootOnly?: boolean;
  }) => {
    const queryParams: Record<string, any> = { ...params };
    if (params.rootOnly) {
      queryParams.rootOnly = 'true';
    }
    return await apiClient.get('/assets', { params: queryParams });
  },

  getAssetById: async (assetId: string) => {
    return await apiClient.get(`/assets/${assetId}`);
  },

  getRootAssets: async (params: {
    workspaceId: string;
    productId?: string;
    assetType?: string;
    mimeType?: string;
    search?: string;
    sortBy?: string;
    sortOrder?: string;
    page?: number;
    limit?: number;
  }) => {
    return await apiClient.get('/assets/root', { params });
  },

  getRootFolders: async (params: {
    workspaceId: string;
    productId?: string;
    search?: string;
    sortBy?: string;
    sortOrder?: string;
    page?: number;
    limit?: number;
  }) => {
    return await apiClient.get('/assets/root-folders', { params });
  },

  updateAsset: async (assetId: string, payload: {
    assetName: string;
    assetDescription?: string | null;
    modifiedBy: string;
  }) => {
    return await apiClient.put(`/assets/${assetId}`, payload);
  },

  deleteAsset: async (assetId: string, payload: { modifiedBy: string }) => {
    return await apiClient.delete(`/assets/${assetId}`, { data: payload });
  },

  getPreviewUrl: (assetId: string) => {
    return `${apiClient.defaults.baseURL}/assets/${assetId}/preview`;
  },

  getDownloadUrl: (assetId: string) => {
    return `${apiClient.defaults.baseURL}/assets/${assetId}/download`;
  },
};
