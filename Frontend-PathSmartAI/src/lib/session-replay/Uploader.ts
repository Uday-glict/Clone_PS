import { SessionMetadata } from './types';

export class Uploader {
  private apiBaseUrl: string;

  constructor(apiBaseUrl: string) {
    this.apiBaseUrl = apiBaseUrl;
  }

  async upload(blob: Blob, metadata: SessionMetadata, retries = 3): Promise<boolean> {
    const formData = new FormData();
    formData.append('video', blob, `session-${metadata.sessionId}.webm`);
    formData.append('metadata', JSON.stringify(metadata));

    for (let i = 0; i < retries; i++) {
      try {
        const res = await fetch(`${this.apiBaseUrl}/api/session-replay/upload`, {
          method: 'POST',
          body: formData,
        });

        if (res.ok) {
          return true;
        }
      } catch (e) {
        console.warn(`Upload attempt ${i + 1} failed`, e);
      }
      // Wait before retry
      await new Promise(r => setTimeout(r, 1000 * (i + 1)));
    }
    return false;
  }
}
