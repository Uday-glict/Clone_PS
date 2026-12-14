import { PathsmartSession } from './PathsmartSession';
import { PathsmartSessionConfig } from './types';

// Define the global interface
declare global {
  interface Window {
    PathsmartSession: {
      init: (config: PathsmartSessionConfig) => PathsmartSession;
    };
  }
}

// Expose to window
window.PathsmartSession = {
  init: (config: PathsmartSessionConfig) => {
    return PathsmartSession.init(config);
  }
};

console.log('Pathsmart Session Replay SDK loaded');
