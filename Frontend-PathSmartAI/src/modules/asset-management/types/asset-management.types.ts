export type AssetType = 'image' | 'video' | 'pdf' | 'docx' | 'xlsx' | 'zip' | 'audio' | 'other';

export const UI_ASSET_TYPES: AssetType[] = ['image', 'video', 'pdf', 'docx', 'xlsx', 'zip', 'audio', 'other'];

export type DriveType = 'personal' | 'team' | 'product';

export interface Asset {
  created_by?: string;
  original_file_name?: string;
  id: string;
  name: string;
  type: AssetType;
  size?: number;
  mimeType?: string;
  url?: string;
  thumbnailUrl?: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  version?: number;
  isDeleted?: boolean;
  isFavorite?: boolean;
  isPinned?: boolean;
  parentFolderId?: string | null;
  driveId: string;
  productId?: string;
  tags?: string[];
}

export interface AssetFolder {
  id: string;
  name: string;
  parentFolderId?: string | null;
  driveId: string;
  isExpanded?: boolean;
  isPinned?: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  productId?: string;
}

export interface Drive {
  id: string;
  name: string;
  description?: string;
  type: DriveType;
  isExpanded?: boolean;
  isPinned?: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  productId?: string;
}

export interface RecentActivity {
  id: string;
  type: 'upload' | 'update' | 'rename' | 'create_folder' | 'move' | 'delete' | 'create_drive' | 'favorite' | 'pin';
  assetName: string;
  timestamp: string;
  user: string;
}

