/**
 * Verifier for two-column reading order in pdfStructureExtractor.
 * Run: npx ts-node --transpile-only scripts/verifyPdfColumns.ts
 *
 * Builds real PDFs with Chromium and asserts:
 *   1. a two-column page reads the left column before the right column;
 *   2. a page that is genuinely a table keeps table detection (no reordering).
 *
 * The columns are full-height running text, the shape a real two-column
 * document has: identical column starts on every visual line (geometrically
 * indistinguishable from a two-column table) filling most of the page height.
 * That vertical extent is what tells the extractor to read column-by-column
 * instead of row-by-row.
 */
import { chromium } from 'playwright-core';
import * as fs from 'fs';
import { extractPdfStructure } from '../src/utils/pdfStructureExtractor.util';

const DIR = 'C:\\Users\\dell\\AppData\\Local\\Temp\\opencode';
const COLUMNS_PDF = `${DIR}\\two-column.pdf`;
const TABLE_PDF = `${DIR}\\two-col-table.pdf`;
const CHROME =
  'C:\\Users\\dell\\AppData\\Local\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe';

let fail = 0;
const check = (name: string, cond: boolean, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  -> ' + extra}`);
  if (!cond) fail++;
};

const FILLER_LINES = 26;

const columnHtml = (side: 'left' | 'right', start: string, end: string): string => {
  const lines = Array.from(
    { length: FILLER_LINES },
    (_, i) => `${side} line ${i + 1} of running column text`
  ).join('<br/>');
  return `<div style="position:absolute;left:${side === 'left' ? 30 : 340}px;top:60px;width:210px;line-height:22px">${start}<br/>${lines}<br/>${end}</div>`;
};

const COLUMNS_HTML = `<html><body style="margin:0;font:14px Arial">
  ${columnHtml('left', 'LEFT-COLUMN-START', 'LEFT-COLUMN-END')}
  ${columnHtml('right', 'RIGHT-COLUMN-START', 'RIGHT-COLUMN-END')}
</body></html>`;

const TABLE_HTML = `<html><body style="margin:0;font:14px Arial">
  <table style="position:absolute;left:40px;top:60px;border-collapse:collapse">
    <tr><td style="width:200px">ROW-ONE-CELL-A</td><td style="width:200px">ROW-ONE-CELL-B</td></tr>
    <tr><td>ROW-TWO-CELL-A</td><td>ROW-TWO-CELL-B</td></tr>
    <tr><td>ROW-THREE-CELL-A</td><td>ROW-THREE-CELL-B</td></tr>
  </table>
</body></html>`;

(async () => {
  const keepAlive = setInterval(() => {}, 500);
  try {
    console.log('building fixtures');
    const browser = await chromium.launch({ executablePath: CHROME });
    try {
      for (const [html, out] of [
        [COLUMNS_HTML, COLUMNS_PDF],
        [TABLE_HTML, TABLE_PDF],
      ] as const) {
        const page = await browser.newPage();
        await page.setContent(html);
        await page.pdf({ path: out, width: '600px', height: '800px', printBackground: true });
        await page.close();
      }
    } finally {
      await browser.close();
    }

    console.log('extracting columns fixture');
    const cols = await extractPdfStructure(fs.readFileSync(COLUMNS_PDF));
    const text = cols.text.replace(/\s+/g, ' ');
    check('left column marker present', text.includes('LEFT-COLUMN-END'));
    check('right column marker present', text.includes('RIGHT-COLUMN-START'));
    check('column fixture is not a table', !cols.html.includes('<table'), cols.html.slice(0, 200));
    check(
      'left column precedes right column',
      text.indexOf('LEFT-COLUMN-END') < text.indexOf('RIGHT-COLUMN-START'),
      text.slice(0, 300)
    );
    check(
      'html keeps left before right',
      cols.html.indexOf('LEFT-COLUMN-END') < cols.html.indexOf('RIGHT-COLUMN-START'),
      cols.html.slice(0, 400)
    );

    console.log('extracting table fixture');
    const table = await extractPdfStructure(fs.readFileSync(TABLE_PDF));
    check('table fixture keeps table markup', table.html.includes('<table'));
    check(
      'table rows stay in document order',
      table.html.indexOf('ROW-ONE-CELL-A') < table.html.indexOf('ROW-TWO-CELL-A') &&
        table.html.indexOf('ROW-TWO-CELL-A') < table.html.indexOf('ROW-THREE-CELL-A'),
      table.html.slice(0, 400)
    );

    console.log(fail === 0 ? 'ALL PASS' : `${fail} FAILURES`);
    process.exitCode = fail ? 1 : 0;
  } finally {
    clearInterval(keepAlive);
  }
})().catch((e) => {
  console.error('RUNNER ERROR', e);
  process.exitCode = 1;
});
