import { useEffect, useState } from 'react';
import { assetService } from '@/services/assetService';

// Image and media tags cannot send the session's Authorization header.
export function useProtectedPreview(id?: string) {
  const [result, setResult] = useState<{id: string; url?: string}>();
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    let objectUrl: string | undefined;
    const token = localStorage.getItem('auth_token');
    fetch(assetService.getPreviewUrl(id), {
      headers: token ? {Authorization: 'Bearer ' + token} : {},
      signal: controller.signal,
    }).then(async response => {
      if (!response.ok) throw new Error('Preview unavailable');
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob);
      setResult({id, url: objectUrl});
    }).catch(() => {
      if (!controller.signal.aborted) setResult({id});
    });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id]);
  return result?.id === id ? result : undefined;
}
