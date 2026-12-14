import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { PathsmartSession } from './PathsmartSession';
import { PathsmartSessionConfig } from './types';

interface SessionReplayContextType {
  startSession: () => Promise<void>;
  stopSession: () => void;
  captureError: (msg: string, meta?: any) => void;
  instance: PathsmartSession | null;
}

const SessionReplayContext = createContext<SessionReplayContextType | null>(null);

interface ProviderProps {
  config: PathsmartSessionConfig;
  children: React.ReactNode;
}

export const SessionReplayProvider: React.FC<ProviderProps> = ({ config, children }) => {
  const [instance, setInstance] = useState<PathsmartSession | null>(null);

  useEffect(() => {
    // Initialize SDK on mount
    const sdk = PathsmartSession.init(config);
    setInstance(sdk);
    return () => {
      // Cleanup?
      sdk.stopSession();
    };
  }, [config]); // Run once per config instance

  const startSession = useCallback(async () => {
    if (!instance) return;
    await instance.startSession();
  }, [instance]);

  const stopSession = useCallback(() => {
    instance?.stopSession();
  }, [instance]);

  const captureError = useCallback((msg: string, meta?: any) => {
    instance?.captureError(msg, meta);
  }, [instance]);

  const value = useMemo(
    () => ({ startSession, stopSession, captureError, instance }),
    [captureError, instance, startSession, stopSession],
  );

  return (
    <SessionReplayContext.Provider value={value}>
      {children}
    </SessionReplayContext.Provider>
  );
};

export const useSessionReplay = () => {
  const context = useContext(SessionReplayContext);
  if (!context) {
    throw new Error('useSessionReplay must be used within a SessionReplayProvider');
  }
  return context;
};
