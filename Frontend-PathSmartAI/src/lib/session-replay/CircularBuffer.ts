/**
 * Manages a rolling buffer of media chunks.
 * Ensures the WebM header (first chunk) is always preserved.
 */
export class CircularBuffer {
  private headerChunk: Blob | null = null;
  private chunks: { blob: Blob; timestamp: number }[] = [];
  private maxDurationMs: number;

  constructor(maxDurationMs: number = 30000) {
    this.maxDurationMs = maxDurationMs;
  }

  add(blob: Blob) {
    // The first chunk is usually the header (Initialization Segment)
    if (!this.headerChunk) {
      this.headerChunk = blob;
      return;
    }

    const now = Date.now();
    this.chunks.push({ blob, timestamp: now });

    this.prune();
  }

  private prune() {
    const now = Date.now();
    // Keep chunks within the maxDuration window
    // We assume chunks are added in order.
    while (this.chunks.length > 0) {
      const oldest = this.chunks[0];
      if (now - oldest.timestamp > this.maxDurationMs) {
        this.chunks.shift();
      } else {
        break;
      }
    }
  }

  getBlob(): Blob {
    if (!this.headerChunk) {
      return new Blob([], { type: 'video/webm' });
    }
    const bodyBlobs = this.chunks.map(c => c.blob);
    return new Blob([this.headerChunk, ...bodyBlobs], { type: this.headerChunk.type });
  }

  clear() {
    this.headerChunk = null;
    this.chunks = [];
  }

  get size(): number {
    return (this.headerChunk?.size || 0) + this.chunks.reduce((acc, c) => acc + c.blob.size, 0);
  }
}
