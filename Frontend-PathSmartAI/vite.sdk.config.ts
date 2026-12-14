import { defineConfig } from 'vite';
import path from 'path';

export default defineConfig({
  build: {
    lib: {
      entry: path.resolve(__dirname, 'src/lib/session-replay/browser.ts'),
      name: 'PathsmartSession',
      fileName: (format) => `pathsmart-replay-sdk.js`,
      formats: ['iife'] // Immediately Invoked Function Expression for direct browser use
    },
    outDir: 'public',
    emptyOutDir: false, // Don't delete other files in public
    rollupOptions: {
      // Ensure we don't bundle dependencies that should be external (if any)
      // For a standalone SDK, we usually want to bundle everything.
    }
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
});
