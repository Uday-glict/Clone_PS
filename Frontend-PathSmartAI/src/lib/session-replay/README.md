# Pathsmart Session Replay SDK

A privacy-focused, performance-optimized Session Replay SDK for web applications.

## Architecture

The SDK is built as a standalone TypeScript library with a modular architecture:

1.  **PathsmartSession (Main Entry)**: Singleton class that orchestrates recording, error detection, and uploading.
2.  **ScreenRecorder**: Wraps `MediaRecorder` and `getDisplayMedia`. Handles video stream capture and stream lifecycle.
3.  **CircularBuffer**: Manages a rolling buffer of video chunks (WebM). Ensures memory usage is bounded (last 30-60s) and preserves the critical WebM header for valid playback.
4.  **ErrorDetector**: Listens for:
    *   Global JS errors (`window.onerror`)
    *   Unhandled Promises (`unhandledrejection`)
    *   Network failures (Fetch interceptor)
    *   Rage Clicks (Heuristic detection)
5.  **Uploader**: Handles `multipart/form-data` uploads with retry logic.

## Distribution

### Standalone Browser Bundle

The SDK can be built into a standalone JavaScript file for use in any web application (not just React).

**Build Command:**
```bash
npx vite build --config vite.sdk.config.ts
```

**Output:**
`public/pathsmart-replay-sdk.js`

**Usage:**
```html
<script src="https://your-domain.com/pathsmart-replay-sdk.js"></script>
<script>
  window.PathsmartSession.init({
    apiKey: 'YOUR_API_KEY',
    appId: 'YOUR_APP_ID',
    recordingDurationMs: 30000
  });
</script>
```

## Key Decisions & Trade-offs

*   **Video vs. DOM**: We use **Video (MediaRecorder)** as requested.
    *   *Pros*: Exact visual fidelity, captures Canvas/WebGL, simple playback (just a video file).
    *   *Cons*: Large file size (mitigated by rolling buffer), difficult to mask sensitive text *inside* the video stream without heavy processing.
*   **Privacy**:
    *   **Audio**: Disabled by default (`audio: false`).
    *   **Masking**: Due to video architecture, DOM-element masking (like `rrweb`) is not natively supported. We rely on strict consent and secure storage.
*   **Performance**:
    *   **Rolling Buffer**: We keep video chunks in memory. By limiting to 30s and using Low FPS/Bitrate, memory footprint is negligible (~1-2MB).
    *   **Low FPS**: Fixed at ~10 FPS to reduce CPU usage and file size.
*   **Format**: WebM (VP8/VP9) for broad browser support and efficient streaming.

## Usage

### 1. Initialization (React)

Wrap your app with `SessionReplayProvider`:

```tsx
import { SessionReplayProvider } from '@/lib/session-replay/react';

const App = () => (
  <SessionReplayProvider config={{
    apiKey: 'YOUR_API_KEY',
    appId: 'YOUR_APP_ID',
    recordingDurationMs: 30000, // 30s buffer
  }}>
    <YourApp />
  </SessionReplayProvider>
);
```

### 2. Start Recording

Due to browser privacy policies, recording must be triggered by a user action:

```tsx
const { startSession } = useSessionReplay();

<Button onClick={startSession}>Start Session</Button>
```

### 3. Manual Error Capture

```tsx
const { captureError } = useSessionReplay();

try {
  // ...
} catch (e) {
  captureError('Custom operation failed', { error: e });
}
```
