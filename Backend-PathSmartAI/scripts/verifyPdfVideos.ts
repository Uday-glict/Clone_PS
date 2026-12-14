/**
 * Verifier for PDF video extraction.
 * Run: npx ts-node --transpile-only scripts/verifyPdfVideos.ts
 *
 * pdf.js 5.7.284 exposes payloads for FileAttachment annotations only; RichMedia
 * and Movie annotations come back as bare annotations. The contract is: extract
 * real video attachments, count the ones we cannot read, never fake a video.
 */
import { extractPdfVideos } from '../src/utils/pdfVideoExtractor.util';

const mockDoc = (annotations: any[]) => ({
  numPages: 1,
  getPage: async () => ({
    getViewport: () => ({ width: 600, height: 800 }),
    getAnnotations: async () => annotations,
  }),
});

let fail = 0;
const check = (name: string, cond: boolean, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  -> ' + extra}`);
  if (!cond) fail++;
};

(async () => {
  const uploaded: string[] = [];
  const res = await extractPdfVideos(
    mockDoc([
      {
        subtype: 'FileAttachment',
        rect: [40, 500, 240, 660],
        file: { filename: 'clip.mp4', content: new Uint8Array([1, 2, 3]) },
      },
      { subtype: 'RichMedia', rect: [40, 300, 240, 460] },
    ]),
    {
      upload: async (_bytes: Uint8Array, name: string) => {
        uploaded.push(name);
        return 'https://example.test/clip.mp4';
      },
    }
  );

  check('file attachment uploaded', uploaded[0] === 'clip.mp4', JSON.stringify(uploaded));
  check('one video extracted', res.videos.length === 1, JSON.stringify(res.videos));
  check('video page is 1', res.videos[0]?.page === 1);
  check('video has percent geometry', (res.videos[0]?.width ?? 0) > 0, JSON.stringify(res.videos[0]));
  check(
    'video width is a page percentage',
    Math.abs((res.videos[0]?.width ?? 0) - 33.3) < 0.06,
    JSON.stringify(res.videos[0])
  );
  check('rich media counted, not faked', res.videoAnnotations === 1);
  check(
    'no placeholder video url',
    res.videos.every((v) => v.mediaUrl === 'https://example.test/clip.mp4')
  );

  // Non-video attachments and unreadable payloads must not produce videos.
  const skipped = await extractPdfVideos(
    mockDoc([
      { subtype: 'FileAttachment', rect: [0, 0, 100, 100], file: { filename: 'notes.txt', content: new Uint8Array([1]) } },
      { subtype: 'FileAttachment', rect: [0, 0, 100, 100], file: { filename: 'broken.mp4', content: null } },
    ]),
    { upload: async () => 'https://example.test/should-not-happen.mp4' }
  );
  check('non-video attachment ignored', skipped.videos.length === 0, JSON.stringify(skipped.videos));
  check('unreadable attachment not counted as playable', skipped.videoAnnotations === 0);

  console.log(fail === 0 ? 'ALL PASS' : `${fail} FAILURES`);
  process.exitCode = fail ? 1 : 0;
})().catch((e) => {
  console.error('RUNNER ERROR', e);
  process.exitCode = 1;
});
