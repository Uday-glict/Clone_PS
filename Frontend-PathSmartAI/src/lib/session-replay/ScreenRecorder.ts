import { CircularBuffer } from './CircularBuffer';

export class ScreenRecorder {
  private mediaRecorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private buffer: CircularBuffer;
  private isRecording: boolean = false;

  constructor(bufferDurationMs: number = 30000) {
    this.buffer = new CircularBuffer(bufferDurationMs);
  }

  async start(): Promise<void> {
    if (this.isRecording) return;

    try {
      // 1. Get Screen Stream
      // Note: This requires user interaction in most browsers.
      this.stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          width: { ideal: 1280, max: 1920 },
          height: { ideal: 720, max: 1080 },
          frameRate: { ideal: 10, max: 15 }, // Low FPS requirement
          displaySurface: 'browser', // Prefer current tab
        },
        audio: false, // Privacy requirement
        preferCurrentTab: true, // Experimental hint
      } as any);

      // 2. Setup MediaRecorder
      // Use VP8 or VP9 for webm compatibility
      const mimeType = this.getSupportedMimeType();
      this.mediaRecorder = new MediaRecorder(this.stream, {
        mimeType,
        videoBitsPerSecond: 250000, // 250kbps for low bandwidth
      });

      // 3. Handle Data
      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          this.buffer.add(event.data);
        }
      };

      // 4. Handle Stop (User clicks "Stop Sharing" in browser UI)
      this.stream.getVideoTracks()[0].onended = () => {
        this.stop();
      };

      // 5. Start Recording with 1s timeslices for the buffer
      this.mediaRecorder.start(1000); 
      this.isRecording = true;
      console.log('Pathsmart SDK: Recording started');

    } catch (error) {
      console.error('Pathsmart SDK: Failed to start recording', error);
      throw error;
    }
  }

  stop(): Blob | null {
    if (!this.isRecording) return null;

    this.isRecording = false;

    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    }

    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }

    return this.buffer.getBlob();
  }

  getSnapshot(): Blob {
    return this.buffer.getBlob();
  }

  isActive(): boolean {
    return this.isRecording;
  }

  private getSupportedMimeType(): string {
    const types = [
      'video/webm;codecs=vp8',
      'video/webm;codecs=vp9',
      'video/webm',
    ];
    for (const type of types) {
      if (MediaRecorder.isTypeSupported(type)) {
        return type;
      }
    }
    return '';
  }
}
