import { CapturedError } from './types';

export class ErrorDetector {
  private listeners: ((error: CapturedError) => void)[] = [];
  private clickHistory: { x: number; y: number; time: number }[] = [];

  constructor() {
    this.initGlobalHandlers();
    this.initFetchInterceptor();
    this.initRageClickDetector();
  }

  onError(callback: (error: CapturedError) => void) {
    this.listeners.push(callback);
  }

  private notify(error: CapturedError) {
    this.listeners.forEach(cb => cb(error));
  }

  private initGlobalHandlers() {
    // JS Errors
    window.addEventListener('error', (event) => {
      this.notify({
        type: 'js_error',
        message: event.message || 'Unknown Error',
        stack: event.error?.stack,
        timestamp: Date.now(),
      });
    });

    // Unhandled Rejections
    window.addEventListener('unhandledrejection', (event) => {
      this.notify({
        type: 'unhandled_rejection',
        message: event.reason?.message || String(event.reason),
        stack: event.reason?.stack,
        timestamp: Date.now(),
      });
    });
  }

  private initFetchInterceptor() {
    const originalFetch = window.fetch;
    window.fetch = async (...args) => {
      try {
        const response = await originalFetch(...args);
        if (!response.ok) {
          this.notify({
            type: 'network_error',
            message: `Fetch Failed: ${response.status} ${response.statusText}`,
            timestamp: Date.now(),
            metadata: {
              url: response.url,
              status: response.status,
            },
          });
        }
        return response;
      } catch (error: any) {
        this.notify({
          type: 'network_error',
          message: `Fetch Error: ${error.message}`,
          timestamp: Date.now(),
          metadata: {
            url: args[0].toString(),
          },
        });
        throw error;
      }
    };
  }

  private initRageClickDetector() {
    document.addEventListener('click', (e) => {
      const now = Date.now();
      const click = { x: e.clientX, y: e.clientY, time: now };
      
      // Keep last 1s history
      this.clickHistory = this.clickHistory.filter(c => now - c.time < 1000);
      this.clickHistory.push(click);

      // Detect Rage Clicks (e.g., 5 clicks in 1s within small radius)
      if (this.clickHistory.length >= 5) {
        // Check distance
        const recent = this.clickHistory.slice(-5);
        const first = recent[0];
        const isRage = recent.every(c => 
          Math.abs(c.x - first.x) < 20 && Math.abs(c.y - first.y) < 20
        );

        if (isRage) {
          // Debounce to avoid flooding
          this.clickHistory = []; 
          this.notify({
            type: 'manual', // or 'rage_click'
            message: 'Rage Click Detected',
            timestamp: now,
            metadata: { x: first.x, y: first.y },
          });
        }
      }
    }, true);
  }
}
