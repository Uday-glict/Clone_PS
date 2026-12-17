// Keep native ESM imports outside the TypeScript CommonJS transform.
module.exports = async () => {
  const pdf = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const worker = await import('pdfjs-dist/legacy/build/pdf.worker.mjs');
  globalThis.pdfjsWorker = worker;
  return pdf;
};
