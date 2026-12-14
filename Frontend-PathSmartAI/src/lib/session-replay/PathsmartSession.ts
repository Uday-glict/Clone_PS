import { ScreenRecorder } from './ScreenRecorder';
import { ErrorDetector } from './ErrorDetector';
import { Uploader } from './Uploader';
import { PathsmartSessionConfig, SessionMetadata, CapturedError } from './types';
import { v4 as uuidv4 } from 'uuid';
import { saveSessionVideo } from './storage';

export class PathsmartSession {
  private config: PathsmartSessionConfig;
  private recorder: ScreenRecorder;
  private detector: ErrorDetector;
  private uploader: Uploader;
  private sessionId: string;
  private isProcessingError: boolean = false;
  private captureListeners: Array<(sessionId: string, blob: Blob) => void> = [];

  constructor(config: PathsmartSessionConfig) {
    this.config = config;
    this.sessionId = uuidv4();
    
    // Initialize modules
    this.recorder = new ScreenRecorder(config.recordingDurationMs || 30000);
    this.detector = new ErrorDetector();
    this.uploader = new Uploader(config.apiBaseUrl || '');

    // Wire up error detection
    this.detector.onError((error) => {
      this.handleError(error);
    });
  }

  onCapture(cb: (sessionId: string, blob: Blob) => void) {
    this.captureListeners.push(cb);
    return () => {
      this.captureListeners = this.captureListeners.filter((x) => x !== cb);
    };
  }

  // Public API: Initialize (Static factory or just use constructor)
  static init(config: PathsmartSessionConfig): PathsmartSession {
    const instance = new PathsmartSession(config);
    // Note: We cannot auto-start recording due to browser permissions.
    // App must call startSession() on user interaction.
    return instance;
  }

  // Public API: Start Recording
  async startSession() {
    console.log('Pathsmart SDK: Requesting session start...');
    await this.recorder.start();
  }

  // Public API: Stop Recording
  stopSession() {
    this.recorder.stop();
  }

  // Public API: Manually report error
  captureError(message: string, metadata?: any) {
    this.handleError({
      type: 'manual',
      message,
      timestamp: Date.now(),
      metadata,
    });
  }

  private async handleError(error: CapturedError) {
    if (this.isProcessingError) return; // Debounce multiple errors
    if (!this.recorder.isActive()) return;

    console.log('Pathsmart SDK: Error captured. Finalizing session...', error);
    this.isProcessingError = true;

    try {
      // 1. Stop Recording (Freezes buffer)
      const videoBlob = this.recorder.stop();

      if (!videoBlob) {
        console.warn('Pathsmart SDK: No video captured.');
        return;
      }

      // 2. Prepare Metadata
      const metadata: SessionMetadata = {
        sessionId: this.sessionId,
        userId: this.config.userId,
        userAgent: navigator.userAgent,
        screenResolution: `${window.screen.width}x${window.screen.height}`,
        timestamp: Date.now(),
        errorType: error.type,
        errorMessage: error.message,
        url: window.location.href,
      };

      // 3. Upload
      const success = await this.uploader.upload(videoBlob, metadata);
      
      // Always save locally for demo/fallback purposes
      await saveSessionVideo(this.sessionId, videoBlob);
      
      // Notify listeners
      this.captureListeners.forEach(cb => cb(this.sessionId, videoBlob));

      if (success) {
        console.log('Pathsmart SDK: Session uploaded successfully.');
      } else {
        console.error('Pathsmart SDK: Upload failed after retries.');
      }

    } catch (e) {
      console.error('Pathsmart SDK: Critical failure handling error', e);
    } finally {
      this.isProcessingError = false;
      // Restart? Depends on policy. Usually session replay stops after crash.
    }
  }
}
