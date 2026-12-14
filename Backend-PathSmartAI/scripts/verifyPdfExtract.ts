/**
 * Verifier for pdfStructureExtractor using the real sample PDFs.
 * Run: npx ts-node --transpile-only scripts/verifyPdfExtract.ts
 */
import * as fs from 'fs';
import {
  extractPdfStructure,
  isEncryptedPdfError,
} from '../src/utils/pdfStructureExtractor.util';

const SAMPLES = [
  'C:\\Users\\dell\\Downloads\\Nomadix Cloud - Administration Guide (v1.3).pdf',
  'C:\\Users\\dell\\Downloads\\NMX Cloud - Gateways Fleet Management - Administration Guide.pdf',
  'C:\\Users\\dell\\Downloads\\Nomadix Cloud - Setup and Basics Admin Guide (1).pdf',
];

let fail = 0;
const check = (name: string, cond: boolean, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '   -> ' + extra}`);
  if (!cond) fail++;
};

(async () => {
  // pdf.js runs in-process here and keeps no active handles, so a pending
  // await can let Node's event loop drain and exit silently. The real server
  // is kept alive by its HTTP listener; the verifier needs its own tick.
  const keepAlive = setInterval(() => {}, 500);
  check('encrypted detector is callable', typeof isEncryptedPdfError === 'function');
  check(
    'encrypted detector matches password error',
    isEncryptedPdfError(new Error('Invalid password exception')),
    'detector returned false'
  );

  for (const sample of SAMPLES) {
    if (!fs.existsSync(sample)) {
      check(`${sample.split('\\').pop()} exists`, false, 'file not found');
      continue;
    }
    const buffer = fs.readFileSync(sample);
    const label = sample.split('\\').pop() as string;
    // A fake user id turns image extraction on, and the upload seam keeps the
    // verifier from writing real media rows/files.
    const s = await extractPdfStructure(buffer, {
      userId: 'verify-user',
      uploadImage: async (_bytes, filename) => `https://example.test/${filename}`,
    });

    check(`${label}: pageCount > 0`, s.meta.pageCount > 0, `got ${s.meta.pageCount}`);
    check(`${label}: text non-empty`, s.text.trim().length > 200, `len=${s.text.length}`);
    check(`${label}: html non-empty`, s.html.includes('<'), `len=${s.html.length}`);
    check(`${label}: has h1/h2/h3`, /<h[123]>/.test(s.html));
    check(`${label}: headings recorded`, s.headings.length > 0, `got ${s.headings.length}`);
    check(
      `${label}: heading levels are 1..3`,
      s.headings.every((h) => h.level >= 1 && h.level <= 3)
    );
    check(
      `${label}: heading pages ascending`,
      s.headings.every((h, i) => i === 0 || h.page >= s.headings[i - 1].page)
    );
    check(`${label}: wordCount > 0`, s.meta.wordCount > 0, `got ${s.meta.wordCount}`);
    check(`${label}: readMinutes >= 1`, s.meta.readMinutes >= 1);
    check(`${label}: html has no raw ::: markers`, !s.html.includes(':::'));
    check(`${label}: scannedPdf flag false for text PDF`, s.meta.scannedPdf === false);

    // Page geometry + page breaks: the editable sidecar must carry the page
    // count, page proportions and one break marker between consecutive pages.
    const sizes = s.pageSizes ?? [];
    check(
      `${label}: pageSizes length matches pageCount`,
      sizes.length === s.meta.pageCount,
      `sizes=${sizes.length} pages=${s.meta.pageCount}`
    );
    check(
      `${label}: page sizes positive`,
      sizes.every((p) => p.width > 0 && p.height > 0),
      JSON.stringify(sizes.slice(0, 2))
    );
    check(
      `${label}: page breaks = pages - 1`,
      (s.html.match(/data-page-break="/g) || []).length === s.meta.pageCount - 1,
      `breaks=${(s.html.match(/data-page-break="/g) || []).length} pages=${s.meta.pageCount}`
    );
    check(
      `${label}: no max-width image markup`,
      !/<img[^>]+max-width:100%/.test(s.html),
      (s.html.match(/<img[^>]*>/g) || []).slice(0, 1).join('')
    );

    const imgTags = s.html.match(/<img[^>]*>/g) || [];
    if (s.meta.imageCount > 0 && imgTags.length > 0) {
      check(
        `${label}: images carry percent width`,
        imgTags.every((t) => /width="\d+%"/.test(t)),
        imgTags.slice(0, 2).join(' | ')
      );
      check(
        `${label}: percent widths are 1..100`,
        imgTags.every((t) => {
          const m = t.match(/width="(\d+)%"/);
          return m ? Number(m[1]) >= 1 && Number(m[1]) <= 100 : false;
        }),
        imgTags.slice(0, 2).join(' | ')
      );
    }

    // Sanity: every <hN> in the html must have a matching recorded heading.
    // Headings may carry an alignment style attribute (<h2 style="...">), so
    // the tag itself, not a bare `<h2>`, is what has to be counted.
    const htmlHeadings = (s.html.match(/<h[123](\s[^>]*)?>/g) || []).length;
    check(
      `${label}: html heading count matches meta`,
      htmlHeadings === s.headings.length,
      `html=${htmlHeadings} meta=${s.headings.length}`
    );
  }

  // Error path: not a PDF at all
  try {
    await extractPdfStructure(Buffer.from('this is definitely not a pdf'));
    check('non-PDF buffer rejected', false, 'no error thrown');
  } catch (e: any) {
    check('non-PDF buffer rejected', true);
  }

  console.log(fail === 0 ? '\nALL PASS' : `\n${fail} FAILURES`);
  clearInterval(keepAlive);
  process.exitCode = fail ? 1 : 0;
})().catch((e) => {
  console.error('RUNNER ERROR', e);
  process.exit(1);
});