export interface AssetDrive {
  drive_id: string;
  workspace_id: string;
  product_id: string | null;
  drive_name: string;
  drive_description: string | null;
  drive_icon: string | null;
  order_no: number;
  created_by: string;
  created_date: string;
  modified_by: string | null;
  modified_date: string | null;
  is_active: boolean;
}

export interface AssetFolder {
  folder_id: string;
  workspace_id: string;
  product_id: string | null;
  drive_id: string | null;
  parent_folder_id: string | null;
  folder_name: string;
  folder_description: string | null;
  folder_level: number;
  order_no: number;
  created_by: string;
  created_date: string;
  modified_by: string | null;
  modified_date: string | null;
  is_active: boolean;
}

export interface AssetDetail {
  asset_id: string;
  workspace_id: string;
  product_id: string | null;
  drive_id: string | null;
  folder_id: string | null;
  asset_name: string;
  asset_description: string | null;
  original_file_name: string;
  stored_file_name: string;
  asset_type: string;
  mime_type: string;
  file_extension: string | null;
  file_size: number;
  storage_path: string;
  file_url: string | null;
  thumbnail_path: string | null;
  checksum: string | null;
  metadata: Record<string, unknown> | null;
  created_by: string;
  created_date: string;
  modified_by: string | null;
  modified_date: string | null;
  is_active: boolean;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  totalRecords: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaginatedResult<T> {
  items: T[];
  pagination: PaginationMeta;
}
