export interface PathsmartSessionConfig {
  apiKey: string;
  appId: string;
  userId?: string;
  environment?: 'development' | 'staging' | 'production';
  recordingDurationMs?: number; // default 30000 (30s)
  consentRequired?: boolean;
  maskTextSelectors?: string[]; // CSS selectors to mask
  apiBaseUrl?: string;
}

export interface SessionMetadata {
  sessionId: string;
  userId?: string;
  userAgent: string;
  screenResolution: string;
  timestamp: number;
  errorType?: string;
  errorMessage?: string;
  url: string;
}

export interface CapturedError {
  type: 'js_error' | 'unhandled_rejection' | 'network_error' | 'console_error' | 'manual';
  message: string;
  stack?: string;
  timestamp: number;
  metadata?: Record<string, any>;
}

export type SessionStatus = 'idle' | 'recording' | 'stopped' | 'uploading';
