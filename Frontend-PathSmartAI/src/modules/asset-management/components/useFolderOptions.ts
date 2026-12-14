import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAssetManagement } from '../store/assetManagementStore';
import { assetService } from '../../../services/assetService';
import { handleApiError } from '../../../utils/errorHandler';

export interface FolderOption {
  folder_id: string;
  folder_name: string;
  parent_folder_id: string | null;
  folder_level: number;
}

/**
 * Shared hook that loads ALL folders for a drive (every level, every page)
 * and builds an indented tree for dropdowns (Upload / Create Folder).
 * - Reloads automatically whenever `driveId` changes.
 * - Ignores stale responses so a slow older request can't overwrite a newer one.
 */
export function useFolderOptions(driveId: string | undefined, enabled = true) {
  const { workspaceId } = useAssetManagement();
  const [options, setOptions] = useState<FolderOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const requestIdRef = useRef(0);

  const reload = useCallback(async (id?: string) => {
    const requestId = ++requestIdRef.current;
    if (!id) {
      setOptions([]);
      setLoading(false);
      setLoaded(false);
      setError('');
      return;
    }
    setLoading(true);
    setLoaded(false);
    setError('');
    try {
      const items = await assetService.getAllFolders(id, { workspaceId });
      if (requestId !== requestIdRef.current) return;
      const mapped: FolderOption[] = (items || []).map((f: any) => ({
        folder_id: f.folder_id ?? f.folderId ?? f.id,
        folder_name: f.folder_name ?? f.folderName ?? f.name ?? '',
        parent_folder_id: f.parent_folder_id ?? f.parentFolderId ?? null,
        folder_level: f.folder_level ?? f.folderLevel ?? 0,
      }));
      setOptions(mapped);
      setLoaded(true);
    } catch (err) {
      if (requestId !== requestIdRef.current) return;
      console.error('Failed to load folders', err);
      setError(handleApiError(err, false));
      setLoaded(true);
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    if (!enabled) {
      setOptions([]);
      setLoading(false);
      setLoaded(false);
      setError('');
      return;
    }
    reload(driveId);
    return () => { requestIdRef.current += 1; };
  }, [enabled, driveId, reload]);

  const tree = useMemo(() => {
    const result: Array<{ id: string; name: string; indent: number }> = [];
    const addChildren = (parentId: string | null, indent: number) => {
      options.filter(f => f.parent_folder_id === parentId).forEach(child => {
        result.push({ id: child.folder_id, name: child.folder_name, indent });
        addChildren(child.folder_id, indent + 1);
      });
    };
    addChildren(null, 0);
    return result;
  }, [options]);

  return { options, loading, loaded, error, tree, reload };
}
