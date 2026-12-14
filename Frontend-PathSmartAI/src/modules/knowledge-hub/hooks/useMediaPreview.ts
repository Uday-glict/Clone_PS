import { useState, useCallback } from 'react';

interface MediaItem {
  src: string;
  type: 'image' | 'video';
  alt?: string;
}

interface MediaPreviewState {
  isOpen: boolean;
  currentItem: MediaItem | null;
}

export const useMediaPreview = () => {
  const [state, setState] = useState<MediaPreviewState>({
    isOpen: false,
    currentItem: null
  });

  const openPreview = useCallback((item: MediaItem) => {
    setState({
      isOpen: true,
      currentItem: item
    });
  }, []);

  const closePreview = useCallback(() => {
    setState(prev => ({
      ...prev,
      isOpen: false
    }));
  }, []);

  const openImage = useCallback((src: string, alt?: string) => {
    openPreview({ src, type: 'image', alt });
  }, [openPreview]);

  const openVideo = useCallback((src: string, alt?: string) => {
    openPreview({ src, type: 'video', alt });
  }, [openPreview]);

  return {
    isOpen: state.isOpen,
    currentItem: state.currentItem,
    openPreview,
    closePreview,
    openImage,
    openVideo
  };
};
